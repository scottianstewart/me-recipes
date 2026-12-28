"use client";

import { addDays, weekLabel } from "@/lib/planner";
import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";

export function WeekPicker({ week, onChange }: { week: string; onChange: (w: string) => void }) {
  return (
    <header className="week-picker">
      <h1 className="title">{weekLabel(week)}</h1>
      <div>
        <button className="btn-round" aria-label="Week before" onClick={() => onChange(addDays(week, -7))}><ChevronLeftIcon /></button>
        <button className="btn-round" aria-label="Week after" onClick={() => onChange(addDays(week, 7))}><ChevronRightIcon /></button>
      </div>
    </header>
  );
}
