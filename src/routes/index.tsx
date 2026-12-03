import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Check, Plus, Trash2, PackageCheck, Sparkles, Eye, EyeOff } from "lucide-react";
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

const AISLE_KEYWORDS: [string, RegExp][] = [
  ["Produce", /\b(apple|banana|berry|berries|strawberry|blueberry|grape|orange|lemon|lime|avocado|tomato|potato|onion|garlic|lettuce|spinach|kale|broccoli|carrot|celery|pepper|cucumber|zucchini|mushroom|herb|cilantro|basil|salad|fruit|veggie|vegetable)\b/i],
  ["Dairy", /\b(milk|cheese|yogurt|butter|cream|half & half|half and half|egg|eggs|sour cream|cottage cheese|cream cheese|creamer)\b/i],
  ["Meats", /\b(chicken|beef|steak|pork|bacon|sausage|turkey|ham|salmon|fish|shrimp|ground|roast|ribs|brisket|hot dog)\b/i],
  ["Frozen", /\b(frozen|ice cream|gelato|pizza|fries|waffle|nugget|peas|corn|edamame|popsicle)\b/i],
  ["Bakery", /\b(bread|bagel|bun|roll|tortilla|croissant|muffin|pita|naan|cake|pie|donut|doughnut)\b/i],
  ["Deli", /\b(deli|hummus|rotisserie|salsa|guacamole|sliced turkey|sliced ham|salami|sub|sandwich)\b/i],
  ["Household", /\b(paper towel|toilet paper|tissue|trash bag|foil|plastic wrap|ziploc|detergent|dish soap|sponge|bleach|cleaner|shampoo|toothpaste|deodorant|napkin|diaper|wipe|dog food|treat)\b/i],
];

function guessAisle(itemName: string, historyMap: Map<string, string>): string {
  const clean = itemName.trim().toLowerCase();
  if (!clean) return "Produce";
  const fromHistory = historyMap.get(clean);
  if (fromHistory && AISLES.includes(fromHistory as never)) return fromHistory;
  for (const [aisle, pattern] of AISLE_KEYWORDS) {
    if (pattern.test(clean)) return aisle;
  }
  return "Pantry";
}

function Groceries() {
  const { member } = useMember();
  const { data = [], isLoading } = useLiveTable("groceries");
  const { data: history = [] } = useLiveTable("purchase_history");
  const [name, setName] = useState("");
  const [qty, setQty] = useState("1");
  const [aisle, setAisle] = useState<string>("Produce");
  const [manualAisle, setManualAisle] = useState(false);
  const [notes, setNotes] = useState("");
  const [moving, setMoving] = useState(false);
  const [hideChecked, setHideChecked] = useState(false);
  const [showStaples, setShowStaples] = useState(false);

  const { historyMap, topStaples } = useMemo(() => {
    const map = new Map<string, string>();
    const counts = new Map<string, { label: string; aisle: string; count: number }>();
    for (const h of history) {
      const key = h.item_name.trim().toLowerCase();
      if (!key) continue;
      const validAisle = AISLES.includes(h.aisle_category as never) ? (h.aisle_category as string) : "Pantry";
      if (!map.has(key)) map.set(key, validAisle);
      const prev = counts.get(key);
      if (prev) prev.count += 1;
      else counts.set(key, { label: h.item_name.trim(), aisle: validAisle, count: 1 });
    }
    const sorted = Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
    return { historyMap: map, topStaples: sorted };
  }, [history]);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!manualAisle && val.trim()) {
      setAisle(guessAisle(val, historyMap));
    }
  };

  const addItem = async (itemName: string, itemQty = "1", itemAisle?: string, itemNotes?: string) => {
    const clean = itemName.trim();
    if (!clean) return;
    const chosenAisle = itemAisle || guessAisle(clean, historyMap);
    const { error } = await supabase.from("groceries").insert({
      item_name: clean,
      quantity: itemQty || "1",
      aisle_category: chosenAisle,
      notes: itemNotes || null,
      requested_by: member,
    });
    if (error) {
      toast.error("Couldn't add that item");
      return false;
    }
    return true;
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await addItem(name, qty, aisle, notes);
    if (!ok) return;
    setName("");
    setQty("1");
    setNotes("");
    setManualAisle(false);
  };

  const quickAddStaple = async (label: string, stapleAisle: string) => {
    const alreadyOnList = data.some((g) => !g.is_purchased && g.item_name.trim().toLowerCase() === label.toLowerCase());
    if (alreadyOnList) {
      toast.info(`${label} is already on the list`);
      return;
    }
    const ok = await addItem(label, "1", stapleAisle);
    if (ok) toast.success(`Added ${label}`);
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
    if (error) toast.error("Couldn't move items");
    else toast.success(`Moved ${purchased.length} items to the pantry`);
  };

  const activeAisles = AISLES.map((a, idx) => {
    const allInAisle = data.filter((g) => (AISLES.includes(g.aisle_category as never) ? g.aisle_category : "Pantry") === a);
    const sorted = [...allInAisle].sort((x, y) => Number(x.is_purchased) - Number(y.is_purchased));
    const visible = hideChecked ? sorted.filter((g) => !g.is_purchased) : sorted;
    return { aisle: a, index: idx + 1, totalCount: allInAisle.length, items: visible };
  }).filter((group) => group.items.length > 0);

  return (
    <>
      <PageTitle
        title="Groceries"
        sub={data.length ? `${purchased.length} of ${data.length} in cart · Hy-Vee Windsor Heights` : "Hy-Vee Windsor Heights, in walking order"}
      />

      <Card>
        <form onSubmit={add} className="grid gap-2">
          <Field placeholder="Add an item…" value={name} onChange={(e) => handleNameChange(e.target.value)} aria-label="Item name" />
          <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
            <Field placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Quantity" />
            <Pick
              value={aisle}
              onChange={(e) => {
                setAisle(e.target.value);
                setManualAisle(true);
              }}
              aria-label="Aisle"
            >
              {AISLES.map((a) => <option key={a}>{a}</option>)}
            </Pick>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Field placeholder="Notes (brand, size…)" value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Notes" />
            <Btn type="submit"><Plus className="size-5" />Add</Btn>
          </div>
        </form>

        {topStaples.length > 0 && (
          <div className="mt-3 border-t border-border pt-2">
            <button
              type="button"
              onClick={() => setShowStaples(!showStaples)}
              className="flex items-center gap-1.5 text-xs font-semibold text-primary"
            >
              <Sparkles className="size-3.5" />
              {showStaples ? "Hide frequent staples" : "Quick re-add frequent staples"}
            </button>
            {showStaples && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {topStaples.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => quickAddStaple(s.label, s.aisle)}
                    className="rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-xs font-medium hover:bg-secondary"
                  >
                    + {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      {(purchased.length > 0 || activeAisles.length > 1) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {activeAisles.map((g) => (
              <a
                key={g.aisle}
                href={`#aisle-${g.aisle}`}
                className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                {g.index}. {g.aisle} ({g.items.length})
              </a>
            ))}
          </div>
          {purchased.length > 0 && (
            <button
              type="button"
              onClick={() => setHideChecked(!hideChecked)}
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              {hideChecked ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
              {hideChecked ? `Show checked (${purchased.length})` : "Hide checked"}
            </button>
          )}
        </div>
      )}

      {purchased.length > 0 && (
        <Btn variant="soft" className="mt-3 w-full" onClick={moveToPantry} disabled={moving}>
          <PackageCheck className="size-5" />Move Purchased to Pantry ({purchased.length})
        </Btn>
      )}

      {isLoading && <p className="mt-6 text-center text-muted-foreground">Loading list…</p>}
      {!isLoading && data.length === 0 && <p className="mt-8 text-center text-muted-foreground">The list is empty. Add the first item above.</p>}

      {activeAisles.map(({ aisle: a, index, items }) => (
        <section key={a} id={`aisle-${a}`} className="scroll-mt-16">
          <SectionHead count={items.length}><span className="text-primary">{index}.</span> {a}</SectionHead>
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
      ))}
    </>
  );
}
