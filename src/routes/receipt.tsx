import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Upload, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AISLES, toISODate } from "@/lib/family";
import { parseReceipt, type ReceiptItem } from "@/lib/ai.functions";
import { PageTitle } from "@/components/family/AppShell";
import { Btn, Card, Field, Pick } from "@/components/family/ui";

export const Route = createFileRoute("/receipt")({
  head: () => ({
    meta: [
      { title: "Scan Receipt · Family Kitchen" },
      { name: "description", content: "Snap a Hy-Vee receipt to log what we bought." },
      { property: "og:title", content: "Scan Receipt · Family Kitchen" },
      { property: "og:description", content: "Snap a Hy-Vee receipt to log what we bought." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Receipt,
});

type Line = ReceiptItem & { keep: boolean; toPantry: boolean };

function Receipt() {
  const cam = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const parse = useServerFn(parseReceipt);
  const [busy, setBusy] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [date, setDate] = useState(toISODate(new Date()));
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);

  const handle = async (f: File | undefined) => {
    if (!f) return;
    try {
      setBusy("Uploading receipt…");
      const path = `${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
      const up = await supabase.storage.from("receipts").upload(path, f, { contentType: f.type });
      if (up.error) throw up.error;
      const url = supabase.storage.from("receipts").getPublicUrl(path).data.publicUrl;
      setReceiptUrl(url);
      setBusy("Reading line items…");
      const r = await parse({ data: { fileUrl: url, mime: f.type || "image/jpeg" } });
      setLines(r.items.map((i) => ({ ...i, keep: true, toPantry: i.is_staple })));
      if (r.purchased_date) setDate(r.purchased_date);
      if (!r.items.length) toast.error("No items found on that receipt");
    } catch {
      toast.error("Couldn't read that receipt. Try a clearer photo.");
    } finally {
      setBusy(null);
      if (cam.current) cam.current.value = "";
      if (file.current) file.current.value = "";
    }
  };

  const edit = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  const save = async () => {
    const keep = lines.filter((l) => l.keep && l.item_name.trim());
    setBusy("Saving…");
    const { error } = await supabase.from("purchase_history").insert(
      keep.map((l) => ({ item_name: l.item_name, aisle_category: l.aisle_category, price: l.price, purchased_date: date, receipt_url: receiptUrl })),
    );
    let pantryErr = null;
    const staples = keep.filter((l) => l.toPantry);
    if (!error && staples.length) {
      const storage = (a: string) => (a === "Frozen" ? "Freezer" : ["Dairy", "Meats", "Deli", "Produce"].includes(a) ? "Fridge" : "Pantry");
      pantryErr = (await supabase.from("pantry").insert(staples.map((l) => ({ item_name: l.item_name, category: storage(l.aisle_category) })))).error;
    }
    setBusy(null);
    if (error || pantryErr) {
      toast.error("Couldn't save everything");
      return;
    }
    toast.success(`Saved ${keep.length} items${staples.length ? `, ${staples.length} added to pantry` : ""}`);
    setLines([]);
    setReceiptUrl(null);
  };

  const total = lines.filter((l) => l.keep).reduce((s, l) => s + (l.price ?? 0), 0);

  return (
    <>
      <PageTitle title="Scan Receipt" sub="Hy-Vee photo or PDF" />
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => handle(e.target.files?.[0])} />
      <input ref={file} type="file" accept="image/*,application/pdf" hidden onChange={(e) => handle(e.target.files?.[0])} />
      <div className="grid grid-cols-2 gap-2">
        <Btn className="h-24 flex-col" onClick={() => cam.current?.click()} disabled={!!busy}><Camera className="size-7" />Snap photo</Btn>
        <Btn variant="soft" className="h-24 flex-col" onClick={() => file.current?.click()} disabled={!!busy}><Upload className="size-7" />Upload file</Btn>
      </div>
      {busy && <p className="mt-4 text-center font-medium text-primary">{busy}</p>}

      {lines.length > 0 && (
        <>
          <Card className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <label className="text-sm font-medium">Purchase date<Field type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <p className="text-right text-2xl font-semibold">${total.toFixed(2)}</p>
          </Card>
          <ul className="mt-3 space-y-2">
            {lines.map((l, i) => (
              <li key={i} className={`rounded-2xl border border-border bg-card p-3 ${l.keep ? "" : "opacity-50"}`}>
                <div className="grid grid-cols-[minmax(0,1fr)_6rem_auto] gap-2">
                  <Field value={l.item_name} onChange={(e) => edit(i, { item_name: e.target.value })} aria-label="Item name" />
                  <Field inputMode="decimal" value={l.price ?? ""} aria-label="Price"
                    onChange={(e) => edit(i, { price: e.target.value === "" ? null : Number(e.target.value) })} />
                  <button onClick={() => edit(i, { keep: !l.keep })} aria-label={l.keep ? "Skip item" : "Include item"} className="grid size-12 place-items-center rounded-xl text-muted-foreground hover:bg-muted"><Trash2 className="size-5" /></button>
                </div>
                <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <Pick value={l.aisle_category} onChange={(e) => edit(i, { aisle_category: e.target.value })} aria-label="Aisle">
                    {AISLES.map((a) => <option key={a}>{a}</option>)}
                  </Pick>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" className="size-5 accent-primary" checked={l.toPantry} onChange={(e) => edit(i, { toPantry: e.target.checked })} />Add to pantry
                  </label>
                </div>
              </li>
            ))}
          </ul>
          <Btn className="mt-4 w-full" onClick={save} disabled={!!busy}><Save className="size-5" />Save {lines.filter((l) => l.keep).length} items</Btn>
        </>
      )}
    </>
  );
}
