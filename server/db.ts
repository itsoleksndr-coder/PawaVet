import { Pool } from "pg";
import type { PGlite } from "@electric-sql/pglite";

export interface Sql {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: T[] }>;
}
export interface Database extends Sql {
  transaction<T>(fn: (tx: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
let connection: Promise<Database> | undefined;
export function db(): Promise<Database> {
  if (!connection)
    connection = connect().catch((error) => {
      connection = undefined;
      throw error;
    });
  return connection;
}
async function connect(): Promise<Database> {
  if (process.env.DATABASE_URL) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 10000,
    });
    return {
      query: (sql, params) => pool.query(sql, params),
      transaction: async (fn) => {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const result = await fn(client);
          await client.query("COMMIT");
          return result;
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }
  // Embedded Postgres is deliberately restricted to local development/testing.
  if (!process.env.LOCAL_DATABASE_PATH)
    throw new Error(
      "DATABASE_URL is required. No demo storage fallback is enabled.",
    );
  const { PGlite: LocalPostgres } = await import("@electric-sql/pglite");
  const local: PGlite = new LocalPostgres(process.env.LOCAL_DATABASE_PATH);
  await local.waitReady;
  return {
    query: (sql, params) => local.query(sql, params),
    transaction: (fn) => local.transaction((tx) => fn(tx)),
    close: () => local.close(),
  };
}
export async function migrate() {
  const database = await db();
  await database.transaction(async (tx) => {
    await tx.query(
      `CREATE TABLE IF NOT EXISTS stripe_events (id text PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now())`,
    );

    await tx.query(
      `CREATE TABLE IF NOT EXISTS clinics (id text PRIMARY KEY, profile jsonb NOT NULL, data jsonb NOT NULL)`,
    );
    await tx.query(
      `CREATE TABLE IF NOT EXISTS clinic_billing (clinic_id text PRIMARY KEY REFERENCES clinics(id),customer_id text UNIQUE,subscription_id text UNIQUE,status text NOT NULL DEFAULT 'not_subscribed',paid_until timestamptz,cancel_at_period_end boolean NOT NULL DEFAULT false,checkout_id text,checkout_url text,checkout_expires bigint,attempt text NOT NULL)`,
    );
    await tx.query(
      `CREATE TABLE IF NOT EXISTS users (id text PRIMARY KEY, email text UNIQUE NOT NULL, password_hash text NOT NULL, clinic_id text NOT NULL REFERENCES clinics(id), profile jsonb NOT NULL)`,
    );
    await tx.query(
      `CREATE TABLE IF NOT EXISTS owner_billing (user_id text PRIMARY KEY REFERENCES users(id),customer_id text UNIQUE,subscription_id text UNIQUE,status text NOT NULL DEFAULT 'not_subscribed',paid_until timestamptz,cancel_at_period_end boolean NOT NULL DEFAULT false,checkout_id text,checkout_url text,checkout_expires bigint,attempt text NOT NULL)`,
    );
    await tx.query(
      `CREATE TABLE IF NOT EXISTS sessions (token_hash text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id), expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`,
    );
    await tx.query(
      `CREATE TABLE IF NOT EXISTS login_limits (key text PRIMARY KEY, attempts integer NOT NULL, reset_at timestamptz NOT NULL)`,
    );
    await tx.query(
      `CREATE TABLE IF NOT EXISTS owner_registrations (email text PRIMARY KEY,token_hash text UNIQUE NOT NULL,expires_at timestamptz NOT NULL)`,
    );
    await tx.query(
      `CREATE TABLE IF NOT EXISTS owner_care_tasks (id text PRIMARY KEY,user_id text NOT NULL REFERENCES users(id),pet_id text NOT NULL,title text NOT NULL,due_date date NOT NULL,completed boolean NOT NULL DEFAULT false)`,
    );
    await tx.query(
      `CREATE TABLE IF NOT EXISTS password_resets (user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, token_hash text UNIQUE NOT NULL, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`,
    );
    await tx.query(
      `CREATE INDEX IF NOT EXISTS sessions_user_id ON sessions(user_id)`,
    );
    await tx.query(
      `CREATE TABLE IF NOT EXISTS user_mfa (user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, secret_cipher text NOT NULL, confirmed boolean NOT NULL DEFAULT false, recovery_hashes jsonb NOT NULL DEFAULT '[]'::jsonb)`,
    );
    // Old sessions must not bypass the newly required second factor.
    await tx.query(
      `ALTER TABLE sessions ADD COLUMN IF NOT EXISTS mfa_verified boolean NOT NULL DEFAULT false`,
    );
    await tx.query(
      `ALTER TABLE sessions ADD COLUMN IF NOT EXISTS remembered boolean NOT NULL DEFAULT false`,
    );
    await tx.query(
      `CREATE TABLE IF NOT EXISTS reminder_jobs (
        id text PRIMARY KEY,
        clinic_id text NOT NULL REFERENCES clinics(id),
        appointment_id text NOT NULL,
        channel text NOT NULL CHECK(channel IN ('email','sms')),
        recipient text NOT NULL,
        due_at timestamptz NOT NULL,
        status text NOT NULL DEFAULT 'pending',
        claimed_at timestamptz,
        sent_at timestamptz,
        error_code text,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE(appointment_id,channel)
      )`,
    );
    await tx.query(
      `CREATE INDEX IF NOT EXISTS reminder_jobs_due ON reminder_jobs(status,due_at)`,
    );
  });
}
