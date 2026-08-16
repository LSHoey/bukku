import Link from "next/link";

import { fmtDate, fmtMoney } from "@/lib/format";
import type { Order } from "../types/Order";
import OrderStatusBadge from "./OrderStatusBadge";

export default function OrdersTable({
  title,
  orders,
  emptyText,
}: {
  title: string;
  orders: Order[];
  emptyText: string;
}) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-widest opacity-60 mb-2">{title}</div>

      {orders.length === 0 ? (
        <div className="text-sm opacity-60 italic py-8 text-center border border-dashed border-neutral-300 rounded-sm">
          {emptyText}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-sm border border-neutral-200">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-neutral-50">
                {["Date", "Order No.", "Total (RM)", "Status", ""].map((h) => (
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
              {orders.map((o) => (
                <tr key={o.id} className="border-t border-neutral-100">
                  <td className="px-4 py-2.5">{fmtDate(o.orderDate)}</td>
                  <td className="px-4 py-2.5 font-medium">{o.orderNo}</td>
                  <td className="px-4 py-2.5">{fmtMoney(o.totalAmount)}</td>
                  <td className="px-4 py-2.5">
                    <OrderStatusBadge status={o.status} />
                  </td>
                  <td className="px-4 py-2.5">
                    <Link href={`/orders/${o.id}`} className="text-xs font-medium underline">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
