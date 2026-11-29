import { generateChatCompletion } from "@lovable.dev/ai-gateway";

export const AISLES = ["Produce", "Deli", "Bakery", "Pantry", "Household", "Dairy", "Meats", "Frozen"];

async function fileToDataUrl(url: string, mime?: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not download file (${res.status})`);
  const type = mime || res.headers.get("content-type") || "application/pdf";
  const buf = new Uint8Array(await res.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { type, dataUrl: `data:${type};base64,${btoa(bin)}` };
}

export async function askJson(prompt: string, fileUrl?: string, mime?: string): Promise<unknown> {
  type Part =
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
    | { type: "file"; file: { file_data: string; filename: string } };
  const content: Part[] = [{ type: "text", text: prompt }];
  if (fileUrl) {
    const f = await fileToDataUrl(fileUrl, mime);
    content.push(
      f.type.startsWith("image/")
        ? { type: "image_url", image_url: { url: f.dataUrl } }
        : { type: "file", file: { file_data: f.dataUrl, filename: "document.pdf" } },
    );
  }
  const res = await generateChatCompletion({
    model: "google/gemini-3.8-flash",
    messages: [{ role: "user", content }],
    response_format: { type: "json_object" },
  });
  const raw = res.choices?.[0]?.message?.content;
  const text = typeof raw === "string" ? raw : "";
  return JSON.parse(text.replace(/^```json\s*|```\s*$/g, "").trim());
}

export function publicDb() {
  // Imported lazily by handlers; tables are family-shared with open policies.
  return import("@supabase/supabase-js").then(({ createClient }) => {
    const url = process.env["SUPABASE_URL"] ?? "https://ooamelqnwkoxrxowbekm.supabase.co";
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "sb_publishable_dutvj-pOXrQ3_yRL1fOnrw_0eLIo8wi";
    return createClient(url, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const h = new Headers(init?.headers);
          if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
          h.set("apikey", key);
          return fetch(input, { ...init, headers: h });
        },
      },
    });
  });
}
