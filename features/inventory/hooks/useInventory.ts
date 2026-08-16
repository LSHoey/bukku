"use client";

import { useLiveQuery } from "dexie-react-hooks";

import { inventoryAdjustmentRepository, stockRepository } from "../services";
import type { InventoryAdjustment, Stock } from "../types/Inventory";

export function useStockOverview(): Stock[] | undefined {
  return useLiveQuery(() => stockRepository.findAll(), []);
}

export function useProductStock(productId: string | undefined): Stock | undefined {
  return useLiveQuery(
    () => (productId ? stockRepository.findByProduct(productId) : Promise.resolve(undefined)),
    [productId],
  );
}

export function useAllAdjustments(): InventoryAdjustment[] | undefined {
  return useLiveQuery(() => inventoryAdjustmentRepository.findAllAcrossProducts(), []);
}
