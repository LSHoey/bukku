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

export class DuplicateDateError extends Error {
  constructor(date: string, existingLabel: string) {
    super(
      `A transaction (${existingLabel}) is already posted on ${date}. Only one transaction is allowed per date.`,
    );
    this.name = "DuplicateDateError";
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
