import { createContext, useContext } from "react";
export const Team = createContext(null);
export const useTeam = () => useContext(Team);
export const levels = ["SEV1", "SEV2", "SEV3", "SEV4"];
export const states = ["Open", "Investigating", "Monitoring", "Resolved"];
export function nameOf(id, people) {
  return !id
    ? "Unassigned"
    : people.find((p) => p._id === id)?.displayName || "Member · " + id.slice(-6);
}
export function Label({ value }) {
  return <span className={"tag " + value}>{value}</span>;
}
export function Stamp({ date }) {
  return (
    <time dateTime={date}>
      {new Date(date).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })}
    </time>
  );
}
export function Message({ error, retry }) {
  return error ? (
    <div role="alert">
      {error.message}{" "}
      {retry && (
        <button type="button" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  ) : null;
}
export function Loading({ request }) {
  return request.error ? (
    <Message {...request} />
  ) : (
    <p role="status" className="loading">
      Loading…
    </p>
  );
}
export function Save({ task, children }) {
  return (
    <button className="primary" disabled={task.pending}>
      {task.pending ? "Saving…" : children}
    </button>
  );
}
export function People({ people, current }) {
  return (
    <>
      <option value="unassigned">Unassigned</option>
      {current && !people.some((p) => p._id === current) && (
        <option value={current}>{nameOf(current, people)}</option>
      )}
      {people.map((p) => (
        <option key={p._id} value={p._id}>
          {p.displayName}
        </option>
      ))}
    </>
  );
}
export function Brand() {
  return (
    <span className="brand">
      <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="#5ce3bc" />
        <path
          d="M5 19h6l4-10 6 18 4-12 2 4h4"
          fill="none"
          stroke="#092b33"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
      </svg>
      IncidentFlow
    </span>
  );
}
