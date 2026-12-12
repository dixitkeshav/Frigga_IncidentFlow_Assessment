import { useState, useEffect, useRef } from "react";

let csrf;
const messages = {
  stale_version: "This incident changed. Reload the latest version before trying again.",
  invalid_credentials: "Email or password is incorrect.",
  csrf_failed: "Session expired. Sign in again.",
  too_many_attempts: "Too many attempts. Please wait before trying again.",
  incident_not_found: "This incident is unavailable.",
  no_changes: "No changes to save.",
  idempotency_conflict:
    "This draft was already submitted with different details. Check the dashboard before creating another.",
  invalid_assignee: "Select an active responder.",
  demo_unavailable: "The preview is temporarily unavailable. Please try again later.",
};
export async function api(path, { method = "GET", body, key, signal } = {}) {
  const headers = { Accept: "application/json" };
  if (method !== "GET") {
    if (!csrf || path === "/auth/login" || path === "/auth/guest")
      csrf = (await api("/auth/csrf")).csrfToken;
    headers["X-CSRF-Token"] = csrf;
    if (body) headers["Content-Type"] = "application/json";
    if (key) headers["Idempotency-Key"] = key;
  }
  let response, data;
  try {
    response = await fetch("/api/v1" + path, {
      method,
      headers,
      body: JSON.stringify(body),
      credentials: "same-origin",
      signal,
    });
    if (response.status !== 204) data = await response.json();
  } catch {
    throw new Error("Cannot reach the API. Check your connection and try again.");
  }
  if (!response.ok) {
    if (response.status === 403 && data.code === "responder_required" && !signal?.aborted) {
      window.dispatchEvent(new Event("responder-revoked"));
    }
    if (response.status === 401 || data.code === "csrf_failed") {
      csrf = undefined;
      if (!signal?.aborted && path !== "/auth/login" && path !== "/auth/me")
        window.dispatchEvent(new Event("session-expired"));
    }
    throw Object.assign(
      new Error(
        messages[data.code] ||
          [data.field, data.message || "Request failed. Please try again."]
            .filter(Boolean)
            .join(" — "),
      ),
      { status: response.status, code: data.code },
    );
  }
  if (path === "/auth/logout") csrf = undefined;
  if (data?.csrfToken) csrf = data.csrfToken;
  return data;
}

export function useLoad(path) {
  const [revision, reload] = useState(0);
  const [result, set] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    const finish = (value) => {
      if (!controller.signal.aborted) set({ path, revision, ...value });
    };
    api(path, { signal: controller.signal }).then(
      (data) => finish({ data }),
      (error) => finish({ error }),
    );
    return () => controller.abort();
  }, [path, revision]);
  return {
    ...(result.path === path && result.revision === revision ? result : {}),
    retry: () => reload((x) => x + 1),
  };
}

export function useSubmit(action) {
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState();
  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError(null);
    try {
      await action(new FormData(event.currentTarget));
    } catch (e) {
      setError(e);
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return { pending, error, submit };
}
