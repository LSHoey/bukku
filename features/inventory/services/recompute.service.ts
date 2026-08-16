import { round2 } from "@/lib/money";
import type { InventoryAdjustmentRepository } from "../repository/inventory-adjustment.repository";
import type { InventoryAdjustment } from "../types/Inventory";
import { applyMovement, type Balance } from "./costing.engine";

/**
 * Recomputes weighted-average cost and running balance for one product's
 * adjustments from `fromDate` onward, starting from the balance snapshot of
 * the last adjustment strictly before it. Adjustments are append-only (see
 * InventoryAdjustment), so in practice this only ever needs to run from the
 * date of a newly posted adjustment forward — no history rewriting.
 *
 * Returns the updated rows; it does not persist them — the caller runs this
 * inside the same Dexie transaction as the write that triggered it, so an
 * InsufficientStockError here rolls back the whole fulfillment atomically.
 */
export async function recomputeFrom(
  repository: InventoryAdjustmentRepository,
  productId: string,
  fromDate: string,
): Promise<InventoryAdjustment[]> {
  const prior = await repository.findLastBefore(productId, fromDate);
  let balance: Balance = prior
    ? { quantity: prior.balanceQuantity, totalCost: prior.balanceCost }
    : { quantity: 0, totalCost: 0 };

  const affected = await repository.findFromDate(productId, fromDate); /// get transactiosn that happens after the adjustment
  const now = new Date().toLocaleDateString("en-CA");

  return affected.map((adj) => {
    const result = applyMovement(balance, adj);
    balance = {
      quantity: result.balance.quantity,
      totalCost: round2(result.balance.totalCost),
    };

    return {
      ...adj,
      unitCost: round2(result.unitCost),
      totalCost: round2(result.totalCost),
      balanceQuantity: balance.quantity,
      balanceCost: balance.totalCost,
      updatedAt: now,
    };
  });
}
