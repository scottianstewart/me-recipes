import type { Ingredient, RecipeInput } from "@/lib/types";
import { CATALOG } from "./catalog";
import text from "./meals";
import { SHORTCUTS } from "./shortcuts";

/**
 * Meal format:
 *   # Title | prep minutes | cook minutes | serves | style, tag, tag
 *   One line description
 *   @ Site | link | rating out of 5 | votes
 *   catalog-key amount (prep note); ...      amounts are in the catalog's unit, for that many servings
 *   - step
 * "serves" can be 9/4: feeds 9, and it isn't worth making for fewer than 4.
 */

export interface MealLine {
  /** Catalog key, or null when a pasted recipe uses something the catalog doesn't know. */
  key: string | null;
  qty: number;
  note: string;
  /** Original wording, for lines without a catalog key. */
  raw?: Ingredient;
}

export interface Meal {
  id: string;
  title: string;
  description: string;
  prep: number;
  cook: number;
  serves: number;
  /** Smallest batch worth cooking. Extra servings are lunch. */
  batch: number;
  source?: { name: string; url: string; rating: number; votes: number };
  tags: string[];
  lines: MealLine[];
  steps: string[];
  custom?: boolean;
  imageUrl?: string | null;
  sourceUrl?: string | null;
  /** True when we show a simpler version than the source. */
  simplified?: boolean;
  /** True once you've changed it. */
  edited?: boolean;
}

/** Your version of a recipe. Steps line up with the original; a blank one is dropped. */
export interface Edit {
  lines: MealLine[];
  steps: string[];
  shortcuts: string[];
  prep?: number;
}

/** A one-tap change, like bottled sauce instead of homemade. */
export interface Shortcut {
  id: string;
  label: string;
  remove: string[];
  add: MealLine[];
  steps: Record<number, string>;
  prep?: number;
}

export const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function parseLines(s: string, where: string): MealLine[] {
  return s.split(";").map((part) => {
    const m = part.trim().match(/^([a-z-]+) ([\d.]+)(?: \((.+)\))?$/);
    if (!m || !CATALOG[m[1]]) throw new Error(`Bad ingredient "${part.trim()}" in ${where}`);
    return { key: m[1], qty: Number(m[2]), note: m[3] ?? "" };
  });
}

function parse(text: string): Meal[] {
  return text
    .split(/^# /m)
    .slice(1)
    .map((block) => {
      const [head, description, from, ingredients, ...rest] = block.trim().split("\n");
      const [title, prep, cook, size, tags] = head.split("|").map((s) => s.trim());
      const [name, url, rating, votes] = from.replace(/^@ /, "").split("|").map((s) => s.trim());
      const [serves, batch] = size.split("/").map(Number);
      const lines = parseLines(ingredients, title);
      return {
        id: slugify(title),
        title,
        description,
        prep: Number(prep),
        cook: Number(cook),
        serves,
        batch: batch || 1,
        source: url ? { name, url, rating: Number(rating), votes: Number(votes) } : undefined,
        tags: tags.split(",").map((t) => t.trim()),
        lines,
        steps: rest.filter((l) => l.startsWith("- ")).map((l) => l.slice(2)),
      };
    });
}

export const LIBRARY: Meal[] = parse(text).map((meal) => {
  const standard = (SHORTCUTS[meal.id] ?? []).filter((s) => s.standard);
  if (!standard.length) return meal;
  let edit: Edit | undefined;
  for (const s of standard) edit = applyCut(meal, edit, { ...s, add: parseLines(s.add, s.id) }) ?? undefined;
  return { ...applyEdit(meal, edit), edited: undefined, simplified: true };
});

/* ---------- Your changes ---------- */

export const shortcutsFor = (id: string): Shortcut[] =>
  (SHORTCUTS[id] ?? []).filter((s) => !s.standard).map((s) => ({ ...s, add: parseLines(s.add, s.id) }));

export function applyEdit(meal: Meal, edit: Edit | undefined): Meal {
  if (!edit) return meal;
  return { ...meal, lines: edit.lines, steps: edit.steps.filter((x) => x.trim()), prep: edit.prep ?? meal.prep, edited: true };
}

/** Turns a shortcut on or off without touching anything else you changed. Null means back to the original. */
export function toggleShortcut(original: Meal, edit: Edit | undefined, id: string): Edit | null {
  const cut = shortcutsFor(original.id).find((s) => s.id === id);
  return cut ? applyCut(original, edit, cut) : edit ?? null;
}

function applyCut(original: Meal, edit: Edit | undefined, cut: Shortcut): Edit | null {
  const { id } = cut;
  const now: Edit = edit ?? { lines: original.lines, steps: original.steps, shortcuts: [] };
  const on = !now.shortcuts.includes(id);
  const added = new Set(cut.add.map((l) => l.key));
  const lines = on
    ? [...now.lines.filter((l) => !cut.remove.includes(l.key ?? "") && !added.has(l.key)), ...cut.add]
    : [...now.lines.filter((l) => !added.has(l.key)), ...original.lines.filter((l) => cut.remove.includes(l.key ?? "") || added.has(l.key))];
  const steps = now.steps.map((x, i) => (i in cut.steps ? (on ? cut.steps[i] : original.steps[i]) : x));
  const shortcuts = on ? [...now.shortcuts, id] : now.shortcuts.filter((x) => x !== id);
  const next: Edit = { lines, steps, shortcuts, prep: cut.prep !== undefined ? (on ? cut.prep : undefined) : now.prep };
  const same = (a: MealLine[], b: MealLine[]) =>
    a.length === b.length && b.every((l) => a.some((x) => x.key === l.key && x.qty === l.qty && x.note === l.note));
  return !shortcuts.length && same(lines, original.lines) && steps.join() === original.steps.join() ? null : next;
}

/** Looks up what someone typed, by name or alias. */
export function findIngredient(name: string): string | null {
  const n = name.trim().toLowerCase();
  return Object.values(CATALOG).find((c) => c.aliases.includes(n))?.key ?? null;
}

/* ---------- Ingredients you never want ---------- */

const plain = (s: string) =>
  ` ${s.toLowerCase().replace(/[^a-zñ\s]/g, " ").trim().split(/\s+/).map((w) => w.replace(/(?<=[^aeiou]o|ch|sh|x)es$|(?<=[^s])s$/, "")).join(" ")} `;

/** Same word, different food. Blocking olives shouldn't block olive oil. */
const NOT_THE_SAME: Record<string, string[]> = {
  olive: ["olive oil"],
  pepper: ["black pepper", "red pepper flakes", "cayenne pepper"],
  butter: ["peanut butter"],
  cream: ["sour cream", "cream cheese"],
  rice: ["rice or cider vinegar", "rice noodles"],
};

/** The first never-wanted ingredient in a recipe, if there is one. */
export function neverIn(meal: Meal, never: string[]): string | null {
  const names = meal.lines.map((l) => plain(l.key ? CATALOG[l.key].name : l.raw!.item));
  return (
    never.find((n) => {
      const word = plain(n);
      const except = (NOT_THE_SAME[word.trim()] ?? []).map(plain);
      return names.some((x) => x.includes(word) && !except.some((e) => x.includes(e)));
    }) ?? null
  );
}

/** Always in the kitchen, so they don't make a recipe feel long. */
const FREE = new Set(["salt", "pepper", "oil", "veg-oil", "water"]);

export const ingredientCount = (meal: Meal) => meal.lines.filter((l) => !l.key || !FREE.has(l.key)).length;

/** Appliances this kitchen doesn't use, by recipe tag. */
const NOT_USED: Record<string, string> = {};

/** What a recipe needs that this kitchen doesn't use. No edit fixes this one. */
export const needsGear = (meal: Meal): string | null =>
  meal.custom ? null : NOT_USED[meal.tags.find((t) => NOT_USED[t]) ?? ""] ?? null;

/** Why a recipe is kept out of everything, or null if it's fine. Your own recipes can be any length. */
export function whyHidden(meal: Meal, never: string[], most: number): string | null {
  const gear = needsGear(meal);
  if (gear) return `it needs ${gear}`;
  const unwanted = neverIn(meal, never);
  if (unwanted) return `your never list includes ${unwanted}`;
  const n = ingredientCount(meal);
  return !meal.custom && !meal.tags.includes("yours") && n > most ? `it has ${n} ingredients and your limit is ${most}` : null;
}

/* ---------- Pasted recipes: match free text to the catalog ---------- */

const UNITS: Record<string, string> = {
  lbs: "lb", pound: "lb", pounds: "lb", ounce: "oz", ounces: "oz", cups: "cup", tablespoon: "tbsp",
  tablespoons: "tbsp", teaspoon: "tsp", teaspoons: "tsp", cans: "can", cloves: "clove", heads: "head",
  bunches: "bunch", slices: "slice", ribs: "rib", stalks: "stalk", packs: "pack", inches: "inch",
};

const ALIASES = Object.values(CATALOG)
  .flatMap((c) => c.aliases.map((a) => ({ a, key: c.key })))
  .sort((x, y) => y.a.length - x.a.length);

function parseAmount(s: string): number | null {
  const t = s.replace("½", " 1/2").replace("¼", " 1/4").replace("¾", " 3/4").replace("⅓", " 1/3").replace("⅔", " 2/3").trim();
  const last = t.split(/\s*(?:-|–|to)\s*/).pop() ?? "";
  let total = 0;
  for (const bit of last.split(/\s+/).filter(Boolean)) {
    const f = bit.match(/^(\d+)\/(\d+)$/);
    const n = f ? Number(f[1]) / Number(f[2]) : Number(bit);
    if (!Number.isFinite(n)) return null;
    total += n;
  }
  return total > 0 ? total : null;
}

/** Turns "1/2 cup shredded cheddar" into 2 oz of the cheddar block, when it can. */
export function resolveIngredient(ing: Ingredient): MealLine {
  const raw: MealLine = { key: null, qty: 0, note: ing.notes ?? "", raw: ing };
  const name = ` ${ing.item.toLowerCase().replace(/[^a-zñ\s-]/g, " ").replace(/\s+/g, " ").trim()} `;
  const hit = ALIASES.find(({ a }) => name.includes(` ${a} `));
  if (!hit) return raw;
  const item = CATALOG[hit.key];
  const note = ing.notes ?? "";
  const amount = parseAmount(ing.amount || "");
  if (amount === null) return item.aisle === "staple" ? { key: hit.key, qty: 0, note } : raw;

  const word = ing.unit.toLowerCase().replace(/\.$/, "");
  const unit = UNITS[word] ?? word;
  const has = (u: string) => u === item.unit || item.convert[u] !== undefined;
  const rate = (u: string) => (u === item.unit ? 1 : item.convert[u]);
  // Step between spoons, cups, ounces and pounds until one of them is known.
  const chain: [string, number][] =
    unit === "" ? [["each", 1]]
    : unit === "tsp" ? [["tsp", 1], ["tbsp", 1 / 3], ["cup", 1 / 48]]
    : unit === "tbsp" ? [["tbsp", 1], ["tsp", 3], ["cup", 1 / 16]]
    : unit === "cup" ? [["cup", 1], ["tbsp", 16], ["tsp", 48]]
    : unit === "oz" ? [["oz", 1], ["lb", 1 / 16]]
    : unit === "lb" ? [["lb", 1], ["oz", 16]]
    : [[unit, 1]];
  for (const [u, factor] of chain) if (has(u)) return { key: hit.key, qty: amount * factor * rate(u), note };
  return item.aisle === "staple" ? { key: hit.key, qty: 0, note } : raw;
}

const minutes = (s: string) => {
  const h = s.match(/(\d+(?:\.\d+)?)\s*h/i);
  const m = s.match(/(\d+)\s*m/i);
  return Math.round((h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0));
};

export function mealFromInput(r: RecipeInput): Meal {
  return {
    id: `${slugify(r.title)}-${Date.now().toString(36)}`,
    title: r.title,
    description: r.description,
    prep: minutes(r.prep_time),
    cook: minutes(r.cook_time),
    serves: parseAmount(r.servings) ?? 4,
    batch: 1,
    tags: r.tags,
    lines: r.ingredients.map(resolveIngredient),
    steps: r.steps,
    custom: true,
    imageUrl: r.image_url,
    sourceUrl: r.source_url,
  };
}

/* ---------- Display ---------- */

const FRACTIONS: [number, string][] = [[0, ""], [0.125, "⅛"], [0.25, "¼"], [0.333, "⅓"], [0.5, "½"], [0.667, "⅔"], [0.75, "¾"], [1, ""]];

export function formatQty(n: number): string {
  if (n <= 0) return "";
  if (n < 0.1) return "a little";
  let whole = Math.floor(n);
  const [value, glyph] = FRACTIONS.reduce((a, b) => (Math.abs(b[0] - (n - whole)) < Math.abs(a[0] - (n - whole)) ? b : a));
  if (value === 1) whole += 1;
  return `${whole || ""}${glyph}` || "⅛";
}

const PLURAL = new Set(["cup", "can", "clove", "bunch", "head", "rib", "stalk", "slice", "pack", "inch", "box", "jar", "link", "cake", "packet"]);

export function amountText(key: string, qty: number): string {
  let { unit } = CATALOG[key];
  if (qty > 0 && qty < 0.1) return "a little";
  // Say 1 tbsp rather than 3 tsp, and 1/4 cup rather than 4 tbsp, when it comes out even.
  const even = (n: number) => Math.abs(n - Math.round(n)) < 0.02;
  if (unit === "tsp" && qty >= 3 && even((qty / 3) * 2)) { unit = "tbsp"; qty /= 3; }
  if (unit === "tbsp" && qty < 1 && even(qty * 3)) { unit = "tsp"; qty *= 3; }
  if (unit === "tbsp" && qty >= 4 && even(qty / 4)) { unit = "cup"; qty /= 16; }
  const n = formatQty(qty);
  if (!n || unit === "each") return n;
  const es = /(ch|x)$/.test(unit) ? "es" : "s";
  return `${n} ${unit}${PLURAL.has(unit) && qty > 1.06 ? es : ""}`;
}

/** Ingredient lines for a given number of people, in the shape cook mode reads. */
export function scaledIngredients(meal: Meal, people: number): Ingredient[] {
  const f = people / meal.serves;
  return meal.lines.map((l) => {
    if (!l.key) return f === 1 ? l.raw! : { ...l.raw!, amount: formatQty((parseAmount(l.raw!.amount) ?? 0) * f) || l.raw!.amount };
    // Notes like "4 large" stop being true once the recipe is scaled.
    const note = f !== 1 && /^\d/.test(l.note) ? "" : l.note;
    return { amount: amountText(l.key, l.qty * f), unit: "", item: CATALOG[l.key].name, notes: note };
  });
}

const simple = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Whether every word typed is in the recipe's name, style or ingredients. */
export function matches(meal: Meal, typed: string): boolean {
  const text = simple([meal.title, ...meal.tags, ...meal.lines.map((l) => (l.key ? CATALOG[l.key].name : l.raw!.item))].join(" "));
  return simple(typed).split(/\s+/).every((word) => text.includes(word));
}

/** Everything that matches, with the ones that match by name first. */
export const searchMeals = (meals: Iterable<Meal>, typed: string) => {
  const named = (m: Meal) => Number(simple(typed).split(/\s+/).every((word) => simple(m.title).includes(word)));
  return [...meals].filter((m) => matches(m, typed)).sort((a, b) => named(b) - named(a) || a.title.localeCompare(b.title));
};

export const totalMinutes = (m: Meal) => m.prep + m.cook;

export function timeText(mins: number): string {
  if (!mins) return "";
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  return mins % 60 ? `${h} hr ${mins % 60} min` : `${h} hr`;
}

/** What the ingredients used are worth, ignoring part packages. */
export function mealCost(meal: Meal, people = meal.serves): number {
  return meal.lines.reduce((sum, l) => {
    const c = l.key ? CATALOG[l.key] : null;
    return c && c.packSize ? sum + ((l.qty * people) / meal.serves / c.packSize) * c.price : sum;
  }, 0);
}
