import mongoose from "mongoose";
import { config } from "./config.js";
import { connect } from "./db.js";
import { createApp } from "./app.js";
import { once } from "node:events";
import { diagnostic } from "./diagnostics.js";

try {
  const settings = config();
  await connect(settings.uri);
  const server = createApp(settings).listen(settings.port);
  await once(server, "listening");
  console.log("IncidentFlow listening on port", settings.port);
  function stop() {
    server.close(async () => {
      await mongoose.disconnect();
      process.exitCode = 0;
    });
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
} catch (error) {
  console.error("Startup failed.", diagnostic(error));
  await mongoose.disconnect();
  process.exitCode = 1;
}
