"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";

import { fmtDate, fmtMoney, fmtQty } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import OrderLineItemsFields, {
  type DraftLine,
} from "@/features/order/components/OrderLineItemsFields";
import OrderStatusBadge from "@/features/order/components/OrderStatusBadge";
import {
  useDeleteOrderMutation,
  useFulfillOrderMutation,
  useUpdateOrderMutation,
} from "@/features/order/api/orderApi";
import { useOrder, useOrderItems } from "@/features/order/hooks/useOrders";
import { orderService } from "@/features/order/services";
import { useProducts } from "@/features/product/hooks/useProducts";

export default function OrderDetailPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = use(params);
  const router = useRouter();
  const order = useOrder(id);
  const items = useOrderItems(id);
  const products = useProducts();
  const [fulfillOrder] = useFulfillOrderMutation();
  const [deleteOrder] = useDeleteOrderMutation();
  const [updateOrder] = useUpdateOrderMutation();
  const [fulfillDate, setFulfillDate] = useState(
    new Date().toLocaleDateString("en-CA"),
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [editDate, setEditDate] = useState("");
  const [editLines, setEditLines] = useState<DraftLine[]>([]);
  const [editError, setEditError] = useState("");

  const productName = (productId: string) =>
    products?.find((p) => p.id === productId)?.name ?? productId;
  const productUnit = (productId: string) =>
    products?.find((p) => p.id === productId)?.unit ?? "";

  if (loading) {
    return <div className="text-sm opacity-60 py-16 text-center">Loading…</div>;
  }

  if (order === undefined || order == null) {
    return (
      <div className="max-w-3xl mx-auto px-5 py-16 text-center">
        <div className="text-sm opacity-70 mb-4">Order not found.</div>
        <Link href="/orders" className="text-sm underline">
          ← Back to orders
        </Link>
      </div>
    );
  }

  const run = async (action: () => Promise<unknown>) => {
    setError("");
    setLoading(true);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err, "Action failed."));
    } finally {
      setLoading(false);
    }
  };

  const startEdit = () => {
    setEditError("");
    setEditDate(order.orderDate);
    setEditLines(
      (items ?? []).length > 0
        ? (items ?? []).map((item) => ({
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
    setLoading(true);
    try {
      await updateOrder({
        orderId: order.id,
        input: {
          orderDate: editDate,
          items: editLines.map((edit) => ({
            productId: edit.productId,
            quantity: Number(edit.quantity),
            unitPrice: Number(edit.unitPrice),
          })),
        },
      }).unwrap();
      setIsEditing(false);
    } catch (err) {
      setEditError(errorMessage(err, "Failed to save changes."));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Delete ${order.orderNo}? This cannot be undone.`)) return;
    setError("");
    setLoading(true);
    try {
      await deleteOrder({ orderId: order.id }).unwrap();
      router.push("/orders");
    } catch (err) {
      setError(errorMessage(err, "Failed to delete order."));
      setLoading(false);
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
            {order.fulfilledAt && (
              <div className="text-xs px-3 py-2 rounded-sm bg-amber-50 text-amber-700 border border-amber-200">
                This order was already fulfilled. Saving changes here will
                reverse and re-post its inventory effect at the new
                quantities/prices — if that would oversell a product, the
                save will be rejected.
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
                disabled={loading}
                className="font-semibold text-sm px-4 py-2.5 rounded-sm text-white bg-neutral-900 disabled:opacity-50"
              >
                {loading ? "Saving…" : "Save changes"}
              </button>
              <button
                type="button"
                disabled={loading}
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
                  Fulfilled
                </div>
                <div>{order.fulfilledAt ? fmtDate(order.fulfilledAt) : "—"}</div>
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
                  {(items ?? []).map((item) => (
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
                  disabled={loading}
                  onClick={() => run(() => orderService.confirmOrder(order.id))}
                  className="font-semibold text-sm px-4 py-2.5 rounded-sm text-white bg-neutral-900 disabled:opacity-50"
                >
                  Confirm order
                </button>
              )}

              {order.status === "CONFIRMED" && !order.fulfilledAt && (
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
                    disabled={loading || !fulfillDate}
                    onClick={() =>
                      run(() =>
                        fulfillOrder({
                          orderId: order.id,
                          date: fulfillDate,
                        }).unwrap(),
                      )
                    }
                    className="font-semibold text-sm px-4 py-2.5 rounded-sm text-white bg-emerald-700 disabled:opacity-50"
                  >
                    Fulfil order
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={startEdit}
                className="text-sm font-medium text-neutral-700 hover:underline disabled:opacity-50"
              >
                Edit order
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleDelete}
                className="text-sm font-medium text-rose-700 disabled:opacity-50 "
              >
                Delete order
              </button>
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
