export type AdjustmentDirection = "IN" | "OUT";

/**
 * One costed stock movement for one product, generated when an order is
 * fulfilled. This is the actual weighted-average-cost ledger. Adjustments
 * are append-only: they're created on fulfillment and never edited or
 * deleted directly (enforced structurally, not just by convention).
 */
export interface InventoryAdjustment {
  id: string;
  productId: string;
  orderId: string;
  orderItemId: string;
  direction: AdjustmentDirection; // purchase -> IN, sale -> OUT
  date: string;
  sequence: number; // monotonic posting order; breaks ties within the same date

  quantity: number;
  unitPrice: number; // price transacted at (purchase cost paid / sale price charged)
  totalAmount: number; // quantity * unitPrice

  unitCost: number; // weighted-average cost basis at this point in the ledger
  totalCost: number; // cost added to stock (IN) or COGS (OUT)

  // Set only on a reversal row that's cancelling out a purchase (OUT
  // direction, reversing an IN). Forces applyMovement to remove this row at
  // the ORIGINAL purchase's own cost instead of today's pool average — an
  // ordinary OUT (a real sale) never sets this, so it still prices at the
  // current blended average as normal.
  fixedUnitCost?: number;

  balanceQuantity: number; // running stock on hand for this product, after this adjustment
  balanceCost: number; // running stock value (at cost) for this product, after this adjustment

  // True once this row has been cancelled out by a reversal (or is itself
  // a reversal, which never gets reversed again). Lets reverseAdjustmentsForOrder
  // find only the currently-active posting for an order — editing the same
  // fulfilled order more than once must reverse just the latest posting,
  // not every reversal/re-post pair left over from earlier edits.
  reversed: boolean;

  createdAt: string;
  updatedAt: string;
}

// Materialized current balance per product — kept in sync by InventoryService
// whenever adjustments are posted, so reads don't need to scan the ledger.
export interface Stock {
  productId: string;
  quantity: number;
  totalCost: number;
  averageCost: number;
  updatedAt: string;
}
