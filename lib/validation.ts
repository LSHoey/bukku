import { ValidationError } from "./errors";

export function assertValidDate(date: string): void {
  if (!date || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) {
    throw new ValidationError("A valid date is required.");
  }
}

export function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new ValidationError(`${label} must be a positive whole number.`);
  }
}

export function assertPositiveAmount(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new ValidationError(`${label} must be a positive amount.`);
  }
}

export function assertNonEmpty(value: string, label: string): void {
  if (!value || !value.trim()) {
    throw new ValidationError(`${label} is required.`);
  }
}
