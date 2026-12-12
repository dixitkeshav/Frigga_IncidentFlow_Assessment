import mongoose from "mongoose";
import { connect } from "../db.js";
import { database } from "../config.js";
import { hashPassword } from "../auth/service.js";
import { User } from "../auth/User.js";
import { create, change } from "../incidents/service.js";
import { createInput } from "../incidents/validation.js";
import { severities, statuses } from "../incidents/transitions.js";

async function seed(env) {
  if (
    env.NODE_ENV !== "development" ||
    !["incidentflow_demo", "incidentflow_dev"].includes(database(env.MONGODB_URI))
  ) {
    throw Error("Unsafe seed target");
  }
  const passwords = [env.DEMO_VIEWER_PASSWORD, env.DEMO_RESPONDER_PASSWORD];
  if (
    passwords.some((p) => !p || p.length < 12 || p.length > 256) ||
    passwords[0] === passwords[1]
  ) {
    throw Error("Invalid demo credentials");
  }
  await connect(env.MONGODB_URI);
  const teamId = new mongoose.Types.ObjectId("111111111111111111111111");
  let actor;
  for (const [i, role] of ["Viewer", "Responder"].entries()) {
    const email = role.toLowerCase() + "@incidentflow.example";
    const password = await hashPassword(passwords[i]);
    const user = await User.findOneAndUpdate(
      { email, teamId, role, active: true },
      { $setOnInsert: { displayName: "Demo " + role, password } },
      { upsert: true, returnDocument: "after", runValidators: true },
    );
    if (role === "Responder") actor = user;
  }
  const titles = [
    "Checkout delay",
    "API errors",
    "Queue backlog",
    "Cache misses",
    "Upload timeout",
    "Search latency",
    "Delivery delays",
    "Slow reports",
  ];
  for (const [i, title] of titles.entries()) {
    const key = "00000000-0000-4000-8000-00000000000" + i;
    const input = createInput({
      title,
      description: "Demo incident " + (i + 1),
      severity: severities[i % 4],
      assigneeId: i % 2 ? actor.id : null,
    });
    const { item, created } = await create(actor, key, input);
    if (!created) continue;
    let version = 1;
    for (const target of statuses.slice(1, 1 + (i % 4))) {
      await change(actor, item._id, {
        expectedVersion: version++,
        target,
        reason: "Demo recovery",
      });
    }
  }
}
try {
  await seed(process.env);
  console.log("Demo users and eight incidents provisioned");
} catch {
  console.error("Seed failed. Check development database, demo credentials and existing fixtures.");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
