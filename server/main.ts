import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { Db } from "./db.js";
import { runDueScans } from "./engine.js";
import { smtpMailer } from "./mail.js";

const port = Number(process.env.PORT ?? 4173);
const db = new Db(process.env.TALVO_DB ?? "data/talvo.db");
const app = createApp({ db, mailer: smtpMailer() });

serve({ fetch: app.fetch, port }, (info) => {
  process.stdout.write(`talvo ouvindo em http://localhost:${info.port}\n`);
});

/* Scheduled scans: check every minute for folders whose time has come. */
const timer = setInterval(() => {
  runDueScans(db).catch(() => undefined);
}, 60_000);
timer.unref();
