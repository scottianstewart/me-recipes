import { Suspense } from "react";
import type { Metadata } from "next";
import { LIBRARY } from "@/lib/library";
import RecipeDetail from "@/components/RecipeDetail";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  return { title: LIBRARY.find((m) => m.id === id)?.title ?? "Recipe" };
}

export default async function RecipePage({ params }: Params) {
  const { id } = await params;
  return <Suspense><RecipeDetail id={id} /></Suspense>;
}
