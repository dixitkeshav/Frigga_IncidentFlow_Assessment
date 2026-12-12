# IncidentFlow

IncidentFlow lets teams report, assign and resolve incidents with a versioned activity history.
The project owner confirmed the application works locally after Activity 4. See the
[development log](docs/codezero-development-log.md) for the verification results, dependency
updates and checks that require network access. Deployment awaits separate approval.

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
