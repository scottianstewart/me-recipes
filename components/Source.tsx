import type { Meal } from "@/lib/library";

/** Who the recipe is from, and what people who cooked it thought. */
export function Source({ meal, link = false }: { meal: Meal; link?: boolean }) {
  const s = meal.source;
  if (!s) return null;
  return (
    <p className="source">
      From {link ? <a href={s.url} target="_blank" rel="noreferrer">{s.name}</a> : s.name}
      {s.votes > 0 && <span className="num">, rated {s.rating} by {s.votes} people</span>}
      {meal.simplified && !meal.edited && ", simplified here"}
      {meal.edited && ", with your changes"}
    </p>
  );
}
