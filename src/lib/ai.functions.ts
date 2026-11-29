import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AISLES, askJson, publicDb } from "./ai.server";

export type ChefResult = {
  from_library: { recipe_id: string; title: string; why: string; missing: string[] }[];
  new_ideas: { title: string; description: string; ingredients: string[] }[];
};

export type ReceiptItem = { item_name: string; price: number | null; aisle_category: string; is_staple: boolean };

function fail(e: unknown): never {
  console.error(e);
  throw new Error("The AI helper couldn't finish that. Please try again.");
}

export const aiChef = createServerFn({ method: "POST" }).handler(async (): Promise<ChefResult> => {
  try {
    const db = await publicDb();
    const [pantry, history, recipes] = await Promise.all([
      db.from("pantry").select("item_name, quantity, category, expiration_date"),
      db.from("purchase_history").select("item_name, purchased_date").order("purchased_date", { ascending: false }).limit(150),
      db.from("recipes").select("id, title, ingredients, prep_time_mins").limit(300),
    ]);
    const r = (await askJson(`You are a family kitchen assistant for a family of four.
Pantry/fridge/freezer inventory: ${JSON.stringify(pantry.data ?? [])}
Recent grocery purchases: ${JSON.stringify(history.data ?? [])}
Our recipe library: ${JSON.stringify(recipes.data ?? [])}

Suggest exactly 3 meals from our recipe library we can make right now (best ingredient match, prefer items expiring soon), and exactly 2 new meal ideas not in the library using what we have. If the library has fewer than 3 recipes, return as many as exist.
Return only JSON: {"from_library": [{"recipe_id": string (an id from the library), "title": string, "why": string (one sentence), "missing": [string]}], "new_ideas": [{"title": string, "description": string, "ingredients": [string]}]}`)) as Partial<ChefResult>;
    return { from_library: r.from_library ?? [], new_ideas: r.new_ideas ?? [] };
  } catch (e) {
    fail(e);
  }
});

export const parseReceipt = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ fileUrl: z.string().url(), mime: z.string() }).parse(d))
  .handler(async ({ data }): Promise<{ purchased_date: string | null; items: ReceiptItem[] }> => {
    try {
      const r = (await askJson(
        `This is a Hy-Vee grocery receipt. Extract every purchased line item.
Return only JSON: {"purchased_date": "YYYY-MM-DD" or null, "items": [{"item_name": string (expand abbreviations into a readable product name), "price": number, "aisle_category": one of ${JSON.stringify(AISLES)}, "is_staple": boolean (true for staples worth tracking in the pantry/fridge/freezer)}]}.
Skip subtotals, tax, discounts, coupons, payment and fuel-saver lines.`,
        data.fileUrl,
        data.mime,
      )) as { purchased_date?: string | null; items?: ReceiptItem[] };
      const items = (r.items ?? []).map((i) => ({
        item_name: String(i.item_name ?? "").trim(),
        price: typeof i.price === "number" ? i.price : null,
        aisle_category: AISLES.includes(i.aisle_category) ? i.aisle_category : "Pantry",
        is_staple: !!i.is_staple,
      }));
      return { purchased_date: r.purchased_date ?? null, items: items.filter((i) => i.item_name) };
    } catch (e) {
      fail(e);
    }
  });

export const parseRecipe = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ pdfUrl: z.string().url() }).parse(d))
  .handler(async ({ data }): Promise<{ id: string; title: string }> => {
    let r: {
      title?: string;
      prep_time_mins?: number | null;
      ingredients?: string[];
      instructions?: string;
      nutrition_tags?: Record<string, unknown>;
    };
    try {
      r = (await askJson(
        `This is a BODi (Beachbody) recipe PDF. Extract it as JSON only:
{"title": string, "prep_time_mins": integer or null (total time), "ingredients": [string] (each with its amount),
"instructions": string (numbered steps separated by newlines),
"nutrition_tags": {"containers": {"green": n, "purple": n, "red": n, "yellow": n, "blue": n, "orange": n, "tsp": n} (only those present), "calories": n or null, "protein_g": n or null, "carbs_g": n or null, "fat_g": n or null, "tags": [string] (e.g. "Vegetarian", "Gluten-Free")}}`,
        data.pdfUrl,
        "application/pdf",
      )) as typeof r;
    } catch (e) {
      fail(e);
    }
    const db = await publicDb();
    const { data: row, error } = await db
      .from("recipes")
      .insert({
        title: r.title || "Untitled recipe",
        source: "BODi PDF",
        prep_time_mins: typeof r.prep_time_mins === "number" ? Math.round(r.prep_time_mins) : null,
        ingredients: Array.isArray(r.ingredients) ? r.ingredients : [],
        instructions: r.instructions ?? null,
        nutrition_tags: (r.nutrition_tags ?? {}) as never,
        pdf_url: data.pdfUrl,
      })
      .select("id, title")
      .single();
    if (error) fail(error);
    return row;
  });
