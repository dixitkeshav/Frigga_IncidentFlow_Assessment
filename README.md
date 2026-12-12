# IncidentFlow

IncidentFlow lets teams report, assign and resolve incidents with a versioned activity history.
It addresses the problem of scattered incident reports and unclear ownership for small response teams.
Viewers can inspect current incidents and history. Responders can record, assign, update and resolve
them while the audit trail preserves who changed what.
This project was built for the **Frigga Cloud Software Developer Intern Assessment** by **Keshav Dixit**.
The project owner confirmed the application works locally after Activity 4. See the
[development log](docs/codezero-development-log.md) for the verification results, dependency
updates and checks that require network access. See the [final verification matrix](docs/verification-matrix.md)
for current evidence and limitations. The [live app](https://incidentflow-ul4r.onrender.com) runs on Render.

## Short demonstration

Open [docs/demo.html](docs/demo.html) in a browser from a local checkout. Expand the four
steps to see the dashboard, creation form, resolution and reopening history. The views were
captured from the actual React workflow test with simulated API responses. No server or
password is needed. GitHub's file viewer shows the source, so open the file locally.

For a live read-only demonstration, open the [app](https://incidentflow-ul4r.onrender.com)
and select **Explore without signing in**. This opens the seeded demo Viewer account and
shows incidents and activity without edit controls. Preview data is public, so do not put
private information in the demo team. The preview requires the demo database to be seeded.

To test responder actions, follow the setup below and sign in as `responder@incidentflow.example`
using the password supplied at seed time. Select **New incident**, enter a title and description,
then create it. Move it to **Investigating**, resolve it with a summary and reopen it with a reason.
Check that Activity keeps both entries. Sign in as `viewer@incidentflow.example` to see the
same incident without write controls. The [API walkthrough](#api-walkthrough) exercises the HTTP routes.

## Technology and Code0 development

React and React Router provide the browser interface. Vite builds it. Node.js and Express
serve the same-origin API and built client. Mongoose persists users, incidents and events
in MongoDB. connect-mongo stores sessions. Vitest, Testing Library and Supertest cover the flows.

```mermaid
flowchart LR
  React[React dashboard and forms] --> Express[Express API]
  Express --> Sessions[Session and CSRF checks]
  Sessions --> Services[Incident services]
  Services --> MongoDB[(MongoDB Atlas)]
  MongoDB --> Events[Incident and audit records]
```

Four activities used the Code0 VS Code extension. Each produced a checkable result.

1. **Planning.** Mapped the incident workflow and separated Viewer and Responder responsibilities.
2. **API and persistence.** Implemented team checks, session rotation, versioned writes and transactional history.
3. **Frontend.** Connected dashboard filters, forms and history to the API and tested duplicate submission recovery.
4. **Debugging.** Reproduced boundary failures, added regression tests and checked dependency compatibility.

The [development log](docs/codezero-development-log.md) separates owner feedback from automated checks.
The [approved plan](docs/implementation-plan.md), [architecture](docs/architecture.md),
[API reference](docs/api-reference.md), [testing report](docs/testing-report.md), and
[assessment matrix](docs/verification-matrix.md) provide implementation and verification details.

### CodeZero workflow screenshots

The screenshots below show the project workspace and the CodeZero planning and task views
captured during development. The task states and chat text reflect the time each screenshot
was taken. Current verification results are in the [verification matrix](docs/verification-matrix.md).

![IncidentFlow project open in VS Code with the CodeZero chat and task panel](docs/screenshots/codezero-workspace.png)

![CodeZero chat alongside the IncidentFlow implementation plan](docs/screenshots/codezero-chat-plan.png)

![CodeZero task list for the IncidentFlow repository](docs/screenshots/codezero-tasks.png)

## React dashboard

After database setup, use `APP_ORIGIN=http://localhost:5173` with `PORT=3000` for development.
Start `npm run dev:server` and `npm run dev:client` in separate terminals and open
http://localhost:5173. The Vite proxy forwards /api to Express. For a single local server,
use `APP_ORIGIN=http://localhost:3000`, run `npm run build` followed by `npm start`, and
open http://localhost:3000. Restart Express after changing the origin.

Sign in with a seeded team account. Search with Enter or the search button. Filters, sorting
and pagination are stored in the URL. Viewers can read details and history. Responders can
also create, edit, assign and change status. If a create response is lost, return to New
incident in the same tab to retry with the original key. Pending drafts use session storage
scoped to the signed-in team and account. Discard a draft only after checking the dashboard.

Run `./node_modules/.bin/vitest run --project client` for isolated React tests.
Only the tests simulate API responses. The application always uses same-origin /api/v1.

## Run locally

Clone the [public repository](https://github.com/dixitkeshav/Frigga_IncidentFlow_Assessment)
and run all commands from its root. Node.js 22.13+ or 24.x and a MongoDB Atlas replica set
are required. The project has one `package.json` and one lockfile. The main directories are
`client/` for React, `server/` for Express and MongoDB, `checks/` for dependency-free rules tests,
and `docs/` for design, API, verification and CodeZero evidence.

Use Node 22.13+ (22.x) or 24.x. Run `npm ci` from the repository root to install the locked
dependencies. For a first-time setup, copy `.env.example` to `.env`. Keep existing local
settings and real credentials outside Git.

- Set MONGODB_URI to a replica set or Atlas URI with an explicit database name. For the demo,
  use incidentflow_demo or incidentflow_dev and NODE_ENV=development.
- Set TEST_MONGODB_URI to a separate database named incidentflow_test or incidentflow_test_SUFFIX
  with a lowercase alphanumeric suffix. The integration suite skips without this setting and
  removes only its generated teams' fixtures. Sessions expire through the store's TTL index.
- Generate SESSION_SECRET with `openssl rand -hex 32`. Supply two different demo passwords
  of 12–256 characters. Seeding preserves existing passwords and skips existing incidents.
- For direct API testing set APP_ORIGIN=http://localhost:3000 and PORT=3000. The example's
  port 5173 is for a development proxy. Match the origin exactly, without a trailing slash.
  Production requires HTTPS. Set TRUST_PROXY to the actual number of trusted proxy hops
  only if the server is reachable exclusively through that path. Default is zero.

The `.env.example` file lists every setting. `MONGODB_URI` names the demo database and
`TEST_MONGODB_URI` names a separate `incidentflow_test` database. `SESSION_SECRET` is a
random value of at least 32 characters. `DEMO_VIEWER_PASSWORD` and
`DEMO_RESPONDER_PASSWORD` are distinct 12–256 character values used by `npm run seed`.
`NODE_ENV` selects development or production behavior. `APP_ORIGIN`, `PORT`, and
`TRUST_PROXY` define the public origin, listener, and trusted proxy count. Keep `.env` local.

For the single-server setup, use `APP_ORIGIN=http://localhost:3000` and run the following.
For Vite development, use port 5173 for the origin and follow the dashboard instructions
above after the database check, seed and tests.

```sh
npm run check:db
npm run seed
npm test
npm run build
npm start
```

The database check builds declared indexes and verifies commit and rollback in a uniquely
named probe database. It requires permission to create and drop collections in that database.
Startup checks topology, indexes and transactional reads. Use a development cluster for setup.
Run `node --test checks/rules.test.js` for rules and CSRF checks without installed packages.

The latest verified run passed 24 rules tests and 31 Vitest tests, including the live Atlas API
scenario. Lint, formatting, build, database commit/rollback, and both npm audits passed. CI runs
the tests without Atlas credentials, so the live API test is skipped there unless a safe test URI
is supplied. See the [testing report](docs/testing-report.md) for the evidence and remaining
browser checks.

## Known limits and next steps

The public repository and hosted Render app are the submission artifacts. The CodeZero images
above document the development workflow. Browser checks
for narrow screens and screen readers remain open. Search scans the team's incident text, and
login throttling is local to one server process. At larger scale, measure search and pagination
queries and use a shared rate limiter. See the [testing report](docs/testing-report.md).

## Design

- Express 5 routes apply access checks before controllers parse allowlisted fields. Rejected
  async operations reach one JSON error handler. It returns a request ID and safe code
  without exposing raw database errors, stack traces or credentials.
- Mongo-backed sessions keep credentials out of browser storage. Login rotates the session ID
  and CSRF token. Cookies are HttpOnly, SameSite=Lax, eight hours and Secure in production.
  Every mutation requires an exact Origin and session token, including login and logout.
  Login throttling is per process. Use a shared limiter before scaling to multiple processes.
- Passwords use salted asynchronous scrypt. Each authenticated request rechecks active team
  membership and role. Viewers can read. Responders can write and assign active teammates
  with the Responder role. Cross-team IDs return 404 to avoid disclosing existence.
- Mongoose schemas enforce required fields and compound uniqueness. A UUID scoped to team
  and reporter plus a normalized payload hash makes creation retryable. Replays return
  the current record. Edits and transitions match the expected version in the write itself.
  Each change and its audit event commit together, so a failed audit write rolls back the change.
- Open can enter Investigating. Investigating can enter Monitoring or Resolved. Monitoring
  can enter Investigating or Resolved. Resolved is locked except for reopening to Investigating.
  Resolution and reopening require a reason. Reopening clears resolvedAt and preserves history.
- List aggregation applies team and literal search filters before counting and paging. A stable
  ID tie-breaker prevents ambiguous sorting. Search scans matching team records, suitable for
  assignment-scale data. Use q, status, severity, assigneeId (ID or unassigned), sort
  (createdAt, updatedAt, severity), order (asc or desc), page (1–10000) and limit (1–100).
  Event pages use page and limit, newest version first.

## API walkthrough

Run in a second Bash terminal with curl, jq and Node. Use the seeded responder password
when prompted. The example creates one incident in your development database.

```bash
origin=http://localhost:3000
api="$origin/api/v1"
jar=$(mktemp)
trap 'rm -f "$jar"' EXIT
call_api() {
  curl -sS -b "$jar" -c "$jar" -H "Origin: $origin" \
    -H "X-CSRF-Token: $csrf" -H 'Content-Type: application/json' "$@"
}
csrf=$(curl -fsS -c "$jar" "$api/auth/csrf" | jq -er .csrfToken)
read -rs -p 'Responder password: ' password
printf '\n'
csrf=$(printf '%s' "$password" | jq -Rs '{email:"responder@incidentflow.example",password:.}' |
  call_api -f --data-binary @- "$api/auth/login" | jq -er .csrfToken)
unset password
call_api "$api/auth/me"
call_api "$api/responders"
key=$(node -p 'crypto.randomUUID()')
create_incident() {
  call_api -H "Idempotency-Key: $key" -w '\n%{http_code}\n' \
    -d '{"title":"API delay","description":"Slow requests","severity":"SEV2"}' "$api/incidents"
}
result=$(create_incident)
echo "$result" # 201
id=$(echo "$result" | head -1 | jq -er ._id)
create_incident # 200, same ID
url="$api/incidents/$id"
call_api "$api/incidents?q=delay&limit=5"
call_api "$url"
call_api -i -d '{"expectedVersion":1,"target":"Resolved","reason":"done"}' "$url/transitions" # 409
call_api -i -X PATCH -d '{"expectedVersion":1,"severity":"SEV1"}' "$url" # 200
call_api -i -d '{"expectedVersion":2,"target":"Investigating"}' "$url/transitions" # 200
call_api -i -d '{"expectedVersion":3,"target":"Resolved"}' "$url/transitions" # 422
call_api -i -d '{"expectedVersion":3,"target":"Resolved","reason":"Recovered"}' "$url/transitions"
call_api "$url/events"
curl -i -b "$jar" -X POST "$api/auth/logout" # 403 without CSRF
call_api -i -X POST "$api/auth/logout" # 204
call_api -i "$url" # 401
```

Repeat login with viewer@incidentflow.example to confirm reads work and writes return 403.
Malformed JSON returns 400, oversized JSON 413, invalid fields 422, stale versions and
conflicting key reuse 409, throttled login 429, and recognized database outages 503.
