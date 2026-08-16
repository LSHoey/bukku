import { db } from "@/database";
import type { OrderItem } from "../types/Order";

export class OrderItemRepository {
  async bulkCreate(items: OrderItem[]): Promise<void> {
    if (items.length === 0) return;
    await db.orderItems.bulkAdd(items);
  }

  async bulkPut(items: OrderItem[]): Promise<void> {
    if (items.length === 0) return;
    await db.orderItems.bulkPut(items);
  }

  async findByOrder(orderId: string): Promise<OrderItem[]> {
    return db.orderItems.where("orderId").equals(orderId).toArray();
  }

  async deleteByOrder(orderId: string): Promise<void> {
    await db.orderItems.where("orderId").equals(orderId).delete();
  }
}
