import * as dotenv from "dotenv";
import { buildApp } from "./app";
import { registerIngestionAlerts } from "./lib/ingestion-alert";
import { registerErrorAlerts } from "./lib/error-alert";
import { loadGeoDatabase } from "./lib/geo";
import { serverLogger } from "./lib/logging";
import { validateEnv } from "./lib/env";

dotenv.config();
validateEnv(process.env);

const app = buildApp(serverLogger);
registerIngestionAlerts(app);
registerErrorAlerts(app);

const port = Number(process.env.PORT) || 3000;

loadGeoDatabase(process.env.GEOIP_DB_PATH || "GeoLite2-City.mmdb", app.log).then(() => {
  app.listen({ port, host: "0.0.0.0" }, (err) => {
    if (err) {
      app.log.error({ err }, "Failed to start server");
      process.exit(1);
    }
  });
});
