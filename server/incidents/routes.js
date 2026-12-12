import { Router } from "express";
import { authenticated, responder } from "../middleware/access.js";
import * as controller from "./controller.js";
import { editInput, moveInput } from "./validation.js";

export const incidents = Router();
incidents.use(authenticated);
incidents.get("/", controller.index);
incidents.post("/", responder, controller.create);
incidents.get("/:id", controller.detail);
incidents.get("/:id/events", controller.history);
incidents.patch("/:id", responder, controller.update(editInput));
incidents.post("/:id/transitions", responder, controller.update(moveInput));
