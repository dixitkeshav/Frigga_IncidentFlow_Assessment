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
auth.get("/auth/csrf", controller.bootstrap);
auth.post("/auth/login", throttle, controller.login);
auth.get("/auth/me", authenticated, (req, res) => res.json(req.user));
auth.post("/auth/logout", authenticated, controller.logout);
auth.get("/responders", authenticated, controller.responders);
