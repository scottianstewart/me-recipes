"use client";

import { useState } from "react";
import { comeBack, signOut, useSync } from "@/lib/sync";

export default function Account() {
  const status = useSync();
  const [error, setError] = useState<string | null>(null);
  if (status === "alone")
    return (
      <section className="account">
        <p className="quiet">This device isn&apos;t sharing with your others.</p>
        <button className="link" onClick={comeBack}>Sign in and share</button>
      </section>
    );
  return (
    <section className="account">
      <p className="quiet">{status === "ready" ? "Saved, and shared with your other devices." : "Not connected right now. Changes will be shared later."}</p>
      <button className="link" onClick={async () => setError(await signOut())}>Sign out on this device</button>
      {error && <p className="quiet" role="alert">{error}</p>}
    </section>
  );
}
