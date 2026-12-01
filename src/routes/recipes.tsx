import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Clock, FileUp, Heart, Search, Star, ChevronDown, RefreshCw, Square, Plus, ShoppingCart, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AISLES, useMember } from "@/lib/family";
import { useLiveTable, type Row } from "@/lib/live";
import { parseRecipe } from "@/lib/ai.functions";
import { PageTitle } from "@/components/family/AppShell";
import { Btn, Card, Field, Pick } from "@/components/family/ui";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/recipes")({
  validateSearch: (s: Record<string, unknown>): { q?: string } => (typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {}),
  head: () => ({
    meta: [
      { title: "Recipes · Family Kitchen" },
      { name: "description", content: "Our family recipe library, including BODi recipes." },
      { property: "og:title", content: "Recipes · Family Kitchen" },
      { property: "og:description", content: "Our family recipe library, including BODi recipes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Recipes,
});

type Nutrition = { containers?: Record<string, number>; calories?: number | null; protein_g?: number | null; carbs_g?: number | null; fat_g?: number | null; tags?: string[] };

const CONTAINER_COLORS = ["green", "purple", "red", "yellow", "blue", "orange"] as const;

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

function Tags({ n }: { n: Nutrition }) {
  const chips: string[] = [];
  for (const [k, v] of Object.entries(n.containers ?? {})) if (v) chips.push(`${v} ${k}`);
  if (n.calories) chips.push(`${n.calories} cal`);
  if (n.protein_g) chips.push(`${n.protein_g}g protein`);
  for (const t of n.tags ?? []) chips.push(t);
  if (!chips.length) return null;
  return <div className="flex flex-wrap gap-1.5">{chips.map((c) => <span key={c} className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">{c}</span>)}</div>;
}

function RecipeCard({ r, onAddGroceries }: { r: Row<"recipes">; onAddGroceries: (r: Row<"recipes">) => void }) {
  const [open, setOpen] = useState(false);
  const ingredients = Array.isArray(r.ingredients) ? (r.ingredients as unknown[]).map(String) : [];
  const update = (patch: Partial<Row<"recipes">>) => supabase.from("recipes").update(patch).eq("id", r.id).then();
  return (
    <Card className="space-y-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight">{r.title}</h2>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            {r.source}{r.prep_time_mins ? <><Clock className="size-3" />{r.prep_time_mins} min</> : null}
          </p>
        </div>
        <button onClick={() => update({ is_favorite: !r.is_favorite })} aria-label={r.is_favorite ? "Remove favorite" : "Mark favorite"} className="grid size-11 place-items-center rounded-full hover:bg-muted">
          <Heart className={cn("size-6", r.is_favorite ? "fill-primary text-primary" : "text-muted-foreground")} />
        </button>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex" role="group" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} onClick={() => update({ rating: n })} aria-label={`Rate ${n} stars`} className="grid size-8 place-items-center">
              <Star className={cn("size-5", (r.rating ?? 0) >= n ? "fill-warning text-warning" : "text-border")} />
            </button>
          ))}
        </div>
        {ingredients.length > 0 && (
          <button
            type="button"
            onClick={() => onAddGroceries(r)}
            className="inline-flex items-center gap-1 rounded-full bg-secondary/70 px-2.5 py-1 text-xs font-semibold text-secondary-foreground hover:bg-secondary"
          >
            <ShoppingCart className="size-3.5" />+ Groceries
          </button>
        )}
      </div>
      <Tags n={(r.nutrition_tags ?? {}) as Nutrition} />
      <button onClick={() => setOpen(!open)} className="flex h-10 items-center gap-1 text-sm font-semibold text-primary">
        {open ? "Hide" : "Show"} ingredients & steps <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-3 text-sm">
          <ul className="list-disc space-y-1 pl-5">{ingredients.map((i, k) => <li key={k}>{i}</li>)}</ul>
          {r.instructions && <p className="whitespace-pre-line">{r.instructions}</p>}
          {r.pdf_url && <a href={r.pdf_url} target="_blank" rel="noreferrer" className="text-primary underline">Open original PDF</a>}
        </div>
      )}
    </Card>
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function listAllBucketPdfs(bucket: string): Promise<string[]> {
  const results: string[] = [];
  const queue: string[] = [""];

  while (queue.length > 0) {
    const prefix = queue.shift()!;
    let offset = 0;
    while (true) {
      const { data: items, error } = await supabase.storage.from(bucket).list(prefix, { limit: 1000, offset });
      if (error) throw error;
      if (!items || items.length === 0) break;

      for (const item of items) {
        if (!item.name || item.name === ".emptyFolderPlaceholder") continue;
        const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
        if (item.id === null) {
          queue.push(fullPath);
        } else if (item.name.toLowerCase().endsWith(".pdf")) {
          results.push(fullPath);
        }
      }
      if (items.length < 1000) break;
      offset += 1000;
    }
  }
  return results;
}

function Recipes() {
  const { member } = useMember();
  const { q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data = [], isLoading } = useLiveTable("recipes", "title");
  const { data: pantry = [] } = useLiveTable("pantry");
  const { data: groceries = [] } = useLiveTable("groceries");

  const [favOnly, setFavOnly] = useState(false);
  const [quickOnly, setQuickOnly] = useState(false);
  const [containerFilter, setContainerFilter] = useState<string>("");
  const [sortBy, setSortBy] = useState<"title" | "rating" | "newest">("title");
  const [visibleCount, setVisibleCount] = useState(25);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newMins, setNewMins] = useState("");
  const [newIngredients, setNewIngredients] = useState("");
  const [newSteps, setNewSteps] = useState("");

  const [progress, setProgress] = useState<string | null>(null);
  const stopRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const parse = useServerFn(parseRecipe);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    stopRef.current = false;
    let ok = 0;
    const list = Array.from(files);
    for (const [i, f] of list.entries()) {
      if (stopRef.current) break;
      setProgress(`Uploading ${i + 1}/${list.length}: ${f.name}`);
      try {
        const path = `${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
        const up = await supabase.storage.from("recipes").upload(path, f, { contentType: "application/pdf" });
        if (up.error) throw up.error;
        const url = supabase.storage.from("recipes").getPublicUrl(path).data.publicUrl;
        await parse({ data: { pdfUrl: url } });
        ok++;
      } catch {
        toast.error(`Couldn't read ${f.name}`);
      }
      if (i < list.length - 1 && !stopRef.current) await sleep(4000);
    }
    setProgress(null);
    if (fileRef.current) fileRef.current.value = "";
    if (ok) toast.success(`Added ${ok} recipe${ok > 1 ? "s" : ""}`);
  };

  const syncBucket = async () => {
    stopRef.current = false;
    setProgress("Scanning recipes bucket & subfolders…");
    try {
      const allPaths = await listAllBucketPdfs("recipes");

      if (allPaths.length === 0) {
        toast.info("Found 0 PDFs in this project's 'recipes' bucket.");
        setProgress(null);
        return;
      }

      const importedUrls = new Set(data.map((r) => r.pdf_url).filter(Boolean));
      const pending = allPaths.filter((p) => {
        const url = supabase.storage.from("recipes").getPublicUrl(p).data.publicUrl;
        return !importedUrls.has(url);
      });

      if (pending.length === 0) {
        toast.success(`All ${allPaths.length} PDFs in Storage are already in your library!`);
        setProgress(null);
        return;
      }

      let ok = 0;
      let failed = 0;
      for (const [i, filePath] of pending.entries()) {
        if (stopRef.current) break;
        setProgress(`Syncing ${i + 1} of ${pending.length}: ${filePath.split("/").pop()}`);
        try {
          const url = supabase.storage.from("recipes").getPublicUrl(filePath).data.publicUrl;
          await parse({ data: { pdfUrl: url } });
          ok++;
        } catch {
          failed++;
        }
        if (i < pending.length - 1 && !stopRef.current) await sleep(4000);
      }

      toast.success(`Synced ${ok} recipe${ok === 1 ? "" : "s"}${failed ? ` (${failed} skipped)` : ""}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not read recipes bucket");
    } finally {
      setProgress(null);
    }
  };

  const saveManualRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const ingList = newIngredients
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const { error } = await supabase.from("recipes").insert({
      title: newTitle.trim(),
      source: "Family Recipe",
      prep_time_mins: newMins ? Number(newMins) : null,
      ingredients: ingList,
      instructions: newSteps.trim() || null,
      nutrition_tags: {},
    });
    if (error) {
      toast.error("Couldn't save recipe");
      return;
    }
    toast.success(`Added "${newTitle.trim()}"`);
    setNewTitle("");
    setNewMins("");
    setNewIngredients("");
    setNewSteps("");
    setShowAddForm(false);
  };

  const pushRecipeToGroceries = async (r: Row<"recipes">) => {
    const rawIngredients = Array.isArray(r.ingredients) ? (r.ingredients as unknown[]).map(String) : [];
    if (!rawIngredients.length) return;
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
        notes: `For ${r.title}`,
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

  const filtered = useMemo(() => {
    const needle = q.toLowerCase();
    const list = data.filter((r) => {
      if (favOnly && !r.is_favorite) return false;
      if (quickOnly && (!r.prep_time_mins || r.prep_time_mins > 30)) return false;
      if (containerFilter) {
        const n = (r.nutrition_tags ?? {}) as Nutrition;
        if (!n.containers?.[containerFilter]) return false;
      }
      if (needle && !r.title.toLowerCase().includes(needle) && !JSON.stringify(r.ingredients).toLowerCase().includes(needle)) {
        return false;
      }
      return true;
    });

    if (sortBy === "rating") {
      return [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title));
    }
    if (sortBy === "newest") {
      return [...list].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    }
    return list;
  }, [data, q, favOnly, quickOnly, containerFilter, sortBy]);

  const shown = filtered.slice(0, visibleCount);

  return (
    <>
      <PageTitle title="Recipes" sub={`${data.length} in our library`} />
      <input ref={fileRef} type="file" accept="application/pdf" multiple hidden onChange={(e) => upload(e.target.files)} />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Btn className="w-full" onClick={syncBucket} disabled={!!progress}>
          <RefreshCw className={cn("size-4", progress && "animate-spin")} />Sync Storage
        </Btn>
        <Btn variant="soft" className="w-full" onClick={() => fileRef.current?.click()} disabled={!!progress}>
          <FileUp className="size-4" />Upload PDFs
        </Btn>
        <Btn variant="soft" className="w-full" onClick={() => setShowAddForm(!showAddForm)}>
          {showAddForm ? <X className="size-4" /> : <Plus className="size-4" />}
          {showAddForm ? "Close Form" : "Add Recipe"}
        </Btn>
      </div>

      {progress && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm">
          <span className="truncate font-medium text-primary">{progress}</span>
          <Btn variant="soft" className="h-8 px-3 text-xs" onClick={() => { stopRef.current = true; }}>
            <Square className="size-3.5 fill-current" />Stop
          </Btn>
        </div>
      )}

      {showAddForm && (
        <Card className="mt-3">
          <form onSubmit={saveManualRecipe} className="grid gap-2">
            <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2">
              <Field placeholder="Recipe title…" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} aria-label="Recipe title" />
              <Field type="number" placeholder="Mins" value={newMins} onChange={(e) => setNewMins(e.target.value)} aria-label="Prep time minutes" />
            </div>
            <textarea
              rows={3}
              placeholder="Ingredients (one per line)…"
              value={newIngredients}
              onChange={(e) => setNewIngredients(e.target.value)}
              className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              placeholder="Instructions…"
              value={newSteps}
              onChange={(e) => setNewSteps(e.target.value)}
              className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
            />
            <Btn type="submit"><Plus className="size-4" />Save Recipe</Btn>
          </form>
        </Card>
      )}

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <Field
            className="pl-10"
            placeholder="Search title or ingredient…"
            value={q}
            aria-label="Search recipes"
            onChange={(e) => {
              setVisibleCount(25);
              navigate({ search: e.target.value ? { q: e.target.value } : {}, replace: true });
            }}
          />
        </div>
        <Btn variant={favOnly ? "primary" : "soft"} onClick={() => { setFavOnly(!favOnly); setVisibleCount(25); }} aria-pressed={favOnly} aria-label="Favorites only">
          <Heart className="size-5" />
        </Btn>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => { setQuickOnly(!quickOnly); setVisibleCount(25); }}
          className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", quickOnly ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}
        >
          ⚡ Under 30m
        </button>
        <Pick
          value={containerFilter}
          onChange={(e) => { setContainerFilter(e.target.value); setVisibleCount(25); }}
          aria-label="Filter by BODi container"
          className="h-7 rounded-full px-2.5 py-0 text-xs"
        >
          <option value="">All Containers</option>
          {CONTAINER_COLORS.map((c) => (
            <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)} container</option>
          ))}
        </Pick>
        <Pick
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "title" | "rating" | "newest")}
          aria-label="Sort recipes"
          className="h-7 rounded-full px-2.5 py-0 text-xs"
        >
          <option value="title">Sort: A–Z</option>
          <option value="rating">Sort: Top Rated</option>
          <option value="newest">Sort: Newest</option>
        </Pick>
      </div>

      {isLoading && <p className="mt-6 text-center text-muted-foreground">Loading…</p>}
      {!isLoading && filtered.length === 0 && <p className="mt-8 text-center text-muted-foreground">No recipes match those filters.</p>}

      <div className="mt-4 space-y-3">
        {shown.map((r) => (
          <RecipeCard key={r.id} r={r} onAddGroceries={pushRecipeToGroceries} />
        ))}
      </div>

      {filtered.length > shown.length && (
        <Btn variant="soft" className="mt-4 w-full" onClick={() => setVisibleCount((c) => c + 25)}>
          Load 25 more ({filtered.length - shown.length} remaining)
        </Btn>
      )}
    </>
  );
}
// END_RECIPES_FILE
