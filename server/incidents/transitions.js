import { fail } from "../middleware/errors.js";

const graph = {
  Open: ["Investigating"],
  Investigating: ["Monitoring", "Resolved"],
  Monitoring: ["Investigating", "Resolved"],
  Resolved: ["Investigating"],
};
export const statuses = Object.keys(graph);
export const severities = ["SEV1", "SEV2", "SEV3", "SEV4"];
export const targets = (status) => [...graph[status]];

export function transition(from, target, reason) {
  if (!targets(from).includes(target)) fail(409, "invalid_transition");
  if ((from === "Resolved" || target === "Resolved") && !reason?.trim()) {
    fail(422, "reason_required", "reason");
  }
  return { status: target, resolvedAt: target === "Resolved" ? new Date() : null };
}
