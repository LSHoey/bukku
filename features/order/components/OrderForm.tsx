"use client";

import { useState } from "react";

import { fmtMoney } from "@/lib/format";
import type { Product } from "@/features/product/types/Product";
import type { CreateOrderInput, OrderType } from "../types/Order";
import OrderLineItemsFields, { type DraftLine } from "./OrderLineItemsFields";

export default function OrderForm({
  type,
  products,
  onCreate,
}: {
  type: OrderType;
  products: Product[];
  onCreate: (input: CreateOrderInput) => Promise<void>;
}) {
  const [orderDate, setOrderDate] = useState(
    new Date().toLocaleDateString("en-CA"),
  );
  const [counterpartyName, setCounterpartyName] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isPurchase = type === "PURCHASE";

  const total = lines.reduce(
    (sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0),
    0,
  );

  const reset = () => {
    setOrderDate(new Date().toLocaleDateString("en-CA"));
    setCounterpartyName("");
    setLines([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await onCreate({
        type,
        orderDate,
        counterpartyName,
        items: lines.map((l) => ({
          productId: l.productId,
          quantity: Number(l.quantity),
          unitPrice: Number(l.unitPrice),
        })),
      });
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-neutral-200 rounded-md p-6 mb-8">
      <div className="text-[10px] uppercase tracking-widest opacity-60 mb-4">
        New {isPurchase ? "purchase" : "sales"} order — draft; confirm and
        fulfil later
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="text-[11px] uppercase tracking-wide opacity-70 block mb-1">
              Order date
            </label>
            <input
              type="date"
              required
              className="w-75 border border-neutral-300 rounded-sm px-3 py-2 text-sm"
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
            />
          </div>
        </div>

        <OrderLineItemsFields
          lines={lines}
          products={products}
          priceLabel={isPurchase ? "Cost / unit" : "Price / unit"}
          onChange={setLines}
        />

        <div className="flex items-center justify-between pt-2">
          <div className="text-xs opacity-70">
            Total: <span className="font-semibold">{fmtMoney(total)}</span>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="font-semibold text-sm px-4 py-2.5 rounded-sm text-white bg-neutral-900 disabled:opacity-50"
          >
            {submitting ? "Saving…" : "Create order"}
          </button>
        </div>
      </form>
      {error && (
        <div className="mt-4 text-sm px-3 py-2 rounded-sm bg-rose-50 text-rose-700 border border-rose-200">
          {error}
        </div>
      )}
    </div>
  );
}
