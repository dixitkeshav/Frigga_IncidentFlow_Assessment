import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { User } from "./User.js";
import { fail } from "../middleware/errors.js";

const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const format = "scrypt:32768:8:3";

export async function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const key = await derive(password, salt, 64, options);
  return [format, salt, key.toString("hex")].join(":");
}

export async function login(email, password) {
  const user = await User.findOne({ email, active: true }).select("+password").lean();
  const candidate = await hashPassword(password, user?.password.split(":")[4]);
  if (
    !user ||
    candidate.length !== user.password.length ||
    !timingSafeEqual(Buffer.from(candidate), Buffer.from(user.password))
  ) {
    fail(401, "invalid_credentials");
  }
  return {
    _id: user._id,
    displayName: user.displayName,
    email,
    teamId: user.teamId,
    role: user.role,
  };
}

export function responders(teamId) {
  return User.find({ teamId, active: true, role: "Responder" }).select("displayName").lean();
}
