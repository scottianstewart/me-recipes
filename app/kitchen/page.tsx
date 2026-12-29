import type { Metadata } from "next";
import KitchenView from "@/components/KitchenView";

export const metadata: Metadata = { title: "Kitchen" };

export default function KitchenPage() {
  return <KitchenView />;
}
