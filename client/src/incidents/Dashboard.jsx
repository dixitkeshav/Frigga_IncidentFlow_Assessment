import { Link, useSearchParams } from "react-router-dom";
import { useLoad } from "../api";
import { Label, Stamp, People, Loading, levels, states, useTeam, nameOf } from "../ui";

function Summary({ data }) {
  return (
    <section className="metrics" aria-label="Filtered incident summary">
      {[
        ["Total incidents", data.total, "M3 4h18v16H3z M3 10h18 M10 10v10"],
        ["Active", data.active, "M1 12h6l3-8 5 16 3-8h5"],
        ["Resolved", data.byStatus.Resolved, "M5 12l5 5 9-10"],
      ].map(([title, value, path]) => (
        <article key={title}>
          <div>
            {title}
            <strong>{value}</strong>
          </div>
          <svg width="36" height="36" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d={path}
              stroke="currentColor"
              fill="none"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        </article>
      ))}
      <article className="distribution">
        <div>Severity distribution</div>
        <div className="bar" aria-hidden="true">
          {levels.map((level) => (
            <span key={level} className={level} style={{ flex: data.bySeverity[level] || 0 }} />
          ))}
        </div>
        <div className="legend">
          {levels.map((level) => (
            <span key={level} className={level}>
              {level} <b>{data.bySeverity[level] || 0}</b>
            </span>
          ))}
        </div>
      </article>
    </section>
  );
}

export default function Dashboard() {
  const { write, people } = useTeam();
  const [params, set] = useSearchParams();
  const query = params.size ? "?" + params : "";
  const request = useLoad("/incidents" + query);
  const data = request.data;
  function update(values) {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    set(next);
  }
  function filter(name, title, options) {
    const plural = { severity: "severities", status: "statuses", assigneeId: "assignees" };
    return (
      <select
        aria-label={title}
        value={params.get(name) || ""}
        onChange={(e) => update({ [name]: e.target.value })}
      >
        <option value="">All {plural[name]}</option>
        {options}
      </select>
    );
  }
  return (
    <>
      <div className="row heading">
        <h1>Incidents</h1>
        {write && (
          <Link className="primary button" to={"/incidents/new" + query}>
            <span aria-hidden="true">＋</span> New incident
          </Link>
        )}
      </div>
      {data && <Summary data={data} />}
      <section className="panel" aria-label="Incident list">
        <div className="tools">
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              update({ q: e.currentTarget.elements.q.value.trim() });
            }}
          >
            <input
              key={params.get("q")}
              aria-label="Search incidents"
              type="search"
              name="q"
              maxLength={100}
              defaultValue={params.get("q") || ""}
              placeholder="Search incidents…"
            />
            <button aria-label="Search">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="7" />
                <path d="m15 15 7 7" />
              </svg>
            </button>
          </form>
          {filter(
            "status",
            "Status",
            states.map((s) => <option key={s}>{s}</option>),
          )}
          {filter(
            "severity",
            "Severity",
            levels.map((s) => <option key={s}>{s}</option>),
          )}
          {filter("assigneeId", "Assignee", <People people={people} />)}
          <select
            aria-label="Sort incidents"
            value={(params.get("sort") || "createdAt") + "-" + (params.get("order") || "desc")}
            onChange={(e) => {
              const [sort, order] = e.target.value.split("-");
              update({ sort, order });
            }}
          >
            <option value="createdAt-desc">Newest first</option>
            <option value="createdAt-asc">Oldest first</option>
            <option value="updatedAt-desc">Recently updated</option>
            <option value="updatedAt-asc">Least recently updated</option>
            <option value="severity-asc">Highest severity</option>
            <option value="severity-desc">Lowest severity</option>
          </select>
          {query && (
            <button className="plain" onClick={() => set({})}>
              Clear filters
            </button>
          )}
        </div>
        {!data ? (
          <Loading request={request} />
        ) : (
          <>
            {!data.items.length ? (
              <div className="empty" role="status">
                <h2>{query ? "No matching incidents" : "No incidents yet"}</h2>
                <p>
                  {query
                    ? "Try another search or clear your filters."
                    : "New incidents will appear here."}
                </p>
              </div>
            ) : (
              <table>
                <caption className="sr">Matching incidents</caption>
                <thead>
                  <tr>
                    {["Incident", "Severity", "Status", "Assignee", "Updated"].map((x) => (
                      <th scope="col" key={x}>
                        {x}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((i) => (
                    <tr key={i._id}>
                      <td>
                        <Link to={"/incidents/" + i._id + query}>{i.title}</Link>
                      </td>
                      <td data-label="Severity">
                        <Label value={i.severity} />
                      </td>
                      <td data-label="Status">
                        <Label value={i.status} />
                      </td>
                      <td data-label="Assignee">{nameOf(i.assigneeId, people)}</td>
                      <td data-label="Updated">
                        <Stamp date={i.updatedAt} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <footer className="row">
              <span role="status">
                {data.total} {data.total === 1 ? "incident" : "incidents"} · Page {data.page} of{" "}
                {Math.max(1, Math.ceil(data.total / data.limit))}
              </span>
              <div className="actions">
                <button disabled={data.page <= 1} onClick={() => update({ page: data.page - 1 })}>
                  Previous
                </button>
                <button
                  disabled={data.page * data.limit >= data.total || data.page >= 10000}
                  onClick={() => update({ page: data.page + 1 })}
                >
                  Next
                </button>
              </div>
            </footer>
          </>
        )}
      </section>
    </>
  );
}
