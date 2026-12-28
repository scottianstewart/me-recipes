import { Suspense } from "react";
import type { Metadata } from "next";
import { LIBRARY } from "@/lib/library";
import CookPage from "@/components/CookPage";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  return { title: `Cooking ${LIBRARY.find((m) => m.id === id)?.title ?? "dinner"}` };
}

export default async function Cook({ params }: Params) {
  const { id } = await params;
  return <Suspense><CookPage id={id} /></Suspense>;
}
