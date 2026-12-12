import mongoose from "mongoose";
import { Incident } from "./Incident.js";
import { statuses, severities } from "./transitions.js";

function counts(values, rows) {
  return Object.fromEntries(values.map((v) => [v, rows.find((r) => r._id === v)?.count ?? 0]));
}

export async function list(teamId, options) {
  const { page, limit, sort, order, q, status, severity, assigneeId } = options;
  const match = { teamId };
  if (status) match.status = status;
  if (severity) match.severity = severity;
  if (assigneeId !== undefined) {
    match.assigneeId = assigneeId === null ? null : new mongoose.Types.ObjectId(assigneeId);
  }
  if (q) {
    const literal = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    match.$or = [{ title: literal }, { description: literal }];
  }
  const [result] = await Incident.aggregate([
    { $match: match },
    { $sort: { [sort]: order, _id: order } },
    {
      $facet: {
        items: [
          { $skip: (page - 1) * limit },
          { $limit: limit },
          { $project: { createKey: 0, requestHash: 0 } },
        ],
        total: [{ $count: "count" }],
        status: [{ $sortByCount: "$status" }],
        severity: [{ $sortByCount: "$severity" }],
      },
    },
  ]);
  const total = result.total[0]?.count ?? 0;
  const byStatus = counts(statuses, result.status);
  return {
    items: result.items,
    page,
    limit,
    total,
    active: total - byStatus.Resolved,
    byStatus,
    bySeverity: counts(severities, result.severity),
  };
}
