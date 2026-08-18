import { InsufficientStockError } from "@/lib/errors";
import type { InventoryAdjustment } from "../types/Inventory";

export interface Balance {
  quantity: number;
  totalCost: number;
}

export interface MovementResult {
  balance: Balance;
  unitCost: number;
  totalCost: number;
}

type Movement = Pick<
  InventoryAdjustment,
  "productId" | "direction" | "date" | "quantity" | "unitPrice" | "fixedUnitCost"
>;

export function applyMovement(
  balance: Balance,
  movement: Movement,
): MovementResult {
  if (movement.direction === "IN") {
    const totalCost = movement.quantity * movement.unitPrice;
    return {
      balance: {
        quantity: balance.quantity + movement.quantity,
        totalCost: balance.totalCost + totalCost,
      },
      unitCost: movement.unitPrice,
      totalCost,
    };
  }

  /// stock insufficient
  if (movement.quantity > balance.quantity) {
    throw new InsufficientStockError(
      movement.productId,
      movement.date,
      movement.quantity,
      balance.quantity,
    );
  }

  const rawUnitCost =
    movement.fixedUnitCost ??
    (balance.quantity > 0 ? balance.totalCost / balance.quantity : 0);
  const rawTotalCost = movement.quantity * rawUnitCost;
  // A fixed-cost reversal can ask for more than the pool actually holds —
  // e.g. reversing an old cheap purchase after later, costlier stock has
  // already been partly sold off at the blended average. Never let a
  // removal push totalCost negative; cap it at what's actually left and
  // recompute unitCost to stay consistent with that cap.
  const totalCost = Math.min(rawTotalCost, balance.totalCost);
  const unitCost = movement.quantity > 0 ? totalCost / movement.quantity : 0;

  return {
    balance: {
      quantity: balance.quantity - movement.quantity,
      totalCost: balance.totalCost - totalCost,
    },
    unitCost,
    totalCost,
  };
}
