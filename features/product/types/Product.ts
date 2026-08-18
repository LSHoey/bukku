export interface Product {
  id: string;
  sku: string;
  name: string;
  unit: string; // unit of measure
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductInput {
  sku: string;
  name: string;
  unit: string;
}
