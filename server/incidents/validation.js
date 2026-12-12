import { fields, string } from "../validation.js";
import { fail } from "../middleware/errors.js";
import { statuses, severities } from "./transitions.js";

export function id(value, field = "id") {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) fail(422, "invalid_id", field);
  return value.toLowerCase();
}

export function key(value) {
  if (
    typeof value !== "string" ||
    !/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(value)
  ) {
    fail(422, "invalid_idempotency_key");
  }
  return value.toLowerCase();
}

function choice(value, options, field) {
  if (!options.includes(value)) fail(422, "invalid_value", field);
  return value;
}

const validate = {
  title: (v) => string(v, "title", 150),
  description: (v) => string(v, "description", 5000),
  severity: (v) => choice(v, severities, "severity"),
  assigneeId: (v) => (v === null ? null : id(v, "assigneeId")),
};

export function createInput(body) {
  fields(body, Object.keys(validate));
  return {
    title: validate.title(body.title),
    description: validate.description(body.description),
    severity: validate.severity(body.severity),
    assigneeId: validate.assigneeId(body.assigneeId ?? null),
  };
}

function version(v) {
  if (!Number.isSafeInteger(v) || v < 1) fail(422, "invalid_version", "expectedVersion");
  return v;
}

export function editInput(body) {
  fields(body, [...Object.keys(validate), "expectedVersion"]);
  const changes = {};
  for (const [field, parse] of Object.entries(validate)) {
    if (Object.hasOwn(body, field)) changes[field] = parse(body[field]);
  }
  if (!Object.keys(changes).length) fail(422, "empty_edit");
  return { expectedVersion: version(body.expectedVersion), changes };
}

export function moveInput(body) {
  fields(body, ["expectedVersion", "target", "reason"]);
  return {
    expectedVersion: version(body.expectedVersion),
    target: choice(body.target, statuses, "target"),
    reason: body.reason === undefined ? undefined : string(body.reason, "reason", 1000),
  };
}

function positive(value, max, field) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || Number(value) > max) {
    fail(422, "invalid_page", field);
  }
  return Number(value);
}

export function pagination({ page = "1", limit = "20" }) {
  return { page: positive(page, 10000, "page"), limit: positive(limit, 100, "limit") };
}

export function filters(query) {
  fields(query, ["page", "limit", "status", "severity", "assigneeId", "q", "sort", "order"]);
  const result = {
    ...pagination(query),
    sort: choice(query.sort ?? "createdAt", ["createdAt", "updatedAt", "severity"], "sort"),
    order: choice(query.order ?? "desc", ["asc", "desc"], "order") === "asc" ? 1 : -1,
  };
  if ("q" in query) result.q = string(query.q, "q", 100);
  if ("status" in query) result.status = choice(query.status, statuses, "status");
  if ("severity" in query) result.severity = validate.severity(query.severity);
  if ("assigneeId" in query) {
    result.assigneeId = query.assigneeId === "unassigned" ? null : id(query.assigneeId);
  }
  return result;
}
