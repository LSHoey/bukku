import { db } from "@/database";
import type { Transaction, TransactionType } from "../types/Transaction";

export class TransactionRepository {
  async create(transaction: Transaction): Promise<void> {
    await db.transactions.add(transaction);
  }

  async findById(id: string): Promise<Transaction | undefined> {
    return db.transactions.get(id);
  }

  async findByDate(date: string): Promise<Transaction | undefined> {
    return db.transactions.where("date").equals(date).first();
  }

  async findByOrder(orderId: string): Promise<Transaction | undefined> {
    return db.transactions.where("orderId").equals(orderId).first();
  }

  async findAll(): Promise<Transaction[]> {
    const rows = await db.transactions.toArray();
    return rows.sort((a, b) => a.date.localeCompare(b.date));
  }

  async findAllByType(type: TransactionType): Promise<Transaction[]> {
    const rows = await this.findAll();
    return rows.filter((t) => t.type === type);
  }
}
