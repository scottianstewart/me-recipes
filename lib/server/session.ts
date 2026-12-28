import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { query, transaction } from "./db";

const COOKIE = "planner_session";
const DAYS = 365;
const TRIES = 8;
const stretch = promisify(scrypt) as (password: string, salt: Buffer, size: number) => Promise<Buffer>;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

async function hash(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await stretch(password, salt, 64)).toString("hex")}`;
}

async function matches(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(":").map((x) => Buffer.from(x, "hex"));
  return timingSafeEqual(await stretch(password, salt, 64), key);
}

export async function signedIn(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  return (await query("SELECT 1 FROM planner_sessions WHERE token_hash = $1 AND expires_at > now()", [sha(token)])).length > 0;
}

export async function needsSetup(): Promise<boolean> {
  const [row] = await query<{ password: string | null }>("SELECT password FROM planner_household WHERE id = 1");
  return !row?.password;
}

/** The first password anyone enters becomes the password. Returns what went wrong, or null. */
export async function signIn(password: string, setup: boolean): Promise<string | null> {
  if (setup && password.length < 8) return "Use at least 8 characters.";
  const problem = await transaction(async (db) => {
    const { rows } = await db.query("SELECT password, tries, locked_until > now() AS locked FROM planner_household WHERE id = 1 FOR UPDATE");
    const { password: stored, tries, locked } = rows[0];
    if (!stored) {
      if (!setup) return "Set a password first. Reload the page to do that.";
      await db.query("UPDATE planner_household SET password = $1 WHERE id = 1", [await hash(password)]);
      return null;
    }
    if (setup) return "A password is already set. Reload the page and sign in with it.";
    if (locked) return "Too many wrong tries. Wait 5 minutes and try again.";
    if (await matches(password, stored)) {
      await db.query("UPDATE planner_household SET tries = 0, locked_until = NULL WHERE id = 1");
      return null;
    }
    const full = tries + 1 >= TRIES;
    await db.query("UPDATE planner_household SET tries = $1, locked_until = CASE WHEN $2 THEN now() + interval '5 minutes' END WHERE id = 1", [full ? 0 : tries + 1, full]);
    return "That password isn't right.";
  });
  if (problem) return problem;
  const token = randomBytes(32).toString("base64url");
  await query("DELETE FROM planner_sessions WHERE expires_at < now()");
  await query("INSERT INTO planner_sessions (token_hash, expires_at) VALUES ($1, now() + make_interval(days => $2))", [sha(token), DAYS]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DAYS * 86400,
  });
  return null;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query("DELETE FROM planner_sessions WHERE token_hash = $1", [sha(token)]);
  jar.delete(COOKIE);
}

/** For routes that cost money or storage. */
export async function refuse(): Promise<Response | null> {
  const ok = await signedIn().catch(() => false);
  return ok ? null : Response.json({ error: "Sign in first." }, { status: 401 });
}
