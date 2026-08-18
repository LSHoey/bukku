import { db } from "@/database";
import { NotFoundError, ValidationError } from "@/lib/errors";
import {
  assertValidDate,
  assertPositiveAmount,
  assertPositiveInteger,
} from "@/lib/validation";
import { nextSequence } from "@/lib/sequence";
import type { ProductRepository } from "@/features/product/repository/product.repository";
import type { InventoryService } from "@/features/inventory/services/inventory.service";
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

// Orders are always editable and deletable, even after fulfillment has
// posted InventoryAdjustment rows. Editing a fulfilled order's line items
// reverses the old posting and re-posts at the new quantities/prices (see
// updateOrder below) — Stock never gets to silently disagree with what's
// actually on the order. Deleting a posted order works the same way, just
// without the re-post — see deleteOrder.
export class OrderService {
  constructor(
    private readonly orderRepository: OrderRepository,
    private readonly orderItemRepository: OrderItemRepository,
    private readonly productRepository: ProductRepository,
    private readonly inventoryService: InventoryService,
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
          fulfilledAt: undefined,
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
        }));
        await this.orderItemRepository.bulkCreate(items);

        return { ...order, items };
      },
    );
  }

  /**
   * Amends a DRAFT or CONFIRMED order's date and/or line items. If the
   * order has already been fulfilled and `items` is being replaced, the old
   * posting is reversed and the new one posted in its place — same
   * mechanism as InventoryService.reverseAdjustmentsForOrder /
   * postAdjustments — so Stock always reflects what's actually on the
   * order, never a stale pre-edit snapshot. Runs inside one Dexie
   * transaction, so a re-post that would oversell a product (or a reversal
   * that can't get its cost basis back) rolls back the whole edit.
   */
  async updateOrder(
    orderId: string,
    input: UpdateOrderInput,
  ): Promise<OrderWithItems> {
    return db.transaction(
      "rw",
      [
        db.orders,
        db.orderItems,
        db.products,
        db.inventoryAdjustments,
        db.stock,
        db.meta,
      ],
      async (): Promise<OrderWithItems> => {
        const order = await this.orderRepository.findById(orderId);
        if (!order) throw new NotFoundError("Order", orderId);

        const orderDate = input.orderDate ?? order.orderDate;
        assertValidDate(orderDate);

        let items = await this.orderItemRepository.findByOrder(orderId);
        let totalAmount = order.totalAmount;

        if (input.items) {
          await this.validateItems(order.type, input.items);

          if (order.fulfilledAt) {
            await this.inventoryService.reverseAdjustmentsForOrder(orderId);
          }

          await this.orderItemRepository.deleteByOrder(orderId);
          items = input.items.map((line) => ({
            id: crypto.randomUUID(),
            orderId,
            productId: line.productId,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
          }));
          await this.orderItemRepository.bulkCreate(items);
          totalAmount = input.items.reduce(
            (sum, l) => sum + l.quantity * l.unitPrice,
            0,
          );

          if (order.fulfilledAt) {
            await this.inventoryService.postAdjustments(
              { id: order.id, type: order.type, date: order.fulfilledAt },
              items.map((item) => ({
                orderItemId: item.id,
                productId: item.productId,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
              })),
            );
          }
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
   * order had already been fulfilled, its InventoryAdjustment/Stock
   * effects are reversed first (see InventoryService.reverseAdjustmentsForOrder)
   * — cancelled out by a reversal entry dated on the original posting's own
   * date, rather than left orphaned. Reversing a purchase can throw
   * InsufficientStockError if the stock it added has since been sold on;
   * that rolls back the whole delete, same as any other atomic write here.
   */
  async deleteOrder(orderId: string): Promise<void> {
    await db.transaction(
      "rw",
      [
        db.orders,
        db.orderItems,
        db.inventoryAdjustments,
        db.stock,
        db.meta,
        db.products,
      ],
      async () => {
        const order = await this.orderRepository.findById(orderId);
        if (!order) throw new NotFoundError("Order", orderId);
        if (order.fulfilledAt) {
          await this.inventoryService.reverseAdjustmentsForOrder(order.id);
        }
        await this.orderItemRepository.deleteByOrder(orderId);
        await this.orderRepository.delete(orderId);
      },
    );
  }

  async confirmOrder(orderId: string): Promise<Order> {
    const order = await this.orderRepository.findById(orderId);
    if (!order) throw new NotFoundError("Order", orderId);
    if (order.status == "CONFIRMED") {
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

  /**
   * The pivot of the whole flow: posts an InventoryAdjustment per line
   * (costed stock movement), which recalculates weighted-average cost and
   * materializes Stock for every product touched — all inside one atomic
   * Dexie write, so a fulfillment that would oversell a product never
   * partially commits.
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
        // Status alone doesn't block a second call — an order stays
        // CONFIRMED after fulfilling — so this is the only thing stopping
        // fulfillOrder from posting duplicate InventoryAdjustment rows if
        // it's ever invoked twice for the same order.
        if (order.fulfilledAt) {
          throw new ValidationError(
            `This order was already fulfilled on ${order.fulfilledAt}.`,
          );
        }

        const items = await this.orderItemRepository.findByOrder(orderId);

        await this.inventoryService.postAdjustments(
          { id: order.id, type: order.type, date: input.date },
          items.map((item) => ({
            orderItemId: item.id,
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
        );

        const now = new Date().toLocaleDateString("en-CA");

        const updatedOrder: Order = {
          ...order,
          fulfilledAt: input.date,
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
