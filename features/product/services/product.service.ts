import { ValidationError } from "@/lib/errors";
import { assertNonEmpty } from "@/lib/validation";
import type { ProductRepository } from "../repository/product.repository";
import type { CreateProductInput, Product } from "../types/Product";

export class ProductService {
  constructor(private readonly repository: ProductRepository) {}

  // assume product is one for now
  async create(input: CreateProductInput): Promise<Product> {
    const sku = input.sku.trim();
    const name = input.name.trim();
    const unit = input.unit.trim();

    assertNonEmpty(sku, "SKU");
    assertNonEmpty(name, "Product name");
    assertNonEmpty(unit, "Unit");

    const existing = await this.repository.findBySku(sku);
    if (existing) {
      throw new ValidationError(`SKU "${sku}" is already in use.`);
    }

    const now = new Date().toLocaleDateString("en-CA");
    const product: Product = {
      id: crypto.randomUUID(),
      sku,
      name,
      unit,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    await this.repository.create(product);
    return product;
  }

  list(): Promise<Product[]> {
    return this.repository.findAll();
  }

  listActive(): Promise<Product[]> {
    return this.repository.findAllActive();
  }
}
