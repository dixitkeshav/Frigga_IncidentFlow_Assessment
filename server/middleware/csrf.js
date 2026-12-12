import { randomBytes, timingSafeEqual } from "node:crypto";
import { fail } from "./errors.js";

export function token(session) {
  return (session.csrf ??= randomBytes(32).toString("hex"));
}

export function csrf(origin) {
  return (req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const value = req.get("X-CSRF-Token");
    if (
      req.get("Origin") !== origin ||
      !req.session.csrf ||
      !/^[a-f0-9]{64}$/.test(value) ||
      !timingSafeEqual(Buffer.from(value), Buffer.from(req.session.csrf))
    ) {
      fail(403, "csrf_failed");
    }
    return next();
  };
}
