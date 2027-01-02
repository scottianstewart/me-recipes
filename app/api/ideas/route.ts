import { CATALOG } from "@/lib/library/catalog";
import { refuse } from "@/lib/server/session";

export const maxDuration = 60;

const KINDS = ["breakfast", "lunch", "dinner"];
const TAGS = ["mediterranean", "italian", "japanese", "asian", "mexican", "american", "indian", "bluemed", "pasta", "rice", "soup", "seafood", "chicken", "vegetarian", "one-pot", "quick", "sandwich"];

const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const text = { type: "string" };
const schema = obj({
  ideas: {
    type: "array",
    items: obj({
      title: text,
      description: text,
      kind: { type: "string", enum: KINDS },
      prep: { type: "integer" },
      cook: { type: "integer" },
      tags: { type: "array", items: { type: "string", enum: TAGS } },
      ingredients: { type: "array", items: obj({ key: text, qty: { type: "number" }, note: text }) },
      steps: { type: "array", items: text },
    }),
  },
});

const words = (v: unknown, most: number, long: number): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, most).map((x) => x.slice(0, long)) : [];
const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Asks Claude what this kitchen could make. */
export async function POST(req: Request) {
  const no = await refuse();
  if (no) return no;
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return fail("This needs an Anthropic API key. Add ANTHROPIC_API_KEY to the project in Vercel, then redeploy.", 503);

  const body = await req.json().catch(() => null);
  const stock = Object.entries((body?.stock ?? {}) as Record<string, unknown>).filter((x): x is [string, number] => !!CATALOG[x[0]]?.packSize && typeof x[1] === "number" && x[1] > 0);
  if (!stock.length) return fail("Add some food to your kitchen first.", 400);
  const people = Math.min(12, Math.max(1, Math.round(Number(body.people)) || 2));
  const most = Math.min(20, Math.max(3, Math.round(Number(body.most)) || 8));
  const kind = KINDS.includes(body.kind) ? (body.kind as string) : null;
  const never = words(body.never, 40, 60);
  const avoid = words(body.avoid, 60, 120);
  const want = typeof body.want === "string" ? body.want.trim().slice(0, 200) : "";

  const prompt = `Come up with 5 different ${kind ?? "meals, mostly dinners,"}${kind ? " ideas" : ""} for ${people} people using only the food this home has.

Food at home, as key | name | how much there is | unit:
${stock.map(([k, n]) => `${k} | ${CATALOG[k].name} | ${Math.round(n * 100) / 100} | ${CATALOG[k].unit}`).join("\n")}

Basics that are always there, as key | name | unit:
${Object.values(CATALOG).filter((c) => !c.packSize).map((c) => `${c.key} | ${c.name} | ${c.unit}`).join("\n")}

Rules:
- Every ingredient must be a key from those two lists. Never add anything else, not even in the steps or as an optional extra.
- qty is the total for all ${people} people, in that food's unit, and never more than there is.
- At most ${most} ingredients, not counting salt, pepper, oil and water. Fewer is better.
- ${never.length ? `Never use these in any form: ${never.join(", ")}.` : "Nothing is off limits."}
- Real, familiar, home-style food people would recognize. No odd combinations. If the food here only makes one or two good meals, give only those.
- Lean Mediterranean and blue zones: beans, greens, whole grains, olive oil, fish. Italian and Japanese are favorites. At most one pasta dish.
- Use up food that spoils first.
- note is a short prep note like "diced", or empty.
- Steps are short and complete, 3 to 6 of them, with heat, times and how to tell it's done. Give safe temperatures in °F for meat, poultry, fish and eggs.
- description is one plain sentence. Don't use em dashes anywhere.
- tags: put the cuisine first. Add bluemed only if it's mostly beans, vegetables, whole grains or fish. Add pasta if it has any pasta.${avoid.length ? `\n- Already seen, so don't repeat or lightly reword: ${avoid.join("; ")}.` : ""}${want ? `\n\nWhat they feel like, in their words. Follow it where the rules above allow: ${JSON.stringify(want)}` : ""}`;

  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2026-10-21" },
      body: JSON.stringify({
        model: "claude-sonnet-5-6",
        max_tokens: 12000,
        output_config: { effort: "low", format: { type: "json_schema", schema } },
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(55_000),
    });
  } catch (e) {
    console.error("Ideas error:", e);
    return fail("That took too long. Try again.", 504);
  }
  if (!res.ok) {
    const why = await res.text();
    console.error("Ideas error:", res.status, why.slice(0, 500));
    if (res.status === 401 || res.status === 403) return fail("The Anthropic API key in Vercel isn't working. Check it, then redeploy.", 502);
    if (/credit balance/i.test(why)) return fail("The Anthropic account is out of credit. Add some at platform.claude.com.", 502);
    return fail(res.status === 429 || res.status >= 500 ? "Claude is busy right now. Try again in a minute." : "Claude couldn't answer that. Try again.", 502);
  }
  try {
    const answer = await res.json();
    if (answer.stop_reason !== "end_turn") throw new Error(`stopped: ${answer.stop_reason}`);
    const said = (answer.content as { type: string; text?: string }[]).find((b) => b.type === "text")?.text ?? "";
    return Response.json({ ideas: JSON.parse(said.replace(/\s*\u2014\s*/g, ", ")).ideas });
  } catch (e) {
    console.error("Ideas error:", e);
    return fail("Claude couldn't answer that. Try again.", 502);
  }
}
