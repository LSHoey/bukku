import { productRepository } from "@/features/product/services";
import { transactionService } from "@/features/transaction/services";
import { OrderItemRepository } from "../repository/order-item.repository";
import { OrderRepository } from "../repository/order.repository";
import { OrderService } from "./order.service";

export const orderRepository = new OrderRepository();
export const orderItemRepository = new OrderItemRepository();
export const orderService = new OrderService(
  orderRepository,
  orderItemRepository,
  productRepository,
  transactionService,
);

export { OrderRepository } from "../repository/order.repository";
export { OrderItemRepository } from "../repository/order-item.repository";
export { OrderService } from "./order.service";
export type { OrderWithItems } from "./order.service";
