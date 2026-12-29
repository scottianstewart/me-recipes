"use client";

import { useEffect, useRef } from "react";
import type { Meal } from "@/lib/library";
import type { Verdict } from "@/lib/planner";
import { browse, GROUPS, SORTS, type View } from "@/lib/filters";
import { CloseIcon } from "./Icons";

export default function FilterSheet({ meals, verdicts, view, onChange, onClose }: {
  meals: Map<string, Meal>;
  verdicts: Record<string, Verdict>;
  view: View;
  onChange: (view: View) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    box.current?.focus();
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      from?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const count = browse(meals.values(), verdicts, view).shown.length;
  const toggle = (pick: string) =>
    onChange({ ...view, picks: view.picks.includes(pick) ? view.picks.filter((p) => p !== pick) : [...view.picks, pick] });

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div ref={box} tabIndex={-1} className="sheet sheet-narrow" role="dialog" aria-modal="true" aria-labelledby="filter-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <h2 id="filter-title">Filter recipes</h2>
          <button className="btn-round" onClick={onClose} aria-label="Close"><CloseIcon /></button>
        </div>
        <div className="sheet-body">
          <fieldset className="pick-group">
            <legend>Sort by</legend>
            {SORTS.map((o) => (
              <button key={o.key} className="pick" aria-pressed={view.sort === o.key} onClick={() => onChange({ ...view, sort: o.key })}>{o.label}</button>
            ))}
          </fieldset>
          {GROUPS.map((g) => {
            // What each option would show, given the picks in every other group.
            const others = view.picks.filter((p) => !p.startsWith(`${g.key}:`));
            return (
              <fieldset key={g.key} className="pick-group">
                <legend>{g.label}</legend>
                {g.options.map((o) => {
                  const pick = `${g.key}:${o.key}`;
                  const on = view.picks.includes(pick);
                  const n = browse(meals.values(), verdicts, { ...view, picks: [...others, pick] }).shown.length;
                  return (
                    <button key={o.key} className="pick" aria-pressed={on} disabled={!n && !on} onClick={() => toggle(pick)}>
                      {o.label} <span className="num">{n}</span>
                    </button>
                  );
                })}
              </fieldset>
            );
          })}
        </div>
        <div className="sheet-footer">
          <button className="link" disabled={!view.picks.length && !view.sort} onClick={() => onChange({ ...view, picks: [], sort: "" })}>Clear all</button>
          <button className="btn btn-main" onClick={onClose}>{count === 1 ? "Show 1 recipe" : `Show ${count} recipes`}</button>
        </div>
      </div>
    </div>
  );
}
