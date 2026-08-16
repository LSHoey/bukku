import { inventoryService } from "@/features/inventory/services";
import { TransactionRepository } from "../repository/transaction.repository";
import { TransactionService } from "./transaction.service";

export const transactionRepository = new TransactionRepository();
export const transactionService = new TransactionService(transactionRepository, inventoryService);

export { TransactionRepository } from "../repository/transaction.repository";
export { TransactionService } from "./transaction.service";
