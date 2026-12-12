import * as service from "./service.js";
import * as validate from "./validation.js";
import { fields, requireJson } from "../validation.js";
import { list } from "./query.js";

export async function index(req, res) {
  res.json(await list(req.user.teamId, validate.filters(req.query)));
}

export async function detail(req, res) {
  res.json(await service.detail(req.user, validate.id(req.params.id)));
}

export async function history(req, res) {
  fields(req.query, ["page", "limit"]);
  res.json(
    await service.history(req.user, validate.id(req.params.id), validate.pagination(req.query)),
  );
}

export async function create(req, res) {
  requireJson(req);
  const key = validate.key(req.get("Idempotency-Key"));
  const result = await service.create(req.user, key, validate.createInput(req.body));
  res.status(result.created ? 201 : 200).json(result.item);
}

export function update(parse) {
  return async (req, res) => {
    requireJson(req);
    res.json(await service.change(req.user, validate.id(req.params.id), parse(req.body)));
  };
}
