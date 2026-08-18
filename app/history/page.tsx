"use client";

import { useCallback, useMemo, useState } from "react";

import { fmtDate, fmtMoney, fmtQty } from "@/lib/format";
import { useAllAdjustments } from "@/features/inventory/hooks/useInventory";
import { useOrders } from "@/features/order/hooks/useOrders";
import { useProducts } from "@/features/product/hooks/useProducts";

const COLUMNS = [
  "Date",
  "Product",
  "Direction",
  "Order No.",
  "Quantity",
  "Unit Price (RM)",
  "Total Amount (RM)",
  "Unit Cost (RM)",
  "Total Cost (RM)",
  "Balance Qty",
  "Balance Value (RM)",
];

export default function HistoryPage() {
  const {
    data: adjustments,
    isLoading: adjustmentsLoading,
    isError: adjustmentsErrored,
    error: adjustmentsError,
  } = useAllAdjustments();
  const products = useProducts();
  const orders = useOrders();
  const [query, setQuery] = useState("");

  const productName = useCallback(
    (productId: string) =>
      products?.find((p) => p.id === productId)?.name ?? productId,
    [products],
  );
  const orderNo = useCallback(
    (orderId: string) =>
      orders?.find((o) => o.id === orderId)?.orderNo ?? orderId.slice(0, 8),
    [orders],
  );

  const filteredAdjustments = useMemo(() => {
    if (!adjustments) return [];
    const q = query.trim().toLowerCase();
    if (!q) return adjustments;
    return adjustments.filter((a) => {
      const haystack = [
        productName(a.productId),
        orderNo(a.orderId),
        a.direction,
        a.date,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [adjustments, query, productName, orderNo]);

  return (
    <div className="w-full min-h-screen">
      <div className="max-w-6xl mx-auto px-5 py-10">
        <div className="flex items-end justify-between gap-6 mb-8">
          <div>
            <div className="text-xs tracking-widest uppercase text-amber-700 mb-1">
              Full Audit Trail
            </div>
            <h1 className="text-3xl font-semibold">Inventory</h1>
          </div>
          <input
            type="search"
            placeholder="Search product, order no., date…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full max-w-xs border border-neutral-300 rounded-sm px-3 py-2 text-sm bg-white"
          />
        </div>

        {adjustmentsErrored ? (
          <div className="text-sm px-3 py-2 rounded-sm bg-rose-50 text-rose-700 border border-rose-200">
            {adjustmentsError?.message ?? "Failed to load inventory history."}
          </div>
        ) : adjustmentsLoading ? (
          <div className="text-sm opacity-60 py-8 text-center">Loading…</div>
        ) : adjustments?.length === 0 ? (
          <div className="text-sm opacity-60 italic py-12 text-center border border-dashed border-neutral-300 rounded-sm">
            No inventory movements yet. Fulfil an order to post the first one.
          </div>
        ) : filteredAdjustments.length === 0 ? (
          <div className="text-sm opacity-60 italic py-12 text-center border border-dashed border-neutral-300 rounded-sm">
            No movements match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-sm border border-neutral-200">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-neutral-50">
                  {COLUMNS.map((h) => (
                    <th
                      key={h}
                      className="text-left text-[11px] uppercase tracking-wide font-medium px-4 py-2.5 text-neutral-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredAdjustments.map((a) => (
                  <tr key={a.id} className="border-t border-neutral-100">
                    <td className="px-4 py-2.5">{fmtDate(a.date)}</td>
                    <td className="px-4 py-2.5 font-medium">
                      {productName(a.productId)}
                    </td>
                    <td
                      className={`px-4 py-2.5 font-medium ${
                        a.direction === "IN"
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {a.direction}
                    </td>
                    <td className="px-4 py-2.5 opacity-70">
                      {orderNo(a.orderId)}
                    </td>
                    <td className="px-4 py-2.5">{fmtQty(a.quantity)}</td>
                    <td className="px-4 py-2.5">{fmtMoney(a.unitPrice)}</td>
                    <td className="px-4 py-2.5">{fmtMoney(a.totalAmount)}</td>
                    <td className="px-4 py-2.5">{fmtMoney(a.unitCost)}</td>
                    <td className="px-4 py-2.5">{fmtMoney(a.totalCost)}</td>
                    <td className="px-4 py-2.5 opacity-70">
                      {fmtQty(a.balanceQuantity)}
                    </td>
                    <td className="px-4 py-2.5 opacity-70">
                      {fmtMoney(a.balanceCost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
