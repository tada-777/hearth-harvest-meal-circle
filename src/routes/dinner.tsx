import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { planWeek } from "@/lib/ai.functions";
import { ChevronLeft, ChevronRight, ThumbsUp, Plus, Save, FolderOpen, Trash2, X, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DAYS, toISODate, useMember, weekStart } from "@/lib/family";
import { useLiveTable } from "@/lib/live";
import { PageTitle } from "@/components/family/AppShell";
import { Btn, Card, Field, Pick } from "@/components/family/ui";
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

function Dinner() {
  const { member } = useMember();
  const [week, setWeek] = useState(weekStart());
  const { data: plan = [] } = useLiveTable("meal_plan");
  const { data: recipes = [] } = useLiveTable("recipes", "title");
  const { data: templates = [] } = useLiveTable("meal_templates", "template_name");
  const [adding, setAdding] = useState<string | null>(null);
  const [recipeId, setRecipeId] = useState("");
  const [custom, setCustom] = useState("");
  const [showTemplates, setShowTemplates] = useState(false);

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
  const todayName = week === weekStart(today) ? DAYS[today.getDay()] : null;

  const request = async (day: string) => {
    const recipe = recipes.find((r) => r.id === recipeId);
    const title = recipe?.title ?? custom.trim();
    if (!title) return;
    const { error } = await supabase.from("meal_plan").insert({
      week_start_date: week, day_of_week: day, meal_title: title, recipe_id: recipe?.id ?? null, requested_by: member, votes: [member], status: "Requested",
    });
    if (error) { toast.error("Couldn't add that meal"); return; }
    setAdding(null); setRecipeId(""); setCustom("");
  };
  const vote = (id: string, votes: string[]) => {
    const next = votes.includes(member) ? votes.filter((v) => v !== member) : [...votes, member];
    supabase.from("meal_plan").update({ votes: next }).eq("id", id).then();
  };
  const cycle = (id: string, status: string | null) => {
    const i = STATUSES.indexOf((status ?? "Requested") as never);
    supabase.from("meal_plan").update({ status: STATUSES[(i + 1) % STATUSES.length] ?? "Requested" }).eq("id", id).then();
  };

  const saveTemplate = async () => {
    if (!meals.length) { toast.error("Add some meals to this week first"); return; }
    const name = window.prompt("Name this template", `Week of ${pretty(week)}`);
    if (!name) return;
    const payload: TemplateMeal[] = meals.map((m) => ({ day_of_week: m.day_of_week, meal_title: m.meal_title, recipe_id: m.recipe_id }));
    const { error } = await supabase.from("meal_templates").insert({ template_name: name, meals: payload });
    if (error) toast.error("Couldn't save template"); else toast.success("Template saved");
  };
  const loadTemplate = async (meals: TemplateMeal[]) => {
    const { error } = await supabase.from("meal_plan").insert(
      meals.map((m) => ({ ...m, week_start_date: week, requested_by: member, votes: [], status: "Requested" })),
    );
    setShowTemplates(false);
    if (error) toast.error("Couldn't load template"); else toast.success(`Added ${meals.length} meals to this week`);
  };

  return (
    <>
      <PageTitle title="Dinner Plan" sub="Request, vote, cook" />
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <Btn variant="ghost" onClick={() => setWeek(shift(week, -7))} aria-label="Previous week"><ChevronLeft className="size-5" /></Btn>
        <p className="text-center font-semibold">{pretty(week)} – {pretty(shift(week, 6))}</p>
        <Btn variant="ghost" onClick={() => setWeek(shift(week, 7))} aria-label="Next week"><ChevronRight className="size-5" /></Btn>
      </div>
      <Btn className="mt-2 w-full" onClick={() => planner.mutate({ data: { week, member } })} disabled={planner.isPending}>
        <Sparkles className="size-5" />{planner.isPending ? "Planning the week…" : "Plan This Week"}
      </Btn>
      <p className="mt-1 text-center text-xs text-muted-foreground">Fills open days and adds missing ingredients to Groceries</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Btn variant="soft" onClick={saveTemplate}><Save className="size-4" />Save Week as Template</Btn>
        <Btn variant="soft" onClick={() => setShowTemplates(!showTemplates)}><FolderOpen className="size-4" />Load Template</Btn>
      </div>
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
                <h2 className="text-lg font-semibold">{day} <span className="font-sans text-sm font-normal text-muted-foreground">{pretty(shift(week, i))}</span></h2>
                <button onClick={() => setAdding(adding === day ? null : day)} aria-label={`Request dinner for ${day}`} className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground">
                  {adding === day ? <X className="size-5" /> : <Plus className="size-5" />}
                </button>
              </div>
              {adding === day && (
                <form className="mb-2 grid gap-2" onSubmit={(e) => { e.preventDefault(); request(day); }}>
                  <Pick value={recipeId} onChange={(e) => { setRecipeId(e.target.value); setCustom(""); }} aria-label="Pick from recipes">
                    <option value="">Pick from Recipe Library…</option>
                    {recipes.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
                  </Pick>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <Field placeholder="…or type a custom meal" value={custom} onChange={(e) => { setCustom(e.target.value); setRecipeId(""); }} aria-label="Custom meal" />
                    <Btn type="submit">Request</Btn>
                  </div>
                </form>
              )}
              {dayMeals.length === 0 && adding !== day && <p className="text-sm text-muted-foreground">No requests yet.</p>}
              <ul className="space-y-2">
                {dayMeals.map((m) => {
                  const votes = m.votes ?? [];
                  const mine = votes.includes(member);
                  return (
                    <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-muted/60 p-2 pl-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{m.meal_title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          <button onClick={() => cycle(m.id, m.status)} className={cn("rounded-full px-2 py-0.5 font-semibold", statusStyle[m.status ?? "Requested"])} aria-label={`Status ${m.status}, tap to change`}>{m.status ?? "Requested"}</button>
                          <span className="text-muted-foreground">by {m.requested_by ?? "someone"}</span>
                          <button onClick={() => supabase.from("meal_plan").delete().eq("id", m.id).then()} className="text-muted-foreground underline" aria-label={`Remove ${m.meal_title}`}>remove</button>
                        </div>
                        {votes.length > 0 && <p className="mt-1 truncate text-xs text-muted-foreground">👍 {votes.join(", ")}</p>}
                      </div>
                      <button onClick={() => vote(m.id, votes)} aria-pressed={mine} aria-label={`Upvote ${m.meal_title}`}
                        className={cn("flex h-12 min-w-14 items-center justify-center gap-1 rounded-xl px-2 font-semibold", mine ? "bg-primary text-primary-foreground" : "bg-card text-foreground")}>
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
    </>
  );
}
