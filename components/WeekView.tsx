"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { searchMeals, timeText, totalMinutes, type Meal } from "@/lib/library";
import {
  addDays, breakfastFor, breakfastSwaps, cookFor, currentWeek, DAYS_LONG, daysGone, dayText, homePeople, HOUSEHOLD, kidLunch, kidLunchSwaps, isLocked, isSlow, kidsNeedLunch, lunchPeople, lunchSwaps, money, pickDeltas, sharedOn, shortDay, SUNDAY, sundayExtra, swapsFor, todayIs, WEEKLY_BUDGET, MONTHLY_BUDGET, weekLabel,
  list, type Groceries, type Lunch, type Slot, type WeekPlan, type Who,
} from "@/lib/planner";
import { actions, extrasNow, useStore, useTrip, useWeekPlan, type Swapped } from "@/lib/store";
import { useSync } from "@/lib/sync";
import { Thumb } from "./Bands";
import { ShuffleIcon } from "./Icons";
import { PeopleMark, WHO_LABEL } from "./People";
import { ShopDay, usePlanAhead, WeekPicker } from "./WeekPicker";

const WHO: Who[] = ["adults", "everyone", "kids", "out"];
/** Enough choices that the first plan isn't forced. */
const ENOUGH = 8;


const cap = (text: string) => text[0].toUpperCase() + text.slice(1);

/** When to start a long cook for dinner at 6, to the half hour before. */
const startBy = (mins: number) => {
  const t = Math.floor((18 * 60 - mins) / 30) * 30;
  const h = Math.floor(t / 60);
  return `${h % 12 || 12}${t % 60 ? `:${t % 60}` : ""} ${h < 12 ? "am" : "pm"}`;
};

const change = (n: number) => (Math.abs(n) < 0.005 ? "Same" : `${n > 0 ? "+" : "-"}${money(Math.abs(n))}`);

const SLOT_NAME: Record<Slot, string> = { breakfast: "breakfast", lunch: "lunch", kids: "kids\u2019 lunch", dinner: "dinner" };

function LockButton({ locked, name, onClick }: { locked: boolean; name: string; onClick: () => void }) {
  return (
    <button className="icon-btn" aria-pressed={locked} aria-label={`Lock ${name}`} title={locked ? "Locked. Tap to let it change" : "Lock, so it won\u2019t change"} onClick={onClick}>
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d={locked ? "M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" : "M6.5 9V5.5a3.5 3.5 0 0 1 6.8-1.2"} strokeLinecap="round" />
        <rect x="4" y="9" width="12" height="8" rx="1.5" fill={locked ? "currentColor" : "none"} />
      </svg>
    </button>
  );
}

/** A breakfast or lunch on one line. */
function SideMeal({ label, name, title, href, open, locked, onLock, onToggle, onRemove, onAdd }: {
  label: string;
  /** For screen readers, like "Tuesday lunch". */
  name: string;
  /** Missing when there's no meal that day. */
  title?: string;
  href?: string;
  open: boolean;
  locked?: boolean;
  onLock?: () => void;
  onToggle: () => void;
  onRemove: () => void;
  onAdd: () => void;
}) {
  if (!title)
    return (
      <div className="lunch is-off">
        <p><span>{label}</span> None</p>
        <button className="link" aria-label={`Add ${name}`} onClick={onAdd}>Add</button>
      </div>
    );
  return (
    <div className="lunch">
      <p><span>{label}</span> {href ? <Link href={href}>{title}</Link> : title}</p>
      {onLock && <LockButton locked={!!locked} name={name} onClick={onLock} />}
      <button className="link" aria-expanded={open} aria-label={`Swap ${name}`} onClick={onToggle}>{open ? "Close" : "Swap"}</button>
      <button className="icon-btn" aria-label={`Remove ${name}`} title="Remove" onClick={onRemove}>
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M5 5l10 10M15 5L5 15" /></svg>
      </button>
    </div>
  );
}

interface Choice { key: string; title: string; note?: string; delta: number; pick: string[] | Lunch }

/** Suggestions shown at a time. Shuffle brings the next ones. */
const BATCH = 4;
/** Search results shown before asking for a narrower search. */
const SHOWN = 12;

/** Suggestions for one meal, and a search through every recipe. */
function Swaps({ name, plan, slot, day, input, meals, choices, onPick }: {
  name: string;
  plan: WeekPlan;
  slot: Slot;
  day: number;
  input: NonNullable<ReturnType<typeof useWeekPlan>>;
  /** Every recipe that isn't hidden by the never list. */
  meals: Map<string, Meal>;
  choices: Choice[];
  onPick: (pick: string[] | Lunch) => void;
}) {
  const [typed, setTyped] = useState("");
  const [round, setRound] = useState(0);
  const words = typed.trim();
  const found = useMemo(() => (words ? searchMeals(meals.values(), words) : []), [meals, words]);
  const results = useMemo((): Choice[] => {
    const shown = found.slice(0, SHOWN);
    const deltas = pickDeltas(plan, slot, day, shown.map((m) => m.id), input);
    return shown.map((m, i) => {
      const on = plan.nights.findIndex((n) => n.meals.includes(m.id));
      const v = input.verdicts[m.id];
      const note = on >= 0 ? `Already ${DAYS_LONG[on]}\u2019s dinner` : v === "skip" ? "You skipped this one" : timeText(totalMinutes(m));
      return { key: m.id, title: m.title, note, delta: deltas[i], pick: [m.id] };
    });
  }, [found, plan, slot, day, input]);
  // They come cheapest first, so every shuffle is the cheapest of what's left. Then it starts over.
  const start = (round % Math.max(1, Math.ceil(choices.length / BATCH))) * BATCH;
  const batch = choices.slice(start, start + BATCH);
  const shown = words ? results : batch;
  return (
    <div className="swaps">
      <input
        type="search" className="search" value={typed} onChange={(e) => setTyped(e.target.value)}
        aria-label={`Search all recipes for ${name}`} placeholder="Search all recipes"
      />
      {!words && choices.length > BATCH && (
        <div className="shuffle">
          <p className="quiet" role="status">{start ? "Next cheapest for your week" : "Cheapest for your week"}</p>
          <button className="btn" onClick={() => setRound(round + 1)}><ShuffleIcon />Shuffle</button>
        </div>
      )}
      <ul>
        {shown.map((c) => (
          <li key={c.key}>
            <button onClick={() => onPick(c.pick)}>
              <span><strong>{c.title}</strong>{c.note && <small>{c.note}</small>}</span>
              <span className="num">{change(c.delta)}</span>
            </button>
          </li>
        ))}
        {!shown.length && <li className="quiet">{words ? "No recipes match. Try another word." : "No suggestions for this one. Search for any recipe."}</li>}
        {words && found.length > SHOWN && <li className="quiet">{found.length - SHOWN} more match. Keep typing to narrow it down.</li>}
      </ul>
    </div>
  );
}

/** One week's meals, from a given day on. */
function Days({ week, from, shared, shift = 0, headline }: {
  week: string;
  /** The first day to show, Monday being 0. */
  from: number;
  /** The list these days are shopped for on, when that isn't the week's own. Its days count from `shift`. */
  shared?: Groceries;
  shift?: number;
  /** Whether its first dinner, or tonight's, gets the big headline. */
  headline: boolean;
}) {
  const s = useStore();
  const w = useWeekPlan(week);
  const [open, setOpen] = useState<{ slot: Slot; day: number } | null>(null);
  const [swapped, setSwapped] = useState<(Swapped & { slot: Slot; day: number }) | null>(null);

  const choices = useMemo((): Choice[] => {
    if (!w?.plan || !open) return [];
    const { slot, day } = open;
    const title = (id: string) => w.meals.get(id)!.title;
    if (slot === "dinner")
      return swapsFor(w.plan, day, w, true, Infinity).map((o) => ({
        key: o.meals.join(), title: o.meals.map(title).join(" + "), delta: o.delta, pick: o.meals,
        note: o.shares.length ? `Shares ${list(o.shares.slice(0, 2))}` : "Shares nothing this week",
      }));
    if (slot === "lunch")
      return lunchSwaps(w.plan, day, w).map(({ lunch, delta }) => ({
        key: lunch.left ? "left" : lunch.meal, title: lunch.left ? `Leftovers from ${DAYS_LONG[(day + 6) % 7]}` : title(lunch.meal), delta, pick: lunch,
      }));
    return (slot === "kids" ? kidLunchSwaps : breakfastSwaps)(w.plan, day, w).map((o) => ({ key: o.meal, title: title(o.meal), delta: o.delta, pick: [o.meal] }));
  }, [w, open]);

  if (!s || !w?.plan || !w.groceries) return null;
  const { plan } = w;
  const g = shared ?? w.groceries;
  const nights = plan.nights.slice(from);
  const clear = () => { setOpen(null); setSwapped(null); };
  const isOpen = (slot: Slot, day: number) => open?.slot === slot && open.day === day;
  const toggle = (slot: Slot, day: number) => setOpen(isOpen(slot, day) ? null : { slot, day });

  /** What opens under a meal: its swaps, or what the last swap changed. */
  const under = (slot: Slot, day: number) => {
    if (!plan) return null;
    const name = `${DAYS_LONG[day]} ${SLOT_NAME[slot]}`;
    if (isOpen(slot, day))
      return (
        <Swaps
          key={name} name={name} plan={plan} slot={slot} day={day} input={w} meals={s.meals} choices={choices}
          onPick={(pick) => { setSwapped({ ...actions.swapMeal(week, slot, day, pick), slot, day }); setOpen(null); }}
        />
      );
    if (swapped?.slot !== slot || swapped.day !== day) return null;
    const { moved, saved, before } = swapped;
    return (
      <p className="swapped" role="status">
        {moved.length
          ? `${cap(list(moved.map((m) => `${DAYS_LONG[m.day]}\u2019s ${SLOT_NAME[m.slot]}`)))} changed to fit${saved >= 0.5 ? `, which saves ${money(saved)}` : ""}.`
          : "Swapped. The rest of the week already works with it."}{" "}
        <button className="link" onClick={() => { actions.undoSwap(week, before); setSwapped(null); }}>Undo</button>
      </p>
    );
  };
  // Tonight gets the big headline, or else the first dinner shown.
  const today = todayIs();
  const tonight = [0, 1, 2, 3, 4, 5, 6].find((d) => d >= from && addDays(week, d) === today && plan.nights[d].meals.length);
  const lead = headline ? tonight ?? plan.nights.findIndex((n, d) => d >= from && n.meals.length) : -1;

  return (
    <>
          <div className="shortcuts" role="group" aria-label="Who's here this week">
            <span>Who&apos;s here this week</span>
            {([["adults", "Just adults"], ["everyone", "Kids too"]] as const).map(([who, label]) => (
              <button
                key={who}
                aria-pressed={nights.every((n) => n.who === who || n.who === "out") && nights.some((n) => n.who === who)}
                onClick={() => { actions.setWeekWho(week, who, from); clear(); }}
              >
                {label}
              </button>
            ))}
          </div>

          {nights.some((n) => n.who === "everyone" || n.who === "kids") && (
            <div className="shortcuts" role="group" aria-label="Who needs lunch">
              <span>Who needs lunch</span>
              {([[false, "Just adults"], [true, "Kids too"]] as const).map(([kids, label]) => (
                <button key={label} aria-pressed={(plan.lunchKids !== false) === kids} onClick={() => { actions.setLunchKids(week, kids); clear(); }}>
                  {label}
                </button>
              ))}
            </div>
          )}

          <ol className="nights">
            {plan.nights.map((night, day) => {
              if (day < from) return null;
              const shares = sharedOn(g, day + shift).slice(0, 3);
              return (
                <li key={day} className={`night ${night.who === "out" ? "is-out" : ""} ${day === lead ? "is-lead" : ""}`}>
                  <div className="night-head">
                    <h2>{DAYS_LONG[day]} <small>{shortDay(addDays(week, day))}</small></h2>
                    <div className="who" role="radiogroup" aria-label={`Who's eating on ${DAYS_LONG[day]}`}>
                      {WHO.map((x) => (
                        <button
                          key={x}
                          role="radio"
                          aria-checked={night.who === x}
                          aria-label={WHO_LABEL[x]}
                          title={WHO_LABEL[x]}
                          onClick={() => { actions.setWho(week, day, x); clear(); }}
                        >
                          <PeopleMark who={x} />
                        </button>
                      ))}
                    </div>
                  </div>

                  {(["breakfast", "lunch", "kids"] as const).map((slot) => {
                    if (slot === "kids" && !kidsNeedLunch(plan, day)) return null;
                    const lunch = plan.lunches?.[day];
                    const id = slot === "breakfast" ? breakfastFor(plan, day, w.meals, w.verdicts)
                      : slot === "kids" ? kidLunch(plan, day, w.meals, w.verdicts)
                      : lunch && !lunch.left ? lunch.meal : null;
                    const from = slot === "lunch" && lunch?.left ? (day ? w.meals.get(plan.nights[day - 1].meals[0]) : w.lastSunday ?? undefined) : undefined;
                    const m = w.meals.get(id ?? "");
                    const people = slot === "breakfast" ? homePeople(plan, day) : slot === "kids" ? HOUSEHOLD.kids : lunchPeople();
                    return (
                      <Fragment key={slot}>
                        <SideMeal
                          label={cap(SLOT_NAME[slot])} name={`${DAYS_LONG[day]} ${SLOT_NAME[slot]}`}
                          title={from ? `${from.title}, leftover` : m?.title}
                          href={m && `/recipes/${m.id}?for=${people}`}
                          open={isOpen(slot, day)}
                          locked={isLocked(plan, slot, day)}
                          onLock={slot === "lunch" ? () => actions.toggleLock(week, slot, day) : undefined}
                          onToggle={() => toggle(slot, day)}
                          onRemove={() => { actions.dropMeal(week, slot, day); clear(); }}
                          onAdd={() => { actions.addMealBack(week, slot, day); clear(); }}
                        />
                        {under(slot, day)}
                      </Fragment>
                    );
                  })}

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
                            {isSlow(m) && m.cook >= 150 && `, start by ${startBy(totalMinutes(m))} to eat at 6`}
                            {(i === 0 && plan.lunches?.[day + 1]?.left) ? `, cook for ${cookFor(plan, day, i, m)} to cover lunch` : ""}
                            {day === SUNDAY && sundayExtra(plan, w.meals) && `. Makes ${cookFor(plan, day, i, m)}, so save two for Monday\u2019s lunch`}
                          </small>
                        </span>
                      </Link>
                    );
                  })}

                  {night.who === "out" ? (
                    <p className="quiet">Not cooking</p>
                  ) : !night.meals.length ? (
                    <p className="quiet">
                      Nothing left that suits {WHO_LABEL[night.who].toLowerCase()}. <Link href="/sort">Sort more recipes</Link>, or{" "}
                      <button className="link" onClick={() => toggle("dinner", day)}>search for one</button>.
                    </p>
                  ) : (
                    <div className="night-foot">
                      <p className="quiet">{night.have ? "You have everything for this, so it's not on the list" : shares.length ? `Shares ${list(shares)}` : ""}</p>
                      {!night.have && (
                        <LockButton locked={isLocked(plan, "dinner", day)} name={`${DAYS_LONG[day]} dinner`} onClick={() => actions.toggleLock(week, "dinner", day)} />
                      )}
                      <button className="link" aria-pressed={!!night.have} onClick={() => actions.setHave(week, day, !night.have)}>
                        {night.have ? "I need to shop" : "I have it all"}
                      </button>
                      <button className="link" aria-expanded={isOpen("dinner", day)} aria-label={`Swap ${DAYS_LONG[day]} dinner`} onClick={() => toggle("dinner", day)}>
                        {isOpen("dinner", day) ? "Close" : "Swap"}
                      </button>
                    </div>
                  )}

                  {night.who !== "out" && under("dinner", day)}
                </li>
              );
            })}
          </ol>

          <div className="row">
            <button className="btn" onClick={() => { actions.planWeek(week, from); clear(); }}>Plan different dinners</button>
            <button className="btn" onClick={() => { actions.planLunches(week, from); clear(); }}>Plan different lunches</button>
          </div>
    </>
  );
}

export default function WeekView() {
  const s = useStore();
  const [week, setWeek] = useState(() => currentWeek());
  const [earlier, setEarlier] = useState(false);
  const w = useWeekPlan(week);
  const trip = useTrip(week);
  usePlanAhead(week, trip);
  const keepers = s ? Object.entries(s.verdicts).filter(([id, v]) => v !== "skip" && s.meals.has(id)).length : 0;
  const isCurrent = week === currentWeek();
  // Another device may have planned it already, so hear from the database first.
  const heard = useSync() !== "checking";
  const missing = !!s && !w?.plan;

  // The current week plans itself once there's enough to choose from.
  useEffect(() => {
    if (heard && missing && isCurrent && keepers >= ENOUGH) actions.planWeek(week);
  }, [heard, missing, isCurrent, keepers, week]);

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
  // Days gone by, and days before the shop, are tucked away.
  const first = trip ? trip.from : isCurrent ? daysGone(week) - 1 : 0;
  const from = earlier ? 0 : first;

  return (
    <main className="page">
      <WeekPicker week={week} trip={trip} onChange={(x) => { setWeek(x); setEarlier(false); }} />

      {!plan || !g ? (
        <>
          <p className="lead">Nothing planned for {weekLabel(week)} yet.</p>
          <button className="btn btn-main" onClick={() => actions.planWeek(week)}>Plan this week</button>
        </>
      ) : (
        <>
          <section className="tally" aria-label="Cost">
            <p>
              <strong className="num">{money((trip?.groceries ?? g).total + (isCurrent ? extrasNow(s).reduce((t, x) => t + (x.price ?? 0), 0) : 0))}</strong>{" "}
              {trip ? (
                <>to spend on {dayText(trip.on)}, for everything through {dayText(trip.last)}. {trip.house && "Until then you\u2019re eating from the house. "}</>
              ) : <>for all the week&apos;s meals and fruit. </>}
              {!trip && g.later >= 15 && <>About {money(g.later)} of that is stocked up for later weeks. </>}
              {trip ? null : g.total - g.later <= WEEKLY_BUDGET ? (
                <>{g.later >= 15 ? "What you'll eat this week" : "That"} leaves {money(WEEKLY_BUDGET - g.total + (g.later >= 15 ? g.later : 0))} of the week&apos;s {money(WEEKLY_BUDGET)} for anything else.</>
              ) : (
                <>That&apos;s {money(g.total - g.later - WEEKLY_BUDGET)} over the week&apos;s share of ${MONTHLY_BUDGET}.</>
              )}
              {g.saved >= 1 && <> Sharing packages saves about {money(g.saved)}.</>}
            </p>
          </section>

          <ShopDay week={week} trip={trip} />

          <p className="quiet">Swap a meal and the other dinners and lunches change to share its ingredients. Locked ones stay put, and anything you pick gets locked.</p>

          <p><Link className="link" href="/kitchen">See what you can make from what you have</Link></p>

          {first > 0 && (
            <button className="link" aria-expanded={earlier} onClick={() => setEarlier(!earlier)}>
              {earlier ? "Hide the days before" : `Show ${first === 1 ? "Monday" : `Monday to ${DAYS_LONG[first - 1]}`}`}
            </button>
          )}

          <Days key={week} week={week} from={from} shared={trip?.groceries} headline />
          {trip?.next && (
            <>
              <h2 className="next-week">Next week, {weekLabel(addDays(week, 7))}</h2>
              <Days key={addDays(week, 7)} week={addDays(week, 7)} from={0} shared={trip.groceries} shift={7} headline={false} />
            </>
          )}

          <div className="row">
            <Link className="btn btn-main" href={`/groceries?week=${week}`}>See the grocery list</Link>
          </div>
          {isCurrent && keepers < s.meals.size && (
            <p className="quiet">The more you sort, the more packages can be shared. You have {keepers} keepers so far.</p>
          )}
        </>
      )}
    </main>
  );
}
