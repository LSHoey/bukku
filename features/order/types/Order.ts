export type OrderType = "PURCHASE" | "SALE";
// There is deliberately no "FULFILLED" status: whether an order has been
// posted is tracked by `transactionId` being set, not by a workflow stage.
// An order stays modifiable through DRAFT and CONFIRMED — the only status
// that locks it is CANCELLED.
export type OrderStatus = "DRAFT" | "CONFIRMED" | "CANCELLED";

export interface Order {
  id: string;
  orderNo: string;
  type: OrderType;
  status: OrderStatus;
  orderDate: string;
  totalAmount: number;
  transactionId?: string; // set once the order has been posted to a transaction
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  fulfilledQuantity: number;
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
