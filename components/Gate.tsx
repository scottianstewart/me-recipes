"use client";

import { useEffect, useState, type ReactNode } from "react";
import { goAlone, linked, signIn, start, sync, useSync } from "@/lib/sync";
import Nav from "./Nav";

/** Asks for the password before anything else, and keeps devices in step after that. */
export default function Gate({ children }: { children: ReactNode }) {
  const status = useSync();
  const [known, setKnown] = useState(false);
  useEffect(() => {
    setKnown(linked());
    return start();
  }, []);

  if (status === "setup" || status === "signed-out") return <SignIn setup={status === "setup"} />;
  if (status === "down")
    return (
      <main className="page sign-in">
        <h1 className="title">Can&apos;t reach your recipes</h1>
        <p className="lead">The database isn&apos;t answering. Try again, or use the app on this device only for now.</p>
        <div className="row">
          <button className="btn btn-main" onClick={() => sync()}>Try again</button>
          <button className="btn" onClick={goAlone}>Use this device only</button>
        </div>
      </main>
    );
  if (status === "checking" && !known) return <main className="page" aria-busy="true" />;
  return (
    <>
      <Nav />
      {status === "offline" && <p className="sync-note" role="status">Not connected. Your changes are saved here and will be shared when you&apos;re back.</p>}
      {children}
    </>
  );
}

function SignIn({ setup }: { setup: boolean }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  return (
    <main className="page sign-in">
      <h1 className="title">{setup ? "Choose a password" : "Sign in"}</h1>
      <p className="lead">
        {setup
          ? "Everyone in the house uses the same one. Your sorting, plans and grocery list will then match on every device."
          : "Use the password your household chose."}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setWaiting(true);
          setError(await signIn(password, setup));
          setWaiting(false);
        }}
      >
        <input type="text" name="username" autoComplete="username" value="household" readOnly hidden />
        <label htmlFor="password">Password</label>
        <input
          id="password" className="search" type="password" required minLength={setup ? 8 : 1} value={password}
          autoComplete={setup ? "new-password" : "current-password"} onChange={(e) => setPassword(e.target.value)}
        />
        {setup && <p className="quiet">At least 8 characters.</p>}
        {error && <p className="bad" role="alert">{error}</p>}
        <button className="btn btn-main" disabled={waiting}>{waiting ? "One moment" : setup ? "Save password" : "Sign in"}</button>
      </form>
    </main>
  );
}
