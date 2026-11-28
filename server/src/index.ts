import { buildApp } from "./app.js";
import { config } from "./config.js";
import { openDb } from "./db.js";
import { APP_VERSION } from "./version.js";

const db = openDb();
const app = buildApp({ db, dbPath: config.dbPath });

const broadcast = (app as any).broadcast;
if (broadcast) broadcast.startRefresher(config.playlistRefreshMinutes);

app
  .listen({ port: config.port, host: "0.0.0.0" })
  .then(() => {
    console.log(
      `OwnFM ${APP_VERSION} listening on :${config.port} (openMode=${config.adminPassword === ""})`,
    );
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

let shuttingDown = false;
async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}; shutting down OwnFM`);
  const forceExit = setTimeout(() => process.exit(1), 10_000);
  forceExit.unref();
  try {
    broadcast?.stopRefresher();
    await app.close();
    clearTimeout(forceExit);
    process.exit(0);
  } catch (err) {
    console.error("Shutdown failed", err);
    process.exit(1);
  }
}

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
