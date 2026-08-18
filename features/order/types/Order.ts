export type OrderType = "PURCHASE" | "SALE";
// There is deliberately no "FULFILLED" status: whether an order has been
// posted is tracked by `fulfilledAt` being set, not by a workflow stage.
// An order is always editable/deletable — there's no terminal status that
// locks it.
export type OrderStatus = "DRAFT" | "CONFIRMED";

export interface Order {
  id: string;
  orderNo: string;
  type: OrderType;
  status: OrderStatus;
  orderDate: string;
  totalAmount: number;
  fulfilledAt?: string; // set to the posting date once the order has been fulfilled
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  quantity: number;
  unitPrice: number;
}

export interface CreateOrderItemInput {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export interface CreateOrderInput {
  type: OrderType;
  orderDate: string;
  counterpartyName?: string;
  items: CreateOrderItemInput[];
}

export interface UpdateOrderInput {
  orderDate?: string;
  counterpartyName?: string;
  items?: CreateOrderItemInput[];
}

export interface FulfillOrderItemInput {
  orderItemId: string;
  quantity?: number;
}

export interface FulfillOrderInput {
  date: string;
  items?: FulfillOrderItemInput[];
}
