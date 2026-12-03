import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { planWeek } from "@/lib/ai.functions";
import { ChevronLeft, ChevronRight, ThumbsUp, Plus, Save, FolderOpen, Trash2, X, Sparkles, BookOpen, ShoppingCart, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AISLES, DAYS, toISODate, useMember, weekStart } from "@/lib/family";
import { useLiveTable } from "@/lib/live";
import { PageTitle } from "@/components/family/AppShell";
import { Btn, Card, Field } from "@/components/family/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dinner")({
  head: () => ({
    meta: [
      { title: "Dinner Plan · Family Kitchen" },
      { name: "description", content: "Request and vote on this week's family dinners." },
      { property: "og:title", content: "Dinner Plan · Family Kitchen" },
      { property: "og:description", content: "Request and vote on this week's family dinners." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dinner,
});

const STATUSES = ["Requested", "Approved", "Cooked"] as const;
const statusStyle: Record<string, string> = {
  Requested: "bg-muted text-muted-foreground",
  Approved: "bg-secondary text-secondary-foreground",
  Cooked: "bg-success text-success-foreground",
};
type TemplateMeal = { day_of_week: string; meal_title: string; recipe_id: string | null };

function shift(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  return toISODate(new Date(y ?? 0, (m ?? 1) - 1, (d ?? 1) + days));
}
function pretty(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 0, (m ?? 1) - 1, d ?? 1).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function guessAisleForIngredient(raw: string): string {
  const s = raw.toLowerCase();
  if (/\b(milk|cheese|yogurt|butter|cream|egg|sour cream)\b/.test(s)) return "Dairy";
  if (/\b(chicken|beef|steak|pork|bacon|sausage|turkey|ham|salmon|fish|shrimp)\b/.test(s)) return "Meats";
  if (/\b(frozen|peas|corn|edamame|ice cream)\b/.test(s)) return "Frozen";
  if (/\b(bread|bagel|bun|roll|tortilla|pita|naan)\b/.test(s)) return "Bakery";
  if (/\b(hummus|salsa|guacamole|deli)\b/.test(s)) return "Deli";
  if (/\b(apple|banana|berry|berries|lemon|lime|avocado|tomato|potato|onion|garlic|lettuce|spinach|kale|broccoli|carrot|celery|pepper|cucumber|zucchini|mushroom|cilantro|basil|parsley|ginger)\b/.test(s)) return "Produce";
  return AISLES[3] ?? "Pantry";
}

function Dinner() {
  const { member } = useMember();
  const currentWeek = weekStart();
  const [week, setWeek] = useState(currentWeek);
  const { data: plan = [] } = useLiveTable("meal_plan");
  const { data: recipes = [] } = useLiveTable("recipes", "title");
  const { data: templates = [] } = useLiveTable("meal_templates", "template_name");
  const { data: pantry = [] } = useLiveTable("pantry");
  const { data: groceries = [] } = useLiveTable("groceries");

  const [adding, setAdding] = useState<string | null>(null);
  const [recipeSearch, setRecipeSearch] = useState("");
  const [selectedRecipeId, setSelectedRecipeId] = useState("");
  const [custom, setCustom] = useState("");
  const [showTemplates, setShowTemplates] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [wishes, setWishes] = useState("");

  const planner = useMutation({
    mutationFn: useServerFn(planWeek),
    onSuccess: (res) => {
      const r = res as { meals: number; groceries: number };
      if (!r.meals) toast("Every day this week already has a dinner");
      else toast.success(`Planned ${r.meals} dinners and added ${r.groceries} items to the grocery list`);
    },
    onError: (e) => toast.error(e.message),
  });

  const meals = plan.filter((p) => p.week_start_date === week);
  const today = new Date();
  const todayName = week === currentWeek ? DAYS[today.getDay()] : null;

  const recipeMap = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);

  const matchingRecipes = useMemo(() => {
    const needle = recipeSearch.trim().toLowerCase();
    const filtered = needle
      ? recipes.filter((r) => r.title.toLowerCase().includes(needle))
      : [...recipes].sort((a, b) => Number(b.is_favorite) - Number(a.is_favorite));
    return filtered.slice(0, 8);
  }, [recipes, recipeSearch]);

  const openAdd = (day: string) => {
    if (adding === day) {
      setAdding(null);
      return;
    }
    setAdding(day);
    setRecipeSearch("");
    setSelectedRecipeId("");
    setCustom("");
  };

  const request = async (day: string, overrideRecipeId?: string) => {
    const idToUse = overrideRecipeId ?? selectedRecipeId;
    const recipe = recipeMap.get(idToUse);
    const title = recipe?.title ?? custom.trim();
    if (!title) return;
    const { error } = await supabase.from("meal_plan").insert({
      week_start_date: week,
      day_of_week: day,
      meal_title: title,
      recipe_id: recipe?.id ?? null,
      requested_by: member,
      votes: [member],
      status: "Requested",
    });
    if (error) {
      toast.error("Couldn't add that meal");
      return;
    }
    setAdding(null);
    setRecipeSearch("");
    setSelectedRecipeId("");
    setCustom("");
  };

  const pushRecipeToGroceries = async (recipeId: string, mealTitle: string) => {
    const recipe = recipeMap.get(recipeId);
    const rawIngredients = Array.isArray(recipe?.ingredients) ? (recipe.ingredients as unknown[]).map(String) : [];
    if (!rawIngredients.length) {
      toast.info("This recipe doesn't have an ingredient list yet");
      return;
    }
    const haveInPantry = pantry.map((p) => p.item_name.toLowerCase().trim());
    const alreadyOnList = groceries.filter((g) => !g.is_purchased).map((g) => g.item_name.toLowerCase().trim());

    const toInsert = rawIngredients
      .map((line) => line.trim())
      .filter((line) => {
        if (!line) return false;
        const lower = line.toLowerCase();
        if (/\b(salt|black pepper|water)\b/.test(lower) && lower.length < 25) return false;
        const inPantry = haveInPantry.some((p) => p && lower.includes(p));
        const onList = alreadyOnList.some((g) => g && (lower.includes(g) || g.includes(lower)));
        return !inPantry && !onList;
      })
      .map((line) => ({
        item_name: line,
        quantity: "1",
        aisle_category: guessAisleForIngredient(line),
        notes: `For ${mealTitle}`,
        requested_by: member,
      }));

    if (!toInsert.length) {
      toast.success("You already have all ingredients in your pantry or grocery list!");
      return;
    }
    const { error } = await supabase.from("groceries").insert(toInsert);
    if (error) toast.error("Couldn't add ingredients");
    else toast.success(`Added ${toInsert.length} ingredient${toInsert.length === 1 ? "" : "s"} to Groceries`);
  };

  const vote = (id: string, votes: string[]) => {
    const next = votes.includes(member) ? votes.filter((v) => v !== member) : [...votes, member];
    supabase.from("meal_plan").update({ votes: next }).eq("id", id).then();
  };

  const cycle = (id: string, status: string | null) => {
    const i = STATUSES.indexOf((status ?? "Requested") as never);
    supabase.from("meal_plan").update({ status: STATUSES[(i + 1) % STATUSES.length] ?? "Requested" }).eq("id", id).then();
  };

  const saveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!meals.length) {
      toast.error("Add some meals to this week first");
      return;
    }
    const name = templateName.trim() || `Week of ${pretty(week)}`;
    const payload: TemplateMeal[] = meals.map((m) => ({ day_of_week: m.day_of_week, meal_title: m.meal_title, recipe_id: m.recipe_id }));
    const { error } = await supabase.from("meal_templates").insert({ template_name: name, meals: payload });
    if (error) toast.error("Couldn't save template");
    else {
      toast.success(`Saved "${name}"`);
      setSavingTemplate(false);
      setTemplateName("");
    }
  };

  const loadTemplate = async (tMeals: TemplateMeal[]) => {
    const { error } = await supabase.from("meal_plan").insert(
      tMeals.map((m) => ({ ...m, week_start_date: week, requested_by: member, votes: [], status: "Requested" })),
    );
    setShowTemplates(false);
    if (error) toast.error("Couldn't load template");
    else toast.success(`Added ${tMeals.length} meals to this week`);
  };

  const clearWeek = async () => {
    if (!meals.length) return;
    if (!window.confirm(`Remove all ${meals.length} planned meals for ${pretty(week)}?`)) return;
    const { error } = await supabase.from("meal_plan").delete().in("id", meals.map((m) => m.id));
    if (error) toast.error("Couldn't clear week");
    else toast.success("Cleared this week's meals");
  };

  return (
    <>
      <PageTitle title="Dinner Plan" sub="Request, vote, cook" />
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <Btn variant="ghost" onClick={() => setWeek(shift(week, -7))} aria-label="Previous week"><ChevronLeft className="size-5" /></Btn>
        <div className="text-center">
          <p className="font-semibold">{pretty(week)} – {pretty(shift(week, 6))}</p>
          {week !== currentWeek && (
            <button type="button" onClick={() => setWeek(currentWeek)} className="text-xs font-semibold text-primary underline">
              Jump to this week
            </button>
          )}
        </div>
        <Btn variant="ghost" onClick={() => setWeek(shift(week, 7))} aria-label="Next week"><ChevronRight className="size-5" /></Btn>
      </div>

      <textarea
        value={wishes}
        onChange={(e) => setWishes(e.target.value)}
        maxLength={600}
        rows={2}
        aria-label="Wishes for this week"
        placeholder="Any wishes? e.g. cook on a budget, kid friendly, reuse ingredients"
        className="mt-2 w-full rounded-xl border border-border bg-card p-3 text-base"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        {["Cook on a budget", "Use what's on sale", "Kid friendly", "Reuse ingredients across meals", "Quick weeknights"].map((c) => (
          <button key={c} type="button" onClick={() => setWishes((w) => (w.includes(c) ? w : w ? `${w}, ${c}` : c))} className="min-h-11 rounded-full border border-border bg-secondary px-3 text-sm">
            + {c}
          </button>
        ))}
      </div>
      <Btn className="mt-2 w-full" onClick={() => planner.mutate({ data: { week, member, wishes } })} disabled={planner.isPending}>
        <Sparkles className="size-5" />{planner.isPending ? "Planning the week…" : "Plan This Week"}
      </Btn>
      <p className="mt-1 text-center text-xs text-muted-foreground">Fills open days from your library & pantry, and adds missing groceries</p>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <Btn variant="soft" onClick={() => { setSavingTemplate(!savingTemplate); setShowTemplates(false); setTemplateName(`Week of ${pretty(week)}`); }}>
          <Save className="size-4" />Save Template
        </Btn>
        <Btn variant="soft" onClick={() => { setShowTemplates(!showTemplates); setSavingTemplate(false); }}>
          <FolderOpen className="size-4" />Load Template
        </Btn>
      </div>

      {savingTemplate && (
        <Card className="mt-3">
          <form onSubmit={saveTemplate} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Field placeholder="Template name…" value={templateName} onChange={(e) => setTemplateName(e.target.value)} aria-label="Template name" />
            <Btn type="submit">Save</Btn>
          </form>
        </Card>
      )}

      {showTemplates && (
        <Card className="mt-3 space-y-2">
          {templates.length === 0 && <p className="text-sm text-muted-foreground">No templates saved yet.</p>}
          {templates.map((t) => {
            const ms = (Array.isArray(t.meals) ? t.meals : []) as unknown as TemplateMeal[];
            return (
              <div key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
                <button className="min-w-0 py-2 text-left" onClick={() => loadTemplate(ms)}>
                  <p className="truncate font-semibold">{t.template_name}</p>
                  <p className="text-xs text-muted-foreground">{ms.length} meals</p>
                </button>
                <Btn className="h-10" onClick={() => loadTemplate(ms)}>Load</Btn>
                <button aria-label={`Delete ${t.template_name}`} onClick={() => supabase.from("meal_templates").delete().eq("id", t.id).then()} className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted"><Trash2 className="size-4" /></button>
              </div>
            );
          })}
        </Card>
      )}

      <div className="mt-4 space-y-3">
        {DAYS.map((day, i) => {
          const dayMeals = meals.filter((m) => m.day_of_week === day).sort((a, b) => (b.votes?.length ?? 0) - (a.votes?.length ?? 0));
          return (
            <Card key={day} className={cn("p-3", todayName === day && "ring-2 ring-primary")}>
              <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-center">
                <h2 className="text-lg font-semibold">
                  {day} <span className="font-sans text-sm font-normal text-muted-foreground">{pretty(shift(week, i))}</span>
                  {todayName === day && <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">Today</span>}
                </h2>
                <button onClick={() => openAdd(day)} aria-label={`Request dinner for ${day}`} className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground">
                  {adding === day ? <X className="size-5" /> : <Plus className="size-5" />}
                </button>
              </div>

              {adding === day && (
                <div className="mb-3 space-y-2 rounded-xl border border-border bg-muted/40 p-2.5">
                  {recipes.length > 0 && (
                    <div>
                      <Field
                        placeholder={`Search ${recipes.length} library recipes…`}
                        value={recipeSearch}
                        onChange={(e) => {
                          setRecipeSearch(e.target.value);
                          setSelectedRecipeId("");
                        }}
                        aria-label="Search recipe library"
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {matchingRecipes.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => request(day, r.id)}
                            className="rounded-full border border-border bg-card px-2.5 py-1 text-left text-xs font-medium hover:bg-secondary"
                          >
                            {r.is_favorite ? "♥ " : "+ "}
                            {r.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={(e) => { e.preventDefault(); request(day); }}>
                    <Field
                      placeholder="Or type any dinner idea…"
                      value={custom}
                      onChange={(e) => {
                        setCustom(e.target.value);
                        setSelectedRecipeId("");
                      }}
                      aria-label="Custom meal"
                    />
                    <Btn type="submit">Add</Btn>
                  </form>
                </div>
              )}

              {dayMeals.length === 0 && adding !== day && <p className="text-sm text-muted-foreground">No requests yet.</p>}
              <ul className="space-y-2">
                {dayMeals.map((m) => {
                  const votes = m.votes ?? [];
                  const mine = votes.includes(member);
                  return (
                    <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-muted/60 p-2.5 pl-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{m.meal_title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          <button onClick={() => cycle(m.id, m.status)} className={cn("rounded-full px-2 py-0.5 font-semibold", statusStyle[m.status ?? "Requested"])} aria-label={`Status ${m.status}, tap to change`}>
                            {m.status ?? "Requested"}
                          </button>
                          <span className="text-muted-foreground">by {m.requested_by ?? "someone"}</span>
                          {m.recipe_id && (
                            <>
                              <Link to="/recipes" search={{ q: m.meal_title }} className="inline-flex items-center gap-1 font-medium text-primary underline">
                                <BookOpen className="size-3" />Recipe
                              </Link>
                              <button type="button" onClick={() => pushRecipeToGroceries(m.recipe_id!, m.meal_title)} className="inline-flex items-center gap-1 font-medium text-primary underline">
                                <ShoppingCart className="size-3" />+ Groceries
                              </button>
                            </>
                          )}
                          <button onClick={() => supabase.from("meal_plan").delete().eq("id", m.id).then()} className="text-muted-foreground underline" aria-label={`Remove ${m.meal_title}`}>
                            remove
                          </button>
                        </div>
                        {votes.length > 0 && <p className="mt-1 truncate text-xs text-muted-foreground">👍 {votes.join(", ")}</p>}
                      </div>
                      <button
                        onClick={() => vote(m.id, votes)}
                        aria-pressed={mine}
                        aria-label={`Upvote ${m.meal_title}`}
                        className={cn("flex h-12 min-w-14 items-center justify-center gap-1 rounded-xl px-2 font-semibold", mine ? "bg-primary text-primary-foreground" : "bg-card text-foreground")}
                      >
                        <ThumbsUp className="size-4" />{votes.length}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
          );
        })}
      </div>

      {meals.length > 0 && (
        <div className="mt-4 flex justify-center">
          <button type="button" onClick={clearWeek} className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-destructive">
            <RotateCcw className="size-3.5" />Clear all meals for this week
          </button>
        </div>
      )}
    </>
  );
}
