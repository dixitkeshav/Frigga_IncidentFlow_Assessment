import { it, expect, vi } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { database } from "../config.js";
import { connect } from "../db.js";
import { createApp } from "../app.js";
import { User } from "../auth/User.js";
import { hashPassword } from "../auth/service.js";
import { Event } from "../incidents/Event.js";
import { Incident } from "../incidents/Incident.js";
import { create } from "../incidents/service.js";
import { createInput } from "../incidents/validation.js";

const uri = process.env.TEST_MONGODB_URI;
const origin = "http://localhost:3000";
const base = "/api/v1";
const password = randomUUID();
const teams = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];

async function signIn(app, role, teamId) {
  const email = randomUUID() + "@example.org";
  const user = await User.create({
    email,
    displayName: role,
    teamId,
    role,
    password: await hashPassword(password),
  });
  const agent = request.agent(app);
  const first = await agent.get(base + "/auth/csrf").expect(200);
  const login = await agent
    .post(base + "/auth/login")
    .set("Origin", origin)
    .set("X-CSRF-Token", first.body.csrfToken)
    .send({ email, password })
    .expect(200);
  expect(login.body.csrfToken).not.toBe(first.body.csrfToken);
  expect(login.headers["set-cookie"][0]).toContain("HttpOnly");
  const headers = { Origin: origin, "X-CSRF-Token": login.body.csrfToken };
  return { user, agent, headers };
}

it.skipIf(!uri)(
  "enforces team boundaries, rollback, replay and version conflicts",
  async () => {
    if (!/^incidentflow_test(_[a-z0-9]+)?$/.test(database(uri)))
      throw Error("Unsafe test database");
    try {
      await connect(uri);
      for (const [model, key] of [
        [User, { email: 1 }],
        [Incident, { teamId: 1, reporterId: 1, createKey: 1 }],
        [Event, { incidentId: 1, version: 1 }],
      ]) {
        expect(await model.collection.indexes()).toEqual(
          expect.arrayContaining([expect.objectContaining({ key, unique: true })]),
        );
      }
      const app = createApp({ origin, secret: randomUUID(), production: false, proxy: 0 });
      const path = base + "/incidents";
      await request(app).get(path).expect(401);
      const { agent, headers, user } = await signIn(app, "Responder", teams[0]);
      const viewer = await signIn(app, "Viewer", teams[0]);
      const foreign = await signIn(app, "Responder", teams[1]);
      const teammate = await signIn(app, "Responder", teams[0]);
      const input = { title: "Latency [1]", description: "API", severity: "SEV1" };
      await agent.post(path).send(input).expect(403);
      await viewer.agent.post(path).set(viewer.headers).send(input).expect(403);
      const key = randomUUID();
      const post = (body) => agent.post(path).set(headers).set("Idempotency-Key", key).send(body);
      vi.spyOn(Event, "create").mockRejectedValueOnce(Error("forced creation rollback"));
      await post(input).expect(500);
      vi.restoreAllMocks();
      expect(await Incident.countDocuments({ teamId: teams[0] })).toBe(0);
      expect(await Event.countDocuments({ teamId: teams[0] })).toBe(0);
      const responses = await Promise.all([post(input), post(input)]);
      expect(responses.map((r) => r.status).sort()).toEqual([200, 201]);
      const id = responses[0].body._id;
      expect(responses[1].body._id).toBe(id);
      for (const { body } of responses) {
        expect(body).not.toHaveProperty("requestHash");
        expect(body).not.toHaveProperty("createKey");
      }
      await post({ ...input, title: "Different" }).expect(409);
      const url = path + "/" + id;
      await viewer.agent.get(url).expect(200);
      await foreign.agent.get(url).expect(404);
      await foreign.agent.get(url + "/events").expect(404);
      expect((await foreign.agent.get(path).expect(200)).body.total).toBe(0);
      expect(
        (await agent.get(path).query({ q: "[1]", page: "2", limit: "1" }).expect(200)).body,
      ).toMatchObject({ total: 1, items: [], bySeverity: { SEV1: 1 } });
      await foreign.agent
        .patch(url)
        .set(foreign.headers)
        .send({ title: "Other", expectedVersion: 1 })
        .expect(404);
      await agent
        .patch(url)
        .set(headers)
        .send({ assigneeId: foreign.user.id, expectedVersion: 1 })
        .expect(422);
      await agent
        .post(url + "/transitions")
        .set(headers)
        .send({ target: "Resolved", expectedVersion: 1, reason: "done" })
        .expect(409);
      const edit = (title) =>
        agent
          .patch(url)
          .set(headers)
          .send({ title, assigneeId: teammate.user.id, expectedVersion: 1 });
      vi.spyOn(Event, "create").mockRejectedValueOnce(Error("forced rollback"));
      await edit("rollback").expect(500);
      vi.restoreAllMocks();
      expect((await agent.get(url).expect(200)).body.version).toBe(1);
      const edits = await Promise.all([edit("A"), edit("B")]);
      expect(edits.map((r) => r.status).sort()).toEqual([200, 409]);
      const winner = edits.find((response) => response.status === 200).body;
      expect(winner).toMatchObject({ assigneeId: teammate.user.id, version: 2 });
      expect((await agent.get(url).expect(200)).body).toMatchObject({
        title: winner.title,
        assigneeId: teammate.user.id,
      });
      const editHistory = (await agent.get(url + "/events").expect(200)).body;
      expect(editHistory).toHaveLength(2);
      expect(editHistory[0].changes.assigneeId).toEqual({ from: null, to: teammate.user.id });
      const transitions = url + "/transitions";
      const step = (expectedVersion, target, reason) =>
        agent.post(transitions).set(headers).send({ expectedVersion, target, reason });
      const move = { expectedVersion: 2, target: "Investigating" };
      await viewer.agent.post(transitions).set(viewer.headers).send(move).expect(403);
      await foreign.agent.post(transitions).set(foreign.headers).send(move).expect(404);
      expect((await viewer.agent.get(url)).body.allowedActions).toEqual([]);
      expect((await agent.get(url)).body.allowedActions).toEqual(["Investigating"]);
      const race = await Promise.all([step(2, "Investigating"), step(2, "Investigating")]);
      expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
      await step(3, "Monitoring").expect(200);
      await step(4, "Resolved", "  ").expect(422);
      vi.spyOn(Event, "create").mockRejectedValueOnce(Error("forced transition rollback"));
      await step(4, "Resolved", "fixed").expect(500);
      vi.restoreAllMocks();
      expect((await agent.get(url)).body).toMatchObject({
        version: 4,
        status: "Monitoring",
        resolvedAt: null,
      });
      const resolution = (await step(4, "Resolved", "fixed").expect(200)).body;
      expect(resolution.resolvedAt).toEqual(expect.any(String));
      await agent.patch(url).set(headers).send({ expectedVersion: 5, title: "locked" }).expect(409);
      await step(5, "Investigating").expect(422);
      expect((await step(5, "Investigating", "regression").expect(200)).body.resolvedAt).toBeNull();
      const replay = await post(input).expect(200);
      expect(replay.body).toMatchObject({ _id: id, version: 6, status: "Investigating" });
      const history = (await viewer.agent.get(url + "/events").expect(200)).body;
      expect(history.map((e) => e.version)).toEqual([6, 5, 4, 3, 2, 1]);
      expect(history.every((e) => e.actorId === user.id && e.teamId === String(teams[0]))).toBe(
        true,
      );
      expect(history[0]).toMatchObject({
        reason: "regression",
        changes: { resolvedAt: { from: resolution.resolvedAt, to: null } },
      });
      expect(history[1]).toMatchObject({
        reason: "fixed",
        changes: { status: { from: "Monitoring", to: "Resolved" } },
      });
      expect((await agent.get(url + "/events?page=2&limit=2")).body.map((e) => e.version)).toEqual([
        4, 3,
      ]);
      await User.updateOne({ _id: user._id }, { role: "Viewer" });
      await step(6, "Resolved", "fixed").expect(403);
      expect((await agent.get(url)).body.allowedActions).toEqual([]);
      await User.updateOne({ _id: user._id }, { active: false });
      await agent.get(url).expect(401);
      await viewer.agent
        .post(base + "/auth/logout")
        .set(viewer.headers)
        .expect(204);
      await viewer.agent.get(url).expect(401);
      const fixture = createInput({ ...input, title: "Seed verification" });
      const seedKey = randomUUID();
      const provision = () =>
        create(teammate.user, seedKey, fixture, ["Investigating", "Monitoring", "Resolved"]);
      const write = Event.create.bind(Event);
      vi.spyOn(Event, "create").mockImplementation((docs, options) => {
        if (docs[0].version === 3) throw Error("seed interrupted");
        return write(docs, options);
      });
      await expect(provision()).rejects.toThrow("seed interrupted");
      vi.restoreAllMocks();
      expect(await Incident.countDocuments({ teamId: teams[0], createKey: seedKey })).toBe(0);
      expect(await Event.countDocuments({ teamId: teams[0], actorId: teammate.user._id })).toBe(0);
      const seeded = await provision();
      const replayed = await provision();
      expect(seeded.item).toMatchObject({ status: "Resolved", version: 4 });
      expect(replayed.created).toBe(false);
      expect(replayed.item._id).toEqual(seeded.item._id);
      expect(await Event.countDocuments({ incidentId: seeded.item._id })).toBe(4);
    } finally {
      vi.restoreAllMocks();
      try {
        if (mongoose.connection.readyState === 1) {
          for (const model of [Event, Incident, User]) {
            await model.deleteMany({ teamId: { $in: teams } });
          }
        }
      } finally {
        await mongoose.disconnect();
      }
    }
  },
  30000,
);
