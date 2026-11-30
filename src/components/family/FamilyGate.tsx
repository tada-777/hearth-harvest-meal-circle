import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

// One shared Supabase account for the whole family; the password is the family password.
export const FAMILY_EMAIL = "family@familykitchen.app";

export function FamilyGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email: FAMILY_EMAIL, password });
    setBusy(false);
    if (error) setError("That password didn't work. Try again.");
  }

  if (session === undefined) return <div className="min-h-screen bg-background" />;
  if (session) return <>{children}</>;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-3xl bg-card p-6 shadow-soft">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Lock className="size-6" />
        </div>
        <div className="text-center">
          <h1 className="font-display text-2xl font-semibold">Family Kitchen</h1>
          <p className="mt-1 text-sm text-muted-foreground">Enter the family password. You'll only need it once on this phone.</p>
        </div>
        <label className="block">
          <span className="sr-only">Family password</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Family password"
            aria-label="Family password"
            className="h-12 w-full rounded-xl border border-input bg-background px-4 text-base"
          />
        </label>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <button
          type="submit"
          disabled={busy || !password}
          className="h-12 w-full rounded-full bg-primary font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Unlocking…" : "Unlock"}
        </button>
      </form>
    </div>
  );
}
