import { CATALOG, AISLES, type CatalogItem } from "@/lib/library/catalog";
import { amountText, ingredientCount, type Meal } from "@/lib/library";

export type Verdict = "adults" | "everyone" | "kids" | "skip";
export type Who = "adults" | "everyone" | "kids" | "out";

export const HOUSEHOLD = { adults: 2, kids: 2 };
export const MONTHLY_BUDGET = 500;
export const WEEKLY_BUDGET = (MONTHLY_BUDGET / 31) * 7;

export interface Night {
  who: Who;
  /** Usually one meal. Two when adults and kids eat different things. */
  meals: string[];
  /** The food is already in the house, so nothing goes on the list and replanning leaves it alone. */
  have?: boolean;
}

export type Lunch = { left: true } | { left?: false; meal: string };

export interface WeekPlan {
  weekStart: string; // Monday, YYYY-MM-DD
  nights: Night[]; // Monday first
  checked: string[]; // grocery keys already bought
  /** Monday first. Leftovers mean the dinner before cooks extra. Null is a day with no lunch to plan. */
  lunches?: (Lunch | null)[];
  /** Turned off when the kids don't need lunch. On days they're here they get their own. */
  lunchKids?: boolean;
  /** Kids' lunches picked by hand, by day. Null is a day they don't need one. The other days take turns. */
  kidLunches?: Record<string, string | null>;
  /** Breakfasts picked by hand, by day. Null is a day without one. The other days follow the usual pattern. */
  breakfasts?: Record<string, string | null>;
  /** Dinners and lunches to leave alone when the rest of the week changes, like "dinner:3". */
  locked?: string[];
  exact?: string[]; // meat bought by weight at the counter instead of by the pack
}

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAYS_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

type Verdicts = Record<string, Verdict>;
type Amounts = Record<string, number>;

/* ---------- Dates ---------- */

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return iso(new Date(y, m - 1, d + n));
}

/** The Monday of the week we're in. */
export function currentWeek(now = new Date()): string {
  return iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)));
}

/** A date said out loud, like Saturday, January 2. */
export const dayText = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
};

/** Just the month and day, like Jan 2. */
export const shortDay = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

export const todayIs = () => iso(new Date());

/** How many of a week's days are today or earlier. Their meals are eaten or under way. */
export const daysGone = (week: string, today = iso(new Date())) => [0, 1, 2, 3, 4, 5, 6].filter((d) => addDays(week, d) <= today).length;

export function weekLabel(start: string, end = addDays(start, 6)): string {
  const fmt = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };
  return `${fmt(start)} to ${fmt(end)}`;
}

/* ---------- Amounts and packages ---------- */

export const peopleFor = (who: Who) =>
  who === "adults" ? HOUSEHOLD.adults : who === "kids" ? HOUSEHOLD.kids : who === "everyone" ? HOUSEHOLD.adults + HOUSEHOLD.kids : 0;

/** How many people one dish on a night feeds. Split nights feed the first dish to adults, the second to kids. */
export const servingsFor = (night: Night, index: number, meal?: Meal) =>
  Math.max(
    meal?.batch ?? 0,
    night.meals.length > 1 ? (index === 0 ? HOUSEHOLD.adults : HOUSEHOLD.kids) : peopleFor(night.who)
  );

/** The planned lunch, or the leftovers, are for the adults. Kids get their own. */
export const lunchPeople = () => HOUSEHOLD.adults;

export const kidsNeedLunch = (plan: WeekPlan, day: number) =>
  plan.lunchKids !== false && (plan.nights[day].who === "everyone" || plan.nights[day].who === "kids");

/** Everyone in the house that day, whatever dinner is. */
export const homePeople = (plan: WeekPlan, day: number) =>
  HOUSEHOLD.adults + (plan.nights[day].who === "everyone" || plan.nights[day].who === "kids" ? HOUSEHOLD.kids : 0);

const breakfastOptions = (meals: Map<string, Meal>, verdicts: Verdicts) =>
  [...meals.values()].filter((m) => m.tags.includes("breakfast") && verdicts[m.id] !== "skip");

/** Which breakfast each day, Monday first: mostly oatmeal and avocado toast, cereal once, sausage on Sunday. */
const OATS = "oatmeal-with-banana-and-peanut-butter", TOAST = "avocado-toast-with-eggs", CEREAL = "honey-bunches-of-oats-with-banana", SAUSAGE = "sausage-eggs-and-toast";
const BREAKFASTS = [OATS, TOAST, OATS, CEREAL, OATS, TOAST, SAUSAGE];

export function breakfastFor(plan: WeekPlan, day: number, meals: Map<string, Meal>, verdicts: Verdicts = {}): string | null {
  const picked = plan.breakfasts?.[day];
  if (picked === null) return null;
  if (picked && meals.has(picked)) return picked;
  const all = breakfastOptions(meals, verdicts);
  return all.length ? (all.find((m) => m.id === BREAKFASTS[day]) ?? all[day % all.length]).id : null;
}

/** Pieces each person eats a day, for snacks and lunchboxes. */
const FRUIT: Amounts = { apple: 0.5, banana: 0.5 };
/** Stands in for a day on food that's eaten all week. */
export const ALL_WEEK = -1;

/** Kids' lunches anyone hasn't ruled out. The lunchbox ones take turns, and the plain ones are there to pick. */
const kidOptions = (meals: Map<string, Meal>, verdicts: Verdicts, tag: string) =>
  [...meals.values()].filter((m) => m.tags.includes(tag) && verdicts[m.id] !== "skip" && verdicts[m.id] !== "adults");

/** What the kids have for lunch, or null when they don't need one. */
export function kidLunch(plan: WeekPlan, day: number, meals: Map<string, Meal>, verdicts: Verdicts = {}): string | null {
  if (!kidsNeedLunch(plan, day)) return null;
  const picked = plan.kidLunches?.[day];
  if (picked === null) return null;
  if (picked && meals.has(picked)) return picked;
  const turns = kidOptions(meals, verdicts, "kid-lunch");
  return turns.length ? turns[day % turns.length].id : null;
}

/** How many to cook a dinner for, with the next day's lunch if it's leftovers. */
export const cookFor = (plan: WeekPlan, day: number, index: number, meal?: Meal) => {
  const extra = index === 0 && plan.lunches?.[day + 1]?.left ? lunchPeople() : 0;
  return Math.max(servingsFor(plan.nights[day], index, meal), servingsFor(plan.nights[day], index) + extra);
};

const notDinner = (m?: Meal) => !!m?.tags.some((t) => t === "lunch" || t === "kid-lunch" || t === "breakfast");

function addMeal(into: Amounts, meal: Meal, people: number, sign = 1) {
  for (const l of meal.lines) {
    if (!l.key || !CATALOG[l.key].packSize) continue;
    const { stock } = CATALOG[l.key];
    into[stock] = (into[stock] ?? 0) + (sign * l.qty * people) / meal.serves;
  }
}

/** Fresh meat a counter will weigh out. */
const byWeight = (c: CatalogItem) => c.aisle === "meat" && c.unit === "lb" && !c.bulk && !c.name.startsWith("frozen");

/** Rounded up to the quarter pound, which is how people ask for it. */
const quarters = (lb: number) => (lb <= 0.001 ? 0 : Math.max(1, Math.ceil(lb * 4 - 0.1)) / 4);

// The small allowance stops 8.02 oz from asking for a second 8 oz block.
const packs = (c: CatalogItem, need: number) => (need <= 0.001 ? 0 : Math.max(1, Math.ceil(need / c.packSize - 0.04)));

/** What someone counted at home, and the day they looked. */
export type Pantry = Record<string, { qty: number; on: string }>;

export interface GroceryUse {
  day: number;
  mealId: string;
  title: string;
  qty: number;
  /** How many it's being made for. */
  people: number;
  /** Anything that isn't dinner. */
  lunch?: boolean;
  breakfast?: boolean;
}

export interface GroceryLine {
  item: CatalogItem;
  need: number;
  onHand: number;
  buy: number;
  /** Pounds to ask for at the meat counter. Zero when buying packs. */
  weight: number;
  /** Pounds that would do, when that's less than the packs. */
  counter: number;
  cost: number;
  left: number;
  uses: GroceryUse[];
}

export interface Groceries {
  lines: GroceryLine[]; // to buy
  onHand: GroceryLine[]; // fully covered by last week
  staples: CatalogItem[];
  other: { id: string; text: string; title: string }[];
  total: number;
  /** How much of the total is food that will still be there next week. */
  later: number;
  saved: number;
}

export function buildGroceries(plan: WeekPlan, meals: Map<string, Meal>, carried: Amounts = {}, verdicts: Verdicts = {}, trip?: { from: number; next?: WeekPlan }): Groceries {
  const byKey = new Map<string, GroceryUse[]>();
  const staples = new Set<string>();
  const other: Groceries["other"] = [];
  let separate = 0;

  const add = (id: string, day: number, people: number, lunch: boolean, breakfast = false) => {
      const meal = meals.get(id)!;
      const alone: Amounts = {};
      addMeal(alone, meal, people);
      for (const [key, qty] of Object.entries(alone)) {
        const c = CATALOG[key];
        separate += plan.exact?.includes(key) && byWeight(c) ? (quarters(qty) / c.packSize) * c.price : (c.bulk ? qty / c.packSize : packs(c, qty)) * c.price;
        byKey.set(key, [...(byKey.get(key) ?? []), { day, mealId: id, title: meal.title, qty, people, lunch, breakfast }]);
      }
      meal.lines.forEach((l, n) => {
        if (l.key && l.key !== "water" && !CATALOG[l.key].packSize) staples.add(l.key);
        if (!l.key && l.raw) {
          other.push({
            id: `other:${id}:${n}`,
            text: [l.raw.amount, l.raw.unit, l.raw.item].filter(Boolean).join(" "),
            title: meal.title,
          });
        }
      });
  };
  let eaters = 0;
  // Next week's days count on from this week's, so Monday is day 7.
  const gather = (p: WeekPlan, from: number, shift: number) => p.nights.forEach((night, d) => {
    if (d < from) return;
    const day = d + shift;
    const lunch = p.lunches?.[d];
    if (lunch && !lunch.left && meals.has(lunch.meal)) add(lunch.meal, day, lunchPeople(), true);
    const first = breakfastFor(p, d, meals, verdicts);
    if (first) add(first, day, homePeople(p, d), true, true);
    const box = kidLunch(p, d, meals, verdicts);
    if (box) add(box, day, HOUSEHOLD.kids, true);
    if (!night.have) night.meals.forEach((id, i) => meals.has(id) && add(id, day, cookFor(p, d, i, meals.get(id)), false));
    eaters += homePeople(p, d);
  });
  gather(plan, trip?.from ?? 0, 0);
  if (trip?.next) gather(trip.next, 0, 7);

  for (const key in FRUIT) {
    const qty = Math.round(FRUIT[key] * eaters);
    byKey.set(key, [...(byKey.get(key) ?? []), { day: ALL_WEEK, mealId: "", title: "A piece a day, taking turns", qty, people: eaters, lunch: true }]);
  }

  const all = [...byKey].map(([key, uses]): GroceryLine => {
    const item = CATALOG[key];
    const need = uses.reduce((s, u) => s + u.qty, 0);
    const onHand = carried[key] ?? 0;
    const buy = packs(item, need - onHand);
    const least = byWeight(item) ? quarters(need - onHand) : 0;
    const counter = least < buy * item.packSize - 0.01 ? least : 0;
    const weight = plan.exact?.includes(key) ? counter : 0;
    const bought = weight || buy * item.packSize;
    return { item, need, onHand, buy, weight, counter, cost: (bought / item.packSize) * item.price, left: Math.max(0, onHand + bought - need), uses };
  });
  const order = AISLES.map((a) => a.key);
  all.sort((a, b) => order.indexOf(a.item.aisle) - order.indexOf(b.item.aisle) || b.cost - a.cost);
  const total = all.reduce((s, l) => s + l.cost, 0);

  return {
    lines: all.filter((l) => l.buy > 0),
    onHand: all.filter((l) => l.buy === 0),
    staples: [...staples].map((k) => CATALOG[k]).sort((a, b) => a.name.localeCompare(b.name)),
    other,
    total,
    later: all.reduce((s, l) => s + (l.buy && l.item.keeps ? Math.min(l.cost, (l.left / l.item.packSize) * l.item.price) : 0), 0),
    saved: Math.max(0, separate - all.reduce((s, l) => s + (l.item.bulk ? (l.need / l.item.packSize) * l.item.price : l.cost), 0)),
  };
}

/**
 * What should still be in the kitchen at the start of a week. Only counts things
 * that were ticked off as bought and that keep, so a plan nobody shopped adds nothing.
 */
export function carriedInto(
  weekStart: string, plans: Record<string, WeekPlan>, meals: Map<string, Meal>, verdicts: Verdicts = {}, pantry: Pantry = {}
): Amounts {
  // Someone looked and counted, so that beats what the plans would guess.
  const counted = (week: string, have: Amounts): Amounts => {
    const seen = Object.entries(pantry).filter(([key, p]) => CATALOG[key] && p.on >= week && p.on < addDays(week, 7));
    if (!seen.length) return have;
    const plan = plans[week];
    const g = plan ? buildGroceries(plan, meals, {}, verdicts) : null;
    const next = { ...have };
    // Earlier days had already eaten their share by then, so it's added back for the week's sums to take off.
    for (const [key, p] of seen) next[key] = p.qty + eatenBy(g, key, daysBetween(week, p.on));
    return next;
  };
  let have: Amounts = {};
  for (let back = 52; back >= 1; back--) {
    const week = addDays(weekStart, -7 * back);
    const plan = plans[week];
    have = counted(week, have);
    if (!plan) { have = lasting(have); continue; }
    const { lines, onHand } = buildGroceries(plan, meals, have, verdicts);
    const next: Amounts = { ...have };
    for (const l of onHand) next[l.item.key] = l.left;
    for (const l of lines) next[l.item.key] = plan.checked.includes(l.item.key) ? l.left : 0;
    have = lasting(next);
  }
  return counted(weekStart, have);
}

const lasting = (have: Amounts): Amounts =>
  Object.fromEntries(Object.entries(have).filter(([k, v]) => CATALOG[k].keeps && v > CATALOG[k].packSize * (CATALOG[k].bulk ? 0.01 : 0.05)));

/** How much of something the plan had used before a day. */
function eatenBy(g: Groceries | null, key: string, day: number): number {
  const line = g && [...g.lines, ...g.onHand].find((l) => l.item.key === key);
  return line ? line.uses.reduce((s, u) => s + (u.day === ALL_WEEK ? (u.qty * day) / 7 : u.day < day ? u.qty : 0), 0) : 0;
}

/** What's in the kitchen on a day of the week, going by what was counted, ticked and planned. */
export function stockOn(plan: WeekPlan | null, g: Groceries | null, carried: Amounts, day: number): Amounts {
  const have = { ...carried };
  if (plan && g)
    for (const l of [...g.lines, ...g.onHand]) {
      const { key, packSize } = l.item;
      have[key] = Math.max(0, l.onHand + (plan.checked.includes(key) ? l.weight || l.buy * packSize : 0) - eatenBy(g, key, day));
    }
  return Object.fromEntries(Object.entries(have).filter(([key, qty]) => qty > CATALOG[key].packSize * 0.005));
}

export interface FromKitchen { meal: Meal; uses: string[]; missing: { name: string; cost: number }[]; cost: number }

/** Dinners and lunches you could make now, with at most two things to buy. */
export function fromKitchen(meals: Map<string, Meal>, verdicts: Verdicts, stock: Amounts, people: number): FromKitchen[] {
  const found: (FromKitchen & { worth: number })[] = [];
  for (const meal of meals.values()) {
    if (verdicts[meal.id] === "skip" || meal.tags.includes("breakfast") || meal.tags.includes("kid-lunch")) continue;
    const need: Amounts = {};
    addMeal(need, meal, Math.max(people, meal.batch ?? 1));
    const missing = meal.lines.flatMap((l) => (l.key || !l.raw ? [] : [{ name: l.raw.item, cost: 0 }]));
    const uses: string[] = [];
    let worth = 0;
    for (const [key, qty] of Object.entries(need)) {
      const c = CATALOG[key];
      const n = packs(c, qty - (stock[key] ?? 0));
      if (n) missing.push({ name: c.name, cost: n * c.price });
      else { uses.push(key); worth += (qty / c.packSize) * c.price * (c.keeps ? 1 : 2); }
    }
    if (uses.length && missing.length <= 2) found.push({ meal, uses, missing, cost: missing.reduce((s, m) => s + m.cost, 0), worth });
  }
  return found.sort((a, b) => a.missing.length - b.missing.length || b.worth - a.worth);
}

/* ---------- Eating from the house ---------- */

/**
 * Dinners and lunches for some days that need no shopping at all. Kept and locked meals stay, and a day
 * nothing fits keeps what it had. `stock` is what's here on the first day.
 */
export function houseMeals(plan: WeekPlan, input: WeekInput, stock: Amounts, from: number, until: number, seed = 1): WeekPlan {
  const { meals, verdicts, recent } = input;
  const random = rng(seed);
  const all = [...meals.values()].filter((m) => verdicts[m.id] !== "skip" && !m.lines.some((l) => !l.key));
  const taste = new Map(all.map((m) => [m.id, random() * (seed === 1 ? 0 : 12)]));
  const dinners = all.filter((m) => !notDinner(m) && !isSlow(m));
  const lunches = all.filter((m) => m.tags.includes("lunch") || m.tags.includes("also-lunch"));

  interface Path { stock: Amounts; days: { dinner?: string; lunch: Lunch | null }[]; score: number }
  /** What's left after cooking something, or null when there isn't enough. */
  const cook = (have: Amounts, meal: Meal, people: number): { have: Amounts; worth: number } | null => {
    const need: Amounts = {};
    addMeal(need, meal, people);
    const next = { ...have };
    let worth = 0;
    for (const key in need) {
      const c = CATALOG[key];
      if (packs(c, need[key] - (have[key] ?? 0))) return null;
      next[key] = Math.max(0, (have[key] ?? 0) - need[key]);
      worth += (need[key] / c.packSize) * c.price * (c.keeps ? 1 : 2);
    }
    return { have: next, worth };
  };

  const today = daysGone(plan.weekStart) - 1;
  let paths: Path[] = [{ stock, days: [], score: 0 }];
  for (let day = from; day < until; day++) {
    const night = plan.nights[day];
    const fixed = night.have || night.who === "out" || isLocked(plan, "dinner", day);
    const next: Path[] = [];
    for (const path of paths) {
      const last = path.days.at(-1);
      const eaten = path.days.flatMap((d) => [d.dinner, d.lunch && !d.lunch.left ? d.lunch.meal : undefined]);
      const before = meals.get(last?.dinner ?? (day === from && day > 0 ? plan.nights[day - 1].meals[0] : ""));

      // Lunch first, so leftovers can come out of the night before.
      const noons: Path[] = [];
      const planned = plan.lunches?.[day] ?? null;
      const noon = (lunch: Lunch | null, have: Amounts, score: number) => noons.push({ stock: have, score: path.score + score, days: [...path.days, { lunch }] });
      if (day === today || (plan.lunches && !planned) || isLocked(plan, "lunch", day)) noon(planned, path.stock, 0);
      else {
        noon(null, path.stock, 0);
        if (before && reheats(before) && last?.dinner) {
          const more = cook(path.stock, before, lunchPeople());
          if (more) noon({ left: true }, more.have, 43 + more.worth);
        }
        for (const m of lunches) {
          if (m.id === before?.id) continue;
          const made = cook(path.stock, m, lunchPeople());
          if (made) noon({ meal: m.id }, made.have, 40 + made.worth - (eaten.includes(m.id) ? 25 : 0) + taste.get(m.id)!);
        }
      }

      for (const p of noons) {
        const put = (dinner: string | undefined, have: Amounts, score: number) =>
          next.push({ stock: have, score: p.score + score, days: [...p.days.slice(0, -1), { ...p.days.at(-1)!, dinner }] });
        if (fixed) {
          const meal = meals.get(night.meals[0]);
          const made = meal && !night.have ? cook(p.stock, meal, servingsFor(night, 0, meal)) : null;
          put(night.meals[0], made?.have ?? p.stock, 0);
          continue;
        }
        put(undefined, p.stock, 0);
        for (const m of dinners) {
          const v = verdicts[m.id];
          if (v ? !eligible(night.who, v) : night.who !== "adults" && m.tags.includes("spicy")) continue;
          if (eaten.includes(m.id) || (p.days.at(-1)!.lunch as { meal?: string } | null)?.meal === m.id) continue;
          const made = cook(p.stock, m, servingsFor({ who: night.who, meals: [m.id] }, 0, m));
          if (!made) continue;
          const same = before && protein(before) === protein(m) ? 5 : 0;
          put(m.id, made.have, 100 + made.worth - same - (recent.has(m.id) ? 7 : 0) + taste.get(m.id)!);
        }
      }
    }
    paths = next.sort((a, b) => b.score - a.score).slice(0, 400);
  }

  const best = paths[0];
  let left = best.stock;
  const breakfasts = { ...plan.breakfasts };
  const slots: string[] = [];
  const nights = [...plan.nights];
  const noons = DAYS.map((_, d) => plan.lunches?.[d] ?? null);
  best.days.forEach(({ dinner, lunch }, i) => {
    const day = from + i;
    noons[day] = lunch;
    if (lunch) slots.push(`lunch:${day}`);
    if (dinner && dinner !== nights[day].meals[0]) nights[day] = { who: nights[day].who, meals: [dinner] };
    if (dinner && !nights[day].have) slots.push(`dinner:${day}`);
    // Breakfast gets what's left over, and is off when that's not enough.
    const picked = plan.breakfasts?.[day];
    if (picked === null) return;
    const options = day === today ? [] : breakfastOptions(meals, verdicts).filter((m) => !picked || m.id === picked);
    const made = options.map((m) => ({ m, after: cook(left, m, homePeople(plan, day)) })).find((x) => x.after);
    breakfasts[day] = made ? made.m.id : null;
    if (made) left = made.after!.have;
  });
  return { ...plan, nights, lunches: noons, breakfasts, locked: [...new Set([...(plan.locked ?? []), ...slots])] };
}

const daysBetween = (a: string, b: string) => DAYS.findIndex((_, d) => addDays(a, d) === b);

/* ---------- Choosing dinners ---------- */

function protein(meal: Meal): string {
  const keys = meal.lines.map((l) => l.key ?? "");
  if (keys.some((k) => /chicken|drumstick/.test(k))) return "chicken";
  if (keys.some((k) => /ground-beef|beef-chuck|sirloin|meatballs/.test(k))) return "beef";
  if (keys.includes("ground-turkey")) return "turkey";
  if (keys.some((k) => /pork|ham|bacon|salami/.test(k))) return "pork";
  if (keys.some((k) => /sausage|pepperoni/.test(k))) return "sausage";
  if (keys.some((k) => /tilapia|shrimp|tuna|salmon/.test(k))) return "fish";
  return "meatless";
}

const eligible = (who: Who, v: Verdict | undefined) =>
  v === "everyone" ? who !== "out" : (who === "adults" && v === "adults") || (who === "kids" && v === "kids");

/** What it costs to stop using fresh food that's already been bought. */
const wasted = (need: Amounts, bought: Amounts) =>
  Object.keys(bought).reduce((sum, key) => {
    const c = CATALOG[key];
    return c.keeps ? sum : sum + (Math.max(0, bought[key] - (need[key] ?? 0)) / c.packSize) * c.price;
  }, 0);

/** What it's worth to use food that's already here, on top of not buying it. Fresh things count for more. */
const athome = (c: CatalogItem, need: number, have = 0) => (Math.min(need, have) / c.packSize) * c.price * (c.keeps ? 0.6 : 1.2);

/** Money that matters: a discount on leftovers that keep, and a surcharge on ones that will spoil. */
function spend(need: Amounts, carried: Amounts, bought: Amounts = {}): number {
  let sum = wasted(need, bought);
  for (const key in need) {
    if (need[key] <= 0.001) continue;
    const c = CATALOG[key];
    sum -= athome(c, need[key], carried[key]);
    const n = packs(c, need[key] - (carried[key] ?? 0));
    if (!n) continue;
    const unused = Math.max(0, (carried[key] ?? 0) + n * c.packSize - need[key]) / c.packSize;
    sum += c.price * (n + unused * (c.bulk ? -WORTH.bulk : c.keeps ? -WORTH.keeps : SPOILS));
  }
  return sum;
}

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Beans, greens, whole grains, olive oil and fish. Most dinners should be one of these. */
export const isBlueMed = (m?: Meal) => !!m?.tags.includes("bluemed");
const BLUE_MED_NIGHTS = 5;
/** Meat and poultry nights a week before it's too many. */
const MEAT_NIGHTS = 2;
/** A dollar or so for each ingredient past five, so simpler dinners come first. */
const fuss = (m: Meal) => Math.max(0, ingredientCount(m) - 5) * 1.25;

/** Penalties, in dollars, that keep a cheap week from being the same dinner seven times. */
const PASTA = new Set(["spaghetti", "penne", "elbow", "orzo", "short-pasta", "shells", "rigatoni", "ziti", "fettuccine", "jumbo-shells", "lasagna-noodle", "egg-noodle", "tortellini", "ravioli"]);
export const isPasta = (m?: Meal) => !!m && (m.tags.includes("pasta") || m.lines.some((l) => !!l.key && PASTA.has(l.key)));
const pastaNight = (n: Night | undefined, meals: Map<string, Meal>) => !!n?.meals.some((id) => isPasta(meals.get(id)));

/** Whether pasta on this night would be one too many for the week, or right next to another. */
export function pastaFull(nights: Night[], day: number, meals: Map<string, Meal>, most: number): boolean {
  if (most >= 7) return false;
  return nights.filter((n, i) => i !== day && pastaNight(n, meals)).length >= most || pastaNight(nights[day - 1], meals) || pastaNight(nights[day + 1], meals);
}

function sameness(nights: Night[], meals: Map<string, Meal>, recent: Set<string>, pastaMost: number): number {
  const kinds: Record<string, number> = {};
  const styles: Record<string, number> = {};
  let p = 0;
  let previous = "";
  let previousStyle = "";
  for (const n of nights) {
    const m = meals.get(n.meals[0]);
    if (!m) { previous = previousStyle = ""; continue; }
    const kind = protein(m);
    const style = m.tags[0] ?? "";
    kinds[kind] = (kinds[kind] ?? 0) + 1;
    styles[style] = (styles[style] ?? 0) + 1;
    if (kind === previous && kind !== "meatless") p += 2.5;
    if (style === previousStyle && style !== "italian" && style !== "mediterranean") p += 1.5;
    previous = kind;
    previousStyle = style;
    for (const id of n.meals) if (recent.has(id)) p += 16;
  }
  // The same cut of meat twice a week shares a pack. Three times is a rut.
  const cuts: Record<string, number> = {};
  for (const n of nights) {
    const cut = meals.get(n.meals[0])?.lines.find((l) => l.key && CATALOG[l.key].aisle === "meat")?.key;
    if (cut) cuts[cut] = (cuts[cut] ?? 0) + 1;
  }
  for (const c in cuts) p += Math.max(0, cuts[c] - 2) * 25;
  for (const k in kinds) p += Math.max(0, kinds[k] - (k === "meatless" ? 5 : k === "chicken" ? 3 : 2)) * 5;
  const dinners = nights.flatMap((n) => meals.get(n.meals[0]) ?? []);
  p += Math.max(0, dinners.filter((m) => !isBlueMed(m)).length - (7 - BLUE_MED_NIGHTS)) * 14;
  p += Math.max(0, dinners.filter((m) => !["fish", "meatless"].includes(protein(m))).length - MEAT_NIGHTS) * 6;
  p += dinners.reduce((t, m) => t + fuss(m), 0);
  // Fish once a week, and the same bean no more than once.
  if (dinners.length >= 5 && !dinners.some((m) => protein(m) === "fish")) p += 14;
  const beans = dinners.flatMap((m) => m.lines.find((l) => l.key && /lentil|bean$|chickpea/.test(l.key) && !/green-bean/.test(l.key))?.key ?? []);
  p += (beans.length - new Set(beans).size) * 8;
  // Pasta is the cheapest thing here, so without a hard push it wins every night.
  const pasta = nights.map((n) => pastaNight(n, meals));
  p += Math.max(0, pasta.filter(Boolean).length - pastaMost) * 40;
  p += pasta.filter((x, i) => x && pasta[i - 1]).length * (pastaMost >= 7 ? 5 : 30);
  const potDinners = nights.filter((n) => meals.get(n.meals[0])?.tags.includes("rice-cooker")).length;
  p += Math.max(0, potDinners - 3) * 6;
  for (const s in styles) p += Math.max(0, styles[s] - (s === "italian" || s === "mediterranean" ? 5 : 2)) * 3;
  return p;
}

interface PlanInput {
  weekStart: string;
  who: Who[];
  meals: Map<string, Meal>;
  verdicts: Verdicts;
  carried: Amounts;
  recent: Set<string>;
  /** Pasta nights a week before it gets to be too much. */
  pastaMost: number;
  seed: number;
  /** Nights to leave exactly as they are, by day. */
  keep?: Record<number, Night>;
  /** The week as it stands. Dinners only move off it when that's worth something. */
  start?: Night[];
  /** What breakfasts and lunches need, so dinners can share it. */
  base?: Amounts;
  /** Packs already ticked off this week. These should be in `carried` too. */
  bought?: Amounts;
}

export const SUNDAY = 6;

/** Dollars a beef roast has to make up before it beats chicken or pork, to keep the month on budget. */
const BEEF_SUNDAY = 15;

/** What a leftover package is worth to the plan, as a share of its price. Kept low so the month doesn't fill up with big packs. */
const WORTH = { bulk: 0.3, keeps: 0.6 };
/** Fresh leftovers count for more than they cost, since they also end up in the bin. */
const SPOILS = 1.3;

/** A Sunday kind of dinner, that sits in the oven or slow cooker for hours. Your own long ones count too. */
export const isSlow = (m?: Meal) => !!m && !notDinner(m) && (m.tags.includes("sunday-easy") || (m.cook >= 150 && (m.tags.includes("sunday") || !!m.custom)));

/** Roasting a raw chicken is only for when it's picked. A rotisserie one is cheaper and takes its place. */
const rawChicken = (m: Meal) => m.lines.some((l) => l.key === "whole-chicken");

/** Whether every packaged ingredient is here in full. */
function fromStock(meal: Meal, people: number, stock: Amounts): boolean {
  if (meal.lines.some((l) => !l.key)) return false;
  const need: Amounts = {};
  addMeal(need, meal, Math.max(people, meal.batch ?? 1));
  const keys = Object.keys(need);
  return keys.length > 0 && keys.every((k) => packs(CATALOG[k], need[k] - (stock[k] ?? 0)) === 0);
}

const sundayBeef = (day: number, meal: Meal) => (day === SUNDAY && protein(meal) === "beef" ? BEEF_SUNDAY : 0);

/** Every dish, or pair of dishes, that could go on a night for these people. */
function choicesFor(who: Who, meals: Map<string, Meal>, verdicts: Verdicts, day: number, recent: Set<string>, stock: Amounts): string[][] {
  if (who === "out") return [[]];
  // Sundays are for roasts and slow cookers. They're offered before they're sorted, and take turns.
  if (day === SUNDAY) {
    const slow = [...meals.values()].filter((m) => isSlow(m) && !rawChicken(m) && (!verdicts[m.id] || eligible(who, verdicts[m.id]))).map((m) => m.id);
    const fresh = slow.filter((id) => !recent.has(id));
    if (slow.length) return (fresh.length ? fresh : slow).map((id) => [id]);
  }
  // Dinners nobody has sorted are fair game for adults when everything for them is already here.
  const ready = (w: Who, m: Meal) => w === "adults" && !verdicts[m.id] && !isSlow(m) && fromStock(m, 2, stock);
  const pick = (w: Who) => [...meals.values()].filter((m) => !notDinner(m) && (eligible(w, verdicts[m.id]) || (!verdicts[m.id] && isBlueMed(m) && !isSlow(m)) || ready(w, m))).map((m) => m.id);
  const together = pick(who).map((id) => [id]);
  // The slow ones are saved for Sunday while there's plenty else.
  const quick = together.filter(([id]) => !isSlow(meals.get(id)));
  if (quick.length >= 14) return quick;
  if (who !== "everyone") return together;
  // Adults and kids can each have their own, but only once the shared meals run short.
  if (together.length >= 7) return together;
  const adults = [...meals.keys()].filter((id) => verdicts[id] === "adults").slice(0, 25);
  const kids = [...meals.keys()].filter((id) => verdicts[id] === "kids").slice(0, 25);
  return [...together, ...adults.flatMap((a) => kids.map((k) => [a, k]))];
}

export function generatePlan(input: PlanInput): WeekPlan {
  const { weekStart, who, meals, verdicts, carried, recent, pastaMost, seed, keep = {}, start, base = {}, bought } = input;
  const random = rng(seed);
  const now = new Set(start?.flatMap((n) => n.meals));
  const taste = new Map([...meals.keys()].map((id) => [id, start ? (now.has(id) ? 0 : 1) : random() * 4]));
  const beefy = (day: number, id: string) => sundayBeef(day, meals.get(id)!);
  const choices = who.map((w, day) => choicesFor(w, meals, verdicts, day, recent, carried));
  const blank = (): Night[] => who.map((w, i) => keep[i] ?? { who: w, meals: [] });
  let best = blank();
  let bestScore = Infinity;

  for (let round = 0; round < 6; round++) {
    const nights = round === 0 && start ? start.map((n, i) => keep[i] ?? { ...n }) : blank();
    const need: Amounts = { ...base };
    nights.forEach((n) => { if (!n.have) n.meals.forEach((id, i) => addMeal(need, meals.get(id)!, servingsFor(n, i, meals.get(id)))); });
    const order = who.map((_, i) => i).filter((i) => !keep[i]).sort(() => random() - 0.5);
    let score = Infinity;
    for (let sweep = 0; sweep < 5; sweep++) {
      let changed = false;
      for (const i of order) {
        const night = nights[i];
        const before = night.meals;
        before.forEach((id, n) => addMeal(need, meals.get(id)!, servingsFor(night, n, meals.get(id)), -1));
        const used = new Set(nights.flatMap((n, j) => (j === i ? [] : n.meals)));
        let pick: string[] = [];
        let pickScore = Infinity;
        for (const option of choices[i]) {
          if (option.some((id) => used.has(id))) continue;
          night.meals = option;
          option.forEach((id, n) => addMeal(need, meals.get(id)!, servingsFor(night, n, meals.get(id))));
          const s = spend(need, carried, bought) + sameness(nights, meals, recent, pastaMost) + option.reduce((t, id) => t + taste.get(id)! + beefy(i, id), 0);
          option.forEach((id, n) => addMeal(need, meals.get(id)!, servingsFor(night, n, meals.get(id)), -1));
          if (s < pickScore) { pickScore = s; pick = option; }
        }
        night.meals = pick;
        pick.forEach((id, n) => addMeal(need, meals.get(id)!, servingsFor(night, n, meals.get(id))));
        if (pick.join() !== before.join()) changed = true;
        if (pickScore < Infinity) score = pickScore;
      }
      if (!changed) break;
    }
    const empty = nights.filter((n) => n.who !== "out" && !n.meals.length).length;
    if (score + empty * 1000 < bestScore) {
      bestScore = score + empty * 1000;
      best = nights;
    }
  }
  return { weekStart, nights: best, checked: [] };
}

export interface Swap {
  meals: string[];
  /** Change to the week's grocery total. */
  delta: number;
  shares: string[];
}

/** Best replacements for one night, leaving the rest of the week alone. */
/** What else could be for dinner, best for the week first, or strictly cheapest first. Pasta is left out once the week has enough of it. */
export function swapsFor(plan: WeekPlan, day: number, input: Omit<PlanInput, "who" | "seed" | "weekStart" | "keep">, cheapest = false, count = 4): Swap[] {
  const { meals, verdicts, carried, recent, pastaMost } = input;
  const total = buildGroceries(plan, meals, carried, verdicts).total;
  // Anything from the last two weeks goes to the back of the line.
  const stale = (o: { meals: string[] }) => Number(o.meals.some((id) => recent.has(id)));
  const used = new Set(plan.nights.flatMap((n) => n.meals));
  const open = choicesFor(plan.nights[day].who, meals, verdicts, day, recent, carried).filter((o) => o.length && !o.some((id) => used.has(id)));
  const other = pastaFull(plan.nights, day, meals, pastaMost) ? open.filter((o) => !o.some((id) => isPasta(meals.get(id)))) : open;
  return (other.length ? other : open)
    .map((option) => {
      const nights = plan.nights.map((n, i) => (i === day ? { who: n.who, meals: option } : n));
      const g = buildGroceries({ ...plan, nights }, meals, carried, verdicts);
      return { meals: option, delta: g.total - total, shares: sharedOn(g, day), rank: g.total - [...g.lines, ...g.onHand].reduce((t, l) => t + athome(l.item, l.need, l.onHand), 0) + sameness(nights, meals, recent, pastaMost) + sundayBeef(day, meals.get(option[0])!) };
    })
    .sort((a, b) => (cheapest ? stale(a) - stale(b) || a.delta - b.delta : a.rank - b.rank))
    .slice(0, count)
    .map(({ rank: _rank, ...s }) => s);
}

export interface UseUp {
  meal: Meal;
  /** The night it would take over, and what was planned there. */
  day: number;
  instead: string;
  /** Change to what's still to pay this week. */
  delta: number;
  /** Leftovers it would use, the asked-for one first. */
  uses: { key: string; qty: number }[];
  unsorted: boolean;
}

/** Dinners that would use what's left of a package, each on the night where it fits best. */
export function useUps(
  plan: WeekPlan, key: string, input: Omit<PlanInput, "who" | "seed" | "weekStart" | "keep">, firstDay = 0, count = 3
): UseUp[] {
  const { meals, verdicts, carried, recent, pastaMost } = input;
  const byKey = (nights: Night[]) => {
    const g = buildGroceries({ ...plan, nights }, meals, carried, verdicts);
    return new Map([...g.lines, ...g.onHand].map((l) => [l.item.key, l]));
  };
  const spoils = (m: Map<string, GroceryLine>) =>
    [...m.values()].reduce((s, l) => s + (l.item.keeps ? 0 : (l.left / l.item.packSize) * l.item.price), 0);
  const before = byKey(plan.nights);
  const had = before.get(key);
  if (!had) return [];
  const same = sameness(plan.nights, meals, recent, pastaMost);
  const used = new Set(plan.nights.flatMap((n) => n.meals));
  const found: (UseUp & { rank: number })[] = [];

  for (const meal of meals.values()) {
    if (used.has(meal.id) || notDinner(meal) || !meal.lines.some((l) => l.key && CATALOG[l.key].stock === key)) continue;
    const verdict = verdicts[meal.id];
    let best: (UseUp & { rank: number }) | null = null;
    plan.nights.forEach((night, day) => {
      if (day === SUNDAY && isSlow(meals.get(night.meals[0])) && !isSlow(meal)) return;
      if (day < firstDay || !night.meals.length || night.have || isLocked(plan, "dinner", day)) return;
      if (verdict ? !eligible(night.who, verdict) : night.who === "out") return;
      // Moving the only dinner that needed the package saves nothing.
      if (had.uses.some((u) => u.day === day && !u.lunch)) return;
      const nights = plan.nights.map((n, i) => (i === day ? { ...n, meals: [meal.id] } : n));
      const after = byKey(nights);
      const now = after.get(key)!;
      if (now.buy > had.buy || now.left >= had.left - had.item.packSize * 0.05) return;
      let delta = 0;
      for (const k of new Set([...before.keys(), ...after.keys()])) {
        const was = before.get(k)?.cost ?? 0;
        const is = after.get(k)?.cost ?? 0;
        // A ticked item is already paid for, so dropping it saves nothing and more of it would be missed.
        if (plan.checked.includes(k)) {
          if (is > was) return;
        } else delta += is - was;
      }
      const rank = delta + spoils(after) - spoils(before) + sameness(nights, meals, recent, pastaMost) - same + (verdict ? 0 : 1);
      if (best && best.rank <= rank) return;
      const uses = [...after.values()]
        .map((l) => ({ key: l.item.key, qty: (before.get(l.item.key)?.left ?? 0) - l.left, l }))
        .filter((x) => x.qty > x.l.item.packSize * 0.05 && x.l.uses.some((u) => u.day === day) && x.l.buy <= (before.get(x.key)?.buy ?? 0))
        .sort((a, b) => Number(b.key === key) - Number(a.key === key) || a.l.item.keeps - b.l.item.keeps || b.l.item.price - a.l.item.price)
        .map(({ key: k, qty }) => ({ key: k, qty }));
      best = {
        meal, day, delta, uses, rank, unsorted: !verdict,
        instead: night.meals.map((id) => meals.get(id)?.title).filter(Boolean).join(" and "),
      };
    });
    if (best) found.push(best);
  }
  return found.sort((a, b) => a.rank - b.rank).slice(0, count);
}

/** Names of the packages this night splits with another night. */
export function sharedOn(g: Groceries, day: number): string[] {
  return [...g.lines, ...g.onHand]
    .filter((l) => l.uses.some((u) => u.day === day && !u.lunch) && l.uses.some((u) => u.day !== day || u.lunch) && l.buy < l.uses.length)
    .sort((a, b) => a.item.keeps - b.item.keeps || b.item.price - a.item.price)
    .map((l) => l.item.name);
}

/* ---------- Lunch ---------- */

/** Fish, noodle soup and folded tortillas don't make good leftovers. */
const reheats = (m?: Meal) => !!m && !m.tags.includes("seafood") && !/quesadilla|burrito|ramen|buldak|udon|sandwich|crackers/i.test(m.title);

/** The Sunday dinner, when its smallest batch leaves enough for the adults' lunch on Monday. */
export function sundayExtra(plan: WeekPlan | undefined, meals: Map<string, Meal>): Meal | null {
  const night = plan?.nights[SUNDAY];
  const meal = night && night.meals.length === 1 ? meals.get(night.meals[0]) : undefined;
  return night && meal && reheats(meal) && servingsFor(night, 0, meal) - peopleFor(night.who) >= lunchPeople() ? meal : null;
}

const canUseLeftovers = (plan: WeekPlan, day: number, { meals, lastSunday }: Pick<LunchInput, "meals" | "lastSunday">) =>
  day > 0 ? reheats(meals.get(plan.nights[day - 1].meals[0])) : !!lastSunday;

function lunchOptions(plan: WeekPlan, day: number, input: LunchInput): Lunch[] {
  const { meals, verdicts } = input;
  const out: Lunch[] = canUseLeftovers(plan, day, input) ? [{ left: true }] : [];
  for (const m of meals.values()) {
    const v = verdicts[m.id];
    // Lunches are simple enough to offer before they're sorted. Dinners that work as lunch need a yes.
    const yes = v === "everyone" || v === "adults" || (!v && m.tags.includes("lunch"));
    if (yes && (m.tags.includes("lunch") || m.tags.includes("also-lunch"))) out.push({ meal: m.id });
  }
  return out;
}

const sameLunch = (a?: Lunch | null, b?: Lunch | null) =>
  a && b ? (a.left || b.left ? !!a.left === !!b.left : a.meal === b.meal) : !a && !b;

/** Everything the week's meals use. Fruit is the same whatever's planned, so it's left out. */
function weekNeeds(plan: WeekPlan, meals: Map<string, Meal>, verdicts: Verdicts, dinners = true): Amounts {
  const need: Amounts = {};
  plan.nights.forEach((n, d) => {
    if (dinners && !n.have) n.meals.forEach((id, i) => meals.has(id) && addMeal(need, meals.get(id)!, cookFor(plan, d, i, meals.get(id))));
    const l = plan.lunches?.[d];
    if (l && !l.left && meals.has(l.meal)) addMeal(need, meals.get(l.meal)!, lunchPeople());
    const first = breakfastFor(plan, d, meals, verdicts);
    if (first) addMeal(need, meals.get(first)!, homePeople(plan, d));
    const box = kidLunch(plan, d, meals, verdicts);
    if (box) addMeal(need, meals.get(box)!, HOUSEHOLD.kids);
  });
  return need;
}

const nudge = (text: string) => {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return rng(h)();
};

type LunchInput = Pick<PlanInput, "meals" | "verdicts" | "carried"> & {
  /** Last week's Sunday dinner, if there's enough left for Monday. */
  lastSunday?: Meal | null;
  /** Lunches from the week before, so sandwiches take turns. */
  lastLunches?: Set<string>;
  /** Changes which lunches get favored, for asking again. */
  shake?: string;
  /** Leans toward the lunches already planned. */
  settle?: boolean;
  bought?: Amounts;
};

/** Fills the given days, trading off cost against eating the same thing too often. */
export function fillLunches(plan: WeekPlan, input: LunchInput, days = [0, 1, 2, 3, 4, 5, 6]): WeekPlan {
  const { meals, verdicts, carried, lastLunches, shake = "", settle, bought } = input;
  const lunches = plan.nights.map((_, d) => (days.includes(d) ? null : plan.lunches?.[d] ?? null));
  const next: WeekPlan = { ...plan, lunches };
  const score = () => {
    const need = weekNeeds(next, meals, verdicts);
    const times: Record<string, number> = {};
    let p = 0;
    lunches.forEach((l, d) => {
      if (!l) { p += 100; return; }
      // Sunday's extra is already cooked, so eat it first.
      if (d === 0 && l.left) p -= 5;
      if (settle && days.includes(d) && !sameLunch(l, plan.lunches?.[d])) p += 1;
      const id = l.left ? "left" : l.meal;
      times[id] = (times[id] ?? 0) + 1;
      if (!l.left && next.nights[d].meals.includes(l.meal)) p += 10;
    });
    for (const id in times) p += Math.max(0, times[id] - (id === "left" ? 3 : 2)) * 6;
    // Aim for a real sandwich each week. It doesn't have to have meat in it.
    if (days.length >= 4 && !lunches.some((l) => l && !l.left && meals.get(l.meal)?.tags.includes("sandwich"))) p += 16;
    // Leftovers of a good dinner count, and so do hummus pitas and the like.
    const good = lunches.filter((l, d) => l && (l.left ? d > 0 && isBlueMed(meals.get(next.nights[d - 1].meals[0])) : isBlueMed(meals.get(l.meal)))).length;
    if (days.length >= 4) p += Math.max(0, 4 - good) * 5;
    // A steady nudge that changes week to week, so the cheapest sandwich doesn't win every time.
    for (const id in times) if (id !== "left") p += (nudge(plan.weekStart + shake + id) * (shake ? 9 : 4) + (lastLunches?.has(id) ? 4 : 0)) * times[id];
    return spend(need, carried, bought) + p;
  };
  for (let sweep = 0; sweep < 3; sweep++) {
    for (const d of days) {
      let pick = lunches[d];
      let best = score();
      for (const o of lunchOptions(plan, d, input)) {
        lunches[d] = o;
        const s = score();
        if (s < best - 0.001) { best = s; pick = o; }
      }
      lunches[d] = pick;
    }
  }
  return next;
}

/** Replaces lunches that no longer work, like leftovers of a dinner that was swapped out. */
export function repairLunches(plan: WeekPlan, input: LunchInput): WeekPlan {
  if (!plan.lunches) return fillLunches(plan, input);
  const broken = plan.lunches.flatMap((l, d) =>
    l && (l.left ? !canUseLeftovers(plan, d, input) : !input.meals.has(l.meal)) ? [d] : []
  );
  return broken.length ? fillLunches(plan, input, broken) : plan;
}

/** What else could be for lunch one day, cheapest first. */
export function lunchSwaps(plan: WeekPlan, day: number, input: LunchInput): { lunch: Lunch; delta: number }[] {
  const { meals, verdicts, carried } = input;
  const total = buildGroceries(plan, meals, carried, verdicts).total;
  const now = plan.lunches?.[day];
  return lunchOptions(plan, day, input)
    .filter((o) => !now || (o.left ? !now.left : now.left || now.meal !== o.meal))
    .map((lunch) => {
      const lunches = plan.nights.map((_, d) => (d === day ? lunch : plan.lunches?.[d] ?? null));
      return { lunch, delta: buildGroceries({ ...plan, lunches }, meals, carried, verdicts).total - total };
    })
    .sort((a, b) => a.delta - b.delta);
}

/** What else the kids could have one day, cheapest first. */
export function kidLunchSwaps(plan: WeekPlan, day: number, input: LunchInput): { meal: string; delta: number }[] {
  const { meals, verdicts, carried } = input;
  const total = buildGroceries(plan, meals, carried, verdicts).total;
  const now = kidLunch(plan, day, meals, verdicts);
  return [...new Set([...kidOptions(meals, verdicts, "kid-lunch"), ...kidOptions(meals, verdicts, "lunch")])]
    .filter((m) => m.id !== now)
    .map((m) => ({
      meal: m.id,
      delta: buildGroceries({ ...plan, kidLunches: { ...plan.kidLunches, [day]: m.id } }, meals, carried, verdicts).total - total,
    }))
    .sort((a, b) => a.delta - b.delta);
}

export function breakfastSwaps(plan: WeekPlan, day: number, input: LunchInput): { meal: string; delta: number }[] {
  const { meals, verdicts, carried } = input;
  const total = buildGroceries(plan, meals, carried, verdicts).total;
  const now = breakfastFor(plan, day, meals, verdicts);
  return breakfastOptions(meals, verdicts)
    .filter((m) => m.id !== now)
    .map((m) => ({
      meal: m.id,
      delta: buildGroceries({ ...plan, breakfasts: { ...plan.breakfasts, [day]: m.id } }, meals, carried, verdicts).total - total,
    }))
    .sort((a, b) => a.delta - b.delta);
}

/* ---------- Swapping ---------- */

export type Slot = "breakfast" | "lunch" | "kids" | "dinner";

export const isLocked = (plan: WeekPlan, slot: Slot, day: number) => !!plan.locked?.includes(`${slot}:${day}`);

/** Nights that stay put: already stocked, locked, or feeding a locked lunch of leftovers. */
export const keptNights = (plan: WeekPlan, from = 0): Record<number, Night> =>
  Object.fromEntries(
    plan.nights.flatMap((n, d) =>
      d < from || n.have || isLocked(plan, "dinner", d) || (isLocked(plan, "lunch", d + 1) && plan.lunches?.[d + 1]?.left) ? [[d, n]] : []
    )
  );

/** Days whose lunch can change. A lunch that was taken off stays off. */
export const openLunches = (plan: WeekPlan, from = 0) =>
  DAYS.flatMap((_, d) => (d < from || isLocked(plan, "lunch", d) || (plan.lunches && !plan.lunches[d]) ? [] : [d]));

/** The week with one meal changed. Any recipe can go anywhere. */
export function withMeal(plan: WeekPlan, slot: Slot, day: number, pick: string[] | Lunch): WeekPlan {
  const ids = Array.isArray(pick) ? pick : pick.left ? [] : [pick.meal];
  if (slot === "breakfast") return { ...plan, breakfasts: { ...plan.breakfasts, [day]: ids[0] } };
  if (slot === "kids") return { ...plan, kidLunches: { ...plan.kidLunches, [day]: ids[0] } };
  if (slot === "dinner") return { ...plan, nights: plan.nights.map((n, d) => (d === day ? { who: n.who, meals: ids } : n)) };
  const lunch: Lunch = Array.isArray(pick) ? { meal: ids[0] } : pick;
  return { ...plan, lunches: plan.nights.map((_, d) => (d === day ? lunch : plan.lunches?.[d] ?? null)) };
}

type WeekInput = LunchInput & Pick<PlanInput, "recent" | "pastaMost">;

/** What each pick would do to the week's total if nothing else moved. */
export function pickDeltas(plan: WeekPlan, slot: Slot, day: number, ids: string[], input: LunchInput): number[] {
  const { meals, verdicts, carried } = input;
  const total = (p: WeekPlan) => buildGroceries(p, meals, carried, verdicts).total;
  const now = total(plan);
  return ids.map((id) => total(withMeal(plan, slot, day, [id])) - now);
}

/** Packs already ticked off this week. */
function boughtFor(plan: WeekPlan, input: WeekInput): Amounts {
  const g = buildGroceries(plan, input.meals, input.carried, input.verdicts);
  return Object.fromEntries(
    g.lines.filter((l) => plan.checked.includes(l.item.key)).map((l) => [l.item.key, l.weight || l.buy * l.item.packSize])
  );
}

/**
 * Moves the week's other dinners and lunches around a meal that was just swapped in, so they share its
 * ingredients. Nothing moves unless it saves at least a dollar. `before` is the week the shopping was done for.
 */
export function settleWeek(before: WeekPlan, swapped: WeekPlan, input: WeekInput, from: number): { plan: WeekPlan; saved: number } {
  const { meals, verdicts, recent, pastaMost } = input;
  const bought = boughtFor(before, input);
  const carried = { ...input.carried };
  for (const key in bought) carried[key] = (carried[key] ?? 0) + bought[key];
  const held = { ...input, carried, bought, settle: true };
  const only = repairLunches(swapped, held);

  const { nights } = generatePlan({
    weekStart: only.weekStart, who: only.nights.map((n) => n.who), meals, verdicts, carried, recent, pastaMost, bought,
    seed: 1, keep: keptNights(only, from), start: only.nights, base: weekNeeds(only, meals, verdicts, false),
  });
  const lunches = (p: WeekPlan) => repairLunches(fillLunches(p, held, openLunches(p, from)), held);

  // Judged on what's still to pay, plus any fresh food that would go unused.
  const price = (p: WeekPlan) => {
    const g = buildGroceries(p, meals, carried, verdicts);
    return { due: g.total, rank: g.total + wasted(weekNeeds(p, meals, verdicts), bought), again: g.lines.filter((l) => bought[l.item.key]).length };
  };
  const base = price(only);
  let best = { plan: only, saved: 0 };
  let rank = base.rank - 1;
  const filled = nights.every((n, d) => n.meals.length || !only.nights[d].meals.length);
  for (const p of [lunches(only), ...(filled ? [repairLunches({ ...only, nights }, held), lunches({ ...only, nights })] : [])]) {
    const now = price(p);
    // More of something already ticked would be easy to miss, so don't cause it.
    if (now.again > base.again || now.rank > rank) continue;
    rank = now.rank;
    best = { plan: p, saved: base.due - now.due };
  }
  return best;
}

/** Which meals differ between two versions of a week. */
export const movedMeals = (a: WeekPlan, b: WeekPlan): { slot: Slot; day: number }[] =>
  DAYS.flatMap((_, day) => [
    ...(sameLunch(a.lunches?.[day], b.lunches?.[day]) ? [] : [{ slot: "lunch" as const, day }]),
    ...(a.nights[day].meals.join() === b.nights[day].meals.join() ? [] : [{ slot: "dinner" as const, day }]),
  ]);

/** What you'd buy for this one dinner. Costco packs count only for the part it uses. */
export function storeCost(meal: Meal, people: number): number {
  const need: Amounts = {};
  addMeal(need, meal, people);
  return Object.entries(need).reduce((sum, [key, qty]) => sum + (CATALOG[key].bulk ? qty / CATALOG[key].packSize : packs(CATALOG[key], qty)) * CATALOG[key].price, 0);
}

/* ---------- Text ---------- */

/** Joins words the way you'd say them. */
export const list = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

export const money = (n: number) => `$${n.toFixed(2)}`;

export function buyText(l: GroceryLine): string {
  if (l.weight) return `${amountText(l.item.key, l.weight)} from the counter`;
  const one = l.item.packLabel.match(/^1 ([a-zñ]+)$/);
  if (!one) return l.buy > 1 ? `${l.buy} x ${l.item.packLabel}` : l.item.packLabel;
  const w = one[1];
  return `${l.buy} ${w}${l.buy > 1 ? (/(ch|sh|tomato)$/.test(w) ? "es" : "s") : ""}`;
}
