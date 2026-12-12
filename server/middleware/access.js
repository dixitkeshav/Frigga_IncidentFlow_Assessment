import { User } from "../auth/User.js";
import { fail } from "./errors.js";

export async function authenticated(req, res, next) {
  const { userId, teamId } = req.session;
  if (!userId || !teamId) fail(401, "login_required");
  req.user = await User.findOne({ _id: userId, teamId, active: true })
    .select("displayName email teamId role")
    .lean();
  if (!req.user) fail(401, "login_required");
  if (req.session.guest) req.user.role = "Viewer";
  next();
}

export function responder(req, res, next) {
  if (req.session.guest || req.user.role !== "Responder") fail(403, "responder_required");
  next();
}
