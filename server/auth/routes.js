import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticated } from "../middleware/access.js";
import { fail } from "../middleware/errors.js";
import * as controller from "./controller.js";

export const auth = Router();
const throttle = rateLimit({
  windowMs: 15 * 60000,
  limit: 10,
  skipSuccessfulRequests: true,
  handler: () => fail(429, "too_many_attempts"),
});
const previewThrottle = rateLimit({ windowMs: 15 * 60000, limit: 30 });
auth.get("/auth/csrf", controller.bootstrap);
auth.post("/auth/login", throttle, controller.login);
auth.post("/auth/guest", previewThrottle, controller.guest);
auth.get("/auth/me", authenticated, (req, res) =>
  res.json(req.session.guest ? { ...req.user, guest: true } : req.user),
);
// CSRF is enforced upstream. Revoked users must still be able to destroy their session.
auth.post("/auth/logout", controller.logout);
auth.get("/responders", authenticated, controller.responders);
