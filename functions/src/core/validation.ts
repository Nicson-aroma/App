import { ApiError } from "./errors";

export function assertObject(
  value: unknown,
  code = "invalid_body",
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ApiError(400, code, "Request body must be an object.");
  }

  return value as Record<string, unknown>;
}

export function readString(
  source: Record<string, unknown>,
  key: string,
  options?: { optional?: boolean; minLength?: number; maxLength?: number },
) {
  const value = source[key];

  if (value == null && options?.optional) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new ApiError(400, "validation_error", `${key} must be a string.`);
  }

  const trimmed = value.trim();
  if (options?.minLength != null && trimmed.length < options.minLength) {
    throw new ApiError(
      400,
      "validation_error",
      `${key} must be at least ${options.minLength} characters.`,
    );
  }

  if (options?.maxLength != null && trimmed.length > options.maxLength) {
    throw new ApiError(
      400,
      "validation_error",
      `${key} must be at most ${options.maxLength} characters.`,
    );
  }

  return trimmed;
}

export function readNumber(
  source: Record<string, unknown>,
  key: string,
  options?: { optional?: boolean; min?: number; max?: number },
) {
  const value = source[key];

  if (value == null && options?.optional) {
    return undefined;
  }

  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new ApiError(400, "validation_error", `${key} must be a number.`);
  }

  if (options?.min != null && value < options.min) {
    throw new ApiError(
      400,
      "validation_error",
      `${key} must be greater than or equal to ${options.min}.`,
    );
  }

  if (options?.max != null && value > options.max) {
    throw new ApiError(
      400,
      "validation_error",
      `${key} must be less than or equal to ${options.max}.`,
    );
  }

  return value;
}

export function readBoolean(
  source: Record<string, unknown>,
  key: string,
  options?: { optional?: boolean },
) {
  const value = source[key];

  if (value == null && options?.optional) {
    return undefined;
  }

  if (typeof value !== "boolean") {
    throw new ApiError(400, "validation_error", `${key} must be a boolean.`);
  }

  return value;
}

