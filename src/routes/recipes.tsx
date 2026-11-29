import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Clock, FileUp, Heart, Search, Star, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useLiveTable, type Row } from "@/lib/live";
import { parseRecipe } from "@/lib/ai.functions";
import { PageTitle } from "@/components/family/AppShell";
import { Btn, Card, Field } from "@/components/family/ui";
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

function Tags({ n }: { n: Nutrition }) {
  const chips: string[] = [];
  for (const [k, v] of Object.entries(n.containers ?? {})) if (v) chips.push(`${v} ${k}`);
  if (n.calories) chips.push(`${n.calories} cal`);
  if (n.protein_g) chips.push(`${n.protein_g}g protein`);
  for (const t of n.tags ?? []) chips.push(t);
  if (!chips.length) return null;
  return <div className="flex flex-wrap gap-1.5">{chips.map((c) => <span key={c} className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">{c}</span>)}</div>;
}

function RecipeCard({ r }: { r: Row<"recipes"> }) {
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
      <div className="flex" role="group" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => update({ rating: n })} aria-label={`Rate ${n} stars`} className="grid size-9 place-items-center">
            <Star className={cn("size-5", (r.rating ?? 0) >= n ? "fill-warning text-warning" : "text-border")} />
          </button>
        ))}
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

function Recipes() {
  const { q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data = [], isLoading } = useLiveTable("recipes", "title");
  const [favOnly, setFavOnly] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const parse = useServerFn(parseRecipe);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    let ok = 0;
    const list = Array.from(files);
    for (const [i, f] of list.entries()) {
      setProgress(`Reading ${i + 1} of ${list.length}: ${f.name}`);
      try {
        const path = `${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
        const up = await supabase.storage.from("Recipes").upload(path, f, { contentType: "application/pdf" });
        if (up.error) throw up.error;
        const url = supabase.storage.from("Recipes").getPublicUrl(path).data.publicUrl;
        await parse({ data: { pdfUrl: url } });
        ok++;
      } catch {
        toast.error(`Couldn't read ${f.name}`);
      }
    }
    setProgress(null);
    if (fileRef.current) fileRef.current.value = "";
    if (ok) toast.success(`Added ${ok} recipe${ok > 1 ? "s" : ""}`);
  };

  const needle = q.toLowerCase();
  const shown = data.filter((r) => (!favOnly || r.is_favorite) && (!needle || r.title.toLowerCase().includes(needle) || JSON.stringify(r.ingredients).toLowerCase().includes(needle)));

  return (
    <>
      <PageTitle title="Recipes" sub={`${data.length} in our library`} />
      <input ref={fileRef} type="file" accept="application/pdf" multiple hidden onChange={(e) => upload(e.target.files)} />
      <Btn className="w-full" onClick={() => fileRef.current?.click()} disabled={!!progress}>
        <FileUp className="size-5" />{progress ?? "Batch Upload BODi PDFs"}
      </Btn>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <Field className="pl-10" placeholder="Search title or ingredient" value={q} aria-label="Search recipes"
            onChange={(e) => navigate({ search: e.target.value ? { q: e.target.value } : {}, replace: true })} />
        </div>
        <Btn variant={favOnly ? "primary" : "soft"} onClick={() => setFavOnly(!favOnly)} aria-pressed={favOnly} aria-label="Favorites only">
          <Heart className="size-5" />
        </Btn>
      </div>
      {isLoading && <p className="mt-6 text-center text-muted-foreground">Loading…</p>}
      {!isLoading && shown.length === 0 && <p className="mt-8 text-center text-muted-foreground">No recipes found.</p>}
      <div className="mt-4 space-y-3">{shown.map((r) => <RecipeCard key={r.id} r={r} />)}</div>
    </>
  );
}
