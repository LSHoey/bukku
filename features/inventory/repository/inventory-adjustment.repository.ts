import { db } from "@/database";
import type { InventoryAdjustment } from "../types/Inventory";

function sortAdjustments(rows: InventoryAdjustment[]): InventoryAdjustment[] {
  return rows.sort((a, b) =>
    a.date === b.date ? a.sequence - b.sequence : a.date.localeCompare(b.date),
  );
}

export class InventoryAdjustmentRepository {
  async create(adjustment: InventoryAdjustment): Promise<void> {
    await db.inventoryAdjustments.add(adjustment);
  }

  async findAll(productId: string): Promise<InventoryAdjustment[]> {
    const rows = await db.inventoryAdjustments.where("productId").equals(productId).toArray();
    return sortAdjustments(rows);
  }

  async findAllAcrossProducts(): Promise<InventoryAdjustment[]> {
    const rows = await db.inventoryAdjustments.toArray();
    return sortAdjustments(rows);
  }

  async findByOrder(orderId: string): Promise<InventoryAdjustment[]> {
    return db.inventoryAdjustments.where("orderId").equals(orderId).toArray();
  }

  // Only the rows still standing for this order — excludes anything already
  // cancelled by a previous reversal, and excludes reversal rows themselves
  // (they never get reversed again). This is what a second edit/delete on
  // an already-edited order needs to reverse, not the full history.
  async findActiveByOrder(orderId: string): Promise<InventoryAdjustment[]> {
    const rows = await this.findByOrder(orderId);
    return rows.filter((r) => !r.reversed);
  }

  async findLastBefore(
    productId: string,
    date: string,
  ): Promise<InventoryAdjustment | undefined> {
    const rows = await this.findAll(productId);
    let result: InventoryAdjustment | undefined;
    for (const r of rows) {
      if (r.date < date) result = r;
      else break;
    }
    return result;
  }

  async findFromDate(productId: string, date: string): Promise<InventoryAdjustment[]> {
    const rows = await this.findAll(productId);
    return rows.filter((r) => r.date >= date);
  }

  async findLast(productId: string): Promise<InventoryAdjustment | undefined> {
    const rows = await this.findAll(productId);
    return rows[rows.length - 1];
  }

  async bulkPut(rows: InventoryAdjustment[]): Promise<void> {
    if (rows.length === 0) return;
    await db.inventoryAdjustments.bulkPut(rows);
  }
}
