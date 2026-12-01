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

const GEMINI_MODEL = "gemini-3.8-flash";

export async function askJson(prompt: string, fileUrl?: string, mime?: string): Promise<unknown> {
  const key = process.env["GEMINI_API_KEY"];
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const parts: ({ text: string } | { inline_data: { mime_type: string; data: string } })[] = [{ text: prompt }];
  if (fileUrl) {
    const f = await fileToDataUrl(fileUrl, mime);
    parts.push({ inline_data: { mime_type: f.type, data: f.dataUrl.split(",")[1] ?? "" } });
  }
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json" } }),
  });
  if (!res.ok) throw new Error(`Gemini error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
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
