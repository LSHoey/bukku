"use client";

import { useLiveQuery } from "dexie-react-hooks";

import { transactionRepository } from "../services";
import type { Transaction } from "../types/Transaction";

export function useTransactions(): Transaction[] | undefined {
  return useLiveQuery(() => transactionRepository.findAll(), []);
}
