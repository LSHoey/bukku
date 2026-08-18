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

export interface FulfilledOrder {
  id: string;
  type: "PURCHASE" | "SALE";
  date: string;
}

/**
 * Owns the inventory bounded context: turns a fulfilled order's lines into
 * costed stock movements (InventoryAdjustment), recalculates
 * weighted-average cost forward from the movement date, and materializes
 * the current balance per product into Stock. This is the "inventory
 * adjustment > recalculate stock" half of the order → adjustment → stock
 * flow.
 */
export class InventoryService {
  constructor(
    private readonly adjustmentRepository: InventoryAdjustmentRepository,
    private readonly stockRepository: StockRepository,
    private readonly productRepository: ProductRepository,
  ) {}

  async postAdjustments(
    order: FulfilledOrder,
    lines: FulfillmentLine[],
  ): Promise<InventoryAdjustment[]> {
    const direction: AdjustmentDirection =
      order.type === "PURCHASE" ? "IN" : "OUT";
    const now = new Date().toLocaleDateString("en-CA");
    const createdIds: string[] = [];

    for (const line of lines) {
      const sequence = await nextSequence("adjustmentSeq");
      const draft: InventoryAdjustment = {
        id: crypto.randomUUID(),
        productId: line.productId,
        orderId: order.id,
        orderItemId: line.orderItemId,
        direction,
        date: order.date,
        sequence,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        totalAmount: line.quantity * line.unitPrice,
        unitCost: 0,
        totalCost: 0,
        balanceQuantity: 0,
        balanceCost: 0,
        reversed: false,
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
          order.date,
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

  /**
   * Posts offsetting InventoryAdjustment lines that cancel out everything
   * `postAdjustments` posted for this order — a real reversal entry dated
   * on the original's own date, not a rewrite of history (adjustments stay
   * append-only). Used when a fulfilled order is deleted; see
   * OrderService.deleteOrder.
   *
   * Reversing a purchase (IN) posts an OUT movement, valued at the current
   * weighted-average cost at that point in the ledger (applyMovement always
   * prices OUT movements off the current balance) — so it can fail with
   * InsufficientStockError if the stock it added has since been sold on.
   * That's correct: you can't un-purchase inventory that's already gone out
   * the door.
   *
   * Reversing a sale (OUT) posts an IN movement priced at that sale's own
   * unitCost (the cost basis removed at the time), not its unitPrice (what
   * the customer was charged) — so it adds back exactly the value that was
   * taken out, regardless of what's happened to the average cost since.
   */
  async reverseAdjustmentsForOrder(
    orderId: string,
  ): Promise<InventoryAdjustment[]> {
    // Only the currently-active rows — anything already reversed by an
    // earlier edit/delete on this same order is excluded, otherwise a
    // second edit would try to reverse the first edit's reversal and
    // re-post pair too, compounding garbage into the ledger on every edit.
    const original = await this.adjustmentRepository.findActiveByOrder(orderId);
    if (original.length === 0) return [];

    // Always land on the original's own date, never "today" — the
    // reversal's sequence number is always higher (nextSequence only
    // increases), so recomputeFrom's (date, sequence) sort already replays
    // it immediately after the entry it's cancelling, whether that date is
    // in the past or future relative to today.
    const reversalDate = original[0]!.date;
    const now = new Date().toLocaleDateString("en-CA");
    const createdIds: string[] = [];

    for (const adj of original) {
      const sequence = await nextSequence("adjustmentSeq");
      const direction: AdjustmentDirection =
        adj.direction === "IN" ? "OUT" : "IN";
      const unitPrice = adj.direction === "OUT" ? adj.unitCost : adj.unitPrice;
      // Reversing a purchase (IN → OUT) must remove it at its own original
      // cost, not whatever the pool average happens to be by the time it's
      // reversed — applyMovement's IN branch already prices off unitPrice
      // directly, so only the OUT case needs this override.
      const fixedUnitCost = adj.direction === "IN" ? adj.unitCost : undefined;

      const draft: InventoryAdjustment = {
        id: crypto.randomUUID(),
        productId: adj.productId,
        orderId: adj.orderId,
        orderItemId: adj.orderItemId,
        direction,
        date: reversalDate,
        sequence,
        quantity: adj.quantity,
        unitPrice,
        fixedUnitCost,
        totalAmount: adj.quantity * unitPrice,
        unitCost: 0,
        totalCost: 0,
        balanceQuantity: 0,
        balanceCost: 0,
        reversed: true, // a reversal is itself terminal, never reversed again
        createdAt: now,
        updatedAt: now,
      };
      await this.adjustmentRepository.create(draft);
      createdIds.push(draft.id);
    }

    // Mark the originals settled before recomputing, so a later edit's
    // findActiveByOrder correctly skips this whole reversed pair.
    await this.adjustmentRepository.bulkPut(
      original.map((adj) => ({ ...adj, reversed: true, updatedAt: now })),
    );

    const productIds = [...new Set(original.map((a) => a.productId))];
    const allUpdates: InventoryAdjustment[] = [];

    for (const productId of productIds) {
      let updates: InventoryAdjustment[];
      try {
        updates = await recomputeFrom(
          this.adjustmentRepository,
          productId,
          reversalDate,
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
