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
  "productId" | "direction" | "date" | "quantity" | "unitPrice"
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

  const unitCost =
    balance.quantity > 0 ? balance.totalCost / balance.quantity : 0;
  const totalCost = movement.quantity * unitCost;

  return {
    balance: {
      quantity: balance.quantity - movement.quantity,
      totalCost: balance.totalCost - totalCost,
    },
    unitCost,
    totalCost,
  };
}
