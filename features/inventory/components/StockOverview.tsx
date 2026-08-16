import { fmtMoney, fmtQty } from "@/lib/format";
import type { Product } from "@/features/product/types/Product";
import type { Stock } from "../types/Inventory";

export default function StockOverview({
  products,
  stock,
}: {
  products: Product[];
  stock: Stock[];
}) {
  const stockByProduct = new Map(stock.map((s) => [s.productId, s]));

  return (
    <div className="overflow-x-auto rounded-sm border border-neutral-200">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-neutral-50">
            {[
              "Product",
              "SKU",
              "Qty on hand",
              "Avg. cost / unit (RM)",
              "Inventory value (RM)",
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
          {products.map((p) => {
            const s = stockByProduct.get(p.id);
            return (
              <tr key={p.id} className="border-t border-neutral-100">
                <td className="px-4 py-2.5 font-medium">{p.name}</td>
                <td className="px-4 py-2.5 opacity-70">{p.sku}</td>
                <td className="px-4 py-2.5">{fmtQty(s?.quantity ?? 0)}</td>
                <td className="px-4 py-2.5">{fmtMoney(s?.averageCost ?? 0)}</td>
                <td className="px-4 py-2.5 font-medium">
                  {fmtMoney(s?.totalCost ?? 0)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
