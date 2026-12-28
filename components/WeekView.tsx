"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { timeText, totalMinutes, type Meal } from "@/lib/library";
import {
  addDays, breakfastFor, breakfastSwaps, cookFor, currentWeek, DAYS_LONG, homePeople, HOUSEHOLD, kidLunch, kidLunchSwaps, kidsNeedLunch, lunchPeople, lunchSwaps, money, sharedOn, swapsFor, WEEKLY_BUDGET, MONTHLY_BUDGET, weekLabel, type Who,
} from "@/lib/planner";
import { actions, useStore, useWeekPlan } from "@/lib/store";
import { useSync } from "@/lib/sync";
import { Thumb } from "./Bands";
import { PeopleMark, WHO_LABEL } from "./People";
import { WeekPicker } from "./WeekPicker";

const WHO: Who[] = ["adults", "everyone", "kids", "out"];
/** Enough choices that the first plan isn't forced. */
const ENOUGH = 8;

const list = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** A smaller meal on one line, with what else it could be. */
function SideMeal({ label, spoken, meal, people, none, skip, open, choices, meals, onToggle, onPick }: {
  label: string;
  spoken: string;
  meal?: Meal;
  people: number;
  none: string;
  skip: string;
  open: boolean;
  choices: { meal: string; delta: number }[];
  meals: Map<string, Meal>;
  onToggle: () => void;
  onPick: (meal: string | null) => void;
}) {
  return (
    <>
      <div className="lunch">
        <p><span>{label}</span>{" "}{meal ? <Link href={`/recipes/${meal.id}?for=${people}`}>{meal.title}</Link> : none}</p>
        <button className="link" aria-expanded={open} aria-label={`Change ${spoken}`} onClick={onToggle}>{open ? "Keep it" : "Change"}</button>
      </div>
      {open && (
        <ul className="swaps">
          {choices.map((c) => (
            <li key={c.meal}>
              <button onClick={() => onPick(c.meal)}>
                <span><strong>{meals.get(c.meal)!.title}</strong></span>
                <span className="num">{Math.abs(c.delta) < 0.005 ? "Same" : `${c.delta > 0 ? "+" : "-"}${money(Math.abs(c.delta))}`}</span>
              </button>
            </li>
          ))}
          {meal && <li><button onClick={() => onPick(null)}><span><strong>{skip}</strong></span></button></li>}
        </ul>
      )}
    </>
  );
}

export default function WeekView() {
  const s = useStore();
  const [week, setWeek] = useState(() => currentWeek());
  const [open, setOpen] = useState<number | null>(null);
  const [lunchOpen, setLunchOpen] = useState<number | null>(null);
  const [kidOpen, setKidOpen] = useState<number | null>(null);
  const [morningOpen, setMorningOpen] = useState<number | null>(null);
  const w = useWeekPlan(week);
  const keepers = s ? Object.entries(s.verdicts).filter(([id, v]) => v !== "skip" && s.meals.has(id)).length : 0;
  const isCurrent = week === currentWeek();
  // Another device may have planned it already, so hear from the database first.
  const heard = useSync() !== "checking";
  const missing = !!s && !w?.plan;

  // The current week plans itself once there's enough to choose from.
  useEffect(() => {
    if (heard && missing && isCurrent && keepers >= ENOUGH) actions.planWeek(week);
  }, [heard, missing, isCurrent, keepers, week]);

  const swaps = useMemo(
    () => (w?.plan && open !== null ? swapsFor(w.plan, open, w) : []),
    [w, open]
  );

  const lunchChoices = useMemo(() => (w?.plan && lunchOpen !== null ? lunchSwaps(w.plan, lunchOpen, w) : []), [w, lunchOpen]);

  const kidChoices = useMemo(() => (w?.plan && kidOpen !== null ? kidLunchSwaps(w.plan, kidOpen, w) : []), [w, kidOpen]);

  const mornings = useMemo(() => (w?.plan && morningOpen !== null ? breakfastSwaps(w.plan, morningOpen, w) : []), [w, morningOpen]);

  if (!s || !w) return <main className="page" />;

  if (keepers < ENOUGH && !w.plan) {
    const togo = ENOUGH - keepers;
    return (
      <main className="page">
        <h1 className="title">Pick some dinners first</h1>
        <p className="lead">
          Go through the recipes and say who would eat each one. After {keepers ? `${togo} more keepers` : `${ENOUGH} keepers`}, your
          first week and its grocery list get planned for you.
        </p>
        <Link className="btn btn-main" href="/sort">{keepers ? "Keep sorting" : "Start sorting"}</Link>
      </main>
    );
  }

  const { plan, groceries: g } = w;
  // Tonight gets the big headline. In any other week it's the first dinner.
  const today = new Date();
  const tonight = [0, 1, 2, 3, 4, 5, 6].find((d) => {
    const [y, m, n] = addDays(week, d).split("-").map(Number);
    return y === today.getFullYear() && m === today.getMonth() + 1 && n === today.getDate();
  });
  const lead = tonight !== undefined && plan?.nights[tonight].meals.length ? tonight : plan?.nights.findIndex((n) => n.meals.length);

  return (
    <main className="page">
      <WeekPicker week={week} onChange={(x) => { setWeek(x); setOpen(null); setLunchOpen(null); setKidOpen(null); setMorningOpen(null); }} />

      {!plan || !g ? (
        <>
          <p className="lead">Nothing planned for {weekLabel(week)} yet.</p>
          <button className="btn btn-main" onClick={() => actions.planWeek(week)}>Plan this week</button>
        </>
      ) : (
        <>
          <section className="tally" aria-label="Cost">
            <p>
              <strong className="num">{money(g.total)}</strong> for all the week&apos;s meals and fruit.{" "}
              {g.later >= 15 && <>About {money(g.later)} of that is stocked up for later weeks. </>}
              {g.total - g.later <= WEEKLY_BUDGET ? (
                <>{g.later >= 15 ? "What you'll eat this week" : "That"} leaves {money(WEEKLY_BUDGET - g.total + (g.later >= 15 ? g.later : 0))} of the week&apos;s {money(WEEKLY_BUDGET)} for anything else.</>
              ) : (
                <>That&apos;s {money(g.total - g.later - WEEKLY_BUDGET)} over the week&apos;s share of ${MONTHLY_BUDGET}.</>
              )}
              {g.saved >= 1 && <> Sharing packages saves about {money(g.saved)}.</>}
            </p>
          </section>

          <div className="shortcuts" role="group" aria-label="Who's here this week">
            <span>Who&apos;s here this week</span>
            {([["adults", "Just adults"], ["everyone", "Kids too"]] as const).map(([who, label]) => (
              <button
                key={who}
                aria-pressed={plan.nights.every((n) => n.who === who || n.who === "out") && plan.nights.some((n) => n.who === who)}
                onClick={() => { actions.setWeekWho(week, who); setOpen(null); }}
              >
                {label}
              </button>
            ))}
          </div>

          {plan.nights.some((n) => n.who === "everyone" || n.who === "kids") && (
            <div className="shortcuts" role="group" aria-label="Who needs lunch">
              <span>Who needs lunch</span>
              {([[false, "Just adults"], [true, "Kids too"]] as const).map(([kids, label]) => (
                <button key={label} aria-pressed={(plan.lunchKids !== false) === kids} onClick={() => { actions.setLunchKids(week, kids); setLunchOpen(null); setKidOpen(null); }}>
                  {label}
                </button>
              ))}
            </div>
          )}

          <ol className="nights">
            {plan.nights.map((night, day) => {
              const shares = sharedOn(g, day).slice(0, 3);
              return (
                <li key={day} className={`night ${night.who === "out" ? "is-out" : ""} ${day === lead ? "is-lead" : ""}`}>
                  <div className="night-head">
                    <h2>{DAYS_LONG[day]}</h2>
                    <div className="who" role="radiogroup" aria-label={`Who's eating on ${DAYS_LONG[day]}`}>
                      {WHO.map((x) => (
                        <button
                          key={x}
                          role="radio"
                          aria-checked={night.who === x}
                          aria-label={WHO_LABEL[x]}
                          title={WHO_LABEL[x]}
                          onClick={() => { actions.setWho(week, day, x); setOpen(null); }}
                        >
                          <PeopleMark who={x} />
                        </button>
                      ))}
                    </div>
                  </div>

                  <SideMeal
                    label="Breakfast" spoken={`${DAYS_LONG[day]} breakfast`} none="Nothing planned" skip="No breakfast at home"
                    meal={w.meals.get(breakfastFor(plan, day, w.meals, w.verdicts) ?? "")} people={homePeople(plan, day)}
                    open={morningOpen === day} choices={mornings} meals={w.meals}
                    onToggle={() => setMorningOpen(morningOpen === day ? null : day)}
                    onPick={(meal) => { actions.setBreakfast(week, day, meal); setMorningOpen(null); }}
                  />

                  {(() => {
                    const lunch = plan.lunches?.[day];
                    const m = lunch && !lunch.left ? w.meals.get(lunch.meal) : undefined;
                    const from = lunch?.left ? w.meals.get(plan.nights[day - 1]?.meals[0]) : undefined;
                    return (
                      <>
                        <div className="lunch">
                          <p>
                            <span>Lunch</span>{" "}
                            {from ? `${from.title}, leftover`
                              : m ? <Link href={`/recipes/${m.id}?for=${lunchPeople()}`}>{m.title}</Link> : "Nothing planned"}
                          </p>
                          <button className="link" aria-expanded={lunchOpen === day} aria-label={`Change ${DAYS_LONG[day]} lunch`} onClick={() => setLunchOpen(lunchOpen === day ? null : day)}>
                            {lunchOpen === day ? "Keep it" : "Change"}
                          </button>
                        </div>
                        {lunchOpen === day && (
                          <ul className="swaps">
                            {lunchChoices.map(({ lunch: o, delta }) => (
                              <li key={o.left ? "left" : o.meal}>
                                <button onClick={() => { actions.setLunch(week, day, o); setLunchOpen(null); }}>
                                  <span><strong>{o.left ? `Leftovers from ${DAYS_LONG[day - 1]}` : w.meals.get(o.meal)!.title}</strong></span>
                                  <span className="num">{Math.abs(delta) < 0.005 ? "Same" : `${delta > 0 ? "+" : "-"}${money(Math.abs(delta))}`}</span>
                                </button>
                              </li>
                            ))}
                            {lunch && <li><button onClick={() => { actions.setLunch(week, day, null); setLunchOpen(null); }}><span><strong>No lunch at home</strong></span></button></li>}
                          </ul>
                        )}
                      </>
                    );
                  })()}

                  {kidsNeedLunch(plan, day) && (
                    <SideMeal
                      label="Kids' lunch" spoken={`the kids' ${DAYS_LONG[day]} lunch`} none="Not needed" skip="No lunch needed"
                      meal={w.meals.get(kidLunch(plan, day, w.meals, w.verdicts) ?? "")} people={HOUSEHOLD.kids}
                      open={kidOpen === day} choices={kidChoices} meals={w.meals}
                      onToggle={() => setKidOpen(kidOpen === day ? null : day)}
                      onPick={(meal) => { actions.setKidLunch(week, day, meal); setKidOpen(null); }}
                    />
                  )}

                  {night.meals.map((id, i) => {
                    const m = w.meals.get(id);
                    if (!m) return null;
                    return (
                      <Link key={id} className="night-meal" href={`/recipes/${id}?for=${cookFor(plan, day, i, m)}`}>
                        <Thumb meal={m} />
                        <span>
                          <strong>{m.title}</strong>
                          {day === lead && <span className="dek">{m.description}</span>}
                          <small>
                            {night.meals.length > 1 && (i === 0 ? "For the adults, " : "For the kids, ")}
                            {timeText(totalMinutes(m))}
                            {(i === 0 && plan.lunches?.[day + 1]?.left) ? `, cook for ${cookFor(plan, day, i, m)} to cover lunch` : ""}
                          </small>
                        </span>
                      </Link>
                    );
                  })}

                  {night.who === "out" ? (
                    <p className="quiet">Not cooking</p>
                  ) : !night.meals.length ? (
                    <p className="quiet">
                      Nothing left that suits {WHO_LABEL[night.who].toLowerCase()}. <Link href="/sort">Sort more recipes</Link> to fill this night.
                    </p>
                  ) : (
                    <div className="night-foot">
                      <p className="quiet">{night.have ? "You have everything for this, so it's not on the list" : shares.length ? `Shares ${list(shares)}` : ""}</p>
                      <button className="link" aria-pressed={!!night.have} onClick={() => actions.setHave(week, day, !night.have)}>
                        {night.have ? "I need to shop" : "I have it all"}
                      </button>
                      <button className="link" aria-expanded={open === day} onClick={() => setOpen(open === day ? null : day)}>
                        {open === day ? "Keep it" : "Swap"}
                      </button>
                    </div>
                  )}

                  {open === day && (
                    <ul className="swaps">
                      {swaps.length === 0 && <li className="quiet">No other recipes suit this night. Sort a few more.</li>}
                      {swaps.map((o) => (
                        <li key={o.meals.join()}>
                          <button onClick={() => { actions.setNight(week, day, o.meals); setOpen(null); }}>
                            <span>
                              <strong>{o.meals.map((id) => w.meals.get(id)!.title).join(" + ")}</strong>
                              <small>{o.shares.length ? `Shares ${list(o.shares.slice(0, 2))}` : "Shares nothing this week"}</small>
                            </span>
                            <span className="num">
                              {Math.abs(o.delta) < 0.005 ? "Same" : `${o.delta > 0 ? "+" : "-"}${money(Math.abs(o.delta))}`}
                            </span>
                          </button>
                        </li>
                      ))}
                      <li>
                        <label className="pick">
                          <span>Or choose any recipe</span>
                          <select value="" onChange={(e) => { actions.setNight(week, day, [e.target.value]); setOpen(null); }}>
                            <option value="" disabled>All recipes</option>
                            {[...s.meals.values()]
                              .filter((m) => !plan.nights.some((n) => n.meals.includes(m.id)))
                              .sort((a, b) => a.title.localeCompare(b.title))
                              .map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                          </select>
                        </label>
                      </li>
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>

          <div className="row">
            <Link className="btn btn-main" href={`/groceries?week=${week}`}>See the grocery list</Link>
            <button className="btn" onClick={() => { actions.planWeek(week); setOpen(null); }}>Plan different dinners</button>
            <button className="btn" onClick={() => { actions.planLunches(week); setLunchOpen(null); }}>Plan different lunches</button>
          </div>
          {addDays(week, 0) === currentWeek() && keepers < s.meals.size && (
            <p className="quiet">The more you sort, the more packages can be shared. You have {keepers} keepers so far.</p>
          )}
        </>
      )}
    </main>
  );
}
