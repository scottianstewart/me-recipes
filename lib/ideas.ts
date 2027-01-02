import { CATALOG } from "./library/catalog";
import { slugify, type Meal } from "./library";

export interface Idea {
  title: string; description: string; kind: string; prep: number; cook: number;
  tags: string[]; ingredients: { key: string; qty: number; note: string }[]; steps: string[];
}

const SAME = (title: string) => title.toLowerCase().replace(/[^a-z]/g, "");

/** Turns Claude's answer into recipes, dropping any that use something that isn't here. */
export function mealsFrom(ideas: Idea[], stock: Record<string, number>, people: number, seen: string[]): Meal[] {
  const had = new Set(seen.map(SAME));
  return ideas.flatMap((i): Meal[] => {
    const need: Record<string, number> = {};
    for (const l of i.ingredients) need[l.key] = (need[l.key] ?? 0) + l.qty;
    // A hair over is rounding. More than that, and there isn't enough.
    const here = Object.entries(need).every(([k, n]) => CATALOG[k] && n >= 0 && (!CATALOG[k].packSize || n <= (stock[k] ?? 0) * 1.05 + 0.01));
    if (!here || !i.ingredients.some((l) => CATALOG[l.key].packSize) || !i.steps.length || had.has(SAME(i.title))) return [];
    had.add(SAME(i.title));
    return [{
      id: `${slugify(i.title)}-${Date.now().toString(36)}`,
      title: i.title, description: i.description,
      prep: Math.max(0, i.prep), cook: Math.max(0, i.cook), serves: people, batch: 1,
      tags: [...new Set([...i.tags, ...(i.kind === "dinner" ? [] : [i.kind])])],
      lines: i.ingredients.map((l) => ({ key: l.key, qty: l.qty, note: l.note })),
      steps: i.steps, custom: true, imageUrl: null, sourceUrl: null,
    }];
  });
}
