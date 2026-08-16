export type TransactionType = "PURCHASE" | "SALE";

/**
 * The financial record: created once, when an order is fulfilled. It is the
 * header for one or more InventoryAdjustment lines (one per product on the
 * order) and is never edited or deleted directly — corrections happen by
 * amending the order before fulfillment, or (future) a return/reversal
 * transaction.
 */
export interface Transaction {
  id: string;
  transactionNo: string;
  type: TransactionType;
  orderId: string;
  date: string;
  totalAmount: number;
  createdAt: string;
}
