"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { planLabel, type UserPlan } from "@/lib/userPlans";

export function PlanAction({ id, name, plan, revision }: { id: string; name: string; plan: UserPlan; revision: number }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();
  const next = plan === "free" ? "premium" : "free";
  const label = next === "premium" ? "Upgrade to Premium" : "Downgrade to Free";
  async function confirm() {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: next, revision }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setMessage(result?.error || "The plan change could not be saved.");
        if (response.status === 409) {
          setOpen(false);
          router.refresh();
        }
        return;
      }
      setOpen(false);
      setMessage(`Plan set to ${planLabel[next]}.`);
      router.refresh();
    } catch {
      setMessage("The plan change could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return <div>
    <AlertDialog open={open} onOpenChange={value => {
      if (saving) return;
      if (value) setMessage("");
      setOpen(value);
    }}>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="outline" className="border-violet-200 text-violet-900">{label}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Change {name}&apos;s plan?</AlertDialogTitle>
          <AlertDialogDescription>Change this account from {planLabel[plan]} to {planLabel[next]}.</AlertDialogDescription>
        </AlertDialogHeader>
        {message && <p role="alert" className="text-sm text-rose-700">{message}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
          <AlertDialogAction disabled={saving} onClick={event => {
            event.preventDefault();
            void confirm();
          }}>{saving ? "Saving…" : label}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    {!open && message && <p role="status" className="mt-1 text-xs text-slate-600">{message}</p>}
  </div>;
}
