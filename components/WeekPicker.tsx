"use client";

import { useEffect } from "react";
import { addDays, currentWeek, DAYS_LONG, shortDay, todayIs, weekLabel } from "@/lib/planner";
import { actions, useTrip, type Trip } from "@/lib/store";
import { useSync } from "@/lib/sync";
import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";

export function WeekPicker({ week, trip, onChange }: { week: string; trip?: Trip | null; onChange: (w: string) => void }) {
  const shop = useTrip(currentWeek());
  const before = addDays(week, -7);
  return (
    <header className="week-picker">
      <h1 className="title">{trip ? weekLabel(trip.on, trip.last) : weekLabel(week)}</h1>
      <div>
        <button className="btn-round" aria-label="Week before" onClick={() => onChange(shop?.next && before === addDays(currentWeek(), 7) ? currentWeek() : before)}><ChevronLeftIcon /></button>
        {/* A shop that covers next week already shows it, so this skips past. */}
        <button className="btn-round" aria-label="Week after" onClick={() => onChange(addDays(week, trip?.next ? 14 : 7))}><ChevronRightIcon /></button>
      </div>
    </header>
  );
}

/** Picks the day of the shop, from the days left this week. */
export function ShopDay({ week, trip }: { week: string; trip: Trip | null }) {
  if (week !== currentWeek()) return null;
  const today = todayIs();
  const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => addDays(week, d) >= today || trip?.from === d);
  return (
    <div className="shortcuts" role="group" aria-label="Shopping day">
      <span>Shopping day. Your plan and list start from here.</span>
      {days.map((d) => {
        const day = addDays(week, d);
        return (
          <button key={d} aria-pressed={trip?.on === day} aria-label={`${DAYS_LONG[d]}, ${shortDay(day)}`} onClick={() => actions.setShop(trip?.on === day ? null : day)}>
            {DAYS_LONG[d].slice(0, 3)} {Number(day.slice(8))}
          </button>
        );
      })}
    </div>
  );
}

/** A late week shop has to last through next week, so that gets planned too. */
export function usePlanAhead(week: string, trip: Trip | null) {
  const heard = useSync() !== "checking";
  const needed = heard && !!trip?.ahead && !trip.next;
  useEffect(() => {
    if (needed) actions.planWeek(addDays(week, 7));
  }, [needed, week]);
}
