import { CATALOG } from "@/lib/library/catalog";
import { ingredientCount, matches, totalMinutes, type Meal } from "@/lib/library";
import { isSlow, storeCost, type Verdict } from "@/lib/planner";

export interface Option { key: string; label: string; test: (m: Meal, v: Verdict | undefined) => boolean }
export interface Group { key: string; label: string; options: Option[] }

const has = (...tags: string[]) => (m: Meal) => m.tags.some((t) => tags.includes(t));

const ingredients = (m: Meal) => m.lines.map((l) => (l.key ? l.key : l.raw?.item ?? "").toLowerCase()).join("|");
const uses = (words: RegExp, not?: RegExp) => (m: Meal) => {
  const text = ingredients(m).split("|").filter((x) => !not?.test(x));
  return text.some((x) => words.test(x));
};
const MEAT = /chicken|drumstick|turkey|beef|sirloin|steak|pork|ham|bacon|sausage|pepperoni|meatball|taquito|tilapia|shrimp|tuna|salmon|fish|cod\b/;
const NOT_MEAT = /broth|stock|bouillon|hamburger|fish sauce/;

const notDinner = has("lunch", "kid-lunch", "breakfast");
const cost = new WeakMap<Meal, number>();
/** What you'd pay to make it for four. */
export const costForFour = (m: Meal) => {
  if (!cost.has(m)) cost.set(m, storeCost(m, 4));
  return cost.get(m)!;
};
const priced = (m: Meal) => m.lines.some((l) => l.key);

/** Picks within a group widen the list. Picks from different groups narrow it. */
export const GROUPS: Group[] = [
  { key: "who", label: "Who it's for", options: [
    { key: "everyone", label: "Everyone", test: (_, v) => v === "everyone" },
    { key: "adults", label: "Just adults", test: (_, v) => v === "adults" },
    { key: "kids", label: "Just kids", test: (_, v) => v === "kids" },
    { key: "unsorted", label: "Not sorted yet", test: (_, v) => !v },
    { key: "skip", label: "Skipped", test: (_, v) => v === "skip" },
  ] },
  { key: "meal", label: "Meal", options: [
    { key: "dinner", label: "Dinner", test: (m) => !notDinner(m) },
    { key: "lunch", label: "Lunch", test: has("lunch", "also-lunch") },
    { key: "kid-lunch", label: "Kids' lunch", test: has("kid-lunch") },
    { key: "breakfast", label: "Breakfast", test: has("breakfast") },
  ] },
  { key: "main", label: "Main ingredient", options: [
    { key: "chicken", label: "Chicken", test: uses(/chicken|drumstick/, NOT_MEAT) },
    { key: "beef", label: "Beef", test: uses(/beef|sirloin|steak|meatball/, /broth|stock|steak-seasoning/) },
    { key: "pork", label: "Pork, ham and bacon", test: uses(/pork|ham\b|bacon/, NOT_MEAT) },
    { key: "sausage", label: "Sausage", test: uses(/sausage|pepperoni/) },
    { key: "turkey", label: "Turkey", test: uses(/turkey/) },
    { key: "fish", label: "Fish and shrimp", test: uses(/tilapia|shrimp|tuna|salmon|fish|cod\b/, NOT_MEAT) },
    { key: "meatless", label: "Meatless", test: (m) => !uses(MEAT, NOT_MEAT)(m) },
  ] },
  { key: "style", label: "Style", options: [
    { key: "bluemed", label: "Blue zones and Mediterranean", test: has("bluemed") },
    { key: "italian", label: "Italian", test: has("italian") },
    { key: "japanese", label: "Japanese", test: has("japanese") },
    { key: "asian", label: "Other Asian", test: has("asian") },
    { key: "mexican", label: "Mexican", test: has("mexican") },
    { key: "comfort", label: "Comfort food", test: has("comfort", "american") },
    { key: "pasta", label: "Pasta", test: has("pasta") },
    { key: "rice", label: "Rice", test: (m) => uses(/(^|-)rice$/)(m) },
  ] },
  { key: "how", label: "How it's cooked", options: [
    { key: "rice-cooker", label: "Rice cooker", test: has("rice-cooker") },
    { key: "slow-cooker", label: "Slow cooker", test: has("slow-cooker") },
    { key: "one-pot", label: "One pot or sheet pan", test: has("one-pot", "sheet-pan") },
    { key: "bake", label: "Oven", test: (m) => has("bake", "roast", "sheet-pan")(m) && !has("slow-cooker")(m) },
    { key: "sunday", label: "Slow Sunday", test: (m) => isSlow(m) && m.cook >= 150 },
    { key: "freezer", label: "Freezes well", test: has("freezer") },
  ] },
  { key: "time", label: "Time", options: [
    { key: "20", label: "20 min or less", test: (m) => totalMinutes(m) <= 20 },
    { key: "40", label: "40 min or less", test: (m) => totalMinutes(m) <= 40 },
    { key: "60", label: "An hour or less", test: (m) => totalMinutes(m) <= 60 },
  ] },
  { key: "cost", label: "Cost to buy for four", options: [
    { key: "10", label: "Under $10", test: (m) => priced(m) && costForFour(m) < 10 },
    { key: "15", label: "Under $15", test: (m) => priced(m) && costForFour(m) < 15 },
    { key: "20", label: "Under $20", test: (m) => priced(m) && costForFour(m) < 20 },
  ] },
  { key: "few", label: "Ingredients", options: [
    { key: "5", label: "5 or fewer", test: (m) => ingredientCount(m) <= 5 },
  ] },
];

export const SORTS = [
  { key: "", label: "Usual order" },
  { key: "cheap", label: "Cheapest" },
  { key: "quick", label: "Quickest" },
  { key: "rated", label: "Best rated" },
  { key: "few", label: "Fewest ingredients" },
  { key: "name", label: "A to Z" },
];

/** A few five-star votes shouldn't beat a thousand at 4.9, so small counts are pulled toward 4.5. */
const rating = (m: Meal) => (m.source?.votes ? (m.source.rating! * m.source.votes + 4.5 * 20) / (m.source.votes + 20) : 0);

const ORDER: Record<string, (a: Meal, b: Meal) => number> = {
  cheap: (a, b) => Number(priced(b)) - Number(priced(a)) || costForFour(a) - costForFour(b),
  quick: (a, b) => (totalMinutes(a) || 1e6) - (totalMinutes(b) || 1e6),
  rated: (a, b) => rating(b) - rating(a),
  few: (a, b) => ingredientCount(a) - ingredientCount(b),
  name: (a, b) => a.title.localeCompare(b.title),
};

/** Chosen options as "group:option". */
export interface View { typed: string; picks: string[]; sort: string }
export const START: View = { typed: "", picks: [], sort: "" };

/** Recipes to show. Skipped ones stay out unless they're asked for, and are counted instead. */
export function browse(meals: Iterable<Meal>, verdicts: Record<string, Verdict>, { typed, picks, sort }: View): { shown: Meal[]; skipped: number } {
  const groups = GROUPS.map((g) => g.options.filter((o) => picks.includes(`${g.key}:${o.key}`))).filter((g) => g.length);
  const words = typed.trim();
  const all = [...meals].filter((m) => (!words || matches(m, words)) && groups.every((g) => g.some((o) => o.test(m, verdicts[m.id]))));
  const wanted = picks.includes("who:skip");
  const shown = wanted ? all : all.filter((m) => verdicts[m.id] !== "skip");
  if (ORDER[sort]) shown.sort(ORDER[sort]);
  return { shown, skipped: all.length - shown.length };
}

export const labelOf = (pick: string) => {
  const [group, key] = pick.split(":");
  return GROUPS.find((g) => g.key === group)?.options.find((o) => o.key === key)?.label ?? "";
};
