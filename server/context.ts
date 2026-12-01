import { createContext } from "react-router";
import { createDb, type Db } from "./db";
import type { AppEnv } from "./env";
import { buildPaymob } from "./payments";

/** Per-request resources. */
export class RequestScope {
  private _db?: Db;

  constructor(
    readonly env: AppEnv,
    readonly correlationId: string,
  ) {}

  get db(): Db {
    return (this._db ??= createDb(this.env.DB));
  }

  get authConfig() {
    return { sessionSecret: this.env.SESSION_SECRET, mfaKey: this.env.MFA_ENCRYPTION_KEY };
  }

  /** Paymob adapter, or null while credentials are missing. */
  get paymob() {
    return buildPaymob(this.env);
  }

  get onlinePaymentsEnabled(): boolean {
    return this.paymob !== null;
  }

  get allowCod(): boolean {
    return this.env.ENABLE_COD === "true";
  }

  get secureCookies(): boolean {
    return this.env.SITE_URL.startsWith("https://");
  }
}

export const scopeContext = createContext<RequestScope>();
