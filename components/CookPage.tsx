"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { scaledIngredients } from "@/lib/library";
import { useStore } from "@/lib/store";
import CookMode from "./CookMode";

export default function CookPage({ id }: { id: string }) {
  const s = useStore();
  const asked = Number(useSearchParams().get("for"));
  if (!s) return <main className="page" />;
  const meal = s.all.get(id);
  if (!meal) {
    return (
      <main className="page">
        <h1 className="title">That recipe isn&apos;t here</h1>
        <Link className="btn btn-main" href="/recipes">All recipes</Link>
      </main>
    );
  }
  const people = asked >= 1 && asked <= 12 ? asked : meal.serves;
  return (
    <CookMode
      recipe={{ id, title: meal.title, ingredients: scaledIngredients(meal, people), steps: meal.steps }}
      people={people}
      writtenFor={meal.serves}
    />
  );
}
