import { promisify } from "node:util";
import { fail } from "../middleware/errors.js";
import { token } from "../middleware/csrf.js";
import { cookieName } from "../middleware/session.js";
import { fields, string } from "../validation.js";
import * as service from "./service.js";

export function bootstrap(req, res) {
  res.json({ csrfToken: token(req.session) });
}

export async function login(req, res) {
  if (!req.is("application/json")) fail(415, "unsupported_media");
  fields(req.body, ["email", "password"]);
  const email = string(req.body.email, "email", 254).toLowerCase();
  const { password } = req.body;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(422, "invalid_email", "email");
  if (typeof password !== "string" || !password || password.length > 256) {
    fail(422, "invalid_password", "password");
  }
  const user = await service.login(email, password);
  await promisify(req.session.regenerate).call(req.session);
  req.session.userId = String(user._id);
  req.session.teamId = String(user.teamId);
  const csrfToken = token(req.session);
  await promisify(req.session.save).call(req.session);
  res.json({ user, csrfToken });
}

export async function logout(req, res) {
  await promisify(req.session.destroy).call(req.session);
  res.clearCookie(cookieName, { path: "/" }).sendStatus(204);
}

export async function responders(req, res) {
  res.json(await service.responders(req.user.teamId));
}
