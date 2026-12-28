import { CATALOG, AISLES, type CatalogItem } from "@/lib/library/catalog";
import { amountText, type Meal } from "@/lib/library";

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

/** The week to plan for. Sunday already looks ahead, because that's shopping day. */
export function currentWeek(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
}

export function weekLabel(start: string): string {
  const fmt = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };
  return `${fmt(start)} to ${fmt(addDays(start, 6))}`;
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

/** Which breakfast each day, Monday first: cereal and toast on weekdays, eggs at the weekend. */
const BREAKFASTS = [0, 1, 0, 1, 0, 2, 2];

export function breakfastFor(plan: WeekPlan, day: number, meals: Map<string, Meal>, verdicts: Verdicts = {}): string | null {
  const picked = plan.breakfasts?.[day];
  if (picked === null) return null;
  if (picked && meals.has(picked)) return picked;
  const all = breakfastOptions(meals, verdicts);
  return all.length ? all[BREAKFASTS[day] % all.length].id : null;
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

export function buildGroceries(plan: WeekPlan, meals: Map<string, Meal>, carried: Amounts = {}, verdicts: Verdicts = {}): Groceries {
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
  plan.nights.forEach((night, day) => {
    const lunch = plan.lunches?.[day];
    if (lunch && !lunch.left && meals.has(lunch.meal)) add(lunch.meal, day, lunchPeople(), true);
    const first = breakfastFor(plan, day, meals, verdicts);
    if (first) add(first, day, homePeople(plan, day), true, true);
    const box = kidLunch(plan, day, meals, verdicts);
    if (box) add(box, day, HOUSEHOLD.kids, true);
    if (!night.have) night.meals.forEach((id, i) => meals.has(id) && add(id, day, cookFor(plan, day, i, meals.get(id)), false));
  });

  const eaters = plan.nights.reduce((n, _, day) => n + homePeople(plan, day), 0);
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
export function carriedInto(weekStart: string, plans: Record<string, WeekPlan>, meals: Map<string, Meal>, verdicts: Verdicts = {}): Amounts {
  let have: Amounts = {};
  for (let back = 52; back >= 1; back--) {
    const plan = plans[addDays(weekStart, -7 * back)];
    if (!plan) continue;
    const { lines, onHand } = buildGroceries(plan, meals, have, verdicts);
    const next: Amounts = { ...have };
    for (const l of onHand) next[l.item.key] = l.left;
    for (const l of lines) next[l.item.key] = plan.checked.includes(l.item.key) ? l.left : 0;
    have = Object.fromEntries(Object.entries(next).filter(([k, v]) => CATALOG[k].keeps && v > CATALOG[k].packSize * (CATALOG[k].bulk ? 0.01 : 0.05)));
  }
  return have;
}

/* ---------- Choosing dinners ---------- */

function protein(meal: Meal): string {
  const keys = meal.lines.map((l) => l.key ?? "");
  if (keys.some((k) => /chicken|drumstick/.test(k))) return "chicken";
  if (keys.some((k) => /ground-beef|beef-chuck|sirloin/.test(k))) return "beef";
  if (keys.includes("ground-turkey")) return "turkey";
  if (keys.some((k) => /pork|ham|bacon/.test(k))) return "pork";
  if (keys.some((k) => /sausage|pepperoni/.test(k))) return "sausage";
  if (keys.some((k) => /tilapia|shrimp|tuna|salmon/.test(k))) return "fish";
  return "meatless";
}

const eligible = (who: Who, v: Verdict | undefined) =>
  v === "everyone" ? who !== "out" : (who === "adults" && v === "adults") || (who === "kids" && v === "kids");

/** Money that matters: a discount on leftovers that keep, and a surcharge on ones that will spoil. */
function spend(need: Amounts, carried: Amounts): number {
  let sum = 0;
  for (const key in need) {
    if (need[key] <= 0.001) continue;
    const c = CATALOG[key];
    const n = packs(c, need[key] - (carried[key] ?? 0));
    if (!n) continue;
    const unused = Math.max(0, (carried[key] ?? 0) + n * c.packSize - need[key]) / c.packSize;
    sum += c.price * (n + unused * (c.bulk ? -0.9 : c.keeps ? -0.6 : 0.8));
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

/** Penalties, in dollars, that keep a cheap week from being the same dinner seven times. */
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
    if (style === previousStyle && style !== "italian") p += 1.5;
    previous = kind;
    previousStyle = style;
    for (const id of n.meals) if (recent.has(id)) p += 7;
  }
  // The same cut of meat twice a week shares a pack. Three times is a rut.
  const cuts: Record<string, number> = {};
  for (const n of nights) {
    const cut = meals.get(n.meals[0])?.lines.find((l) => l.key && CATALOG[l.key].aisle === "meat")?.key;
    if (cut) cuts[cut] = (cuts[cut] ?? 0) + 1;
  }
  for (const c in cuts) p += Math.max(0, cuts[c] - 2) * 25;
  for (const k in kinds) p += Math.max(0, kinds[k] - (k === "meatless" || k === "chicken" || k === "sausage" ? 3 : 2)) * 5;
  // Pasta is the cheapest thing here, so without a hard push it wins every night.
  const isPasta = nights.map((n) => n.meals.some((id) => meals.get(id)?.tags.includes("pasta")));
  p += Math.max(0, isPasta.filter(Boolean).length - pastaMost) * 40;
  p += isPasta.filter((x, i) => x && isPasta[i - 1]).length * 5;
  const potDinners = nights.filter((n) => meals.get(n.meals[0])?.tags.includes("rice-cooker")).length;
  p += Math.max(0, potDinners - 3) * 6;
  for (const s in styles) p += Math.max(0, styles[s] - (s === "italian" ? 5 : 2)) * 3;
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
}

/** Every dish, or pair of dishes, that could go on a night for these people. */
function choicesFor(who: Who, meals: Map<string, Meal>, verdicts: Verdicts): string[][] {
  if (who === "out") return [[]];
  const pick = (w: Who) => [...meals.keys()].filter((id) => eligible(w, verdicts[id]) && !notDinner(meals.get(id)));
  const together = pick(who).map((id) => [id]);
  if (who !== "everyone") return together;
  // Adults and kids can each have their own, but only once the shared meals run short.
  if (together.length >= 7) return together;
  const adults = [...meals.keys()].filter((id) => verdicts[id] === "adults").slice(0, 25);
  const kids = [...meals.keys()].filter((id) => verdicts[id] === "kids").slice(0, 25);
  return [...together, ...adults.flatMap((a) => kids.map((k) => [a, k]))];
}

export function generatePlan(input: PlanInput): WeekPlan {
  const { weekStart, who, meals, verdicts, carried, recent, pastaMost, seed, keep = {} } = input;
  const random = rng(seed);
  const taste = new Map([...meals.keys()].map((id) => [id, random() * 4]));
  const choices = who.map((w) => choicesFor(w, meals, verdicts));
  const blank = (): Night[] => who.map((w, i) => keep[i] ?? { who: w, meals: [] });
  let best = blank();
  let bestScore = Infinity;

  for (let round = 0; round < 6; round++) {
    const nights = blank();
    const need: Amounts = {};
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
          const s = spend(need, carried) + sameness(nights, meals, recent, pastaMost) + option.reduce((t, id) => t + taste.get(id)!, 0);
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
export function swapsFor(plan: WeekPlan, day: number, input: Omit<PlanInput, "who" | "seed" | "weekStart" | "keep">, count = 4): Swap[] {
  const { meals, verdicts, carried, recent, pastaMost } = input;
  const total = buildGroceries(plan, meals, carried, verdicts).total;
  const used = new Set(plan.nights.flatMap((n) => n.meals));
  return choicesFor(plan.nights[day].who, meals, verdicts)
    .filter((o) => o.length && !o.some((id) => used.has(id)))
    .map((option) => {
      const nights = plan.nights.map((n, i) => (i === day ? { who: n.who, meals: option } : n));
      const g = buildGroceries({ ...plan, nights }, meals, carried, verdicts);
      return { meals: option, delta: g.total - total, shares: sharedOn(g, day), rank: g.total + sameness(nights, meals, recent, pastaMost) };
    })
    .sort((a, b) => a.rank - b.rank)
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
      if (day < firstDay || !night.meals.length || night.have) return;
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
const reheats = (m?: Meal) => !!m && !m.tags.includes("seafood") && !/quesadilla|burrito|ramen/i.test(m.title);

const canUseLeftovers = (plan: WeekPlan, day: number, meals: Map<string, Meal>) =>
  day > 0 && reheats(meals.get(plan.nights[day - 1].meals[0]));

function lunchOptions(plan: WeekPlan, day: number, meals: Map<string, Meal>, verdicts: Verdicts): Lunch[] {
  const out: Lunch[] = canUseLeftovers(plan, day, meals) ? [{ left: true }] : [];
  for (const m of meals.values()) {
    const v = verdicts[m.id];
    // Lunches are simple enough to offer before they're sorted. Dinners that work as lunch need a yes.
    const yes = v === "everyone" || v === "adults" || (!v && m.tags.includes("lunch"));
    if (yes && (m.tags.includes("lunch") || m.tags.includes("also-lunch"))) out.push({ meal: m.id });
  }
  return out;
}

const nudge = (text: string) => {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return rng(h)();
};

type LunchInput = Pick<PlanInput, "meals" | "verdicts" | "carried"> & {
  /** Lunches from the week before, so sandwiches take turns. */
  lastLunches?: Set<string>;
  /** Changes which lunches get favored, for asking again. */
  shake?: string;
};

/** Fills the given days, trading off cost against eating the same thing too often. */
export function fillLunches(plan: WeekPlan, input: LunchInput, days = [0, 1, 2, 3, 4, 5, 6]): WeekPlan {
  const { meals, verdicts, carried, lastLunches, shake = "" } = input;
  const lunches = plan.nights.map((_, d) => (days.includes(d) ? null : plan.lunches?.[d] ?? null));
  const next: WeekPlan = { ...plan, lunches };
  const score = () => {
    const need: Amounts = {};
    next.nights.forEach((n, d) => {
      if (!n.have) n.meals.forEach((id, i) => meals.has(id) && addMeal(need, meals.get(id)!, cookFor(next, d, i, meals.get(id))));
      const l = lunches[d];
      if (l && !l.left && meals.has(l.meal)) addMeal(need, meals.get(l.meal)!, lunchPeople());
      const first = breakfastFor(next, d, meals, verdicts);
      if (first) addMeal(need, meals.get(first)!, homePeople(next, d));
      const box = kidLunch(next, d, meals, verdicts);
      if (box) addMeal(need, meals.get(box)!, HOUSEHOLD.kids);
    });
    const times: Record<string, number> = {};
    let p = 0;
    lunches.forEach((l, d) => {
      if (!l) { p += 100; return; }
      const id = l.left ? "left" : l.meal;
      times[id] = (times[id] ?? 0) + 1;
      if (!l.left && next.nights[d].meals.includes(l.meal)) p += 10;
    });
    for (const id in times) p += Math.max(0, times[id] - (id === "left" ? 3 : 2)) * 6;
    // Left to price alone it's cheese and peanut butter forever, so aim for a real sandwich with meat each week.
    if (days.length === 7 && !lunches.some((l) => l && !l.left && meals.get(l.meal)?.tags.includes("deli"))) p += 16;
    // A steady nudge that changes week to week, so the cheapest sandwich doesn't win every time.
    for (const id in times) if (id !== "left") p += (nudge(plan.weekStart + shake + id) * (shake ? 9 : 4) + (lastLunches?.has(id) ? 4 : 0)) * times[id];
    return spend(need, carried) + p;
  };
  for (let sweep = 0; sweep < 3; sweep++) {
    for (const d of days) {
      let pick = lunches[d];
      let best = score();
      for (const o of lunchOptions(plan, d, meals, verdicts)) {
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
    l && (l.left ? !canUseLeftovers(plan, d, input.meals) : !input.meals.has(l.meal)) ? [d] : []
  );
  return broken.length ? fillLunches(plan, input, broken) : plan;
}

/** What else could be for lunch one day, cheapest first. */
export function lunchSwaps(plan: WeekPlan, day: number, input: LunchInput): { lunch: Lunch; delta: number }[] {
  const { meals, verdicts, carried } = input;
  const total = buildGroceries(plan, meals, carried, verdicts).total;
  const now = plan.lunches?.[day];
  return lunchOptions(plan, day, meals, verdicts)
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
  return [...kidOptions(meals, verdicts, "kid-lunch"), ...kidOptions(meals, verdicts, "lunch")]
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

/** What you'd buy for this one dinner. Costco packs count only for the part it uses. */
export function storeCost(meal: Meal, people: number): number {
  const need: Amounts = {};
  addMeal(need, meal, people);
  return Object.entries(need).reduce((sum, [key, qty]) => sum + (CATALOG[key].bulk ? qty / CATALOG[key].packSize : packs(CATALOG[key], qty)) * CATALOG[key].price, 0);
}

/* ---------- Text ---------- */

export const money = (n: number) => `$${n.toFixed(2)}`;

export function buyText(l: GroceryLine): string {
  if (l.weight) return `${amountText(l.item.key, l.weight)} from the counter`;
  const one = l.item.packLabel.match(/^1 ([a-zñ]+)$/);
  if (!one) return l.buy > 1 ? `${l.buy} x ${l.item.packLabel}` : l.item.packLabel;
  const w = one[1];
  return `${l.buy} ${w}${l.buy > 1 ? (/(ch|sh|tomato)$/.test(w) ? "es" : "s") : ""}`;
}
