import { afterEach, expect, it, vi } from "vitest";
import { IncomingMessage, ServerResponse } from "node:http";
import { Duplex } from "node:stream";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import session from "express-session";
import MongoStore from "connect-mongo";
import { createApp } from "../app.js";
import { User } from "../auth/User.js";
import { Incident } from "../incidents/Incident.js";
import { Event } from "../incidents/Event.js";
import { hashPassword } from "../auth/service.js";

// Exercise Express directly, including its parser, cookie handling and session rotation.
// Keep MongoDB persistence checks in api.test.js.
const origin = "https://incidents.example";
function harness(address = "127.0.0.1") {
  vi.spyOn(MongoStore, "create").mockReturnValue(new session.MemoryStore());
  const app = createApp({ origin, proxy: 0, production: true, secret: randomUUID() });
  return async function send(
    path,
    {
      cookie,
      token,
      body,
      source = origin,
      method = body === undefined ? "GET" : "POST",
      secure = true,
    } = {},
  ) {
    const chunks = [];
    const socket = new Duplex({
      read() {},
      write(chunk, enc, done) {
        chunks.push(chunk);
        done();
      },
    });
    socket.encrypted = secure;
    Object.defineProperty(socket, "remoteAddress", { value: address });
    const req = new IncomingMessage(socket);
    req.method = method;
    req.url = "/api/v1" + path;
    req.headers = { host: "incidents.example", origin: source };
    if (cookie) req.headers.cookie = cookie;
    if (token) req.headers["x-csrf-token"] = token;
    if (body !== undefined) {
      const raw = Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
      req.headers["content-type"] = "application/json";
      req.headers["content-length"] = String(raw.length);
      req.push(raw);
    }
    req.complete = true;
    req.push(null);
    const res = new ServerResponse(req);
    res.assignSocket(socket);
    const done = once(res, "finish");
    app(req, res);
    await done;
    socket.destroy();
    const header = res.getHeader("set-cookie")?.[0];
    const raw = Buffer.concat(chunks).toString();
    const data = res.statusCode === 204 ? null : JSON.parse(raw.slice(raw.indexOf("\r\n\r\n") + 4));
    return {
      status: res.statusCode,
      header,
      cookie: header?.split(";")[0],
      data,
      requestId: res.getHeader("x-request-id"),
    };
  };
}
afterEach(() => vi.restoreAllMocks());

it("returns a generic credential error and throttles repeated unsuccessful logins", async () => {
  const send = harness("192.0.2.10");
  const auth = await bootstrap(send);
  vi.spyOn(User, "findOne").mockReturnValue({ select: () => ({ lean: async () => null }) });
  const attempt = (body) => send("/auth/login", { ...auth, body });
  const denied = await attempt({ email: "unknown@example.org", password: randomUUID() });
  expect(denied.status).toBe(401);
  expect(denied.data.code).toBe("invalid_credentials");
  for (let i = 1; i < 10; i++) expect((await attempt({})).status).toBe(422);
  const limited = await attempt({});
  expect(limited.status).toBe(429);
  expect(limited.data.code).toBe("too_many_attempts");
});

it("checks membership and role on every request and scopes detail and history to the team", async () => {
  const send = harness();
  const initial = await bootstrap(send);
  const account = {
    email: "viewer@example.org",
    _id: "1".repeat(24),
    teamId: "2".repeat(24),
    role: "Viewer",
    displayName: "Viewer",
  };
  const password = await hashPassword("test password");
  let active = true;
  const lookup = vi.spyOn(User, "findOne").mockImplementation((filter) => ({
    select: () => ({
      lean: async () => (filter.email ? { ...account, password } : active ? account : null),
    }),
  }));
  const login = await send("/auth/login", {
    ...initial,
    body: { email: account.email, password: "test password" },
  });
  const auth = { cookie: login.cookie, token: login.data.csrfToken };
  const id = "3".repeat(24);
  const path = "/incidents/" + id;
  const find = vi
    .spyOn(Incident, "findOne")
    .mockReturnValue({ session: () => ({ lean: async () => null }) });
  const events = vi.spyOn(Event, "find");
  expect(
    (await send(path, { ...auth, method: "PATCH", body: { title: "change", expectedVersion: 1 } }))
      .status,
  ).toBe(403);
  expect(find).not.toHaveBeenCalled();
  expect((await send(path, auth)).status).toBe(404);
  expect((await send(path + "/events", auth)).status).toBe(404);
  expect(lookup).toHaveBeenLastCalledWith({
    _id: account._id,
    teamId: account.teamId,
    active: true,
  });
  for (const [filter] of find.mock.calls)
    expect(filter).toEqual({ _id: id, teamId: account.teamId });
  expect(find).toHaveBeenCalledTimes(2);
  expect(events).not.toHaveBeenCalled();
  active = false;
  expect((await send(path, auth)).status).toBe(401);
  expect((await send("/auth/logout", { ...auth, method: "POST" })).status).toBe(204);
  active = true;
  expect((await send("/auth/me", auth)).status).toBe(401);
});

it("fails closed when production HTTPS is missing", async () => {
  const send = harness();
  const result = await send("/auth/csrf", { secure: false });
  expect(result.status).toBe(403);
  expect(result.data.code).toBe("https_required");
});

it("protects every incident route and requires JSON on login", async () => {
  const send = harness();
  const auth = await bootstrap(send);
  for (const [method, path] of [
    ["GET", ""],
    ["POST", ""],
    ["GET", "/abc"],
    ["PATCH", "/abc"],
    ["GET", "/abc/events"],
    ["POST", "/abc/transitions"],
  ]) {
    expect((await send("/incidents" + path, { ...auth, method })).status).toBe(401);
  }
  expect((await send("/auth/login", { ...auth, method: "POST" })).status).toBe(415);
});

async function bootstrap(send) {
  const first = await send("/auth/csrf");
  expect(first.header).toMatch(/HttpOnly; Secure; SameSite=Lax/);
  return { cookie: first.cookie, token: first.data.csrfToken };
}

it("rotates the session, rejects the old credentials and invalidates logout server-side", async () => {
  const send = harness();
  const previous = await bootstrap(send);
  const body = { email: "test@example.org", password: randomUUID() };
  const identity = {
    email: body.email,
    role: "Responder",
    teamId: "b".repeat(24),
    _id: "a".repeat(24),
    displayName: "Test",
  };
  const password = await hashPassword(body.password);
  vi.spyOn(User, "findOne").mockImplementation((filter) => ({
    select: () => ({ lean: async () => (filter.email ? { ...identity, password } : identity) }),
  }));
  const login = await send("/auth/login", { ...previous, body });
  expect(login.status).toBe(200);
  expect(login.cookie).not.toEqual(previous.cookie);
  expect(login.data.csrfToken).not.toEqual(previous.token);
  expect(login.data.user).toEqual(identity);
  expect((await send("/auth/me", previous)).status).toBe(401);
  const current = { cookie: login.cookie, token: login.data.csrfToken };
  expect((await send("/auth/me", current)).data).toEqual(identity);
  for (const [path, method] of [
    ["/incidents", "POST"],
    ["/incidents/" + identity._id, "PATCH"],
    ["/incidents/" + identity._id + "/transitions", "POST"],
  ]) {
    expect((await send(path, { ...current, method })).status).toBe(415);
  }
  expect(
    (await send("/auth/logout", { ...current, method: "POST", token: previous.token })).status,
  ).toBe(403);
  expect((await send("/auth/logout", { ...current, method: "POST" })).status).toBe(204);
  expect((await send("/auth/me", current)).status).toBe(401);
});

it("opens a read-only guest session that survives refresh and ends on logout", async () => {
  const send = harness();
  const previous = await bootstrap(send);
  const account = {
    _id: "a".repeat(24),
    teamId: "1".repeat(24),
    email: "viewer@incidentflow.example",
    displayName: "Demo Viewer",
    role: "Viewer",
  };
  let active = true;
  vi.spyOn(User, "findOne").mockImplementation(() => ({
    select: () => ({ lean: async () => (active ? { ...account } : null) }),
  }));
  const guest = await send("/auth/guest", { ...previous, method: "POST" });
  expect(guest.status).toBe(200);
  expect(guest.cookie).not.toEqual(previous.cookie);
  expect(guest.data.user).toEqual({ ...account, guest: true });
  expect((await send("/auth/me", previous)).status).toBe(401);
  const current = { cookie: guest.cookie, token: guest.data.csrfToken };
  expect((await send("/auth/me", current)).data).toEqual({ ...account, guest: true });
  const find = vi
    .spyOn(Incident, "findOne")
    .mockReturnValue({ session: () => ({ lean: async () => null }) });
  const path = "/incidents/" + "b".repeat(24);
  expect((await send(path, current)).status).toBe(404);
  expect(find).toHaveBeenCalled();
  expect(
    (
      await send(path, {
        ...current,
        method: "PATCH",
        body: { title: "change", expectedVersion: 1 },
      })
    ).status,
  ).toBe(403);
  account.role = "Responder";
  expect((await send("/auth/me", current)).data.role).toBe("Viewer");
  expect((await send("/incidents", { ...current, method: "POST", body: {} })).status).toBe(403);
  expect((await send("/auth/logout", { ...current, method: "POST" })).status).toBe(204);
  expect((await send("/auth/me", current)).status).toBe(401);
  active = false;
  const retry = await bootstrap(send);
  expect((await send("/auth/guest", { ...retry, method: "POST" })).status).toBe(503);
});

it("rejects missing and foreign origins, mismatched sessions and insecure cookies", async () => {
  const send = harness();
  const a = await bootstrap(send);
  const b = await bootstrap(send);
  for (const options of [
    { source: "" },
    { source: origin + ".invalid" },
    { token: b.token },
    { token: null },
  ]) {
    const result = await send("/auth/login", { ...a, body: {}, ...options });
    expect(result.status).toBe(403);
    expect(result.data).toMatchObject({ code: "csrf_failed", requestId: result.requestId });
  }
  expect((await send("/auth/csrf", { secure: false })).header).toBeUndefined();
});
it("returns structured 400, 413, 422 and 404 responses without echoing inputs", async () => {
  const send = harness();
  const auth = await bootstrap(send);
  for (const [body, status] of [
    ['{"private":', 400],
    ["x".repeat(65537), 413],
    [{ private: "x" }, 422],
  ]) {
    const result = await send("/auth/login", { ...auth, body });
    expect(result.status).toBe(status);
    expect(result.data.requestId).toEqual(result.requestId);
    expect(JSON.stringify(result.data)).not.toContain("private");
  }
  expect((await send("/unknown")).status).toBe(404);
});
