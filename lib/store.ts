"use client";

import { useMemo, useSyncExternalStore } from "react";
import { LIBRARY, applyEdit, toggleShortcut, whyHidden, type Edit, type Meal } from "@/lib/library";
import { CATALOG } from "@/lib/library/catalog";
import {
  addDays, buildGroceries, carriedInto, currentWeek, DAYS, daysGone, fillLunches, generatePlan, houseMeals, isBlueMed, isLocked, isPasta, isSlow, keptNights, movedMeals, pastaFull,
  openLunches, repairLunches, settleWeek, stockOn, SUNDAY, sundayExtra, swapsFor, withMeal,
  todayIs, type Groceries, type Lunch, type Night, type Pantry, type Slot, type Verdict, type WeekPlan, type Who,
} from "@/lib/planner";

/** Everything the app remembers. Kept in this browser, and shared through the database by lib/sync.ts. */
export interface State {
  verdicts: Record<string, Verdict>;
  plans: Record<string, WeekPlan>;
  custom: Meal[];
  /** Your versions of recipes, by id. */
  edits: Record<string, Edit>;
  /** Ingredients that keep a recipe out of everything. */
  never: string[];
  /** Longest ingredient list you'll put up with. */
  most: number;
  pastaMost: number;
  cooked: { id: string; at: string; note: string }[];
  /** One-time changes already made to this browser's plans, so undoing them sticks. */
  placed: string[];
  /** Food counted at home. */
  pantry: Pantry;
  /** Living on what's here until the next shop. */
  house: { from: string; until: string } | null;
  /** The day of the next big shop. The plan and the list run from there. */
  shop: string | null;
  /** Things added to the list by hand. They stay until the day after they're ticked. */
  extras: Record<string, Extra>;
}

export interface Extra { text: string; costco: boolean; price?: number; got: string | null }

/** What's on the list by hand right now. */
export const extrasNow = (s: Pick<State, "extras">) =>
  Object.entries(s.extras).filter(([, x]) => !x.got || x.got >= todayIs()).map(([id, x]) => ({ id, ...x })).sort((a, b) => a.id.localeCompare(b.id));

const KEY = "my-recipes:v1";
export const EMPTY: State = { verdicts: {}, plans: {}, custom: [], edits: {}, never: ["mushrooms", "scallops"], most: 8, pastaMost: 2, cooked: [], placed: [], pantry: {}, house: null, shop: null, extras: {} };

let state: State | null = null;
const listeners = new Set<() => void>();

/** When recipes leave the library, forget choices about them and any week that used them. */
function dropMissing(s: State): State {
  const known = new Set([...LIBRARY, ...s.custom].map((m) => m.id));
  return {
    ...s,
    custom: s.custom.map((m) => ({ ...m, batch: m.batch ?? 1 })),
    edits: Object.fromEntries(Object.entries(s.edits).filter(([id, e]) => known.has(id) && e.lines.every((l) => !l.key || CATALOG[l.key]))),
    verdicts: Object.fromEntries(Object.entries(s.verdicts).filter(([id]) => known.has(id))),
    plans: Object.fromEntries(Object.entries(s.plans).filter(([, p]) => p.nights.every((n) => n.meals.every((id) => known.has(id))))),
  };
}

/** Dinners the food was already bought for. Each goes on its night once. */
const ALREADY = [{ week: "2026-12-28", day: 0, meal: "japanese-beef-curry" }];

function placeAlready(s: State): State {
  if (!s.placed.includes("any-pasta")) s = { ...s, placed: [...s.placed, "any-pasta"], pastaMost: 7 };
  for (const { week, day, meal } of ALREADY) {
    const id = `${week}:${day}`;
    const plan = s.plans[week];
    if (!plan || s.placed.includes(id)) continue;
    const nights = plan.nights.map((n, i) => (i === day ? { who: n.who === "out" ? "adults" as const : n.who, meals: [meal], have: true } : n));
    s = { ...s, placed: [...s.placed, id], plans: { ...s.plans, [week]: { ...plan, nights } } };
  }
  return s;
}

/** What the fridge and cupboard photos showed on December 29. Amounts are by eye, and rice is split between the two kinds recipes ask for. */
const PHOTOS: Record<string, number> = {
  salami: 24, meatballs: 16, "frozen-veg": 12, milk: 5, cream: 1, egg: 2, parmesan: 4, mozzarella: 6, cheddar: 4, carrot: 6, apple: 1, orange: 1,
  jam: 2, pepperoncini: 10, "japanese-bbq": 1.5, "bbq-sauce": 0.5, "coconut-milk": 2, lentil: 2, rice: 5, "short-rice": 3, udon: 9.5, buldak: 5,
  yeast: 6, seaweed: 4, cracker: 10, "pb-pretzel": 8,
};

function fromPhotos(s: State): State {
  if (s.placed.includes("kitchen-photos") || !Object.keys(s.plans).length) return s;
  const seen = Object.fromEntries(Object.entries(PHOTOS).map(([key, qty]) => [key, { qty, on: "2026-12-29" }]));
  return { ...s, pantry: { ...seen, ...s.pantry }, placed: [...s.placed, "kitchen-photos"] };
}

/** Fills the days up to the next shop with meals that need nothing bought. Works within this week. */
function eatIn(s: State, until: string, seed?: number): State {
  const week = currentWeek();
  if (!s.plans[week]) return s;
  const from = daysGone(week) - 1;
  const end = DAYS.filter((_, d) => addDays(week, d) < until).length;
  const inputs = inputsFor(s, week);
  const plan = repairLunches(s.plans[week], inputs);
  const stock = stockOn(plan, buildGroceries(plan, inputs.meals, inputs.carried, inputs.verdicts), inputs.carried, from);
  const next = houseMeals(plan, inputs, stock, from, end, seed);
  return { ...s, house: { from: addDays(week, from), until }, plans: withNextMonday(s, { ...s.plans, [week]: next }, week) };
}

/** Lets the meals it picked change again. */
function unlockHouse(s: State): State {
  const week = currentWeek();
  const plan = s.plans[week];
  if (!s.house || !plan) return s;
  const today = daysGone(week) - 1;
  const inside = (slot: string) => {
    const day = Number(slot.split(":")[1]);
    return day >= today && addDays(week, day) >= s.house!.from && addDays(week, day) < s.house!.until;
  };
  return { ...s, plans: { ...s.plans, [week]: { ...plan, locked: (plan.locked ?? []).filter((x) => !inside(x)) } } };
}

/** Once: a dozen eggs, a bag of orange chicken, and no shopping until January 2. */
function untilJanuary2(s: State): State {
  if (s.placed.includes("house-january-2") || !Object.keys(s.plans).length) return s;
  const pantry: Pantry = { ...s.pantry, "orange-chicken": s.pantry["orange-chicken"] ?? { qty: 22, on: "2026-12-29" } };
  if (pantry.egg?.qty === 2) pantry.egg = { qty: 12, on: "2026-12-29" };
  const next = { ...s, pantry, placed: [...s.placed, "house-january-2"] };
  return todayIs() < "2027-01-02" ? eatIn(next, "2027-01-02") : next;
}

/** The days until the January 2 shop, as agreed. */
const AGREED: { day: number; breakfast: string | null; lunch?: Lunch; dinner: string }[] = [
  { day: 1, breakfast: null, dinner: "creamy-buldak-with-egg-and-cheese" },
  { day: 2, breakfast: "parmesan-scrambled-eggs", lunch: { meal: "salami-cheese-and-crackers" }, dinner: "orange-chicken-and-rice" },
  { day: 3, breakfast: null, lunch: { left: true }, dinner: "japanese-barbecue-meatball-bowls" },
  { day: 4, breakfast: null, lunch: { meal: "creamy-buldak-with-egg-and-cheese" }, dinner: "udon-soup-with-egg-and-vegetables" },
];

/** Once, puts those meals in, over anything that was locked. */
function agreedDays(s: State): State {
  const week = "2026-12-28";
  if (s.placed.includes("agreed-december-29") || !s.plans[week]) return s;
  let plan = s.plans[week];
  for (const { day, breakfast, lunch, dinner } of AGREED) {
    if (addDays(week, day) < todayIs()) continue;
    const nights = plan.nights.map((n, d) => (d === day ? { who: n.who === "out" ? ("adults" as const) : n.who, meals: [dinner] } : n));
    plan = withLock({ ...plan, nights, breakfasts: { ...plan.breakfasts, [day]: breakfast } }, "dinner", day, true);
    if (lunch) plan = withLock(withMeal(plan, "lunch", day, lunch), "lunch", day, true);
  }
  const house = todayIs() < "2027-01-02" ? { from: s.house?.from ?? "2026-12-29", until: "2027-01-02" } : s.house;
  return { ...s, house, plans: { ...s.plans, [week]: plan }, placed: [...s.placed, "agreed-december-29"] };
}

/** Once, trades the whole chickens planned for a Sunday for a rotisserie one. */
function rotisserieSundays(s: State): State {
  if (s.placed.includes("rotisserie-sundays") || !Object.keys(s.plans).length) return s;
  const plans = { ...s.plans };
  for (const week of Object.keys(plans).filter((w) => w >= currentWeek())) {
    const night = plans[week].nights[SUNDAY];
    if (!night.have && ["slow-roasted-chicken-with-potatoes", "slow-cooker-lemon-garlic-chicken"].includes(night.meals[0]))
      plans[week] = withMeal(plans[week], "dinner", SUNDAY, ["rotisserie-chicken-with-roasted-potatoes"]);
  }
  return { ...s, plans, placed: [...s.placed, "rotisserie-sundays"] };
}

/** Once, moves the dinners still ahead toward beans, greens and fish. Locked and already bought food stays. */
function blueMedWeeks(s: State): State {
  if (s.placed.includes("blue-med") || !Object.keys(s.plans).length) return s;
  let plans = { ...s.plans };
  for (const week of Object.keys(plans).filter((w) => w >= currentWeek() && !plans[w].checked.length).sort()) {
    const plan = plans[week];
    const inputs = inputsFor({ ...s, plans }, week);
    const keep = keptNights(plan);
    const gone = daysGone(week);
    plan.nights.forEach((n, d) => {
      if (d < gone || n.who === "out" || isBlueMed(inputs.meals.get(n.meals[0]))) keep[d] = n;
    });
    const { nights } = generatePlan({ weekStart: week, who: plan.nights.map((n) => n.who), keep, seed: 7, ...inputs });
    if (nights.some((n, d) => plan.nights[d].meals.length && !n.meals.length)) continue;
    plans[week] = repairLunches({ ...plan, nights }, inputs);
    plans = withNextMonday({ ...s, plans }, plans, week);
  }
  return { ...s, plans, placed: [...s.placed, "blue-med"] };
}

/** Trades pasta nights past the limit, or back to back, for the cheapest thing that fits. Locked, past and already bought ones stay. */
function easePasta(s: State): State {
  let plans = { ...s.plans };
  for (const week of Object.keys(plans).filter((w) => w >= currentWeek() && !plans[w].checked.length).sort()) {
    const inputs = inputsFor({ ...s, plans }, week);
    let plan = plans[week];
    for (let day = 6; day >= daysGone(week); day--) {
      const n = plan.nights[day];
      if (n.who === "out" || n.have || isLocked(plan, "dinner", day) || !n.meals.some((id) => isPasta(inputs.meals.get(id)))) continue;
      if (!pastaFull(plan.nights, day, inputs.meals, s.pastaMost)) continue;
      const meals = swapsFor(plan, day, inputs, false, 1)[0]?.meals;
      if (meals) plan = withMeal(plan, "dinner", day, meals);
    }
    if (plan === plans[week]) continue;
    plans[week] = repairLunches(plan, inputs);
    plans = withNextMonday({ ...s, plans }, plans, week);
  }
  return { ...s, plans };
}

/** Once, puts the curry udon on this weekend: Saturday dinner, or Sunday if Saturday is spoken for. */
function curryUdon(s: State): State {
  const week = "2026-12-28", id = "freezer-bag-curry-udon";
  const plan = s.plans[week];
  if (s.placed.includes("curry-udon") || !Object.keys(s.plans).length) return s;
  s = { ...s, verdicts: { ...s.verdicts, [id]: "everyone" }, placed: [...s.placed, "curry-udon"] };
  const day = plan && [5, 6].find((d) => addDays(week, d) >= todayIs() && plan.nights[d].who !== "out" && !plan.nights[d].have && !isLocked(plan, "dinner", d));
  if (!plan || day === undefined || plan.nights.some((n) => n.meals.includes(id))) return s;
  const put = repairLunches(withLock(withMeal(plan, "dinner", day, [id]), "dinner", day, true), inputsFor(s, week));
  return { ...s, plans: withNextMonday(s, { ...s.plans, [week]: put }, week) };
}

/** Once, puts the bouillon you asked for on the Costco list. */
function addBouillon(s: State): State {
  if (s.placed.includes("bouillon") || !Object.keys(s.plans).length) return s;
  return { ...s, extras: { ...s.extras, bouillon: { text: "Better Than Bouillon, chicken, 21 oz", costco: true, price: 9.49, got: null } }, placed: [...s.placed, "bouillon"] };
}

/** Once, sets the January 2 shop. */
function shopSaturday(s: State): State {
  if (s.placed.includes("shop-january-2") || !Object.keys(s.plans).length) return s;
  return { ...s, shop: s.shop ?? (todayIs() <= "2027-01-03" ? "2027-01-02" : null), placed: [...s.placed, "shop-january-2"] };
}

/** Once, brings back a limit on pasta. It can be changed on the Recipes page. */
function pastaTwice(s: State): State {
  if (s.placed.includes("pasta-twice") || !Object.keys(s.plans).length) return s;
  return { ...easePasta({ ...s, pastaMost: Math.min(s.pastaMost, 2) }), placed: [...s.placed, "pasta-twice"] };
}

/** Once, gives the Sundays already planned something slow. */
function slowSundays(s: State): State {
  if (s.placed.includes("slow-sundays") || !Object.keys(s.plans).length) return s;
  const plans = { ...s.plans };
  for (const week of Object.keys(plans).filter((w) => w >= currentWeek()).sort()) {
    const plan = plans[week];
    const night = plan.nights[SUNDAY];
    const inputs = inputsFor({ ...s, plans }, week);
    if (night.have || night.who === "out" || isLocked(plan, "dinner", SUNDAY) || isSlow(inputs.meals.get(night.meals[0]))) continue;
    const pick = swapsFor(plan, SUNDAY, inputs, false, 1)[0];
    if (pick) plans[week] = withMeal(plan, "dinner", SUNDAY, pick.meals);
  }
  return { ...s, plans, placed: [...s.placed, "slow-sundays"] };
}

/** Once, gives Mondays that are already planned the Sunday leftovers. */
function mondayLeftovers(s: State): State {
  if (s.placed.includes("monday-leftovers") || !Object.keys(s.plans).length) return s;
  const plans = { ...s.plans };
  for (const week of Object.keys(plans).filter((w) => w >= currentWeek() && !daysGone(w))) {
    const plan = plans[week];
    if (plan.lunches?.[0] && !isLocked(plan, "lunch", 0) && inputsFor(s, week).lastSunday) plans[week] = withMeal(plan, "lunch", 0, { left: true });
  }
  return { ...s, plans, placed: [...s.placed, "monday-leftovers"] };
}

/** Keeps every week from now on with lunches that still make sense. Past weeks stay as they were. */
function addLunches(s: State): State {
  const plans = { ...s.plans };
  for (const week of Object.keys(plans).filter((w) => w >= currentWeek()).sort())
    plans[week] = repairLunches(plans[week], inputsFor({ ...s, plans }, week));
  return { ...s, plans };
}

const tidy = (saved: Partial<State>): State => addLunches(curryUdon(addBouillon(shopSaturday(pastaTwice(blueMedWeeks(mondayLeftovers(rotisserieSundays(slowSundays(placeAlready(agreedDays(untilJanuary2(replaceNever(fromPhotos(dropMissing({ ...EMPTY, ...saved })))))))))))))));

export function read(): State {
  if (state) return state;
  try {
    state = tidy(JSON.parse(localStorage.getItem(KEY) || "{}"));
  } catch {
    state = EMPTY;
  }
  return state!;
}

function keep(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage is full or blocked. The app still works until the tab closes.
  }
  listeners.forEach((l) => l());
}

/** Takes on what another device saved. */
export const replace = (saved: Partial<State>) => keep(tidy(saved));

/** Runs after a change made here, so it can be shared. */
let afterEdit = () => {};
export const onEdit = (f: () => void) => { afterEdit = f; };

function update(change: (s: State) => Partial<State>) {
  const now = read();
  keep({ ...now, ...change(now) });
  afterEdit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    state = null;
    l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

const mealMap = (custom: Meal[], edits: State["edits"]) =>
  new Map([...custom, ...LIBRARY].map((m) => [m.id, applyEdit(m, edits[m.id])]));

const originalOf = (s: State, id: string) => [...s.custom, ...LIBRARY].find((m) => m.id === id);

/** Dinners from the two weeks before, and Sundays from the six before, so they don't come straight back. */
function recentTo(week: string, plans: State["plans"]) {
  return new Set([1, 2, 3, 4, 5, 6].flatMap((n) => {
    const nights = plans[addDays(week, -7 * n)]?.nights ?? [];
    return (n > 2 ? nights.slice(SUNDAY) : nights).flatMap((x) => x.meals);
  }));
}

function inputsFor(s: State, week: string) {
  const meals = mealMap(s.custom, s.edits);
  const verdicts = Object.fromEntries(
    [...meals.values()].flatMap((m) => {
      // Hidden ones count as a no, so they aren't mistaken for ones nobody has sorted yet.
      const v = whyHidden(m, s.never, s.most) ? ("skip" as const) : s.verdicts[m.id];
      return v ? [[m.id, v]] : [];
    })
  );
  const lastLunches = new Set((s.plans[addDays(week, -7)]?.lunches ?? []).flatMap((l) => (l && !l.left ? [l.meal] : [])));
  return { meals, verdicts, carried: carriedInto(week, s.plans, meals, verdicts, s.pantry), recent: recentTo(week, s.plans), lastLunches,
    lastSunday: sundayExtra(s.plans[addDays(week, -7)], meals), pastaMost: s.pastaMost };
}

/** Swaps never-wanted dinners out of this week and any later ones. Past weeks stay as they were. */
function replaceNever(s: State): State {
  const plans = { ...s.plans };
  for (const week of Object.keys(plans).filter((w) => w >= currentWeek())) {
    const inputs = inputsFor({ ...s, plans }, week);
    plans[week].nights.forEach((night, day) => {
      if (night.have || !night.meals.some((id) => whyHidden(inputs.meals.get(id)!, s.never, s.most))) return;
      const plan = plans[week];
      const meals = swapsFor(plan, day, inputs, false, 1)[0]?.meals ?? [];
      plans[week] = { ...plan, nights: plan.nights.map((n, i) => (i === day ? { ...n, meals } : n)) };
    });
  }
  return { ...s, plans };
}

/** A Monday the kids went to their mom's. They're here every other week from there. */
const ADULTS_WEEK = "2026-12-28";

const dayNumber = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

const kidsHere = (week: string) => Math.abs(Math.round((dayNumber(week) - dayNumber(ADULTS_WEEK)) / 7)) % 2 === 1;

/** Follows the custody calendar, unless this week was already set by hand. */
function whoFor(s: State, week: string): Who[] {
  return s.plans[week]?.nights.map((n) => n.who) ?? Array(7).fill(kidsHere(week) ? "everyone" : "adults");
}

const withLock = (plan: WeekPlan, slot: Slot, day: number, on: boolean): WeekPlan => {
  const rest = (plan.locked ?? []).filter((x) => x !== `${slot}:${day}`);
  return { ...plan, locked: on ? [...rest, `${slot}:${day}`] : rest };
};

export interface Swapped {
  /** The week as it was, for undoing. */
  before: WeekPlan;
  /** Other meals that changed to fit. */
  moved: { slot: Slot; day: number }[];
  saved: number;
}

/** Changes who's eating on one night, keeping the dinner if it still suits them. */
function withWho(s: State, plan: WeekPlan, day: number, who: Who): WeekPlan {
  if ((plan.nights[day].have || isLocked(plan, "dinner", day)) && who !== "out") return { ...plan, nights: plan.nights.map((n, i) => (i === day ? { ...n, who } : n)) };
  const nights: Night[] = plan.nights.map((n, i) => (i === day ? { who, meals: [] } : n));
  const next = withLock({ ...plan, nights }, "dinner", day, false);
  if (who === "out") return next;
  const kept = plan.nights[day].meals;
  const v = s.verdicts[kept[0]];
  if (kept.length === 1 && (v === "everyone" || v === who || (!v && isBlueMed(mealMap(s.custom, s.edits).get(kept[0]))) || (!v && day === SUNDAY && isSlow(mealMap(s.custom, s.edits).get(kept[0]))))) nights[day].meals = kept;
  else nights[day].meals = swapsFor(next, day, inputsFor(s, plan.weekStart), false, 1)[0]?.meals ?? [];
  return next;
}

const savePlan = (s: State, plan: WeekPlan) => {
  const next = plan.weekStart >= currentWeek() ? repairLunches(plan, inputsFor(s, plan.weekStart)) : plan;
  return { plans: withNextMonday(s, { ...s.plans, [plan.weekStart]: next }, plan.weekStart) };
};

/** Next Monday's lunch may be this Sunday's leftovers, so it's checked again when a week changes. */
function withNextMonday(s: State, plans: State["plans"], week: string): State["plans"] {
  const after = addDays(week, 7);
  const next = plans[after];
  if (!next || after < currentWeek()) return plans;
  const inputs = inputsFor({ ...s, plans }, after);
  // A lunch picked by hand is locked, so anything else can make way for leftovers until that week starts.
  const free = next.lunches?.[0] && !isLocked(next, "lunch", 0) && !next.checked.length && !daysGone(after);
  return { ...plans, [after]: repairLunches(free && inputs.lastSunday ? withMeal(next, "lunch", 0, { left: true }) : next, inputs) };
}

export const actions = {
  setVerdict: (id: string, v: Verdict | null) =>
    update((s) => {
      const verdicts = { ...s.verdicts };
      if (v) verdicts[id] = v;
      else delete verdicts[id];
      return { verdicts };
    }),

  setNever: (never: string[]) => update((s) => replaceNever({ ...s, never })),

  setMost: (most: number) => update((s) => replaceNever({ ...s, most })),

  setPastaMost: (pastaMost: number) => update((s) => easePasta({ ...s, pastaMost })),

  saveEdit: (id: string, edit: Edit | null) =>
    update((s) => {
      const { [id]: _old, ...edits } = s.edits;
      return replaceNever({ ...s, edits: edit ? { ...edits, [id]: edit } : edits });
    }),

  toggleShortcut: (id: string, shortcut: string) =>
    update((s) => {
      const original = originalOf(s, id);
      if (!original) return {};
      const next = toggleShortcut(original, s.edits[id], shortcut);
      const { [id]: _old, ...edits } = s.edits;
      return { edits: next ? { ...edits, [id]: next } : edits };
    }),

  addMeal: (meal: Meal) => update((s) => ({ custom: [meal, ...s.custom] })),

  setPhoto: (id: string, imageUrl: string | null) =>
    update((s) => ({ custom: s.custom.map((m) => (m.id === id ? { ...m, imageUrl } : m)) })),

  removeMeal: (id: string) =>
    update((s) => {
      const { [id]: _gone, ...verdicts } = s.verdicts;
      const plans = Object.fromEntries(
        Object.entries(s.plans).map(([k, p]) => [k, { ...p, nights: p.nights.map((n) => ({ ...n, meals: n.meals.filter((m) => m !== id) })) }])
      );
      return { custom: s.custom.filter((m) => m.id !== id), verdicts, plans };
    }),

  /** Plans a week. Days before `from` stay as they are. */
  planWeek: (week: string, from = 0) =>
    update((s) => {
      const who = whoFor(s, week);
      const old = s.plans[week];
      const keep = old ? keptNights(old, from) : {};
      const plan = generatePlan({ weekStart: week, who, keep, seed: Math.floor(Math.random() * 1e9), ...inputsFor(s, week) });
      // Anything already in the cart stays ticked. Meat you buy by weight carries on from the week before.
      const last = s.plans[addDays(week, -7)];
      const before = old ?? last;
      // A new week starts without the breakfasts you skipped the week before.
      const skipped = Object.fromEntries(Object.entries(last?.breakfasts ?? {}).filter(([d, id]) => {
        const day = addDays(week, Number(d) - 7);
        return id === null && !(s.house && day >= s.house.from && day < s.house.until);
      }));
      let next: WeekPlan = {
        ...plan, checked: old?.checked ?? [], exact: before?.exact ?? [], lunchKids: before?.lunchKids,
        breakfasts: old ? old.breakfasts : skipped, kidLunches: old?.kidLunches, locked: old?.locked ?? [],
      };
      if (old?.lunches) next = fillLunches({ ...next, lunches: old.lunches }, inputsFor(s, week), openLunches(old, from));
      const placed = placeAlready({ ...s, plans: { ...s.plans, [week]: next } });
      return { ...placed, ...savePlan(placed, placed.plans[week]) };
    }),

  setWho: (week: string, day: number, who: Who) => update((s) => savePlan(s, withWho(s, s.plans[week], day, who))),

  /** Every cooking night at once. Nights off stay off. */
  setWeekWho: (week: string, who: Who, from = 0) =>
    update((s) => {
      let plan = s.plans[week];
      plan.nights.forEach((n, day) => {
        if (day >= from && n.who !== "out") plan = withWho(s, plan, day, who);
      });
      return savePlan(s, plan);
    }),

  /** Changes one dinner and nothing else. */
  setNight: (week: string, day: number, meals: string[], lock: boolean) =>
    update((s) => savePlan(s, withLock(withMeal(s.plans[week], "dinner", day, meals), "dinner", day, lock))),

  /** Puts a meal in, locks it, and lets the rest of the week rearrange itself around it. */
  swapMeal: (week: string, slot: Slot, day: number, pick: string[] | Lunch): Swapped => {
    const s = read();
    const before = s.plans[week];
    const put = withLock(withMeal(before, slot, day, pick), slot, day, slot === "dinner" || slot === "lunch");
    let plan = put;
    let saved = 0;
    if (week >= currentWeek()) ({ plan, saved } = settleWeek(before, put, inputsFor(s, week), daysGone(week)));
    update(() => ({ plans: withNextMonday(s, { ...s.plans, [week]: plan }, week) }));
    return { before, moved: movedMeals(before, plan).filter((m) => m.slot !== slot || m.day !== day), saved };
  },

  /** Puts the meals back as they were. Anything ticked since stays ticked. */
  undoSwap: (week: string, { nights, lunches, breakfasts, kidLunches, locked }: WeekPlan) =>
    update((s) => ({ plans: withNextMonday(s, { ...s.plans, [week]: { ...s.plans[week], nights, lunches, breakfasts, kidLunches, locked } }, week) })),

  toggleLock: (week: string, slot: Slot, day: number) =>
    update((s) => ({ plans: { ...s.plans, [week]: withLock(s.plans[week], slot, day, !isLocked(s.plans[week], slot, day)) } })),

  /** Takes a breakfast or lunch off one day. */
  dropMeal: (week: string, slot: Exclude<Slot, "dinner">, day: number) =>
    update((s) => {
      const plan = withLock(s.plans[week], slot, day, false);
      if (slot === "breakfast") return savePlan(s, { ...plan, breakfasts: { ...plan.breakfasts, [day]: null } });
      if (slot === "kids") return savePlan(s, { ...plan, kidLunches: { ...plan.kidLunches, [day]: null } });
      return savePlan(s, { ...plan, lunches: DAYS.map((_, d) => (d === day ? null : plan.lunches?.[d] ?? null)) });
    }),

  /** Puts back whatever would usually be there. */
  addMealBack: (week: string, slot: Exclude<Slot, "dinner">, day: number) =>
    update((s) => {
      const plan = s.plans[week];
      if (slot === "lunch") return savePlan(s, fillLunches(plan, inputsFor(s, week), [day]));
      const field = slot === "breakfast" ? "breakfasts" : "kidLunches";
      const { [day]: _gone, ...rest } = plan[field] ?? {};
      return savePlan(s, { ...plan, [field]: rest });
    }),

  /** New lunches, same dinners. Locked ones stay, and so do days without one. */
  planLunches: (week: string, from = 0) =>
    update((s) => savePlan(s, fillLunches(s.plans[week], { ...inputsFor(s, week), shake: String(Math.random()) }, openLunches(s.plans[week], from)))),

  setLunchKids: (week: string, lunchKids: boolean) => update((s) => savePlan(s, { ...s.plans[week], lunchKids })),

  /** Says whether the food for a night is already in the house. */
  setHave: (week: string, day: number, have: boolean) =>
    update((s) => {
      const plan = s.plans[week];
      return savePlan(s, { ...plan, nights: plan.nights.map((n, i) => (i === day ? { ...n, have } : n)) });
    }),

  /** No shopping until a day this week. Asking again picks different meals. */
  eatFromHouse: (until: string) => update((s) => eatIn(unlockHouse(s), until, 2 + Math.floor(Math.random() * 1e9))),

  stopHouse: () => update((s) => ({ ...unlockHouse(s), house: null })),

  /** Sets the day of the next shop this week, or null to go back to shopping by the week. */
  setShop: (day: string | null) =>
    update((s) => {
      const week = currentWeek();
      const plan = s.plans[week];
      const eating = s.house && s.house.until > todayIs();
      const house = !eating ? s.house : day && day > s.house!.from ? { ...s.house!, until: day } : null;
      const next = eating && !house ? { ...unlockHouse(s), house, shop: day } : { ...s, house, shop: day };
      if (!day || !plan?.checked.length || shopDay(s, week)) return next;
      // What was bought earlier in the week is counted as food at home, so its ticks don't carry over to this shop.
      const { meals, verdicts, carried } = inputsFor(s, week);
      const have = stockOn(plan, buildGroceries(plan, meals, carried, verdicts), carried, daysGone(week) - 1);
      const pantry = { ...s.pantry };
      for (const key of plan.checked) if (have[key] !== undefined) pantry[key] = { qty: have[key], on: todayIs() };
      return { ...next, pantry, plans: { ...next.plans, [week]: { ...next.plans[week], checked: [] } } };
    }),

  /** Ticks something off a shop that covers two weeks. */
  toggleTrip: (week: string, key: string, on: boolean) =>
    update((s) => {
      const plans = { ...s.plans };
      for (const w of [week, addDays(week, 7)])
        if (plans[w]) plans[w] = { ...plans[w], checked: on ? [...new Set([...plans[w].checked, key])] : plans[w].checked.filter((k) => k !== key) };
      return { plans };
    }),

  /** Says how much of something is at home right now. */
  addExtra: (text: string, costco: boolean) =>
    update((s) => ({ extras: { ...Object.fromEntries(extrasNow(s).map(({ id, ...x }) => [id, x])), [`x${Date.now().toString(36)}`]: { text, costco, got: null } } })),
  tickExtra: (id: string, on: boolean) => update((s) => ({ extras: { ...s.extras, [id]: { ...s.extras[id], got: on ? todayIs() : null } } })),
  dropExtra: (id: string) =>
    update((s) => {
      const { [id]: _gone, ...extras } = s.extras;
      return { extras };
    }),

  setPantry: (key: string, qty: number) =>
    update((s) => {
      const pantry = { ...s.pantry, [key]: { qty: Math.max(0, qty), on: todayIs() } };
      const week = currentWeek();
      // The count includes anything bought this week, so its tick would count it twice.
      const plans = { ...s.plans };
      for (const w of shopDay(s, week) ? [week, addDays(week, 7)] : [week])
        if (plans[w]?.checked.includes(key)) plans[w] = { ...plans[w], checked: plans[w].checked.filter((k) => k !== key) };
      return { pantry, plans };
    }),

  toggleChecked: (week: string, key: string) =>
    update((s) => {
      const plan = s.plans[week];
      const checked = plan.checked.includes(key) ? plan.checked.filter((k) => k !== key) : [...plan.checked, key];
      return savePlan(s, { ...plan, checked });
    }),

  /** Buys one meat by weight at the counter this week, or goes back to packs. */
  toggleExact: (week: string, key: string) =>
    update((s) => {
      const plan = s.plans[week];
      const now = plan.exact ?? [];
      return savePlan(s, { ...plan, exact: now.includes(key) ? now.filter((k) => k !== key) : [...now, key] });
    }),

  logCooked: (id: string, note: string) =>
    update((s) => ({ cooked: [{ id, at: new Date().toISOString(), note: note.trim() }, ...s.cooked] })),
};

/** Null until the browser's saved state has loaded. */
export function useStore() {
  const s = useSyncExternalStore(subscribe, read, () => null);
  const all = useMemo(() => mealMap(s?.custom ?? [], s?.edits ?? {}), [s?.custom, s?.edits]);
  const never = s?.never;
  const most = s?.most;
  /** What you'll be offered. `all` also has the ones your never list hides. */
  const meals = useMemo(() => new Map([...all].filter(([, m]) => !whyHidden(m, never ?? [], most ?? 99))), [all, never, most]);
  return s ? { ...s, all, meals, original: (id: string) => originalOf(s, id) } : null;
}

export interface Trip {
  /** The day of the shop. */
  on: string;
  /** Its place in the week, Monday being 0. */
  from: number;
  /** The last day it has to last. */
  last: string;
  /** Late in the week, it covers next week too. */
  ahead: boolean;
  /** Nothing bought until then. */
  house: boolean;
  groceries: Groceries;
  /** What was at home before it. */
  stock: Record<string, number>;
  next: WeekPlan | null;
}

/** When the next shop is, if it's set and in this week. */
const shopDay = (s: State, week: string): string | null => {
  const ok = (day?: string | null) => (week === currentWeek() && day && day >= week && day <= addDays(week, 6) ? day : null);
  return ok(s.shop) ?? ok(s.house?.until);
};

/** The next shop. From Thursday on it covers the rest of this week and all of next. */
export function useTrip(week: string): Trip | null {
  const s = useStore();
  return useMemo(() => {
    const plan = s?.plans[week];
    const on = s && shopDay(s, week);
    if (!on || !plan) return null;
    const from = DAYS.filter((_, d) => addDays(week, d) < on).length;
    const ahead = from >= 3;
    const { meals, verdicts, carried } = inputsFor(s, week);
    // Ticks are for this shop, so they don't count as food that was here before it.
    const before = { ...plan, checked: [] };
    const stock = stockOn(before, buildGroceries(before, meals, carried, verdicts), carried, from);
    const next = (ahead && s.plans[addDays(week, 7)]) || null;
    return {
      on, from, ahead, next, stock, last: addDays(week, next ? 13 : 6), house: !!s.house && s.house.until > todayIs(),
      groceries: buildGroceries(plan, meals, stock, verdicts, { from, next: next ?? undefined }),
    };
  }, [s, week]);
}

export function useWeekPlan(week: string) {
  const s = useStore();
  return useMemo(() => {
    if (!s) return null;
    const plan = s.plans[week] ?? null;
    const inputs = inputsFor(s, week);
    return { ...inputs, plan, groceries: plan ? buildGroceries(plan, inputs.meals, inputs.carried, inputs.verdicts) : null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.plans, s?.verdicts, s?.custom, s?.edits, s?.never, s?.most, s?.pastaMost, s?.pantry, week]);
}
