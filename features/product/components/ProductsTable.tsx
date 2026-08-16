"use client";

import type { Product } from "../types/Product";

export default function ProductsTable({ products }: { products: Product[] }) {
  if (products.length === 0) {
    return (
      <div className="text-sm opacity-60 italic py-8 text-center border border-dashed border-neutral-300 rounded-sm">
        No products yet. Add the first one above.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-sm border border-neutral-200">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-neutral-50">
            {["SKU", "Name", "Unit"].map((h) => (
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
          {products.map((p) => (
            <tr key={p.id} className="border-t border-neutral-100">
              <td className="px-4 py-2.5 font-medium">{p.sku}</td>
              <td className="px-4 py-2.5">{p.name}</td>
              <td className="px-4 py-2.5">{p.unit}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
