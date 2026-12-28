import type { Metadata } from "next";
import SortDeck from "@/components/SortDeck";

export const metadata: Metadata = { title: "Sort recipes" };

export default function SortPage() {
  return <SortDeck />;
}
