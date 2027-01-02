"use client";

import { useSyncExternalStore } from "react";
import { apply, diff, same, type Obj } from "./patch";
import { EMPTY, onEdit, read, replace, type State } from "./store";

/**
 * Keeps this browser and the database in step. The browser's copy is always used first, so the app
 * opens instantly and works without a signal. BASE is what the database last said, and whatever
 * differs from it is still waiting to be sent.
 */
export type Status =
  | "checking"
  | "setup" // nobody has chosen a password yet
  | "signed-out"
  | "ready"
  | "offline" // signed in before, can't reach the database now
  | "down" // never signed in here, can't reach the database
  | "alone"; // chose to keep this device to itself

const BASE = "my-recipes:base";
const ALONE = "my-recipes:alone";
const EVERY = 20_000;

let status: Status = "checking";
let busy = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const say = (next: Status) => {
  if (next === status) return;
  status = next;
  listeners.forEach((l) => l());
};

const get = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const put = (key: string, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* keeps working for this visit */ }
};
const base = (): Obj | null => { const s = get(BASE); return s ? JSON.parse(s) : null; };
const here = () => read() as unknown as Obj;

/** Signed in here before, so there's something to show while it checks. */
export const linked = () => !!get(BASE);

/** The first time a device signs in, what it already had fills any gaps in what's shared. */
function join(theirs: Obj, mine: State): Obj {
  if (!Object.keys(theirs).length) return mine as unknown as Obj;
  const t = { ...EMPTY, ...(theirs as unknown as Partial<State>) };
  const both = <T extends { id: string }>(a: T[], b: T[]) => [...a, ...b.filter((x) => !a.some((y) => y.id === x.id))];
  const setting = <K extends "never" | "most" | "pastaMost">(k: K): State[K] => (same(t[k], EMPTY[k]) ? mine[k] : t[k]);
  const out: State = {
    verdicts: { ...mine.verdicts, ...t.verdicts },
    plans: { ...mine.plans, ...t.plans },
    edits: { ...mine.edits, ...t.edits },
    pantry: { ...mine.pantry, ...t.pantry },
    house: t.house ?? mine.house,
    shop: t.shop ?? mine.shop,
    extras: { ...mine.extras, ...t.extras },
    custom: both(t.custom, mine.custom),
    cooked: [...t.cooked, ...mine.cooked.filter((c) => !t.cooked.some((x) => x.at === c.at && x.id === c.id))],
    placed: [...new Set([...t.placed, ...mine.placed])],
    never: setting("never"),
    most: setting("most"),
    pastaMost: setting("pastaMost"),
  };
  return out as unknown as Obj;
}

/** Picks up a newer version of the app, once, and not while someone is typing. */
function reload(build: string) {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement && el.type !== "checkbox") return;
  try {
    if (sessionStorage.getItem("my-recipes:reloaded") === build) return;
    sessionStorage.setItem("my-recipes:reloaded", build);
  } catch { return; }
  location.reload();
}

export async function sync(): Promise<void> {
  if (get(ALONE)) return say("alone");
  if (busy) { again = true; return; }
  busy = true;
  again = false;
  try {
    const was = base();
    const sent = here();
    const ops = was ? diff(was, sent) : [];
    const res = await fetch("/api/sync", ops.length
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ops, build: process.env.BUILD }), signal: AbortSignal.timeout(15000) }
      : { cache: "no-store", signal: AbortSignal.timeout(15000) });
    const body = await res.json();
    if (res.status === 401) return say(body.setup ? "setup" : "signed-out");
    if (res.status === 409 || (res.ok && body.build !== process.env.BUILD)) {
      reload(body.build);
      return say(was ? "offline" : "down");
    }
    if (!res.ok) throw new Error(body.error);
    const theirs: Obj = body.state;
    const now = here();
    const next = was ? apply(theirs, diff(sent, now)) : join(theirs, read());
    put(BASE, JSON.stringify(theirs));
    if (!same(next, now)) replace(next as unknown as Partial<State>);
    say("ready");
    if (diff(theirs, here()).length) again = true;
  } catch {
    say(linked() ? "offline" : "down");
  } finally {
    busy = false;
    if (again) soon();
  }
}

function soon() {
  clearTimeout(timer);
  timer = setTimeout(sync, 400);
}

/** Starts listening. Returns how to stop. */
export function start(): () => void {
  const look = () => {
    if (document.visibilityState === "visible" && status !== "setup" && status !== "signed-out") sync();
  };
  onEdit(soon);
  sync();
  const every = setInterval(look, EVERY);
  document.addEventListener("visibilitychange", look);
  window.addEventListener("online", look);
  return () => {
    onEdit(() => {});
    clearInterval(every);
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", look);
    window.removeEventListener("online", look);
  };
}

/** Returns what went wrong, or null. */
export async function signIn(password: string, setup: boolean): Promise<string | null> {
  try {
    const res = await fetch("/api/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password, setup }),
    });
    if (!res.ok) return (await res.json()).error;
  } catch {
    return "Can't connect. Check your signal and try again.";
  }
  put(ALONE, null);
  await sync();
  return null;
}

export async function signOut(): Promise<string | null> {
  await sync();
  if (status !== "ready" || diff(base() ?? {}, here()).length) return "Some changes haven't been saved yet. Try again when you're connected.";
  try {
    if (!(await fetch("/api/session", { method: "DELETE" })).ok) throw 0;
  } catch {
    return "Couldn't sign out. Try again in a minute.";
  }
  put(BASE, null);
  replace({});
  say("signed-out");
  return null;
}

/** Skips the database on this device. */
export function goAlone() {
  put(ALONE, "1");
  say("alone");
}

export function comeBack() {
  put(ALONE, null);
  say("checking");
  sync();
}

export const useSync = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => status, () => "checking" as Status);
