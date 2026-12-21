import type { Context } from "hono";
import type { Company, Db, User } from "./db.js";
import type { Mailer } from "./mail.js";
import type { PaymentEnv } from "./payments.js";

export interface AppDeps {
  db: Db;
  mailer: Mailer;
  paymentEnv?: PaymentEnv;
  fetchFn?: typeof fetch;
}

/** What a route module needs from the app: storage plus the session helpers. */
export interface RouteCtx {
  db: Db;
  deps: AppDeps;
  sessionUser: (c: Context) => User;
  companyOf: (user: User) => Company;
}
