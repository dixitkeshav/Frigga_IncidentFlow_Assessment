import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { User } from "../auth/User.js";
import { Incident } from "./Incident.js";
import { Event } from "./Event.js";
import { fail } from "../middleware/errors.js";
import { transition, targets } from "./transitions.js";

async function find(teamId, _id, session = null) {
  const item = await Incident.findOne({ _id, teamId }).session(session).lean();
  if (!item) fail(404, "incident_not_found");
  return item;
}

export async function detail(user, id) {
  const item = await find(user.teamId, id);
  return { ...item, allowedActions: user.role === "Responder" ? targets(item.status) : [] };
}

export async function history(user, incidentId, { page, limit }) {
  await find(user.teamId, incidentId);
  return Event.find({ incidentId, teamId: user.teamId })
    .sort({ version: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();
}

async function checkAssignee(teamId, assigneeId, session) {
  if (!assigneeId) return;
  const valid = await User.exists({
    _id: assigneeId,
    teamId,
    active: true,
    role: "Responder",
  }).session(session);
  if (!valid) fail(422, "invalid_assignee", "assigneeId");
}

async function record(session, actorId, item, type, changes, reason) {
  const { teamId, _id: incidentId, version } = item;
  await Event.create([{ teamId, incidentId, actorId, version, type, changes, reason }], {
    session,
  });
}

export async function create(user, createKey, input, seedTransitions = []) {
  const scope = { teamId: user.teamId, reporterId: user._id, createKey };
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  async function replay(session = null) {
    const existing = await Incident.findOne(scope).select("+requestHash").session(session).lean();
    if (!existing) return null;
    if (existing.requestHash !== requestHash) fail(409, "idempotency_conflict");
    delete existing.requestHash;
    return { created: false, item: existing };
  }
  try {
    return await mongoose.connection.transaction(async (session) => {
      const previous = await replay(session);
      if (previous) return previous;
      await checkAssignee(user.teamId, input.assigneeId, session);
      const [doc] = await Incident.create([{ ...input, ...scope, requestHash }], { session });
      await record(session, user._id, doc, "created", { ...input, status: doc.status });
      // Only the seed script supplies transitions. Commit the whole fixture or none of it.
      let item = await find(user.teamId, doc._id, session);
      for (const target of seedTransitions) {
        item = await applyChange(user, item, { target, reason: "Demo recovery" }, session);
      }
      return { created: true, item };
    });
  } catch (error) {
    if (error.code === 11000) {
      const winner = await replay();
      if (winner) return winner;
    }
    throw error;
  }
}

export function change(user, id, input) {
  return mongoose.connection.transaction(async (session) => {
    const before = await find(user.teamId, id, session);
    if (before.version !== input.expectedVersion) fail(409, "stale_version");
    return applyChange(user, before, input, session);
  });
}

async function applyChange(user, before, { changes, target, reason }, session) {
  const { teamId } = user;
  let patch;
  if (target) {
    patch = transition(before.status, target, reason);
  } else {
    if (before.status === "Resolved") fail(409, "resolved_incident_locked");
    patch = {};
    for (const [field, value] of Object.entries(changes)) {
      const old = field === "assigneeId" ? (before.assigneeId?.toString() ?? null) : before[field];
      if (old !== value) patch[field] = value;
    }
    if (!Object.keys(patch).length) fail(422, "no_changes");
    await checkAssignee(teamId, patch.assigneeId, session);
  }
  const item = await Incident.findOneAndUpdate(
    { _id: before._id, teamId, version: before.version },
    { $set: patch, $inc: { version: 1 } },
    { returnDocument: "after", session, runValidators: true },
  ).lean();
  if (!item) fail(409, "stale_version");
  const delta = Object.fromEntries(
    Object.entries(patch).map(([field, to]) => [field, { from: before[field], to }]),
  );
  await record(session, user._id, item, target ? "transitioned" : "edited", delta, reason);
  return item;
}
