import { Suspense } from "react";
import type { Metadata } from "next";
import GroceryView from "@/components/GroceryView";

export const metadata: Metadata = { title: "Grocery list" };

export default function GroceriesPage() {
  return <Suspense><GroceryView /></Suspense>;
}
