import { buildApp } from "./app.js";
import { config } from "./config.js";
import { openDb } from "./db.js";

const db = openDb();
const app = buildApp({ db, dbPath: config.dbPath });

app.listen({ port: config.port, host: "0.0.0.0" }).then(() => {
  console.log(`OwnFM server listening on :${config.port} (openMode=${config.adminPassword === ""})`);
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
