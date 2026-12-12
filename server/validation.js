import { fail } from "./middleware/errors.js";

export function requireJson(req) {
  if (!req.is("application/json")) fail(415, "unsupported_media");
}

export function fields(body, allowed) {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => !allowed.includes(key))
  )
    fail(422, "invalid_fields");
}

export function string(value, field, max) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    fail(422, "invalid_value", field);
  }
  return value.trim();
}
