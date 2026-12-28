import { signIn, signOut } from "@/lib/server/session";

const down = (e: unknown) => {
  console.error("Session error:", e);
  return Response.json({ error: "Can't reach the database right now. Try again in a minute." }, { status: 503 });
};

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (typeof body?.password !== "string" || !body.password || body.password.length > 200)
    return Response.json({ error: "Enter a password." }, { status: 400 });
  try {
    const error = await signIn(body.password, body.setup === true);
    return error ? Response.json({ error }, { status: 401 }) : Response.json({ ok: true });
  } catch (e) {
    return down(e);
  }
}

export async function DELETE() {
  try {
    await signOut();
    return Response.json({ ok: true });
  } catch (e) {
    return down(e);
  }
}
