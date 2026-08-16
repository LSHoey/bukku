"use client";

import { useLiveQuery } from "dexie-react-hooks";

import { productRepository } from "../services";
import type { Product } from "../types/Product";

export function useProducts(): Product[] | undefined {
  return useLiveQuery(() => productRepository.findAll(), []);
}
