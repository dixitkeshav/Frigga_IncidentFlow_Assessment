# IncidentFlow architecture

IncidentFlow is a React client and a Node.js/Express API in one npm project. Vite proxies `/api` during development. Express serves the built client and API from one origin after `npm run build`.

```mermaid
flowchart LR
  Browser[React client] -->|session cookie, CSRF token| Express[Express API]
  Express --> Auth[Session and authorization]
  Auth --> Controllers[Controllers and validation]
  Controllers --> Services[Incident and authentication services]
  Services --> Mongo[(MongoDB Atlas replica set)]
  Mongo --> Users[Users]
  Mongo --> Incidents[Incidents]
  Mongo --> Events[Audit events]
  Mongo --> Sessions[Sessions]
```

## Request and identity flow

`server/app.js` mounts request IDs, Helmet, Mongo-backed sessions, CSRF verification, JSON parsing, and routes. Login verifies a salted scrypt hash, regenerates the session, and rotates the CSRF token. Each protected request reloads the active user by session user ID and team ID. The Viewer role reads. The Responder role can create, edit, assign, and transition incidents. Incident lookups include the team ID. Logout destroys the session. Cookies are HttpOnly and SameSite=Lax, with Secure enabled in production. Unsafe requests require the configured Origin and CSRF token.

## Persistence and workflow

`User` has unique email, display name, team, role, active flag, and password hash. `Incident` has team and reporter IDs, optional assignee, content, severity, status, resolution time, version, timestamps, and private idempotency fields. `Event` has incident, team, actor, version, change details, reason, and creation time. A unique incident/version index protects audit order. The session store has its own expiry index.

The transition graph in `server/incidents/transitions.js` permits Open → Investigating, Investigating → Monitoring or Resolved, Monitoring → Investigating or Resolved, and Resolved → Investigating. Resolution and reopening require a reason. Reopening clears the current resolution timestamp while previous resolution events remain in history.

Creation writes an incident and event in one transaction. Its team, reporter, and request key form a unique index, and a normalized payload hash distinguishes a replay from a conflicting reuse. Updates require `expectedVersion` and match team, ID, and version. The incident update and event insert share a transaction. Failed audit writes roll back the incident change.

## Query and deployment choices

The dashboard applies team scope and optional filters before a facet computes paged rows, totals, status counts, and severity counts. Search escapes user text and uses a case-insensitive regular expression over title and description. That scan suits the assessment's small data set. Large collections would need query-plan measurement and a search index. Deep offset paging is capped. The login limiter is per process, so multi-instance deployment needs a shared limiter. Atlas or another transaction-capable replica set is required. The server opens its listener after connection, indexes, and a transactional read succeed.
