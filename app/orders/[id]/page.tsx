"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";

import { fmtDate, fmtMoney, fmtQty } from "@/lib/format";
import OrderLineItemsFields, {
  type DraftLine,
} from "@/features/order/components/OrderLineItemsFields";
import OrderStatusBadge from "@/features/order/components/OrderStatusBadge";
import { useOrder, useOrderItems } from "@/features/order/hooks/useOrders";
import { orderService } from "@/features/order/services";
import { useProducts } from "@/features/product/hooks/useProducts";
import type { OrderStatus } from "@/features/order/types/Order";

const EDITABLE_STATUSES: OrderStatus[] = ["DRAFT", "CONFIRMED"];

export default function OrderDetailPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = use(params);
  const router = useRouter();
  const order = useOrder(id);
  const items = useOrderItems(id);
  const products = useProducts();
  const [fulfillDate, setFulfillDate] = useState(
    new Date().toLocaleDateString("en-CA"),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [editDate, setEditDate] = useState("");
  const [editLines, setEditLines] = useState<DraftLine[]>([]);
  const [editError, setEditError] = useState("");

  const productName = (productId: string) =>
    products?.find((p) => p.id === productId)?.name ?? productId;
  const productUnit = (productId: string) =>
    products?.find((p) => p.id === productId)?.unit ?? "";

  if (order === null || items === undefined) {
    return <div className="text-sm opacity-60 py-16 text-center">Loading…</div>;
  }

  if (order === undefined) {
    return (
      <div className="max-w-3xl mx-auto px-5 py-16 text-center">
        <div className="text-sm opacity-70 mb-4">Order not found.</div>
        <Link href="/orders" className="text-sm underline">
          ← Back to orders
        </Link>
      </div>
    );
  }

  const isEditable = EDITABLE_STATUSES.includes(order.status);

  const run = async (action: () => Promise<unknown>) => {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = () => {
    setEditError("");
    setEditDate(order.orderDate);
    setEditLines(
      items.length > 0
        ? items.map((item) => ({
            productId: item.productId,
            quantity: String(item.quantity),
            unitPrice: String(item.unitPrice),
          }))
        : [],
    );
    setIsEditing(true);
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError("");
    setBusy(true);
    try {
      await orderService.updateOrder(order.id, {
        orderDate: editDate,
        items: editLines.map((edit) => ({
          productId: edit.productId,
          quantity: Number(edit.quantity),
          unitPrice: Number(edit.unitPrice),
        })),
      });
      setIsEditing(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Failed to save changes.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Delete ${order.orderNo}? This cannot be undone.`)) return;
    setError("");
    setBusy(true);
    try {
      await orderService.deleteOrder(order.id);
      router.push("/orders");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete order.");
      setBusy(false);
    }
  };

  return (
    <div className="w-full min-h-screen">
      <div className="max-w-3xl mx-auto px-5 py-10">
        <Link
          href="/orders"
          className="text-sm underline opacity-70 hover:opacity-100"
        >
          ← Back to orders
        </Link>

        <div className="flex items-start justify-between mt-4 mb-8">
          <div>
            <div className="text-xs tracking-widest uppercase text-amber-700 mb-1">
              {order.type === "PURCHASE" ? "Purchase Order" : "Sales Order"}
            </div>
            <h1 className="text-3xl font-semibold">{order.orderNo}</h1>
          </div>
          <OrderStatusBadge status={order.status} />
        </div>

        {isEditing ? (
          <form
            onSubmit={saveEdit}
            className="bg-white border border-neutral-200 rounded-md p-6 mb-6 space-y-4"
          >
            <div className="text-[10px] uppercase tracking-widest opacity-60">
              Editing {order.orderNo}
            </div>
            {order.transactionId && (
              <div className="text-xs px-3 py-2 rounded-sm bg-amber-50 text-amber-700 border border-amber-200">
                This order was already posted to a transaction. Saving changes
                here will not update what was posted — the transaction and stock
                records stay exactly as they were.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label className="text-[11px] uppercase tracking-wide opacity-70 block mb-1">
                  Order date
                </label>
                <input
                  type="date"
                  required
                  className="w-75 border border-neutral-300 rounded-sm px-3 py-2 text-sm"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                />
              </div>
            </div>

            <OrderLineItemsFields
              lines={editLines}
              products={products ?? []}
              priceLabel={
                order.type === "PURCHASE" ? "Cost / unit" : "Price / unit"
              }
              onChange={setEditLines}
            />

            <div className="flex items-center gap-4 pt-2">
              <button
                type="submit"
                disabled={busy}
                className="font-semibold text-sm px-4 py-2.5 rounded-sm text-white bg-neutral-900 disabled:opacity-50"
              >
                {busy ? "Saving…" : "Save changes"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setIsEditing(false)}
                className="text-sm font-medium text-neutral-600 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
            {editError && (
              <div className="text-sm px-3 py-2 rounded-sm bg-rose-50 text-rose-700 border border-rose-200">
                {editError}
              </div>
            )}
          </form>
        ) : (
          <>
            <div className="bg-white border border-neutral-200 rounded-md p-6 mb-6 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div>
                <div className="text-[10px] uppercase tracking-widest opacity-60 mb-1">
                  Order date
                </div>
                <div>{fmtDate(order.orderDate)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-widest opacity-60 mb-1">
                  Total
                </div>
                <div className="font-semibold">
                  {fmtMoney(order.totalAmount)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-widest opacity-60 mb-1">
                  Transaction
                </div>
                <div>{order.transactionId ? "Posted" : "—"}</div>
              </div>
            </div>

            <div className="text-[10px] uppercase tracking-widest opacity-60 mb-2">
              Line items
            </div>
            <div className="overflow-x-auto rounded-sm border border-neutral-200 mb-6">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-neutral-50">
                    {[
                      "Product",
                      "Quantity",
                      "Unit price (RM)",
                      "Amount (RM)",
                      "Fulfilled",
                    ].map((h) => (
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
                  {items.map((item) => (
                    <tr key={item.id} className="border-t border-neutral-100">
                      <td className="px-4 py-2.5 font-medium">
                        {productName(item.productId)}
                      </td>
                      <td className="px-4 py-2.5">
                        {fmtQty(item.quantity)} {productUnit(item.productId)}
                      </td>
                      <td className="px-4 py-2.5">
                        {fmtMoney(item.unitPrice)}
                      </td>
                      <td className="px-4 py-2.5">
                        {fmtMoney(item.quantity * item.unitPrice)}
                      </td>
                      <td className="px-4 py-2.5 opacity-70">
                        {fmtQty(item.fulfilledQuantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!isEditing && (
          <div className="bg-white border border-neutral-200 rounded-md p-6">
            <div className="text-[10px] uppercase tracking-widest opacity-60 mb-4">
              Actions
            </div>
            <div className="flex flex-wrap items-end gap-4">
              {order.status === "DRAFT" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => orderService.confirmOrder(order.id))}
                  className="font-semibold text-sm px-4 py-2.5 rounded-sm text-white bg-neutral-900 disabled:opacity-50"
                >
                  Confirm order
                </button>
              )}

              {order.status === "CONFIRMED" && !order.transactionId && (
                <>
                  <div>
                    <label className="text-[11px] uppercase tracking-wide opacity-70 block mb-1">
                      Fulfillment date
                    </label>
                    <input
                      type="date"
                      className="border border-neutral-300 rounded-sm px-3 py-2 text-sm"
                      value={fulfillDate}
                      onChange={(e) => setFulfillDate(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy || !fulfillDate}
                    onClick={() =>
                      run(() =>
                        orderService.fulfillOrder(order.id, {
                          date: fulfillDate,
                        }),
                      )
                    }
                    className="font-semibold text-sm px-4 py-2.5 rounded-sm text-white bg-emerald-700 disabled:opacity-50"
                  >
                    Fulfil order
                  </button>
                </>
              )}

              {isEditable && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={startEdit}
                    className="text-sm font-medium text-neutral-700 hover:underline disabled:opacity-50"
                  >
                    Edit order
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      run(() => orderService.cancelOrder(order.id))
                    }
                    className="text-sm font-medium text-rose-700 disabled:opacity-50"
                  >
                    Cancel order
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDelete}
                    className="text-sm font-medium text-rose-700 disabled:opacity-50 "
                  >
                    Delete order
                  </button>
                </>
              )}

              {!isEditable && (
                <div className="text-sm opacity-60">
                  This order is cancelled and can no longer be changed.
                </div>
              )}
            </div>
            {error && (
              <div className="mt-4 text-sm px-3 py-2 rounded-sm bg-rose-50 text-rose-700 border border-rose-200">
                {error}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
