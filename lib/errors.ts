// RTK Query's `.unwrap()` doesn't rethrow the original Error thrown inside
// queryFn — it throws the plain `{ message }` object the endpoint returned
// as `{ error }` (see toApiError in lib/store/baseApi.ts). So callers that
// might be catching either a real Error or an unwrapped RTK Query error need
// to check for both shapes, not just `instanceof Error`.
export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  if (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof (err as { message: unknown }).message === "string"
  ) {
    return (err as { message: string }).message;
  }
  return fallback;
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export class NotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`${entity} ${id} not found.`);
    this.name = "NotFoundError";
  }
}

// productLabel starts as a bare productId when thrown by the costing engine
// (which has no product master data) and gets enriched with the real product
// name by InventoryService before it reaches the UI.
export class InsufficientStockError extends Error {
  constructor(
    public readonly productLabel: string,
    public readonly date: string,
    public readonly requested: number,
    public readonly available: number,
  ) {
    super(
      `Cannot fulfil ${requested} unit(s) of ${productLabel} on ${date}: only ${available} unit(s) would be in stock at that point.`,
    );
    this.name = "InsufficientStockError";
  }
}
