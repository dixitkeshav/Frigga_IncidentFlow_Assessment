import session from "express-session";
import MongoStore from "connect-mongo";
import mongoose from "mongoose";
import { fail } from "./errors.js";

export const cookieName = "incidentflow.sid";
export function sessions(config) {
  const store = MongoStore.create({
    client: mongoose.connection.getClient(),
    dbName: mongoose.connection.name,
  });
  store.on("error", () => console.error("Session store unavailable"));
  return session({
    store,
    secret: config.secret,
    name: cookieName,
    resave: false,
    saveUninitialized: false,
    cookie: { secure: config.production, httpOnly: true, sameSite: "lax", maxAge: 28800000 },
  });
}

export function requireSession(req, res, next) {
  if (!req.session) fail(503, "session_unavailable");
  next();
}
