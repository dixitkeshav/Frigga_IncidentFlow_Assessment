export function database(uri) {
  const match = /^mongodb(?:\+srv)?:\/\/[^/?#]+\/([\w-]+)(?:\?[^#]*)?$/.exec(uri);
  if (!match) throw Error("A MongoDB URI with an explicit database name is required");
  return match[1];
}

export function config(env = process.env) {
  const { MONGODB_URI: uri, SESSION_SECRET: secret, APP_ORIGIN: origin } = env;
  database(uri);
  const production = env.NODE_ENV === "production";
  const port = Number(env.PORT ?? 3000);
  const proxy = Number(env.TRUST_PROXY ?? 0);
  if (
    !["production", "development", "test"].includes(env.NODE_ENV) ||
    !secret ||
    secret.trim().length < 32 ||
    !/^https?:\/\//.test(origin) ||
    new URL(origin).origin !== origin ||
    (production && !origin.startsWith("https://")) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !Number.isSafeInteger(proxy) ||
    proxy < 0
  )
    throw Error("Invalid server configuration");
  return { uri, secret, origin, production, port, proxy };
}
