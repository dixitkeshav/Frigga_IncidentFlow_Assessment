import { useState, useEffect } from "react";
import { Routes, Route, Link, useLocation, Navigate, useNavigate } from "react-router-dom";
import { api, useLoad, useSubmit } from "./api";
import { Team, Brand, Loading, Message } from "./ui";
import Dashboard from "./incidents/Dashboard";
import Detail from "./incidents/Detail";
import Form, { clearDraft, draftKey } from "./incidents/Form";

function Login({ onLogin, expired }) {
  const task = useSubmit(async (fields) => {
    const { user } = await api("/auth/login", { method: "POST", body: Object.fromEntries(fields) });
    onLogin(user);
  });
  const preview = useSubmit(async () => {
    const { user } = await api("/auth/guest", { method: "POST" });
    onLogin(user);
  });
  return (
    <main className="login">
      <section className="hero">
        <Brand />
        <div>
          <p className="headline">
            Incident response,
            <br />
            in one place.
          </p>
          <p>
            Track impact, coordinate with your team and follow each incident through resolution.
          </p>
        </div>
        <svg viewBox="0 0 600 180" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d="M0 70H110Q144 70 160 46T194 70L225 124 270 10 315 150 353 48 380 85Q396 105 418 81T465 70H600"
              transform={"translate(0 " + i * 4 + ")"}
              fill="none"
              stroke="#58e3be"
              opacity={1 - i / 13}
            />
          ))}
        </svg>
      </section>
      <div className="login-panel">
        <form className="stack" onSubmit={task.submit}>
          <h1>Sign in</h1>
          <p>
            {expired
              ? "Your session ended. Sign in to continue."
              : "Use your team account to continue."}
          </p>
          <label>
            Email
            <input type="email" name="email" required autoComplete="username" maxLength={254} />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              required
              autoComplete="current-password"
              maxLength={256}
            />
          </label>
          <Message error={task.error} />
          <button className="primary" disabled={task.pending}>
            {task.pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <form className="stack" onSubmit={preview.submit}>
          <p>Just looking? Open a read-only preview.</p>
          <Message error={preview.error} />
          <button type="submit" disabled={preview.pending}>
            {preview.pending ? "Opening preview…" : "Explore without signing in"}
          </button>
        </form>
      </div>
    </main>
  );
}

function Workspace({ user, onLogout }) {
  const people = useLoad("/responders");
  const [revoked, setRevoked] = useState(false);
  const write = user.role === "Responder" && !user.guest && !revoked;
  useEffect(() => {
    const revoke = () => setRevoked(true);
    window.addEventListener("responder-revoked", revoke);
    return () => window.removeEventListener("responder-revoked", revoke);
  }, []);
  const location = useLocation();
  const navigate = useNavigate();
  const logout = useSubmit(async () => {
    await api("/auth/logout", { method: "POST" });
    clearDraft(draftKey(user));
    navigate("/", { replace: true });
    onLogout();
  });
  useEffect(() => {
    document.getElementById("main")?.focus();
  }, [location.pathname]);
  return (
    <Team.Provider value={{ user, write, people: people.data || [], peopleRequest: people }}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header>
        <nav>
          <Link to="/">
            <Brand />
          </Link>
          <div className="identity">
            <strong>{user.displayName}</strong>
            <small>{user.guest ? "Read-only preview" : revoked ? "Viewer" : user.role}</small>
          </div>
          <form onSubmit={logout.submit}>
            <button disabled={logout.pending}>{user.guest ? "Exit preview" : "Sign out"}</button>
          </form>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        {revoked && <p role="alert">Your access is now read-only. The change was not saved.</p>}
        <Message error={logout.error} />
        {people.error && <Message {...people} />}
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/incidents/new" element={write ? <Form /> : <Navigate to="/" replace />} />
          <Route path="/incidents/:id" element={<Detail key={location.key} />} />
          <Route
            path="/incidents/:id/edit"
            element={write ? <Detail edit key={location.key} /> : <Navigate to="/" replace />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </Team.Provider>
  );
}

export default function App() {
  const session = useLoad("/auth/me");
  const [account, set] = useState();
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    function expire() {
      set(null);
      setExpired(true);
    }
    window.addEventListener("session-expired", expire);
    return () => window.removeEventListener("session-expired", expire);
  }, []);
  const user = account === undefined ? session.data : account;
  if (user)
    return (
      <Workspace
        user={user}
        onLogout={() => {
          set(null);
          setExpired(false);
        }}
      />
    );
  if (account === undefined && session.error?.status !== 401)
    return (
      <main>
        <Loading request={session} />
      </main>
    );
  return <Login expired={expired} onLogin={set} />;
}
