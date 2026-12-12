import express from "express";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import { sessions, requireSession } from "./middleware/session.js";
import { csrf } from "./middleware/csrf.js";
import { errors, fail } from "./middleware/errors.js";
import { auth } from "./auth/routes.js";
import { incidents } from "./incidents/routes.js";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));

export function createApp(config) {
  const app = express();
  app.set("trust proxy", config.proxy);
  app.use(helmet());
  app.use((req, res, next) => {
    req.id = randomUUID();
    res.set({ "X-Request-Id": req.id, "Cache-Control": "no-store" });
    if (config.production && !req.secure) fail(403, "https_required");
    next();
  });
  app.use(
    "/api/v1",
    sessions(config),
    requireSession,
    csrf(config.origin),
    express.json({ limit: "64kb" }),
    auth,
  );
  app.use("/api/v1/incidents", incidents);
  app.use("/api", () => fail(404, "route_not_found"));
  app.use(express.static(dist, { index: false }));
  app.get(["/", "/incidents/new", "/incidents/:id", "/incidents/:id/edit"], (req, res) => {
    res.sendFile("index.html", { root: dist }, (error) => {
      if (error && !res.headersSent) res.status(404).send("Build the client with npm run build.");
    });
  });
  app.use(() => fail(404, "route_not_found"));
  app.use(errors);
  return app;
}
