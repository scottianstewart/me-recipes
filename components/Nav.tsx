"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "@/lib/store";

const LINKS = [
  { href: "/", label: "Week" },
  { href: "/groceries", label: "Groceries" },
  { href: "/kitchen", label: "Kitchen" },
  { href: "/sort", label: "Sort" },
  { href: "/recipes", label: "Recipes" },
];

export default function Nav() {
  const path = usePathname();
  const s = useStore();
  if (path.endsWith("/cook")) return null;
  const unsorted = s ? [...s.meals.keys()].filter((id) => !s.verdicts[id]).length : 0;
  return (
    <nav className="nav" aria-label="Main">
      <Link className="wordmark" href="/">My Recipes</Link>
      {LINKS.map(({ href, label }) => {
        const on = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined}>
            {label}
            {href === "/sort" && unsorted > 0 && <span className="nav-count num">{unsorted}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
