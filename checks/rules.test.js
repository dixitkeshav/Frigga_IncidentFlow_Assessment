import test from "node:test";
import assert from "node:assert/strict";
import { transition } from "../server/incidents/transitions.js";
import { createInput, editInput, filters, moveInput, key } from "../server/incidents/validation.js";
import { config } from "../server/config.js";
import { token, csrf } from "../server/middleware/csrf.js";
import { diagnostic } from "../server/diagnostics.js";

test("preserve valid limits and reject unbounded or repeated query inputs", () => {
  expectInvalid(() => filters({ status: ["Open", "Monitoring"] }));
  for (const query of [
    { page: "10001" },
    { limit: "0" },
    { limit: "101" },
    { page: "1.5" },
    { sort: "title" },
    { q: "s".repeat(101) },
  ])
    expectInvalid(() => filters(query));
  assert.equal(filters({ q: "a".repeat(100), page: "10000", limit: "100" }).page, 10000);
});
function expectInvalid(action) {
  assert.throws(action, { status: 422 });
}
test("incident payload lengths, enums and protected fields are enforced", () => {
  const input = { title: "t".repeat(150), description: "d".repeat(5000), severity: "SEV4" };
  assert.equal(createInput(input).description.length, 5000);
  for (const extra of [
    { title: input.title + "!" },
    { description: input.description + "!" },
    { severity: "SEV0" },
    { description: "   " },
    { teamId: "foreign" },
    { assigneeId: [] },
  ]) {
    expectInvalid(() => createInput({ ...input, ...extra }));
  }
  const move = { target: "Resolved", expectedVersion: 1, reason: "a".repeat(1000) };
  assert.deepEqual(moveInput(move), move);
  expectInvalid(() => moveInput({ ...move, reason: move.reason + "!" }));
  expectInvalid(() => editInput({ expectedVersion: 1, status: "Resolved" }));
});
test("reject invalid UUIDs even when formatted as five groups", () => {
  assert.equal(key("AF6341A0-7B8B-4325-9532-F5EB50AE7848"), "af6341a0-7b8b-4325-9532-f5eb50ae7848");
  expectInvalid(() => key("00000000-0000-0000-0000-000000000000"));
  expectInvalid(() => key(["af6341a0-7b8b-4325-9532-f5eb50ae7848"]));
});

test("database diagnostics distinguish DNS failures and redact driver details", () => {
  const message = "private connection string";
  const dns = diagnostic({ syscall: "querySrv", code: "ECONNREFUSED", message });
  assert.match(dns, /DNS resolver refused/);
  assert.match(diagnostic({ code: 18, message }), /authentication/);
  for (const result of [dns, diagnostic({ message }), diagnostic({ code: 18, message })]) {
    assert.ok(!result.includes(message));
  }
});

test("unsafe methods require both origin and session token", () => {
  const session = {};
  const origin = "https://example.org";
  const check = csrf(origin);
  const send = (source, value) =>
    check(
      {
        method: "POST",
        session,
        get: (name) => (name === "Origin" ? source : value),
      },
      {},
      () => true,
    );
  const valid = token(session);
  assert.equal(send(origin, valid), true);
  assert.throws(() => send(undefined, valid), { status: 403 });
  assert.throws(() => send(origin + ".invalid", valid), { status: 403 });
  assert.throws(() => send(origin, token({})), { status: 403 });
  assert.throws(() => send(origin, undefined), { status: 403 });
});

test("resolution records a timestamp and reopening clears it", () => {
  assert.ok(transition("Monitoring", "Resolved", "fixed").resolvedAt instanceof Date);
  assert.equal(transition("Resolved", "Investigating", "recurred").resolvedAt, null);
});

const states = ["Open", "Investigating", "Monitoring", "Resolved"];
const allowed = [[1], [2, 3], [1, 3], [1]];
for (const [i, from] of states.entries()) {
  for (const [j, target] of states.entries()) {
    test(from + " to " + target, () => {
      const move = (reason) => transition(from, target, reason);
      if (!allowed[i].includes(j)) return assert.throws(() => move("why"), { status: 409 });
      if (i === 3 || j === 3) assert.throws(() => move("  "), { status: 422 });
      assert.equal(move("why").status, target);
    });
  }
}

test("reject protected fields, unsafe selectors and invalid versions", () => {
  const body = { title: " Test ", description: "Impact", severity: "SEV1" };
  assert.equal(createInput(body).title, "Test");
  for (const field of ["status", "teamId", "reporterId", "$set", "version"]) {
    assert.throws(() => createInput({ ...body, [field]: "x" }));
  }
  assert.throws(() => editInput({ expectedVersion: "1", title: "x" }));
  assert.throws(() => filters({ status: { $ne: "Resolved" } }));
  assert.throws(() => filters({ limit: "101" }));
});

test("fail closed on missing configuration and insecure production", () => {
  assert.throws(() => config({}));
  assert.throws(() =>
    config({
      NODE_ENV: "production",
      APP_ORIGIN: "http://localhost:3000",
      SESSION_SECRET: "x".repeat(32),
      MONGODB_URI: "mongodb://localhost/demo",
    }),
  );
});
