import type { OrderStatus } from "../types/Order";

const STYLES: Record<OrderStatus, string> = {
  DRAFT: "bg-neutral-100 text-neutral-600",
  CONFIRMED: "bg-amber-50 text-amber-700",
  CANCELLED: "bg-rose-50 text-rose-700",
};

export default function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full ${STYLES[status]}`}>{status}</span>
  );
}
