"use client";

import Link from "next/link";

import StockOverview from "@/features/inventory/components/StockOverview";
import { useStockOverview } from "@/features/inventory/hooks/useInventory";
import { useProducts } from "@/features/product/hooks/useProducts";

export default function Page() {
  const products = useProducts();
  const { data: stock, isLoading, isError, error } = useStockOverview();

  return (
    <div className="w-full min-h-screen bg-primary">
      <div className="max-w-6xl mx-auto px-5 py-10">
        <div className="flex items-start justify-between mb-8">
          <div>
            <div className="text-xs tracking-widest uppercase text-amber-700 mb-1">
              Order-Driven Inventory
            </div>
            <h1 className="text-3xl font-semibold">The Book of Record</h1>
          </div>
          <div className="flex gap-4 text-sm">
            <Link
              href="/orders"
              className="underline opacity-70 hover:opacity-100"
            >
              Orders →
            </Link>
            <Link
              href="/products"
              className="underline opacity-70 hover:opacity-100"
            >
              Products →
            </Link>
          </div>
        </div>

        <div className="text-[10px] uppercase tracking-widest opacity-60 mb-2">
          Stock overview
        </div>
        {isError ? (
          <div className="text-sm px-3 py-2 rounded-sm bg-rose-50 text-rose-700 border border-rose-200">
            {error?.message ?? "Failed to load stock overview."}
          </div>
        ) : isLoading ? (
          <div className="text-sm opacity-60 py-8 text-center">Loading…</div>
        ) : (
          <StockOverview products={products ?? []} stock={stock ?? []} />
        )}
      </div>
    </div>
  );
}
