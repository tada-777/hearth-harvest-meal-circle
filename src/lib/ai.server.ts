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
const FALLBACK_MODEL = "gemini-3.5-flash-lite";

export async function askJson(prompt: string, fileUrl?: string, mime?: string): Promise<unknown> {
  const key = process.env["GEMINI_API_KEY"];
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const parts: ({ text: string } | { inline_data: { mime_type: string; data: string } })[] = [{ text: prompt }];
  if (fileUrl) {
    const f = await fileToDataUrl(fileUrl, mime);
    parts.push({ inline_data: { mime_type: f.type, data: f.dataUrl.split(",")[1] ?? "" } });
  }
  const call = (model: string) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json" } }),
    });
  // Retry 503/429 with backoff of 2s then 4s; if the main model is still overloaded (503), use the fallback model.
  const tryModel = async (model: string) => {
    let r = await call(model);
    for (const wait of [2000, 4000]) {
      if (r.status !== 503 && r.status !== 429) break;
      await new Promise((ok) => setTimeout(ok, wait));
      r = await call(model);
    }
    return r;
  };
  let res = await tryModel(GEMINI_MODEL);
  if (res.status === 503) {
    console.warn(`${GEMINI_MODEL} overloaded, falling back to ${FALLBACK_MODEL}`);
    res = await tryModel(FALLBACK_MODEL);
  }
  if (!res.ok) throw new Error(`Gemini error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  return JSON.parse(text.replace(/^```json\s*|```\s*$/g, "").trim());
}

