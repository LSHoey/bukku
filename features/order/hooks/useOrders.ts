"use client";

import { useLiveQuery } from "dexie-react-hooks";

import { orderItemRepository, orderRepository } from "../services";
import type { Order, OrderItem } from "../types/Order";

export function useOrders(): Order[] | undefined {
  return useLiveQuery(() => orderRepository.findAll(), []);
}

// null = still loading (the default before the first query resolves);
// undefined = resolved, but no order with that id exists.
export function useOrder(orderId: string | undefined): Order | undefined | null {
  return useLiveQuery(
    () => (orderId ? orderRepository.findById(orderId) : Promise.resolve(undefined)),
    [orderId],
    null,
  );
}

export function useOrderItems(orderId: string | undefined): OrderItem[] | undefined {
  return useLiveQuery(
    () => (orderId ? orderItemRepository.findByOrder(orderId) : Promise.resolve([])),
    [orderId],
  );
}
