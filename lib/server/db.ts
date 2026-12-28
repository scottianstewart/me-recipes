import { Pool, type PoolClient } from "pg";

const url = () =>
  process.env.DATABASE_POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || process.env.DATABASE_URL;

const shared = globalThis as unknown as { plannerPool?: Pool; plannerReady?: Promise<unknown> };

function pool(): Pool {
  const connectionString = url();
  if (!connectionString) throw new Error("No database address is set.");
  shared.plannerPool ??= new Pool({ connectionString, max: 2, idleTimeoutMillis: 5000, connectionTimeoutMillis: 8000 });
  return shared.plannerPool;
}

/** Makes the two tables the first time. Matches prisma/schema.prisma, so `db:push` leaves them alone. */
function ready() {
  shared.plannerReady ??= pool()
    .query(`
      CREATE TABLE IF NOT EXISTS planner_household (
        id INTEGER PRIMARY KEY,
        password TEXT,
        state JSONB NOT NULL DEFAULT '{}',
        version INTEGER NOT NULL DEFAULT 0,
        tries INTEGER NOT NULL DEFAULT 0,
        locked_until TIMESTAMPTZ(3)
      );
      CREATE TABLE IF NOT EXISTS planner_sessions (
        token_hash TEXT PRIMARY KEY,
        expires_at TIMESTAMPTZ(3) NOT NULL
      );
      INSERT INTO planner_household (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
    `)
    .catch((e) => {
      shared.plannerReady = undefined;
      throw e;
    });
  return shared.plannerReady;
}

export async function transaction<T>(work: (db: PoolClient) => Promise<T>): Promise<T> {
  await ready();
  const db = await pool().connect();
  try {
    await db.query("BEGIN");
    const out = await work(db);
    await db.query("COMMIT");
    return out;
  } catch (e) {
    await db.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}

export async function query<T extends object>(text: string, values: unknown[] = []): Promise<T[]> {
  await ready();
  return (await pool().query(text, values)).rows as T[];
}
