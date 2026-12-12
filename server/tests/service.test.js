import { afterEach, it, expect, vi } from "vitest";
import mongoose from "mongoose";
import { create, change } from "../incidents/service.js";
import { Incident } from "../incidents/Incident.js";
import { Event } from "../incidents/Event.js";
import { list } from "../incidents/query.js";
import { randomUUID, createHash } from "node:crypto";

const user = { _id: new mongoose.Types.ObjectId(), teamId: new mongoose.Types.ObjectId() };
const id = new mongoose.Types.ObjectId();
const session = { tag: "test session" };
const input = { title: "Latency", description: "Delay", severity: "SEV2", assigneeId: null };
const before = { ...input, _id: id, teamId: user.teamId, status: "Investigating", version: 2 };

function transaction() {
  return vi.spyOn(mongoose.connection, "transaction").mockImplementation((fn) => fn(session));
}
function query(result) {
  const query = { lean: async () => result, select: () => query, session: vi.fn(() => query) };
  return query;
}
afterEach(() => vi.restoreAllMocks());

it("keeps a seeded incident and its full history in one transaction", async () => {
  const tx = transaction();
  const opened = { ...before, version: 1, status: "Open" };
  vi.spyOn(Incident, "findOne").mockReturnValueOnce(query(null)).mockReturnValue(query(opened));
  vi.spyOn(Incident, "create").mockResolvedValue([opened]);
  const update = vi.spyOn(Incident, "findOneAndUpdate").mockReturnValue(query(before));
  const log = vi
    .spyOn(Event, "create")
    .mockResolvedValueOnce([])
    .mockRejectedValueOnce(new Error("transition audit failed"));
  await expect(create(user, randomUUID(), input, ["Investigating"])).rejects.toThrow(
    "transition audit failed",
  );
  expect(tx).toHaveBeenCalledTimes(1);
  expect(update.mock.calls[0][2].session).toBe(session);
  expect(log.mock.calls.map(([[event], options]) => [event.type, options.session])).toEqual([
    ["created", session],
    ["transitioned", session],
  ]);
});

it("reads the winner outside the transaction after a duplicate key race", async () => {
  transaction();
  const key = randomUUID();
  const scope = { teamId: user.teamId, reporterId: user._id, createKey: key };
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const initial = query(null);
  const replay = query({ ...before, requestHash });
  const lookup = vi
    .spyOn(Incident, "findOne")
    .mockReturnValueOnce(initial)
    .mockReturnValueOnce(replay);
  vi.spyOn(Incident, "create").mockRejectedValueOnce(
    Object.assign(new Error("duplicate"), { code: 11000 }),
  );
  const record = vi.spyOn(Event, "create");
  expect(await create(user, key, input)).toEqual({ created: false, item: before });
  expect(lookup.mock.calls).toEqual([[scope], [scope]]);
  expect(initial.session).toHaveBeenCalledWith(session);
  expect(replay.session).toHaveBeenCalledWith(null);
  expect(record).not.toHaveBeenCalled();
});
it("uses a team and version predicate and propagates audit failure within the same transaction", async () => {
  const tx = transaction();
  vi.spyOn(Incident, "findOne").mockReturnValue(query(before));
  const write = vi
    .spyOn(Incident, "findOneAndUpdate")
    .mockReturnValue(query({ ...before, version: 3, status: "Monitoring" }));
  const record = vi.spyOn(Event, "create").mockRejectedValueOnce(Error("audit failed"));
  await expect(change(user, id, { expectedVersion: 2, target: "Monitoring" })).rejects.toThrow(
    "audit failed",
  );
  expect(tx).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith(
    { _id: id, teamId: user.teamId, version: 2 },
    { $inc: { version: 1 }, $set: { status: "Monitoring", resolvedAt: null } },
    expect.objectContaining({ session, runValidators: true }),
  );
  expect(record).toHaveBeenCalledWith(
    [
      expect.objectContaining({
        incidentId: id,
        version: 3,
        teamId: user.teamId,
        actorId: user._id,
        changes: expect.objectContaining({ status: { from: "Investigating", to: "Monitoring" } }),
      }),
    ],
    { session },
  );
});
it("losing the write race produces no audit event", async () => {
  transaction();
  vi.spyOn(Incident, "findOne").mockReturnValue(query(before));
  vi.spyOn(Incident, "findOneAndUpdate").mockReturnValue(query(null));
  const record = vi.spyOn(Event, "create");
  await expect(
    change(user, id, { expectedVersion: 2, changes: { title: "New" } }),
  ).rejects.toMatchObject({ status: 409, code: "stale_version" });
  expect(record).not.toHaveBeenCalled();
});
it("filters by team and literal search before sorting and paging only the items facet", async () => {
  const aggregate = vi
    .spyOn(Incident, "aggregate")
    .mockResolvedValue([
      { items: [], total: [{ count: 2 }], status: [{ _id: "Resolved", count: 1 }], severity: [] },
    ]);
  const result = await list(user.teamId, {
    page: 2,
    limit: 2,
    sort: "updatedAt",
    order: -1,
    assigneeId: null,
    q: "[1]",
  });
  expect(result).toMatchObject({
    total: 2,
    active: 1,
    items: [],
    byStatus: { Resolved: 1, Open: 0 },
    bySeverity: { SEV1: 0 },
  });
  const [match, sort, facet] = aggregate.mock.calls[0][0];
  expect(match.$match).toMatchObject({ teamId: user.teamId, assigneeId: null });
  expect(match.$match.$or[0].title.test("1")).toBe(false);
  expect(match.$match.$or[0].title.test("[1]")).toBe(true);
  expect(sort.$sort).toEqual({ updatedAt: -1, _id: -1 });
  expect(facet.$facet.items).toEqual([
    { $skip: 2 },
    { $limit: 2 },
    { $project: { createKey: 0, requestHash: 0 } },
  ]);
});
