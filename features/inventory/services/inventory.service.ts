import { InsufficientStockError } from "@/lib/errors";
import { nextSequence } from "@/lib/sequence";
import type { ProductRepository } from "@/features/product/repository/product.repository";
import type { InventoryAdjustmentRepository } from "../repository/inventory-adjustment.repository";
import type { StockRepository } from "../repository/stock.repository";
import type {
  AdjustmentDirection,
  InventoryAdjustment,
  Stock,
} from "../types/Inventory";
import { recomputeFrom } from "./recompute.service";

export interface FulfillmentLine {
  orderItemId: string;
  productId: string;
  quantity: number;
  unitPrice: number;
}

export interface PostableTransaction {
  id: string;
  type: "PURCHASE" | "SALE";
  date: string;
}

/**
 * Owns the inventory bounded context: turns a posted transaction's lines
 * into costed stock movements (InventoryAdjustment), recalculates
 * weighted-average cost forward from the movement date, and materializes
 * the current balance per product into Stock. This is the "inventory
 * adjustment > recalculate stock" half of the order → transaction →
 * adjustment → stock flow.
 */
export class InventoryService {
  constructor(
    private readonly adjustmentRepository: InventoryAdjustmentRepository,
    private readonly stockRepository: StockRepository,
    private readonly productRepository: ProductRepository,
  ) {}

  async postAdjustmentsForTransaction(
    transaction: PostableTransaction,
    lines: FulfillmentLine[],
  ): Promise<InventoryAdjustment[]> {
    const direction: AdjustmentDirection =
      transaction.type === "PURCHASE" ? "IN" : "OUT";
    const now = new Date().toLocaleDateString("en-CA");
    const createdIds: string[] = [];

    for (const line of lines) {
      const sequence = await nextSequence("adjustmentSeq");
      const draft: InventoryAdjustment = {
        id: crypto.randomUUID(),
        productId: line.productId,
        transactionId: transaction.id,
        orderItemId: line.orderItemId,
        direction,
        date: transaction.date,
        sequence,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        totalAmount: line.quantity * line.unitPrice,
        unitCost: 0,
        totalCost: 0,
        balanceQuantity: 0,
        balanceCost: 0,
        createdAt: now,
        updatedAt: now,
      };
      await this.adjustmentRepository.create(draft);
      createdIds.push(draft.id);
    }

    const productIds = [...new Set(lines.map((l) => l.productId))];
    const allUpdates: InventoryAdjustment[] = [];

    for (const productId of productIds) {
      let updates: InventoryAdjustment[];
      try {
        updates = await recomputeFrom(
          this.adjustmentRepository,
          productId,
          transaction.date,
        );
      } catch (err) {
        if (err instanceof InsufficientStockError) {
          const product = await this.productRepository.findById(productId);
          throw new InsufficientStockError(
            product?.name ?? productId,
            err.date,
            err.requested,
            err.available,
          );
        }
        throw err;
      }
      await this.adjustmentRepository.bulkPut(updates);
      allUpdates.push(...updates);

      const last = updates[updates.length - 1];
      await this.stockRepository.upsert({
        productId,
        quantity: last?.balanceQuantity ?? 0,
        totalCost: last?.balanceCost ?? 0,
        averageCost:
          last && last.balanceQuantity > 0
            ? last.balanceCost / last.balanceQuantity
            : 0,
        updatedAt: now,
      });
    }

    return createdIds.map(
      (id) =>
        allUpdates.find((u) => u.id === id) ??
        (allUpdates[0] as InventoryAdjustment),
    );
  }

  getStock(productId: string): Promise<Stock | undefined> {
    return this.stockRepository.findByProduct(productId);
  }

  listStock(): Promise<Stock[]> {
    return this.stockRepository.findAll();
  }

  listAdjustments(productId: string): Promise<InventoryAdjustment[]> {
    return this.adjustmentRepository.findAll(productId);
  }

  listAllAdjustments(): Promise<InventoryAdjustment[]> {
    return this.adjustmentRepository.findAllAcrossProducts();
  }
}
