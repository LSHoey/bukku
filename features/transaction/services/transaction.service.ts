import { DuplicateDateError } from "@/lib/errors";
import { assertValidDate } from "@/lib/validation";
import { nextSequence } from "@/lib/sequence";
import type {
  FulfillmentLine,
  InventoryService,
} from "@/features/inventory/services/inventory.service";
import type { TransactionRepository } from "../repository/transaction.repository";
import type { Transaction, TransactionType } from "../types/Transaction";

/**
 * The middle step of order → transaction → inventory adjustment → stock:
 * posts the financial record for a fulfilled order, then hands its lines to
 * InventoryService to become costed stock movements. Runs inside the same
 * Dexie transaction OrderService opened for the fulfillment, so it never
 * wraps its own db.transaction() — doing so would fork off a separate,
 * non-atomic write.
 */
export class TransactionService {
  constructor(
    private readonly repository: TransactionRepository,
    private readonly inventoryService: InventoryService,
  ) {}

  async postFromOrder(
    orderId: string,
    type: TransactionType,
    date: string,
    lines: FulfillmentLine[],
  ): Promise<Transaction> {
    assertValidDate(date);

    const duplicate = await this.repository.findByDate(date);
    if (duplicate) throw new DuplicateDateError(date, duplicate.transactionNo);

    const transactionNo = await this.nextTransactionNo(type);
    const totalAmount = lines.reduce(
      (sum, l) => sum + l.quantity * l.unitPrice,
      0,
    );

    const transaction: Transaction = {
      id: crypto.randomUUID(),
      transactionNo,
      type,
      orderId,
      date,
      totalAmount,
      createdAt: new Date().toISOString(),
    };

    await this.repository.create(transaction);
    await this.inventoryService.postAdjustmentsForTransaction(
      transaction,
      lines,
    );

    return transaction;
  }

  findByOrder(orderId: string): Promise<Transaction | undefined> {
    return this.repository.findByOrder(orderId);
  }

  listAll(): Promise<Transaction[]> {
    return this.repository.findAll();
  }

  listByType(type: TransactionType): Promise<Transaction[]> {
    return this.repository.findAllByType(type);
  }

  private async nextTransactionNo(type: TransactionType): Promise<string> {
    const prefix = type === "PURCHASE" ? "PUR" : "INV";
    const seqKey = type === "PURCHASE" ? "purchaseSeq" : "saleSeq";
    const seq = await nextSequence(seqKey);
    return `${prefix}-${String(seq).padStart(6, "0")}`;
  }
}
