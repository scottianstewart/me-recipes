import { apply, type Obj, type Op } from "@/lib/patch";
import { transaction, query } from "@/lib/server/db";
import { needsSetup, signedIn } from "@/lib/server/session";

export const dynamic = "force-dynamic";

const build = process.env.BUILD;
const KEYS = new Set(["verdicts", "plans", "custom", "edits", "never", "most", "pastaMost", "cooked", "placed", "pantry", "house", "shop", "extras"]);
const MAX = 2_000_000;

const down = (e: unknown) => {
  console.error("Sync error:", e);
  return Response.json({ error: "database" }, { status: 503 });
};

export async function GET() {
  try {
    if (!(await signedIn())) return Response.json({ setup: await needsSetup() }, { status: 401 });
    const [row] = await query<{ state: Obj; version: number }>("SELECT state, version FROM planner_household WHERE id = 1");
    return Response.json({ ...row, build });
  } catch (e) {
    return down(e);
  }
}

const isOp = (x: unknown): x is Op => {
  const op = x as Op & Record<string, unknown>;
  if (!op || !Array.isArray(op.path) || !op.path.length || !op.path.every((k) => typeof k === "string") || !KEYS.has(op.path[0])) return false;
  const words = (v: unknown) => Array.isArray(v) && v.every((s) => typeof s === "string");
  return "set" in op ? op.set !== undefined : "del" in op ? op.del === true : words(op.add) && words(op.remove);
};

export async function POST(req: Request) {
  try {
    if (!(await signedIn())) return Response.json({ setup: false }, { status: 401 });
    const text = await req.text();
    const body = text.length <= MAX ? JSON.parse(text) : null;
    if (!Array.isArray(body?.ops) || !body.ops.every(isOp)) return Response.json({ error: "bad change" }, { status: 400 });
    // A tab left open since an older version may not know newer recipes, and would delete them.
    if (body.build !== build) return Response.json({ build }, { status: 409 });
    const row = await transaction(async (db) => {
      const { rows } = await db.query("SELECT state FROM planner_household WHERE id = 1 FOR UPDATE");
      const state = apply(rows[0].state, body.ops);
      const done = await db.query("UPDATE planner_household SET state = $1, version = version + 1 WHERE id = 1 RETURNING version", [JSON.stringify(state)]);
      return { state, version: done.rows[0].version as number };
    });
    return Response.json({ ...row, build });
  } catch (e) {
    return down(e);
  }
}
