"use client";

import { useMemo, useState } from "react";

import OrderForm from "@/features/order/components/OrderForm";
import OrdersTable from "@/features/order/components/OrdersTable";
import { useOrders } from "@/features/order/hooks/useOrders";
import { orderService } from "@/features/order/services";
import type { CreateOrderInput, OrderType } from "@/features/order/types/Order";
import { useProducts } from "@/features/product/hooks/useProducts";

export default function OrdersPage() {
  const [type, setType] = useState<OrderType>("PURCHASE");
  const orders = useOrders();
  const products = useProducts();

  const isPurchase = type === "PURCHASE";
  const filtered = useMemo(
    () => orders?.filter((o) => o.type === type) ?? [],
    [orders, type],
  );

  const handleCreate = async (input: CreateOrderInput) => {
    await orderService.createOrder(input);
  };

  return (
    <div className="w-full min-h-screen">
      <div className="max-w-5xl mx-auto px-5 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold">Orders</h1>
        </div>

        <div className="flex gap-1 mb-0">
          {(["PURCHASE", "SALE"] as const).map((t) => {
            const isActive = type === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`px-5 py-3 text-sm font-semibold rounded-t-md border-t border-x transition-colors ${
                  isActive
                    ? "bg-white border-neutral-200 text-neutral-900"
                    : "bg-transparent text-neutral-500 border-transparent"
                }`}
              >
                {t === "PURCHASE" ? "Purchase Orders" : "Sales Orders"}{" "}
                <span className="text-[10px] opacity-60">
                  ({orders?.filter((o) => o.type === t).length ?? 0})
                </span>
              </button>
            );
          })}
        </div>

        {products === undefined ? (
          <div className="text-sm opacity-60 py-4 text-center mb-8">
            Loading products…
          </div>
        ) : products.length === 0 ? (
          <div className="bg-white border border-neutral-200 rounded-b-md rounded-tr-md p-6 mb-8 text-sm opacity-70">
            No active products yet. Add one on the{" "}
            <a href="/products" className="underline">
              Products
            </a>{" "}
            page before creating an order.
          </div>
        ) : (
          <OrderForm type={type} products={products} onCreate={handleCreate} />
        )}

        {orders === undefined ? (
          <div className="text-sm opacity-60 py-8 text-center">Loading…</div>
        ) : (
          <OrdersTable
            title={isPurchase ? "Purchase orders" : "Sales orders"}
            orders={filtered}
            emptyText={
              isPurchase ? "No purchase orders yet." : "No sales orders yet."
            }
          />
        )}
      </div>
    </div>
  );
}
