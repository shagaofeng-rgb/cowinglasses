"use client";

import { useActionState } from "react";

export function SyncTaskForm({ action, label }: { action: () => Promise<string>; label: string }) {
  const [message, submit, pending] = useActionState(action, "");
  return <form action={submit} className="mt-4 flex flex-wrap items-center gap-3">
    <button type="submit" disabled={pending} className="rounded-xl border border-black/20 px-3 py-2 text-sm font-bold disabled:opacity-50">
      {pending ? "执行中…" : label}
    </button>
    {message && <p role="status" className="text-sm text-black/65">{message}</p>}
  </form>;
}
