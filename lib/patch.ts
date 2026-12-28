/**
 * Small changes to the saved state, so two phones can edit at once without overwriting each other.
 * A change says what moved, not what the whole state looks like now.
 */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json | undefined };
export type Obj = { [key: string]: Json | undefined };
export type Op = { path: string[] } & ({ set: Json } | { del: true } | { add: string[]; remove: string[] });

/** Lists where order doesn't matter, so ticks from two people both count. */
const SETS = new Set(["checked", "exact", "locked", "never", "placed"]);

const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);

/** The database hands objects back with their keys in a different order. */
const steady = (x: unknown): string =>
  JSON.stringify(x, (_, v) => (isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v)) ?? "";
export const same = (a: unknown, b: unknown) => steady(a) === steady(b);

export function diff(a: Obj, b: Obj, path: string[] = []): Op[] {
  const ops: Op[] = [];
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const was = a[key];
    const is = b[key];
    const at = [...path, key];
    if (is === undefined) {
      if (was !== undefined) ops.push({ path: at, del: true });
    } else if (isObj(was) && isObj(is)) {
      ops.push(...diff(was, is, at));
    } else if (SETS.has(key) && Array.isArray(was) && Array.isArray(is)) {
      const add = (is as string[]).filter((x) => !(was as string[]).includes(x));
      const remove = (was as string[]).filter((x) => !(is as string[]).includes(x));
      if (add.length || remove.length) ops.push({ path: at, add, remove });
    } else if (!same(was, is)) {
      ops.push({ path: at, set: is });
    }
  }
  return ops;
}

const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);

export function apply(state: Obj, ops: Op[]): Obj {
  const next = structuredClone(state);
  for (const op of ops) {
    if (!op.path.length || op.path.some((k) => UNSAFE.has(k))) continue;
    let at: Obj | null = next;
    for (const [i, key] of op.path.slice(0, -1).entries()) {
      if (i === 0 && at![key] === undefined) at![key] = {};
      const child: Json | undefined = at![key];
      // Someone deleted what this change was about, so the change has nothing to land on.
      if (!isObj(child)) { at = null; break; }
      at = child;
    }
    if (!at) continue;
    const key = op.path[op.path.length - 1];
    if ("set" in op) at[key] = op.set;
    else if ("del" in op) delete at[key];
    else {
      const now = Array.isArray(at[key]) ? (at[key] as string[]) : [];
      at[key] = [...new Set([...now.filter((x) => !op.remove.includes(x)), ...op.add])];
    }
  }
  return next;
}
