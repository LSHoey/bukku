"use client";

import ProductForm, {
  type ProductFormValues,
} from "@/features/product/components/ProductForm";
import ProductsTable from "@/features/product/components/ProductsTable";
import { useProducts } from "@/features/product/hooks/useProducts";
import { productService } from "@/features/product/services";

export default function ProductsPage() {
  const products = useProducts();

  const handleCreate = async (values: ProductFormValues) => {
    await productService.create(values);
  };

  return (
    // Extra handling since multi-product is not needed
    <div className="w-full min-h-screen">
      <div className="max-w-5xl mx-auto px-5 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold">Products</h1>
        </div>

        <ProductForm onCreate={handleCreate} />

        {products === undefined ? (
          <div className="text-sm opacity-60 py-8 text-center">Loading…</div>
        ) : (
          <ProductsTable products={products} />
        )}
      </div>
    </div>
  );
}
