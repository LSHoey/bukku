import { db } from "@/database";
import type { Product } from "../types/Product";

// Products are never deleted — historical orders/transactions reference them
// by id, so removing one would corrupt the audit trail. Retiring a product
// is a status change (isActive: false), not a deletion.
export class ProductRepository {
  async create(product: Product): Promise<void> {
    await db.products.add(product);
  }

  async update(product: Product): Promise<void> {
    await db.products.put(product);
  }

  async findById(id: string): Promise<Product | undefined> {
    return db.products.get(id);
  }

  async findBySku(sku: string): Promise<Product | undefined> {
    return db.products.where("sku").equals(sku).first();
  }

  async findAll(): Promise<Product[]> {
    const rows = await db.products.toArray();
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  }

  async findAllActive(): Promise<Product[]> {
    const rows = await this.findAll();
    return rows.filter((p) => p.isActive);
  }
}
