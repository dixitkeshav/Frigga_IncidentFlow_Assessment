import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, useSubmit } from "../api";
import { levels, Message, Save, People, useTeam } from "../ui";

export function draftKey(user) {
  return "incidentflow:" + user.teamId + ":" + user._id;
}

export function clearDraft(storage) {
  try {
    sessionStorage.removeItem(storage);
  } catch {
    // Storage is optional. A successful server operation must still complete.
  }
}

function recover(storage) {
  try {
    const draft = JSON.parse(sessionStorage.getItem(storage));
    const body = draft?.body;
    if (
      !body ||
      typeof draft.key !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(draft.key) ||
      typeof body.title !== "string" ||
      typeof body.description !== "string" ||
      !levels.includes(body.severity) ||
      (body.assigneeId !== null && typeof body.assigneeId !== "string")
    )
      return null;
    return draft;
  } catch {
    return null;
  }
}
export default function Form({ item }) {
  const { people, user, peopleRequest } = useTeam();
  const { search } = useLocation();
  const navigate = useNavigate();
  const path = item ? "/incidents/" + item._id : "/";
  const storage = draftKey(user);
  const [draft, setDraft] = useState(() => (item ? null : recover(storage)));
  const initial = item || draft?.body;
  const [conflict, setConflict] = useState(false);
  const [memoryOnly, setMemoryOnly] = useState(false);
  const task = useSubmit(async (fields) => {
    const body = {
      title: fields.get("title").trim(),
      description: fields.get("description").trim(),
      severity: fields.get("severity"),
      assigneeId: fields.get("assigneeId") === "unassigned" ? null : fields.get("assigneeId"),
    };
    if (!body.title || !body.description) throw Error("Enter a title and description.");
    let saved;
    if (item) {
      const changes = Object.fromEntries(
        Object.entries(body).filter(([k, v]) => v !== (item[k] ?? null)),
      );
      if (!Object.keys(changes).length) throw Error("No changes to save.");
      saved = await api(path, {
        method: "PATCH",
        body: { ...changes, expectedVersion: item.version },
      });
    } else {
      const entry = { body, key: draft?.key || crypto.randomUUID() };
      setDraft(entry);
      try {
        sessionStorage.setItem(storage, JSON.stringify(entry));
        setMemoryOnly(false);
      } catch {
        setMemoryOnly(true);
      }
      try {
        saved = await api("/incidents", { method: "POST", body, key: entry.key });
      } catch (e) {
        if (e.status === 422 || e.code === "responder_required") {
          clearDraft(storage);
          setDraft(null);
        } else if (e.status === 409) setConflict(true);
        throw e;
      }
      clearDraft(storage);
    }
    navigate("/incidents/" + saved._id + search, {
      replace: true,
      state: { notice: item ? "Incident updated" : "Incident created" },
    });
  });
  return (
    <section className="narrow">
      <Link className="back" to={path + search}>
        ← {item ? "Incident details" : "All incidents"}
      </Link>
      <h1>{item ? "Edit incident" : "New incident"}</h1>
      <form className="panel pad stack" onSubmit={task.submit}>
        {draft && !task.pending && (
          <p role="status">
            Submission unconfirmed. Retry the same request or check the dashboard before discarding
            it.
            {memoryOnly && " Storage unavailable. Retry before leaving this page."}
          </p>
        )}
        <label>
          Title
          <input
            name="title"
            defaultValue={initial?.title}
            maxLength={150}
            required
            readOnly={!!draft || task.pending}
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            defaultValue={initial?.description}
            maxLength={5000}
            rows="7"
            required
            readOnly={!!draft || task.pending}
          />
        </label>
        <div className="pair">
          <label>
            Severity
            <select
              name="severity"
              defaultValue={initial?.severity || "SEV3"}
              disabled={!!draft || task.pending}
            >
              {levels.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Assignee
            <select
              name="assigneeId"
              defaultValue={initial?.assigneeId || "unassigned"}
              disabled={!!draft || task.pending}
            >
              <People people={people} current={initial?.assigneeId} />
            </select>
          </label>
        </div>
        {draft && (
          <>
            <input type="hidden" name="severity" value={draft.body.severity} />
            <input type="hidden" name="assigneeId" value={draft.body.assigneeId || "unassigned"} />
          </>
        )}
        {!peopleRequest.data && !peopleRequest.error && (
          <span role="status">Loading responders…</span>
        )}
        <Message error={task.error} />
        <div className="actions">
          {task.error?.status === 409 && item ? (
            <button type="button" onClick={() => navigate(0)}>
              Reload latest
            </button>
          ) : (
            !conflict && (
              <Save task={task}>
                {item ? "Save changes" : draft ? "Retry submission" : "Create incident"}
              </Save>
            )
          )}
          {!task.pending && <Link to={path + search}>Cancel</Link>}
          {draft && !task.pending && (
            <button
              type="button"
              onClick={() => {
                clearDraft(storage);
                navigate("/" + search);
              }}
            >
              Discard draft
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
