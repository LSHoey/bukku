import { ProductRepository } from "../repository/product.repository";
import { ProductService } from "./product.service";

export const productRepository = new ProductRepository();
export const productService = new ProductService(productRepository);

export { ProductRepository } from "../repository/product.repository";
export { ProductService } from "./product.service";
