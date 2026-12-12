import mongoose from "mongoose";
import { Incident } from "./incidents/Incident.js";
import { Event } from "./incidents/Event.js";
import { User } from "./auth/User.js";
import { database } from "./config.js";

export async function connect(uri) {
  database(uri);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
    autoIndex: false,
    autoCreate: false,
  });
  const { db } = mongoose.connection;
  const hello = await db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid") throw Error("Transactions required");
  for (const model of [User, Incident, Event]) await model.createIndexes();
  await mongoose.connection.transaction(async (session) => {
    await Incident.findOne().select("_id").session(session);
    await Event.findOne().select("_id").session(session);
  });
}
