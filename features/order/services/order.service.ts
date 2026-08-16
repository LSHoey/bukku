import { db } from "@/database";
import { NotFoundError, ValidationError } from "@/lib/errors";
import {
  assertValidDate,
  assertPositiveAmount,
  assertPositiveInteger,
} from "@/lib/validation";
import { nextSequence } from "@/lib/sequence";
import type { ProductRepository } from "@/features/product/repository/product.repository";
import type { TransactionService } from "@/features/transaction/services/transaction.service";
import type { OrderRepository } from "../repository/order.repository";
import type { OrderItemRepository } from "../repository/order-item.repository";
import type {
  CreateOrderInput,
  CreateOrderItemInput,
  FulfillOrderInput,
  Order,
  OrderItem,
  OrderType,
  UpdateOrderInput,
} from "../types/Order";

export interface OrderWithItems extends Order {
  items: OrderItem[];
}

// Orders can be freely amended or deleted right up until they're cancelled
// — DRAFT and CONFIRMED are both editable, even after fulfillment has
// posted a Transaction. The Transaction/InventoryAdjustment/Stock records
// already posted are never touched by an edit: they're append-only and
// stay exactly as posted, so editing a fulfilled order's items will leave
// it disagreeing with what was actually posted to the ledger. That's a
// deliberate trade-off, not an oversight — see fulfillOrder below for the
// one guard that does apply (an order can only ever be posted once).
const EDITABLE_STATUSES: Order["status"][] = ["DRAFT", "CONFIRMED"];

export class OrderService {
  constructor(
    private readonly orderRepository: OrderRepository,
    private readonly orderItemRepository: OrderItemRepository,
    private readonly productRepository: ProductRepository,
    private readonly transactionService: TransactionService,
  ) {}

  async createOrder(input: CreateOrderInput): Promise<OrderWithItems> {
    assertValidDate(input.orderDate);
    await this.validateItems(input.type, input.items);

    const totalAmount = input.items.reduce(
      (sum, l) => sum + l.quantity * l.unitPrice,
      0,
    );

    return db.transaction(
      "rw",
      db.orders,
      db.orderItems,
      db.meta,
      async (): Promise<OrderWithItems> => {
        // Checked inside the same Dexie transaction as the write, so two
        // orders can't race each other onto the same date.
        const clash = await this.orderRepository.findActiveByDate(
          input.orderDate,
        );
        if (clash) {
          throw new ValidationError(
            `An order (${clash.orderNo}) already exists on ${input.orderDate}. Only one order is allowed per date.`,
          );
        }

        const orderNo = await this.nextOrderNo(input.type);
        const now = new Date().toLocaleDateString("en-CA");

        const order: Order = {
          id: crypto.randomUUID(),
          orderNo,
          type: input.type,
          status: "DRAFT",
          orderDate: input.orderDate,
          totalAmount,
          transactionId: undefined,
          createdAt: now,
          updatedAt: now,
        };
        await this.orderRepository.create(order);

        const items: OrderItem[] = input.items.map((line) => ({
          id: crypto.randomUUID(),
          orderId: order.id,
          productId: line.productId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          fulfilledQuantity: 0,
        }));
        await this.orderItemRepository.bulkCreate(items);

        return { ...order, items };
      },
    );
  }

  /**
   * Amends a DRAFT or CONFIRMED order in place. Passing `items` replaces
   * the full line-item set and resets fulfilledQuantity to 0 on every line
   * — for an order that hasn't been posted yet that's simply accurate; for
   * one that already has (transactionId is set), it's a known accuracy
   * trade-off: the already-posted Transaction/InventoryAdjustment rows
   * aren't touched or re-derived, so the order's item list can end up not
   * matching what was actually posted. Runs in the same Dexie transaction
   * as the write so a bad edit never leaves the order and its items out of
   * sync with *each other*, at least.
   */
  async updateOrder(
    orderId: string,
    input: UpdateOrderInput,
  ): Promise<OrderWithItems> {
    return db.transaction(
      "rw",
      [db.orders, db.orderItems, db.products],
      async (): Promise<OrderWithItems> => {
        const order = await this.orderRepository.findById(orderId);
        if (!order) throw new NotFoundError("Order", orderId);
        if (!EDITABLE_STATUSES.includes(order.status)) {
          throw new ValidationError(
            `Only draft or confirmed orders can be edited (this order is ${order.status.toLowerCase()}).`,
          );
        }

        const orderDate = input.orderDate ?? order.orderDate;
        assertValidDate(orderDate);

        let items = await this.orderItemRepository.findByOrder(orderId);
        let totalAmount = order.totalAmount;

        if (input.items) {
          await this.validateItems(order.type, input.items);
          await this.orderItemRepository.deleteByOrder(orderId);
          items = input.items.map((line) => ({
            id: crypto.randomUUID(),
            orderId,
            productId: line.productId,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            fulfilledQuantity: 0,
          }));
          await this.orderItemRepository.bulkCreate(items);
          totalAmount = input.items.reduce(
            (sum, l) => sum + l.quantity * l.unitPrice,
            0,
          );
        }

        const updatedOrder: Order = {
          ...order,
          orderDate,
          totalAmount,
          updatedAt: new Date().toISOString(),
        };
        await this.orderRepository.update(updatedOrder);

        return { ...updatedOrder, items };
      },
    );
  }

  /**
   * Hard-deletes a DRAFT or CONFIRMED order and its line items. If the
   * order had already posted a Transaction, that Transaction and its
   * InventoryAdjustment/Stock effects are append-only and are left exactly
   * as they were — deleting the order does not reverse them, it just
   * removes the order document itself (which will then reference a
   * transactionId whose order no longer exists).
   */
  async deleteOrder(orderId: string): Promise<void> {
    await db.transaction("rw", db.orders, db.orderItems, async () => {
      const order = await this.orderRepository.findById(orderId);
      if (!order) throw new NotFoundError("Order", orderId);
      if (!EDITABLE_STATUSES.includes(order.status)) {
        throw new ValidationError(
          `Only draft or confirmed orders can be deleted (this order is ${order.status.toLowerCase()}).`,
        );
      }
      await this.orderItemRepository.deleteByOrder(orderId);
      await this.orderRepository.delete(orderId);
    });
  }

  async confirmOrder(orderId: string): Promise<Order> {
    const order = await this.orderRepository.findById(orderId);
    if (!order) throw new NotFoundError("Order", orderId);
    if (order.status !== "DRAFT") {
      throw new ValidationError(
        `Only draft orders can be confirmed (this order is ${order.status.toLowerCase()}).`,
      );
    }
    const updated: Order = {
      ...order,
      status: "CONFIRMED",
      updatedAt: new Date().toISOString(),
    };
    await this.orderRepository.update(updated);
    return updated;
  }

  async cancelOrder(orderId: string): Promise<Order> {
    const order = await this.orderRepository.findById(orderId);
    if (!order) throw new NotFoundError("Order", orderId);
    if (!EDITABLE_STATUSES.includes(order.status)) {
      throw new ValidationError(
        `Only draft or confirmed orders can be cancelled (this order is ${order.status.toLowerCase()}).`,
      );
    }
    const updated: Order = {
      ...order,
      status: "CANCELLED",
      updatedAt: new Date().toISOString(),
    };
    await this.orderRepository.update(updated);
    return updated;
  }

  /**
   * The pivot of the whole flow: posts a Transaction (financial record),
   * which posts an InventoryAdjustment per line (costed stock movement),
   * which recalculates weighted-average cost and materializes Stock for
   * every product touched — all inside one atomic Dexie write, so a
   * fulfillment that would oversell a product never partially commits.
   */
  async fulfillOrder(
    orderId: string,
    input: FulfillOrderInput,
  ): Promise<Order> {
    assertValidDate(input.date);

    return db.transaction(
      "rw",
      [
        db.orders,
        db.orderItems,
        db.transactions,
        db.inventoryAdjustments,
        db.stock,
        db.meta,
        db.products,
      ],
      async (): Promise<Order> => {
        const order = await this.orderRepository.findById(orderId);
        if (!order) throw new NotFoundError("Order", orderId);
        if (order.status !== "CONFIRMED") {
          throw new ValidationError(
            `Only confirmed orders can be fulfilled (this order is ${order.status.toLowerCase()}).`,
          );
        }
        // Status alone can't guard against re-posting anymore — a
        // fulfilled order stays CONFIRMED (see class docs) and is still
        // editable, so it can be revisited. Posting itself is still
        // one-time: it's what creates the (append-only) Transaction.
        if (order.transactionId) {
          throw new ValidationError(
            `This order was already posted to transaction ${order.transactionId}.`,
          );
        }

        const items = await this.orderItemRepository.findByOrder(orderId);

        const plan = items.map((item) => {
          const remaining = item.quantity - item.fulfilledQuantity;
          const requested = input.items?.find((i) => i.orderItemId === item.id);
          const quantity = requested?.quantity ?? remaining;
          if (quantity !== remaining) {
            throw new ValidationError(
              "Partial fulfillment is not supported yet; fulfil the full remaining quantity for every line.",
            );
          }
          return { item, quantity };
        });

        const transaction = await this.transactionService.postFromOrder(
          order.id,
          order.type,
          input.date,
          plan.map(({ item, quantity }) => ({
            orderItemId: item.id,
            productId: item.productId,
            quantity,
            unitPrice: item.unitPrice,
          })),
        );

        const now = new Date().toLocaleDateString("en-CA");
        const updatedItems = plan.map(({ item, quantity }) => ({
          ...item,
          fulfilledQuantity: item.fulfilledQuantity + quantity,
        }));
        await this.orderItemRepository.bulkPut(updatedItems);

        const updatedOrder: Order = {
          ...order,
          transactionId: transaction.id,
          updatedAt: now,
        };
        await this.orderRepository.update(updatedOrder);

        return updatedOrder;
      },
    );
  }

  async getWithItems(orderId: string): Promise<OrderWithItems | undefined> {
    const order = await this.orderRepository.findById(orderId);
    if (!order) return undefined;
    const items = await this.orderItemRepository.findByOrder(orderId);
    return { ...order, items };
  }

  listOrders(): Promise<Order[]> {
    return this.orderRepository.findAll();
  }

  listOrdersByType(type: OrderType): Promise<Order[]> {
    return this.orderRepository.findAllByType(type);
  }

  private async validateItems(
    type: OrderType,
    items: CreateOrderItemInput[],
  ): Promise<void> {
    if (!items || items.length === 0) {
      throw new ValidationError("An order must have at least one line item.");
    }

    const seenProducts = new Set<string>();
    for (const line of items) {
      assertPositiveInteger(line.quantity, "Quantity");
      assertPositiveAmount(
        line.unitPrice,
        type === "PURCHASE" ? "Unit cost" : "Unit price",
      );
      if (seenProducts.has(line.productId)) {
        throw new ValidationError(
          "Each product can only appear once per order.",
        );
      }
      seenProducts.add(line.productId);
      console.log(line.productId);
      const product = await this.productRepository.findById(line.productId);
      if (!product) throw new NotFoundError("Product", line.productId);
      if (!product.isActive) {
        throw new ValidationError(
          `"${product.name}" is inactive and cannot be ordered.`,
        );
      }
    }
  }

  private async nextOrderNo(type: OrderType): Promise<string> {
    const prefix = type === "PURCHASE" ? "PO" : "SO";
    const seqKey = type === "PURCHASE" ? "purchaseOrderSeq" : "salesOrderSeq";
    const seq = await nextSequence(seqKey);
    return `${prefix}-${String(seq).padStart(6, "0")}`;
  }
}
