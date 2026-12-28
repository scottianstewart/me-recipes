import type { Who, Verdict } from "@/lib/planner";

const person = (x: number, h: number) => {
  const r = h === 1 ? 3.2 : 2.5;
  const top = h === 1 ? 3 : 9;
  return (
    <g key={x}>
      <circle cx={x} cy={top + r} r={r} />
      <path d={`M${x - r - 1.2} 22v-${22 - top - r * 2 - 1 - (r + 1.2)}a${r + 1.2} ${r + 1.2} 0 0 1 ${(r + 1.2) * 2} 0v${22 - top - r * 2 - 1 - (r + 1.2)}z`} />
    </g>
  );
};

/** Two tall for adults, two short for kids, all four for everyone. */
export function PeopleMark({ who }: { who: Who | Verdict }) {
  const w = who === "everyone" ? 38 : 22;
  return (
    <svg className="people" viewBox={`0 0 ${w} 24`} width={w} height={24} fill="currentColor" aria-hidden="true">
      {who === "adults" && [person(6, 1), person(16, 1)]}
      {who === "kids" && [person(6.5, 0), person(15.5, 0)]}
      {who === "everyone" && [person(5, 1), person(15, 1), person(24.5, 0), person(33, 0)]}
      {(who === "out" || who === "skip") && <path d="M5 11h12v2.4H5z" />}
    </svg>
  );
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  adults: "Adults only",
  everyone: "Adults and kids",
  kids: "Kids only",
  skip: "Skip",
};

export const WHO_LABEL: Record<Who, string> = {
  adults: "Adults",
  everyone: "Everyone",
  kids: "Kids",
  out: "Not cooking",
};
