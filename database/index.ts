import Dexie, { type EntityTable } from "dexie";

import type {
  InventoryAdjustment,
  Stock,
} from "@/features/inventory/types/Inventory";
import type { Order, OrderItem } from "@/features/order/types/Order";
import type { Product } from "@/features/product/types/Product";

export interface MetaRow {
  key: string;
  value: number;
}

class AppDatabase extends Dexie {
  products!: EntityTable<Product, "id">;
  orders!: EntityTable<Order, "id">;
  orderItems!: EntityTable<OrderItem, "id">;
  inventoryAdjustments!: EntityTable<InventoryAdjustment, "id">;
  stock!: EntityTable<Stock, "productId">;
  meta!: EntityTable<MetaRow, "key">;

  constructor() {
    super("bukku-erp");

    this.version(1).stores({
      products: "id, sku, isActive",
      orders: "id, orderNo, type, status, orderDate, transactionId",
      orderItems: "id, orderId, productId",
      transactions: "id, transactionNo, type, orderId, date",
      inventoryAdjustments: "id, productId, transactionId, orderItemId, date",
      stock: "productId",
      meta: "key",
    });

    // Drops the Transaction table entirely — order fulfillment now posts
    // InventoryAdjustment rows directly, keyed by orderId instead of a
    // separate transactionId.
    this.version(2).stores({
      products: "id, sku, isActive",
      orders: "id, orderNo, type, status, orderDate, fulfilledAt",
      orderItems: "id, orderId, productId",
      transactions: null,
      inventoryAdjustments: "id, productId, orderId, orderItemId, date",
      stock: "productId",
      meta: "key",
    });

    // Runs once, only when the database is first created — seeds a starter
    // product so an order can be placed immediately without a trip to the
    // Products page first.
    this.on("populate", () => {
      const now = new Date().toLocaleDateString("en-CA");
      this.products.add({
        id: crypto.randomUUID(),
        sku: "SKU-0001",
        name: "Sample Product",
        unit: "pcs",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
    });
  }
}

export const db = new AppDatabase();
