import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check, Plus, Trash2, PackageCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AISLES, useMember } from "@/lib/family";
import { useLiveTable } from "@/lib/live";
import { PageTitle } from "@/components/family/AppShell";
import { Btn, Card, Field, Pick, SectionHead } from "@/components/family/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Groceries · Family Kitchen" },
      { name: "description", content: "Our shared Hy-Vee grocery list in store route order." },
      { property: "og:title", content: "Groceries · Family Kitchen" },
      { property: "og:description", content: "Our shared Hy-Vee grocery list in store route order." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Groceries,
});

function Groceries() {
  const { member } = useMember();
  const { data = [], isLoading } = useLiveTable("groceries");
  const [name, setName] = useState("");
  const [qty, setQty] = useState("1");
  const [aisle, setAisle] = useState<string>("Produce");
  const [notes, setNotes] = useState("");
  const [moving, setMoving] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase.from("groceries").insert({
      item_name: name.trim(), quantity: qty || "1", aisle_category: aisle, notes: notes || null, requested_by: member,
    });
    if (error) { toast.error("Couldn't add that item"); return; }
    setName(""); setQty("1"); setNotes("");
  };
  const toggle = (id: string, v: boolean) => supabase.from("groceries").update({ is_purchased: v }).eq("id", id).then();
  const remove = (id: string) => supabase.from("groceries").delete().eq("id", id).then();

  const purchased = data.filter((g) => g.is_purchased);
  const moveToPantry = async () => {
    setMoving(true);
    const storage = (a: string | null) => (a === "Frozen" ? "Freezer" : a === "Dairy" || a === "Meats" || a === "Deli" || a === "Produce" ? "Fridge" : "Pantry");
    const { error } = await supabase.from("pantry").insert(purchased.map((g) => ({ item_name: g.item_name, quantity: g.quantity, category: storage(g.aisle_category) })));
    if (!error) await supabase.from("groceries").delete().in("id", purchased.map((g) => g.id));
    setMoving(false);
    if (error) toast.error("Couldn't move items"); else toast.success(`Moved ${purchased.length} items to the pantry`);
  };

  return (
    <>
      <PageTitle title="Groceries" sub="Hy-Vee Windsor Heights, in walking order" />
      <Card>
        <form onSubmit={add} className="grid gap-2">
          <Field placeholder="Add an item…" value={name} onChange={(e) => setName(e.target.value)} aria-label="Item name" />
          <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
            <Field placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Quantity" />
            <Pick value={aisle} onChange={(e) => setAisle(e.target.value)} aria-label="Aisle">
              {AISLES.map((a) => <option key={a}>{a}</option>)}
            </Pick>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Field placeholder="Notes (brand, size…)" value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Notes" />
            <Btn type="submit"><Plus className="size-5" />Add</Btn>
          </div>
        </form>
      </Card>

      {purchased.length > 0 && (
        <Btn variant="soft" className="mt-4 w-full" onClick={moveToPantry} disabled={moving}>
          <PackageCheck className="size-5" />Move Purchased to Pantry ({purchased.length})
        </Btn>
      )}

      {isLoading && <p className="mt-6 text-center text-muted-foreground">Loading list…</p>}
      {!isLoading && data.length === 0 && <p className="mt-8 text-center text-muted-foreground">The list is empty. Add the first item above.</p>}

      {AISLES.map((a, i) => {
        const items = data.filter((g) => (AISLES.includes(g.aisle_category as never) ? g.aisle_category : "Pantry") === a);
        if (!items.length) return null;
        return (
          <section key={a}>
            <SectionHead count={items.length}><span className="text-primary">{i + 1}.</span> {a}</SectionHead>
            <ul className="overflow-hidden rounded-2xl border border-border bg-card">
              {items.map((g) => (
                <li key={g.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-3 py-2 last:border-0">
                  <button
                    onClick={() => toggle(g.id, !g.is_purchased)}
                    aria-label={g.is_purchased ? `Uncheck ${g.item_name}` : `Check off ${g.item_name}`}
                    className={cn("grid size-9 place-items-center rounded-full border-2", g.is_purchased ? "border-success bg-success text-success-foreground" : "border-border")}
                  >
                    {g.is_purchased && <Check className="size-5" />}
                  </button>
                  <button onClick={() => toggle(g.id, !g.is_purchased)} className="min-w-0 py-1 text-left">
                    <p className={cn("truncate font-medium", g.is_purchased && "text-muted-foreground line-through")}>
                      {g.item_name} {g.quantity && g.quantity !== "1" && <span className="text-muted-foreground">× {g.quantity}</span>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{g.requested_by}{g.notes ? ` · ${g.notes}` : ""}</p>
                  </button>
                  <button onClick={() => remove(g.id)} aria-label={`Delete ${g.item_name}`} className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted">
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}
