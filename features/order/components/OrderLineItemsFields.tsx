"use client";

import type { Product } from "@/features/product/types/Product";

export interface DraftLine {
  productId: string;
  quantity: string;
  unitPrice: string;
}

export default function OrderLineItemsFields({
  lines,
  products,
  priceLabel,
  onChange,
}: {
  lines: DraftLine[];
  products: Product[];
  priceLabel: string;
  onChange: (lines: DraftLine[]) => void;
}) {
  const updateLine = (index: number, patch: Partial<DraftLine>) => {
    /// find based on index and patch based on param
    onChange(lines.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  };

  const addLine = (initialProduct: string) =>
    onChange([
      ...lines,
      { productId: initialProduct, quantity: "", unitPrice: "" },
    ]);
  const removeLine = (index: number) =>
    onChange(lines.length > 1 ? lines.filter((_, i) => i !== index) : lines);

  return (
    <div className="space-y-2">
      <label className="text-[11px] uppercase tracking-wide opacity-70 block">
        Line items
      </label>
      {lines.map((line, i) => (
        <div
          key={i}
          className="grid grid-cols-1 sm:grid-cols-[2fr_1fr_1fr_auto] gap-3 items-center"
        >
          <select
            required
            className="w-full border border-neutral-300 rounded-sm px-3 py-2 text-sm"
            value={line.productId}
            onChange={(e) => updateLine(i, { productId: e.target.value })}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
          <input
            type="number"
            min="1"
            step="1"
            required
            placeholder="Qty"
            className="w-full border border-neutral-300 rounded-sm px-3 py-2 text-sm"
            value={line.quantity}
            onChange={(e) => updateLine(i, { quantity: e.target.value })}
          />
          <input
            type="number"
            min="0.01"
            step="0.01"
            required
            placeholder={priceLabel}
            className="w-full border border-neutral-300 rounded-sm px-3 py-2 text-sm"
            value={line.unitPrice}
            onChange={(e) => updateLine(i, { unitPrice: e.target.value })}
          />
          <button
            type="button"
            onClick={() => removeLine(i)}
            disabled={lines.length === 1}
            className="text-xs text-rose-700 disabled:opacity-30 justify-self-start sm:justify-self-center"
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => addLine(products[0]?.id)}
        className="text-xs font-medium underline"
      >
        + Add line
      </button>
    </div>
  );
}
