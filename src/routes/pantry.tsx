import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { ChefHat, Plus, Sparkles, Trash2, Search, ShoppingCart, AlertTriangle, CalendarPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AISLES, DAYS, STORAGE, daysUntil, useMember, weekStart } from "@/lib/family";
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

function guessStorage(name: string): string {
  const s = name.toLowerCase();
  if (/\b(frozen|ice cream|gelato|fries|waffle|nugget|popsicle|edamame)\b/.test(s)) return "Freezer";
  if (/\b(milk|cheese|yogurt|butter|cream|egg|chicken|beef|steak|pork|bacon|sausage|turkey|ham|salmon|fish|shrimp|lettuce|spinach|apple|berry|berries|grape|carrot|celery|pepper|cucumber|zucchini|hummus|salsa|deli)\b/.test(s)) {
    return "Fridge";
  }
  return STORAGE[0] ?? "Pantry";
}

function guessAisle(name: string, storage: string | null): string {
  if (storage === "Freezer") return "Frozen";
  const s = name.toLowerCase();
  if (/\b(milk|cheese|yogurt|butter|cream|egg)\b/.test(s)) return "Dairy";
  if (/\b(chicken|beef|steak|pork|bacon|sausage|turkey|ham|salmon|fish|shrimp)\b/.test(s)) return "Meats";
  if (/\b(hummus|salsa|guacamole|deli)\b/.test(s)) return "Deli";
  if (/\b(apple|banana|berry|berries|grape|lemon|lime|avocado|tomato|potato|onion|garlic|lettuce|spinach|kale|broccoli|carrot|celery|pepper|cucumber|zucchini|mushroom|cilantro|basil)\b/.test(s)) return "Produce";
  if (/\b(bread|bagel|bun|roll|tortilla|pita|naan)\b/.test(s)) return "Bakery";
  if (/\b(paper towel|toilet paper|trash bag|foil|ziploc|detergent|dish soap|sponge|cleaner)\b/.test(s)) return "Household";
  return AISLES[3] ?? "Pantry";
}

function ExpiryBadge({ date }: { date: string }) {
  const d = daysUntil(date);
  const soon = d <= 4;
  const label = d < 0 ? `Expired ${-d}d ago` : d === 0 ? "Expires today" : `${d}d left`;
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold",
        d < 0 ? "bg-destructive text-destructive-foreground" : soon ? "bg-warning text-warning-foreground" : "bg-muted text-muted-foreground",
      )}
    >
      {label}
    </span>
  );
}

function Pantry() {
  const { member } = useMember();
  const { data = [], isLoading } = useLiveTable("pantry", "item_name");
  const { data: plan = [] } = useLiveTable("meal_plan");
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [cat, setCat] = useState<string>("Pantry");
  const [manualCat, setManualCat] = useState(false);
  const [exp, setExp] = useState("");
  const [search, setSearch] = useState("");
  const [expiringOnly, setExpiringOnly] = useState(false);

  const chef = useMutation({ mutationFn: useServerFn(aiChef), onError: (e) => toast.error(e.message) });

  const expiringCount = useMemo(
    () => data.filter((p) => p.expiration_date && daysUntil(p.expiration_date) <= 4).length,
    [data],
  );

  const handleNameChange = (val: string) => {
    setName(val);
    if (!manualCat && val.trim()) {
      setCat(guessStorage(val));
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase.from("pantry").insert({
      item_name: name.trim(),
      quantity: qty || null,
      category: cat,
      expiration_date: exp || null,
    });
    if (error) {
      toast.error("Couldn't add that item");
      return;
    }
    setName("");
    setQty("");
    setExp("");
    setManualCat(false);
  };

  const restockAndRemove = async (id: string, itemName: string, quantity: string | null, category: string | null) => {
    const aisle = guessAisle(itemName, category);
    const { error } = await supabase.from("groceries").insert({
      item_name: itemName,
      quantity: quantity || "1",
      aisle_category: aisle,
      notes: "Restock from pantry",
      requested_by: member,
    });
    if (error) {
      toast.error("Couldn't add to grocery list");
      return;
    }
    await supabase.from("pantry").delete().eq("id", id);
    toast.success(`Moved ${itemName} to Groceries (${aisle})`);
  };

  const addMissingToGroceries = async (items: string[], mealTitle: string) => {
    if (!items.length) return;
    const payload = items.map((item) => ({
      item_name: item.trim(),
      quantity: "1",
      aisle_category: guessAisle(item, null),
      notes: `For ${mealTitle}`,
      requested_by: member,
    }));
    const { error } = await supabase.from("groceries").insert(payload);
    if (error) toast.error("Couldn't add missing items");
    else toast.success(`Added ${payload.length} missing item${payload.length === 1 ? "" : "s"} to Groceries`);
  };

  const requestDinnerThisWeek = async (title: string, recipeId?: string) => {
    const week = weekStart();
    const takenDays = new Set(plan.filter((m) => m.week_start_date === week).map((m) => m.day_of_week));
    const todayIdx = new Date().getDay();
    const orderedDays = [...DAYS.slice(todayIdx), ...DAYS.slice(0, todayIdx)];
    const targetDay = orderedDays.find((d) => !takenDays.has(d)) ?? DAYS[todayIdx] ?? "Sunday";

    const { error } = await supabase.from("meal_plan").insert({
      week_start_date: week,
      day_of_week: targetDay,
      meal_title: title,
      recipe_id: recipeId ?? null,
      requested_by: member,
      votes: [member],
      status: "Requested",
    });
    if (error) toast.error("Couldn't add to Dinner Plan");
    else toast.success(`Requested "${title}" for ${targetDay}`);
  };

  const needle = search.trim().toLowerCase();
  const filteredData = data.filter((p) => {
    if (expiringOnly && (!p.expiration_date || daysUntil(p.expiration_date) > 4)) return false;
    if (needle && !p.item_name.toLowerCase().includes(needle)) return false;
    return true;
  });

  return (
    <>
      <PageTitle title="Pantry & Fridge" sub={`${data.length} items at home`} />
      <Btn className="w-full" onClick={() => chef.mutate(undefined)} disabled={chef.isPending}>
        <Sparkles className="size-5" />{chef.isPending ? "Thinking about dinner…" : "What Can We Make?"}
      </Btn>

      {chef.data && (
        <Card className="mt-4 space-y-3 bg-accent/40">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><ChefHat className="size-5 text-primary" />From our recipes</h2>
          {chef.data.from_library.length === 0 && <p className="text-sm text-muted-foreground">No library matches yet. Sync your recipes first.</p>}
          {chef.data.from_library.map((r) => (
            <div key={r.recipe_id + r.title} className="space-y-1.5 rounded-xl bg-card p-3">
              <Link to="/recipes" search={{ q: r.title }} className="font-semibold text-primary underline">{r.title}</Link>
              <p className="text-sm">{r.why}</p>
              {r.missing.length > 0 && <p className="text-xs text-muted-foreground">Missing: {r.missing.join(", ")}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => requestDinnerThisWeek(r.title, r.recipe_id)}
                  className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground"
                >
                  <CalendarPlus className="size-3.5" />Add to Dinner Plan
                </button>
                {r.missing.length > 0 && (
                  <button
                    type="button"
                    onClick={() => addMissingToGroceries(r.missing, r.title)}
                    className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold"
                  >
                    <ShoppingCart className="size-3.5" />+ Missing to Groceries
                  </button>
                )}
              </div>
            </div>
          ))}
          <h2 className="flex items-center gap-2 pt-2 text-lg font-semibold"><Sparkles className="size-5 text-primary" />New ideas</h2>
          {chef.data.new_ideas.map((r) => (
            <div key={r.title} className="space-y-1.5 rounded-xl bg-card p-3">
              <p className="font-semibold">{r.title}</p>
              <p className="text-sm">{r.description}</p>
              <p className="text-xs text-muted-foreground">{r.ingredients.join(", ")}</p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => requestDinnerThisWeek(r.title)}
                  className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground"
                >
                  <CalendarPlus className="size-3.5" />Add to Dinner Plan
                </button>
              </div>
            </div>
          ))}
        </Card>
      )}

      <Card className="mt-4">
        <form onSubmit={add} className="grid gap-2">
          <Field placeholder="Add to inventory…" value={name} onChange={(e) => handleNameChange(e.target.value)} aria-label="Item name" />
          <div className="grid grid-cols-3 gap-2">
            <Field placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Quantity" />
            <Pick
              value={cat}
              onChange={(e) => {
                setCat(e.target.value);
                setManualCat(true);
              }}
              aria-label="Where it's stored"
            >
              {STORAGE.map((s) => <option key={s}>{s}</option>)}
            </Pick>
            <Field type="date" value={exp} onChange={(e) => setExp(e.target.value)} aria-label="Expiration date" className="px-2 text-sm" />
          </div>
          <Btn type="submit" variant="soft"><Plus className="size-5" />Add item</Btn>
        </form>
      </Card>

      {data.length > 0 && (
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <Field
              className="pl-10"
              placeholder="Check if we have…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search pantry"
            />
          </div>
          <Btn
            variant={expiringOnly ? "primary" : "soft"}
            onClick={() => setExpiringOnly(!expiringOnly)}
            aria-pressed={expiringOnly}
            title="Show items expiring soon"
          >
            <AlertTriangle className="size-4" />
            {expiringCount > 0 ? expiringCount : "Soon"}
          </Btn>
        </div>
      )}

      {isLoading && <p className="mt-6 text-center text-muted-foreground">Loading…</p>}
      {STORAGE.map((s) => {
        const items = filteredData.filter((p) => (STORAGE.includes(p.category as never) ? p.category : "Pantry") === s);
        if ((needle || expiringOnly) && items.length === 0) return null;
        return (
          <section key={s}>
            <SectionHead count={items.length}>{s}</SectionHead>
            {items.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing here.</p>
            ) : (
              <ul className="overflow-hidden rounded-2xl border border-border bg-card">
                {items.map((p) => (
                  <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-1.5 border-b border-border px-3 py-2 last:border-0">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.item_name}</p>
                      {p.quantity && <p className="text-xs text-muted-foreground">{p.quantity}</p>}
                    </div>
                    {p.expiration_date ? <ExpiryBadge date={p.expiration_date} /> : <span />}
                    <button
                      onClick={() => restockAndRemove(p.id, p.item_name, p.quantity, p.category)}
                      aria-label={`Ran out of ${p.item_name}, add to groceries`}
                      title="Ran out → Add to Groceries"
                      className="grid size-10 place-items-center rounded-full text-primary hover:bg-muted"
                    >
                      <ShoppingCart className="size-4" />
                    </button>
                    <button
                      onClick={() => supabase.from("pantry").delete().eq("id", p.id).then()}
                      aria-label={`Remove ${p.item_name}`}
                      title="Remove item"
                      className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                    >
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
