"use client";

import { useState } from "react";

export interface ProductFormValues {
  sku: string;
  name: string;
  unit: string;
}

export const EMPTY_PRODUCT_FORM: ProductFormValues = { sku: "", name: "", unit: "" };

export default function ProductForm({
  onCreate,
}: {
  onCreate: (values: ProductFormValues) => Promise<void>;
}) {
  const [form, setForm] = useState<ProductFormValues>(EMPTY_PRODUCT_FORM);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await onCreate(form);
      setForm(EMPTY_PRODUCT_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create product.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-neutral-200 rounded-md p-6 mb-8">
      <div className="text-[10px] uppercase tracking-widest opacity-60 mb-4">New product</div>
      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-6 items-end">
        <div>
          <label className="text-[11px] uppercase tracking-wide opacity-70 block mb-1">SKU</label>
          <input
            required
            className="w-full border border-neutral-300 rounded-sm px-3 py-2 text-sm"
            value={form.sku}
            onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
          />
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-wide opacity-70 block mb-1">Name</label>
          <input
            required
            className="w-full border border-neutral-300 rounded-sm px-3 py-2 text-sm"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-wide opacity-70 block mb-1">Unit</label>
          <input
            required
            placeholder="pcs"
            className="w-full border border-neutral-300 rounded-sm px-3 py-2 text-sm"
            value={form.unit}
            onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="font-semibold text-sm px-4 py-2.5 rounded-sm text-white bg-neutral-900 disabled:opacity-50"
        >
          {submitting ? "Saving…" : "Add product"}
        </button>
      </form>
      {error && (
        <div className="mt-4 text-sm px-3 py-2 rounded-sm bg-rose-50 text-rose-700 border border-rose-200">
          {error}
        </div>
      )}
    </div>
  );
}
