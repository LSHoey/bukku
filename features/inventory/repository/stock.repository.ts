import { db } from "@/database";
import type { Stock } from "../types/Inventory";

export class StockRepository {
  async upsert(stock: Stock): Promise<void> {
    await db.stock.put(stock);
  }

  async findByProduct(productId: string): Promise<Stock | undefined> {
    return db.stock.get(productId);
  }

  async findAll(): Promise<Stock[]> {
    return db.stock.toArray();
  }
}
