import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { ChefHat, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { STORAGE, daysUntil } from "@/lib/family";
import { useLiveTable } from "@/lib/live";
import { aiChef } from "@/lib/ai.functions";
import { PageTitle } from "@/components/family/AppShell";
import { Btn, Card, Field, Pick, SectionHead } from "@/components/family/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/pantry")({
  head: () => ({
    meta: [
      { title: "Pantry & Fridge · Family Kitchen" },
      { name: "description", content: "What we have at home, with expiration reminders and meal ideas." },
      { property: "og:title", content: "Pantry & Fridge · Family Kitchen" },
      { property: "og:description", content: "What we have at home, with expiration reminders and meal ideas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pantry,
});

function ExpiryBadge({ date }: { date: string }) {
  const d = daysUntil(date);
  const soon = d <= 4;
  const label = d < 0 ? `Expired ${-d}d ago` : d === 0 ? "Expires today" : `${d}d left`;
  return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", d < 0 ? "bg-destructive text-destructive-foreground" : soon ? "bg-warning text-warning-foreground" : "bg-muted text-muted-foreground")}>{label}</span>;
}

function Pantry() {
  const { data = [], isLoading } = useLiveTable("pantry", "item_name");
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [cat, setCat] = useState<string>("Pantry");
  const [exp, setExp] = useState("");
  const chef = useMutation({ mutationFn: useServerFn(aiChef), onError: (e) => toast.error(e.message) });

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase.from("pantry").insert({ item_name: name.trim(), quantity: qty || null, category: cat, expiration_date: exp || null });
    if (error) { toast.error("Couldn't add that item"); return; }
    setName(""); setQty(""); setExp("");
  };

  return (
    <>
      <PageTitle title="Pantry & Fridge" sub={`${data.length} items at home`} />
      <Btn className="w-full" onClick={() => chef.mutate(undefined)} disabled={chef.isPending}>
        <Sparkles className="size-5" />{chef.isPending ? "Thinking about dinner…" : "What Can We Make?"}
      </Btn>

      {chef.data && (
        <Card className="mt-4 space-y-3 bg-accent/40">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><ChefHat className="size-5 text-primary" />From our recipes</h2>
          {chef.data.from_library.length === 0 && <p className="text-sm text-muted-foreground">No library matches yet. Add some recipes first.</p>}
          {chef.data.from_library.map((r) => (
            <div key={r.recipe_id + r.title} className="rounded-xl bg-card p-3">
              <Link to="/recipes" search={{ q: r.title }} className="font-semibold text-primary">{r.title}</Link>
              <p className="text-sm">{r.why}</p>
              {r.missing.length > 0 && <p className="text-xs text-muted-foreground">Missing: {r.missing.join(", ")}</p>}
            </div>
          ))}
          <h2 className="flex items-center gap-2 pt-2 text-lg font-semibold"><Sparkles className="size-5 text-primary" />New ideas</h2>
          {chef.data.new_ideas.map((r) => (
            <div key={r.title} className="rounded-xl bg-card p-3">
              <p className="font-semibold">{r.title}</p>
              <p className="text-sm">{r.description}</p>
              <p className="text-xs text-muted-foreground">{r.ingredients.join(", ")}</p>
            </div>
          ))}
        </Card>
      )}

      <Card className="mt-4">
        <form onSubmit={add} className="grid gap-2">
          <Field placeholder="Add to inventory…" value={name} onChange={(e) => setName(e.target.value)} aria-label="Item name" />
          <div className="grid grid-cols-3 gap-2">
            <Field placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Quantity" />
            <Pick value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Where it's stored">
              {STORAGE.map((s) => <option key={s}>{s}</option>)}
            </Pick>
            <Field type="date" value={exp} onChange={(e) => setExp(e.target.value)} aria-label="Expiration date" className="px-2 text-sm" />
          </div>
          <Btn type="submit" variant="soft"><Plus className="size-5" />Add item</Btn>
        </form>
      </Card>

      {isLoading && <p className="mt-6 text-center text-muted-foreground">Loading…</p>}
      {STORAGE.map((s) => {
        const items = data.filter((p) => (STORAGE.includes(p.category as never) ? p.category : "Pantry") === s);
        return (
          <section key={s}>
            <SectionHead count={items.length}>{s}</SectionHead>
            {items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing here.</p> : (
              <ul className="overflow-hidden rounded-2xl border border-border bg-card">
                {items.map((p) => (
                  <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 border-b border-border px-3 py-2 last:border-0">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.item_name}</p>
                      {p.quantity && <p className="text-xs text-muted-foreground">{p.quantity}</p>}
                    </div>
                    {p.expiration_date ? <ExpiryBadge date={p.expiration_date} /> : <span />}
                    <button onClick={() => supabase.from("pantry").delete().eq("id", p.id).then()} aria-label={`Remove ${p.item_name}`} className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted">
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
