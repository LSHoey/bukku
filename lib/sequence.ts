import { db } from "@/database";

// Backs every document number (PO/SO/transaction/adjustment ordering) in the
// app. Counters only ever increment, even across cancellations, so numbers
// are never reused — mirrors real invoice/PO numbering.
export async function nextSequence(key: string): Promise<number> {
  const row = await db.meta.get(key);
  const next = (row?.value ?? 0) + 1;
  await db.meta.put({ key, value: next });
  return next;
}
