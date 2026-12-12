import { promisify } from "node:util";
import { fail } from "../middleware/errors.js";
import { token } from "../middleware/csrf.js";
import { cookieName } from "../middleware/session.js";
import { fields, requireJson, string } from "../validation.js";
import * as service from "./service.js";
import { User } from "./User.js";

const demoTeamId = "111111111111111111111111";

async function startSession(req, user, guest = false) {
  await promisify(req.session.regenerate).call(req.session);
  req.session.userId = String(user._id);
  req.session.teamId = String(user.teamId);
  req.session.guest = guest;
  const csrfToken = token(req.session);
  await promisify(req.session.save).call(req.session);
  return { user: guest ? { ...user, guest: true } : user, csrfToken };
}

export function bootstrap(req, res) {
  res.json({ csrfToken: token(req.session) });
}

export async function login(req, res) {
  requireJson(req);
  fields(req.body, ["email", "password"]);
  const email = string(req.body.email, "email", 254).toLowerCase();
  const { password } = req.body;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(422, "invalid_email", "email");
  if (typeof password !== "string" || !password || password.length > 256) {
    fail(422, "invalid_password", "password");
  }
  const user = await service.login(email, password);
  res.json(await startSession(req, user));
}

export async function guest(req, res) {
  const user = await User.findOne({
    email: "viewer@incidentflow.example",
    teamId: demoTeamId,
    role: "Viewer",
    active: true,
  })
    .select("displayName email teamId role")
    .lean();
  if (!user) fail(503, "demo_unavailable");
  res.json(await startSession(req, user, true));
}

export async function logout(req, res) {
  await promisify(req.session.destroy).call(req.session);
  res.clearCookie(cookieName, { path: "/" }).sendStatus(204);
}

export async function responders(req, res) {
  res.json(await service.responders(req.user.teamId));
}
