import { afterEach, test, expect, vi } from "vitest";
import { cleanup, render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import App from "../App";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});
test("logout removes this account's pending incident but keeps unrelated storage", async () => {
  sessionStorage.setItem("incidentflow:team:user", "private");
  sessionStorage.setItem("other", "keep");
  mount("Responder", "/", (url) =>
    url.endsWith("/auth/logout") ? new Response(null, { status: 204 }) : null,
  );
  await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
  await screen.findByLabelText("Email");
  expect(sessionStorage.getItem("incidentflow:team:user")).toBeNull();
  expect(sessionStorage.getItem("other")).toBe("keep");
});
test("a damaged saved draft does not crash the creation page", async () => {
  sessionStorage.setItem("incidentflow:team:user", JSON.stringify({ key: "bad" }));
  mount("Responder", "/incidents/new");
  expect((await screen.findByLabelText("Title")).readOnly).toBe(false);
});
test("reload after a lost response retries the original draft and key", async () => {
  const key = crypto.randomUUID();
  const body = { title: "Outage", description: "Details", severity: "SEV2", assigneeId: null };
  sessionStorage.setItem("incidentflow:team:user", JSON.stringify({ key, body }));
  const fetcher = mount("Responder", "/incidents/new", (url, opts) =>
    opts.method === "POST" ? Response.json(item) : null,
  );
  await userEvent.click(await screen.findByRole("button", { name: "Retry submission" }));
  await screen.findByText("Incident created");
  const options = fetcher.mock.calls.find(([, o]) => o.method === "POST")[1];
  expect(options.headers["Idempotency-Key"]).toBe(key);
  expect(JSON.parse(options.body)).toEqual(body);
  expect(sessionStorage.getItem("incidentflow:team:user")).toBeNull();
});
const item = {
  _id: "a".repeat(24),
  title: "Timeout",
  description: "Slow",
  severity: "SEV1",
  status: "Open",
  version: 2,
  allowedActions: ["Investigating"],
  createdAt: "2026-01-02",
  updatedAt: "2026-01-02",
};
function mount(role, path = "/", respond = () => undefined) {
  const fetcher = vi.fn(async (url, opts) => {
    const custom = await respond(url, opts);
    if (custom) return custom;
    const routes = {
      "/auth/me": { _id: "user", teamId: "team", role, displayName: "Alex" },
      "/auth/csrf": { csrfToken: "token" },
      "/responders": [],
      ["/incidents/" + item._id]: item,
      ["/incidents/" + item._id + "/events?page=1"]: [],
      "/incidents": {
        items: [item],
        page: 1,
        limit: 20,
        total: 1,
        active: 1,
        byStatus: { Resolved: 0 },
        bySeverity: { SEV1: 1 },
      },
    };
    const result = routes[url.split("/api/v1")[1]];
    return Response.json(result ?? { message: "unexpected request" }, {
      status: result ? 200 : 500,
    });
  });
  vi.stubGlobal("fetch", fetcher);
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  return fetcher;
}
test("keyboard navigation reaches labelled filters and changes page without losing filters", async () => {
  const user = userEvent.setup();
  const fetcher = mount("Viewer", "/?status=Open&limit=1", (url) => {
    if (!url.includes("/incidents?")) return null;
    const page = url.endsWith("page=2") ? 2 : 1;
    return Response.json({
      items: [{ ...item, title: "Row " + page }],
      page,
      limit: 1,
      total: 2,
      active: 2,
      bySeverity: { SEV1: 2 },
      byStatus: { Resolved: 0 },
    });
  });
  await screen.findByText("Row 1");
  expect(screen.getByRole("main")).toBe(document.activeElement);
  const box = screen.getByRole("searchbox", { name: "Search incidents" });
  box.focus();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Search" }));
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Status" }));
  await user.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("Row 2");
  expect(screen.getByRole("button", { name: "Next" }).disabled).toBe(true);
  expect(fetcher.mock.calls.some(([url]) => url.endsWith("?status=Open&limit=1&page=2"))).toBe(
    true,
  );
});
test("loading and stale responses do not overwrite a newer filter", async () => {
  let release;
  const delayed = new Promise((resolve) => {
    release = resolve;
  });
  const fetcher = mount("Viewer", "/", (url) =>
    url.endsWith("/incidents")
      ? delayed
      : url.includes("status=Monitoring")
        ? Response.json({
            items: [],
            page: 1,
            total: 0,
            limit: 20,
            active: 0,
            byStatus: { Resolved: 0 },
            bySeverity: {},
          })
        : null,
  );
  const status = await screen.findByLabelText("Status");
  expect(screen.getByText("Loading…")).toBeTruthy();
  await userEvent.selectOptions(status, "Monitoring");
  await screen.findByText("No matching incidents");
  expect(fetcher.mock.calls.find(([url]) => url.endsWith("/incidents"))[1].signal.aborted).toBe(
    true,
  );
  release(Response.json({ items: [item] }));
  await delayed;
  expect(screen.queryByText(item.title)).toBeNull();
});
test("viewer can filter and open details without write controls", async () => {
  const user = userEvent.setup();
  mount("Viewer", "/", (url) =>
    url.endsWith("?status=Resolved")
      ? Response.json({
          items: [],
          page: 1,
          limit: 20,
          total: 0,
          active: 0,
          byStatus: { Resolved: 0 },
          bySeverity: {},
        })
      : null,
  );
  await screen.findByText("Timeout");
  expect(screen.queryByText("New incident")).toBeNull();
  await user.selectOptions(screen.getByLabelText("Status"), "Resolved");
  await screen.findByText("No matching incidents");
  await user.click(screen.getByText("Clear filters"));
  await user.click(await screen.findByText("Timeout"));
  await screen.findByText("Slow");
  expect(screen.queryByText("Edit incident")).toBeNull();
});
test("create locks submission and reuses the key after network failure", async () => {
  let calls = [];
  mount("Responder", "/incidents/new", (url, opts) => {
    if (opts.method === "POST") {
      calls.push(opts);
      if (calls.length === 1) throw Error("offline");
      return Response.json(item);
    }
  });
  const title = await screen.findByLabelText("Title");
  fireEvent.change(title, { target: { value: "Timeout" } });
  fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Slow" } });
  fireEvent.submit(title.form);
  fireEvent.submit(title.form);
  await screen.findByRole("alert");
  expect(calls).toHaveLength(1);
  fireEvent.submit(title.form);
  await screen.findByText("Incident created");
  expect(calls[0].headers["Idempotency-Key"]).toBeTruthy();
  expect(calls[1].headers["Idempotency-Key"]).toBe(calls[0].headers["Idempotency-Key"]);
  expect(calls[1].headers["X-CSRF-Token"]).toBe("token");
});
test("edit sends expectedVersion and surfaces stale writes", async () => {
  const fetcher = mount("Responder", "/incidents/" + item._id + "/edit", (_, opts) =>
    opts.method === "PATCH" ? Response.json({ code: "stale_version" }, { status: 409 }) : null,
  );
  const title = await screen.findByLabelText("Title");
  fireEvent.change(title, { target: { value: "Changed" } });
  fireEvent.submit(title.form);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/changed/i));
  expect(JSON.parse(fetcher.mock.calls.find(([, o]) => o.method === "PATCH")[1].body)).toEqual({
    title: "Changed",
    expectedVersion: 2,
  });
});

test("login uses the bootstrap token and logout uses the rotated token", async () => {
  const user = userEvent.setup();
  const fetcher = mount(null, "/", (url) => {
    if (url.endsWith("/auth/me")) return Response.json({ code: "login_required" }, { status: 401 });
    if (url.endsWith("/auth/login"))
      return Response.json({ user: { role: "Viewer", displayName: "Lee" }, csrfToken: "rotated" });
    if (url.endsWith("/auth/logout")) return new Response(null, { status: 204 });
  });
  await user.type(await screen.findByLabelText("Email"), "lee@example.com");
  await user.type(screen.getByLabelText("Password"), "sample{Enter}");
  await user.click(await screen.findByRole("button", { name: "Sign out" }));
  await screen.findByLabelText("Email");
  expect(
    fetcher.mock.calls
      .filter(([, o]) => o.method === "POST")
      .map(([, o]) => o.headers["X-CSRF-Token"]),
  ).toEqual(["token", "rotated"]);
});
test("expired sessions return to login", async () => {
  mount("Responder", "/", (url) =>
    url.endsWith("/incidents") ? Response.json({ code: "login_required" }, { status: 401 }) : null,
  );
  await screen.findByText(/session ended/);
  expect(screen.queryByText("New incident")).toBeNull();
});
test("resolution requires a reason and sends the version", async () => {
  const user = userEvent.setup();
  const fetcher = mount("Responder", "/incidents/" + item._id, (url) => {
    if (url.endsWith("/transitions")) return Response.json(item);
    if (url.endsWith(item._id))
      return Response.json({ ...item, status: "Monitoring", allowedActions: ["Resolved"] });
  });
  const reason = await screen.findByLabelText("Resolution summary");
  expect(reason.required).toBe(true);
  await user.type(reason, "Recovered");
  await user.click(screen.getByText("Update status"));
  await screen.findByText("Status updated");
  expect(
    JSON.parse(fetcher.mock.calls.find(([url]) => url.endsWith("/transitions"))[1].body),
  ).toEqual({ target: "Resolved", expectedVersion: 2, reason: "Recovered" });
});
test("dashboard allows retry and keyboard search", async () => {
  let first = true;
  const user = userEvent.setup();
  const fetcher = mount("Viewer", "/", (url) => {
    if (url.endsWith("/incidents") && first) {
      first = false;
      throw Error("network");
    }
  });
  await user.click(await screen.findByRole("button", { name: "Retry" }));
  await screen.findByText("Timeout");
  await user.type(screen.getByRole("searchbox"), "api delay{Enter}");
  await waitFor(() =>
    expect(fetcher.mock.calls.some(([url]) => url.endsWith("?q=api+delay"))).toBe(true),
  );
});
