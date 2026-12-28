import type { Metadata } from "next";
import RecipeList from "@/components/RecipeList";

export const metadata: Metadata = { title: "Recipes" };

export default function RecipesPage() {
  return <RecipeList />;
}
