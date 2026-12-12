export function fail(status, code, field) {
  throw Object.assign(new Error(code), { status, code, field, publicError: true });
}

export function errors(err, req, res, next) {
  if (res.headersSent) return next(err);
  let status = 500;
  let code = "internal_error";
  if (err.publicError) {
    ({ status, code } = err);
  } else if ([400, 413, 415].includes(err.status)) {
    status = err.status;
    code = { 400: "invalid_json", 413: "payload_too_large", 415: "unsupported_media" }[status];
  } else if (err.code === 11000) {
    status = 409;
    code = "conflict";
  } else if (
    /Mongo(Network|ServerSelection|Topology|NotConnected)|MongooseServerSelection/.test(err.name)
  ) {
    status = 503;
    code = "database_unavailable";
  }
  if (status >= 500) console.error({ requestId: req.id, code });
  res.status(status).json({
    code,
    message: code.replaceAll("_", " "),
    requestId: req.id,
    field: err.publicError ? err.field : undefined,
  });
}
