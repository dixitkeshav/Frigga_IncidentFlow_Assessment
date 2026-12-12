import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { api, useLoad, useSubmit } from "../api";
import { Label, Stamp, Loading, Message, Save, useTeam, nameOf } from "../ui";
import Form from "./Form";

function Timeline({ path }) {
  const [page, set] = useState(1);
  const { people } = useTeam();
  const request = useLoad(path + "/events?page=" + page);
  const events = request.data;
  const hasOlder = events?.at(-1)?.version > 1;
  function display(field, value) {
    if (field === "assigneeId") return nameOf(value, people);
    if (field === "resolvedAt" && value) return new Date(value).toLocaleString();
    return value ?? "None";
  }
  return (
    <section className="panel pad stack">
      <h2>Activity</h2>
      {!events ? (
        <Loading request={request} />
      ) : (
        <>
          {!events.length && <p role="status">No activity on this page.</p>}
          <ol className="timeline">
            {events.map((event) => (
              <li key={event._id}>
                <strong>{nameOf(event.actorId, people)}</strong>{" "}
                {event.type === "transitioned"
                  ? "changed the status"
                  : event.type + " the incident"}
                <div>
                  <Stamp date={event.createdAt} />
                </div>
                {event.type !== "created" &&
                  Object.entries(event.changes).map(([field, values]) => (
                    <p className="prose" key={field}>
                      <b>
                        {field === "assigneeId"
                          ? "Assignee"
                          : field === "resolvedAt"
                            ? "Resolved at"
                            : field}
                      </b>{" "}
                      {display(field, values.from)} → {display(field, values.to)}
                    </p>
                  ))}
                {event.reason && <p className="prose">{event.reason}</p>}
              </li>
            ))}
          </ol>
          {(page > 1 || hasOlder) && (
            <div className="actions">
              <button disabled={page === 1} onClick={() => set(page - 1)}>
                Newer
              </button>
              <button disabled={!hasOlder} onClick={() => set(page + 1)}>
                Older
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Transition({ item, path }) {
  const [target, set] = useState(item.allowedActions[0]);
  const navigate = useNavigate();
  const { search } = useLocation();
  const required = target === "Resolved" || item.status === "Resolved";
  const task = useSubmit(async (fields) => {
    const reason = fields.get("reason").trim();
    if (required && !reason) throw Error("Provide a reason for this status change.");
    await api(path + "/transitions", {
      method: "POST",
      body: { expectedVersion: item.version, target, reason: reason || undefined },
    });
    navigate(path + search, { replace: true, state: { notice: "Status updated" } });
  });
  return (
    <form onSubmit={task.submit} className="stack panel pad">
      <h2>Change status</h2>
      <label>
        Next status
        <select value={target} onChange={(e) => set(e.target.value)} disabled={task.pending}>
          {item.allowedActions.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        {target === "Resolved"
          ? "Resolution summary"
          : item.status === "Resolved"
            ? "Reason for reopening"
            : "Reason (optional)"}
        <textarea
          rows={3}
          name="reason"
          maxLength={1000}
          required={required}
          disabled={task.pending}
        />
      </label>
      <Message error={task.error} />
      {task.error?.status === 409 ? (
        <button type="button" onClick={() => navigate(0)}>
          Reload latest
        </button>
      ) : (
        <Save task={task}>Update status</Save>
      )}
    </form>
  );
}

export default function Detail({ edit }) {
  const { id } = useParams();
  const { search, state } = useLocation();
  const path = "/incidents/" + encodeURIComponent(id);
  const { people, write } = useTeam();
  const request = useLoad(path);
  const item = request.data;
  const canEdit = write && item?.status !== "Resolved";
  if (edit && item && canEdit) return <Form item={item} />;
  return (
    <>
      <Link className="back" to={"/" + search}>
        ← All incidents
      </Link>
      {!item ? (
        <Loading request={request} />
      ) : (
        <>
          {state?.notice && (
            <div className="success" role="status">
              {state.notice}
            </div>
          )}
          <div className="row heading">
            <h1>{item.title}</h1>
            {canEdit && (
              <Link className="button" to={path + "/edit" + search}>
                Edit incident
              </Link>
            )}
          </div>
          <div className="detail">
            <div className="stack">
              <section className="panel pad stack">
                <div className="actions">
                  <Label value={item.severity} />
                  <Label value={item.status} />
                </div>
                <p className="prose">{item.description}</p>
                <dl>
                  {[
                    ["Assignee", nameOf(item.assigneeId, people)],
                    ["Reported by", nameOf(item.reporterId, people)],
                    ["Created", <Stamp key="created" date={item.createdAt} />],
                    ["Updated", <Stamp key="updated" date={item.updatedAt} />],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              <Timeline path={path} />
            </div>
            {write && item.allowedActions.length > 0 && <Transition item={item} path={path} />}
          </div>
        </>
      )}
    </>
  );
}
