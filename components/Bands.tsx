import { CATALOG } from "@/lib/library/catalog";
import { amountText, scaledIngredients, type Meal } from "@/lib/library";

/** Ingredients the way a cookbook sets them: amount, name, then the prep. */
export function IngredientList({ meal, people }: { meal: Meal; people: number }) {
  const all = scaledIngredients(meal, people);
  const isStaple = (i: number) => {
    const key = meal.lines[i].key;
    return !!key && !CATALOG[key].packSize;
  };
  // Shopping first, cupboard last.
  const small = [...all.keys()].filter((i) => meal.lines[i].key === "salt" || meal.lines[i].key === "pepper");
  const order = [...all.keys()].filter((i) => !small.includes(i)).sort((a, b) => Number(isStaple(a)) - Number(isStaple(b)));
  return (
    <ul className="ingredients">
      {order.map((i) => {
        const x = all[i];
        const line = meal.lines[i];
        // Better Than Bouillon is 1 tsp to a cup of water.
        const paste = line.key === "broth" ? `${amountText("salt", (line.qty * people) / meal.serves)} stirred into hot water` : "";
        return (
          <li key={i}>
            <span className="num">{[x.amount, x.unit].filter(Boolean).join(" ")}</span>
            <span>{x.item}{paste && <em>, {paste}</em>}{x.notes && <em>, {x.notes}</em>}</span>
          </li>
        );
      })}
      {small.length > 0 && (
        <li className="seasoning">
          <span>Plus</span>
          <span>{small.map((i) => [all[i].amount, all[i].item].filter(Boolean).join(" ")).join(", ")}</span>
        </li>
      )}
    </ul>
  );
}

/** Only shown for recipes with a photo. Without one, the title carries the row. */
export function Thumb({ meal }: { meal: Meal }) {
  return meal.imageUrl ? <img className="thumb" src={meal.imageUrl} alt="" /> : null;
}
