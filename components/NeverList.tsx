"use client";

import { useState } from "react";
import Link from "next/link";
import { actions, useStore } from "@/lib/store";
import { CloseIcon } from "./Icons";

/** What keeps a recipe out of sorting, planning and swaps. */
export default function NeverList() {
  const s = useStore();
  const [text, setText] = useState("");
  if (!s) return null;
  const hidden = [...s.all.values()].filter((m) => !s.meals.has(m.id));

  function add() {
    const names = text.toLowerCase().split(",").map((x) => x.trim()).filter((x) => /[a-z]/.test(x) && !s!.never.includes(x));
    if (names.length) actions.setNever([...s!.never, ...new Set(names)]);
    setText("");
  }

  return (
    <section className="never">
      <h2>Your rules</h2>
      <div className="most">
        <h3>Most ingredients</h3>
        <div className="stepper" role="group" aria-label="Most ingredients">
          <button aria-label="One fewer" disabled={s.most <= 3} onClick={() => actions.setMost(s.most - 1)}>-</button>
          <span className="num">{s.most}</span>
          <button aria-label="One more" disabled={s.most >= 20} onClick={() => actions.setMost(s.most + 1)}>+</button>
        </div>
      </div>
      <p className="quiet">Salt, pepper, oil and water don&apos;t count. Recipes you add yourself can be any length.</p>
      <div className="most">
        <h3>Most pasta nights a week</h3>
        <div className="stepper" role="group" aria-label="Most pasta nights a week">
          <button aria-label="One pasta night fewer" disabled={s.pastaMost <= 0} onClick={() => actions.setPastaMost(s.pastaMost - 1)}>-</button>
          <span className="num">{s.pastaMost >= 7 ? "Any" : s.pastaMost}</span>
          <button aria-label="One pasta night more" disabled={s.pastaMost >= 7} onClick={() => actions.setPastaMost(s.pastaMost + 1)}>+</button>
        </div>
      </div>
      <h3>Never include</h3>
      <ul>
        {s.never.map((n) => (
          <li key={n}>
            {n}
            <button aria-label={`Allow ${n} again`} onClick={() => actions.setNever(s.never.filter((x) => x !== n))}><CloseIcon size={13} /></button>
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input className="search" aria-label="Ingredient to never include" placeholder="Add an ingredient" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="link" disabled={!text.trim()}>Add</button>
      </form>
      {hidden.length > 0 && (
        <details className="hidden-ones">
          <summary>{hidden.length} recipes break these rules, so they&apos;re never offered</summary>
          <p className="quiet">
            {hidden.map((m, i) => (
              <span key={m.id}>{i > 0 && ", "}<Link href={`/recipes/${m.id}`}>{m.title}</Link></span>
            ))}
          </p>
        </details>
      )}
    </section>
  );
}
