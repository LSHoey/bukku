import { db } from "@/database";
import type { Order, OrderType } from "../types/Order";

export class OrderRepository {
  async create(order: Order): Promise<void> {
    await db.orders.add(order);
  }

  async update(order: Order): Promise<void> {
    await db.orders.put(order);
  }

  async delete(id: string): Promise<void> {
    await db.orders.delete(id);
  }

  async findById(id: string): Promise<Order | undefined> {
    return db.orders.get(id);
  }

  // Cancelled orders don't count as occupying their date — cancelling one
  // frees the date up for a new order.
  async findActiveByDate(orderDate: string): Promise<Order | undefined> {
    const rows = await db.orders.where("orderDate").equals(orderDate).toArray();
    return rows.find((o) => o.status !== "CANCELLED");
  }

  async findAll(): Promise<Order[]> {
    const rows = await db.orders.toArray();
    return rows.sort(
      (a, b) => b.orderDate.localeCompare(a.orderDate) || b.createdAt.localeCompare(a.createdAt),
    );
  }

  async findAllByType(type: OrderType): Promise<Order[]> {
    const rows = await this.findAll();
    return rows.filter((o) => o.type === type);
  }
}
