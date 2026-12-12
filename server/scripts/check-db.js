import mongoose from "mongoose";
import { connect } from "../db.js";
import { randomBytes } from "node:crypto";
import { diagnostic } from "../diagnostics.js";

try {
  await connect(process.env.MONGODB_URI);
  const probe = mongoose.connection
    .getClient()
    .db("incidentflow_probe_" + randomBytes(9).toString("hex"));
  const collections = [];
  try {
    collections.push(await probe.createCollection("a"));
    collections.push(await probe.createCollection("b"));
    const abort = new Error("intentional abort");
    for (const commit of [false, true]) {
      try {
        await mongoose.connection.transaction(async (session) => {
          for (const c of collections) await c.insertOne({ commit }, { session });
          if (!commit) throw abort;
        });
      } catch (error) {
        if (error !== abort) throw error;
      }
      for (const c of collections) {
        if ((await c.countDocuments()) !== Number(commit)) throw Error("Unexpected count");
      }
    }
  } finally {
    await Promise.all(collections.map((collection) => collection.drop()));
  }
  console.log("Indexes, rollback and commit verified");
} catch (error) {
  console.error("Database verification failed.", diagnostic(error));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
