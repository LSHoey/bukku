import { productRepository } from "@/features/product/services";
import { InventoryAdjustmentRepository } from "../repository/inventory-adjustment.repository";
import { StockRepository } from "../repository/stock.repository";
import { InventoryService } from "./inventory.service";

export const inventoryAdjustmentRepository = new InventoryAdjustmentRepository();
export const stockRepository = new StockRepository();
export const inventoryService = new InventoryService(
  inventoryAdjustmentRepository,
  stockRepository,
  productRepository,
);

export { InventoryAdjustmentRepository } from "../repository/inventory-adjustment.repository";
export { StockRepository } from "../repository/stock.repository";
export { InventoryService } from "./inventory.service";
export type { FulfillmentLine } from "./inventory.service";
