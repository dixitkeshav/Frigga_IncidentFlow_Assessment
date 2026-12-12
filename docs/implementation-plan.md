# IncidentFlow | 72-hour implementation plan

## Context

Target repository [dixitkeshav/Frigga_IncidentFlow_Assessment](https://github.com/dixitkeshav/Frigga_IncidentFlow_Assessment). This supersedes the preliminary design. The scratch workspace and empty ~/Frigga_Assessment are outside Git. No indexed or matching accessible checkout was confirmed and remote contents remain unverified. Treat files as proposed additions based on the owner's greenfield description. After approval verify the remote, status, staged and unstaged diffs, README, assignment rubric, manifests and any local instructions before scaffolding. Preserve existing work and revisit conflicts before editing.

Deliver one same-origin React application served by a modular Express monolith with Atlas persistence. Use JavaScript ES modules and one npm package and lockfile. Scope includes seeded team access, dashboard, incident management and history. Defer registration, password recovery, deletion, paging integrations, realtime updates and custom workflows.

## 1. Foundation · hours 0–6

- package.json and package-lock.json define compatible pinned resolutions, supported Node LTS, dev:client, dev:server, build, start, seed, check:db, lint, format:check and test scripts. Run dev servers in separate terminals.
- Runtime dependencies are react, react-dom, react-router-dom, express, mongoose, express-session, connect-mongo, express-rate-limit and helmet. Use Node crypto for scrypt, random tokens and SHA-256, native fetch and HTML/CSS bars. No separate CORS package for same-origin hosting.
- Development dependencies are vite, @vitejs/plugin-react, tailwindcss, @tailwindcss/vite, vitest, supertest, jsdom, @testing-library/react, @testing-library/dom, @testing-library/user-event, @testing-library/jest-dom, eslint, @eslint/js, globals, eslint-plugin-react-hooks and prettier. Use a dedicated transaction-capable test database.
- .env.example documents placeholders for MONGODB_URI, TEST_MONGODB_URI, SESSION_SECRET, APP_ORIGIN, TRUST_PROXY, NODE_ENV, PORT, DEMO_VIEWER_PASSWORD and DEMO_RESPONDER_PASSWORD. .gitignore excludes real env files except the example, dependencies, builds, coverage and logs. eslint.config.js, .prettierrc.json and .prettierignore define lint and formatting.
- vite.config.js sets client root, Tailwind plugin, /api proxy and dist output. vitest.config.js separates Node and jsdom suites. server/config.js validates environment and keeps secrets server-only. server/app.js composes middleware, API and production static fallback. server/index.js manages startup and shutdown. server/middleware/errors.js maps errors and request IDs.

Accept when a clean install works, missing secrets stop startup, unknown API paths return JSON, deep links load the SPA after build and no secrets appear in client assets.

## 2. Persistence and demo setup · hours 6–15

- server/db.js connects Mongoose and gates readiness. server/scripts/check-db.js verifies topology, indexes and a two-collection transaction with an intentional abort and readback in an isolated database on the selected cluster. Verify commit as well. Clean up probes. Standalone MongoDB is unsupported. Require a replica set or supported sharded deployment. Check actual Atlas capability before relying on it.
- server/auth/User.js stores unique normalized email, display name, salted scrypt hash and parameters, teamId, role and active flag. Mongo session store manages session expiry. No client-supplied role or team.
- server/incidents/Incident.js stores teamId, title, description, severity, status, reporterId, nullable assigneeId, version, timestamps, nullable resolvedAt, createKey and requestHash. Unique compound index on teamId, reporterId and createKey. Index teamId with createdAt and _id, plus teamId with status and createdAt.
- server/incidents/Event.js stores teamId, incidentId, version, actorId, event type, changed values, reason and UTC timestamp. Unique incidentId plus version. No history mutation endpoints.
- server/scripts/seed.js uses deterministic fixture keys and the incident service once available. Create a Viewer and Responder with environment-provided passwords and eight sample incidents covering every status and severity with valid history. Restrict to explicit demo/dev database names. Never clear data or overwrite credentials on rerun.

Accept when both accounts can sign in after phase 3, reseeding twice after phase 4 leaves IDs and event counts unchanged, invalid credentials never enter logs and failed topology checks block writes. Verify indexes exist before accepting traffic.

## 3. Authentication and deployment · hours 15–25

- server/auth/routes.js exposes GET /api/v1/auth/csrf, POST /auth/login, GET /auth/me, POST /auth/logout and GET /responders, all under /api/v1. server/auth/service.js verifies hashes, rotates sessions and returns safe account fields. server/middleware/session.js applies Mongo-backed sessions and checks active membership on each request. server/middleware/access.js enforces role and team. server/middleware/csrf.js verifies exact configured Origin and a random session-bound X-CSRF-Token on every unsafe method including login. Bootstrap through the CSRF endpoint and refresh token after rotation.
- Host production UI and API under one HTTPS origin with Secure, HttpOnly, SameSite=Lax, host-only cookies, path / and eight-hour expiry. Configure trusted proxy hops only for the real ingress. Use Vite proxy locally. Default to no cross-origin access. If hosting separates origins require explicit allowlist, credentialed fetch, Vary Origin and OPTIONS handling. Cross-site cookies require SameSite=None and Secure and may be blocked, so prefer same-origin proxying. Retain CSRF checks.
- Viewer reads only. Responder also creates, edits, assigns and transitions within team. Return active responder IDs and names only.

Accept when login survives reload over HTTPS, logout invalidates server session, disabled or expired users lose access, role changes apply immediately, invalid login is generic and throttled, foreign origins and missing tokens fail, Viewer writes return 403 and foreign record IDs return 404.

## 4. REST and audit integrity · hours 25–41

All paths below are relative to /api/v1. server/incidents/routes.js parses HTTP and returns safe projections. server/incidents/validation.js allowlists inputs. server/incidents/service.js applies authorization, idempotency and transactions. server/incidents/transitions.js owns the matrix.

- POST /incidents requires Idempotency-Key (UUID) per logical draft. Derive actor and team, normalize input, hash canonical create fields and persist key and hash with the incident. Default Open, version 1. Return 201. On retry or unique-key race, read the winning record outside the failed transaction, return 200 and the same ID for matching input or 409 for changed input. Do not collapse intentionally identical reports with different keys.
- GET /incidents/:id returns details and allowed actions. GET /incidents/:id/events pages newest first by version. PATCH /incidents/:id allows title, description, severity and active team responder or null. Resolved records lock ordinary edits.
- POST /incidents/:id/transitions accepts target and reason. Open → Investigating. Investigating → Monitoring or Resolved. Monitoring → Investigating or Resolved. Resolved → Investigating. Require nonblank summary on resolution and reason on reopening. Set or clear resolvedAt respectively.
- For PATCH and transitions require expectedVersion. Use team, ID and version in update predicate. Reject no-op edits. Increment once and insert one event. For every creation or change use Mongoose connection.transaction with sequential operations on the same session. No external effects inside retryable callbacks. Never fall back to separate writes.
- Trim title to 1–150 characters, description up to 5000, reason up to 1000, severity SEV1 (highest) through SEV4. Validate IDs, enums and scalar types. Reject unknown keys, Mongo operators and protected fields. Limit JSON to 64 KiB.
- Errors return code, safe message, requestId and optional field errors. Map malformed JSON to 400, unauthenticated 401, forbidden 403, absent 404, stale or invalid transition 409, oversized 413, validation 422, throttling 429, unavailable database 503 and unexpected 500. Exclude secrets, incident text and stack traces from logs and error responses.

Accept when parallel duplicate creates yield one incident and one event, changed payload with reused key fails, concurrent edits yield one winner and one conflict, invalid transitions leave no changes, forced event failure rolls back creation and edits, and reopening preserves prior resolutions.

## 5. Dashboard and React flows · hours 41–58

- server/incidents/query.js backs GET /incidents. Apply team scope first, literal escaped case-insensitive title/description search up to 100 characters, status, severity and assignee including unassigned. Use one aggregation with facets for items, count, status totals and severity distribution across all matches before pagination. Sort by createdAt, updatedAt or severity, either direction, with _id tie-break. Default newest first, page 1, 20 rows, maximum 100. Cap page and reject invalid query types. Literal search suits assignment volume.
- client/index.html, client/src/main.jsx, App.jsx and styles.css mount React, protected routes and Tailwind. Remaining client paths relative to client/src. api.js handles credentials, CSRF and normalized errors. auth/SessionProvider.jsx and auth/Login.jsx restore identity and handle sign-in and logout.
- incidents/Dashboard.jsx synchronizes URL search, filters, sort and page, resets page on filter changes and ignores stale responses. incidents/Summary.jsx shows total, active (all unresolved), resolved and labeled severity counts and bars. incidents/Form.jsx supports create/edit and keeps one UUID across network retries for a draft, including sessionStorage recovery scoped to user. Reconcile uncertain outcomes before issuing a fresh key. incidents/Detail.jsx handles assignment and transitions. incidents/Timeline.jsx renders plain text history.

Accept when pagination leaves statistics unchanged, filtered cards match all matching rows, zero results show zero counts, back navigation restores filters and ties sort consistently. Both roles can access direct links. Viewer sees no write controls. Responder can create, edit, assign, resolve and reopen. Keyboard-accessible forms show inline errors, retries preserve drafts, conflicts offer refresh and logout clears private state.

## Verification · throughout, hours 58–68 for integration

Write failing tests before each feature. server/tests/setup.js guards against non-test databases and isolates fixtures. Under server/tests use transitions.test.js for all 16 pairs and reasons, auth.test.js for cookies, CSRF, roles and isolation, incidents.test.js for validation, retry races, version conflicts and rollback, query.test.js for search, sort, pagination and statistics, seed.test.js for repeatability. Use Vitest and Supertest against real transaction-capable Mongo. client/src/tests/setup.js loads jest-dom. Login.test.jsx, Dashboard.test.jsx and IncidentFlow.test.jsx in that directory use React Testing Library and user-event for session expiry, filters, error states, permissions and lifecycle.

Run npm ci, npm run check:db, npm run seed twice on demo data, npm run lint, npm run format:check, npm test (Vitest run), npm run build and npm start. Require all checks green. Manually verify HTTPS login, reload, protected deep link, failed CSRF, both roles, independent team fixtures, retry after lost response, timeline, mobile layout and logout. Record evidence and distinguish local tests from actual hosted checks.

## Handoff and reserve · hours 68–72

README.md documents setup, Node version, demo provisioning without passwords, architecture, endpoint and transition tables, test isolation, Atlas requirements, HTTPS proxy and cookie configuration, known limitations and verification results. Reserve remaining time for fixes. No external deployment or production data changes without authorization. Roll back to the prior build or disable the first deployment, retain history, invalidate affected sessions and remove only identified test fixtures.

References: [MongoDB transaction requirements](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/), [Mongoose transactions](https://mongoosejs.com/docs/transactions.html), [credentialed CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS).

## Implementation record

This section was added after the approved plan. The original plan above is preserved as written.
The implementation kept one package, Express application, React client, and MongoDB replica-set transactions. React pages were consolidated into App.jsx, Dashboard.jsx, Form.jsx, and Detail.jsx instead of the proposed additional component files. Custom CSS replaced the proposed Tailwind setup, and unused Tailwind dependencies were removed. Tests were grouped into rules, service, HTTP, API, and React suites instead of the proposed filenames. These changes kept the planned behavior while reducing files and unused tooling. The CodeZero activity record and subsequent standalone review are described separately in codezero-development-log.md.
