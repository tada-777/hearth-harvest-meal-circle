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
    if (error || pantryErr) { toast.error("Couldn't save everything"); return; }
    toast.success(`Saved ${keep.length} items${staples.length
