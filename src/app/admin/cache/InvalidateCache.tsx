"use client";

import { useState } from "react";

export default function InvalidateCache() {
  const [message, setMessage] = useState("");
  const [running, setRunning] = useState(false);
  return <form className="flex flex-wrap items-end gap-3" onSubmit={async event => {
    event.preventDefault();
    const destination = new FormData(event.currentTarget).get("destination");
    setRunning(true);
    try {
      const response = await fetch("/api/admin/cache", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destination }) });
      setMessage(response.ok ? "Attractions cache invalidated." : (await response.json()).error ?? "Invalidation failed.");
    } catch { setMessage("Invalidation failed."); }
    finally { setRunning(false); }
  }}>
    <label className="grid gap-1 text-sm">Attractions destination<input name="destination" required maxLength={100} className="rounded border border-violet-200 p-2" /></label>
    <button disabled={running} className="rounded bg-violet-700 px-4 py-2 text-sm text-white disabled:opacity-50">Invalidate</button>
    <p role="status" className="text-sm">{message}</p>
  </form>;
}
