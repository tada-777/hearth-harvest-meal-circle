<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Family Kitchen decisions
- Data lives in the user's external Supabase project. Access is one shared family Supabase Auth account (FAMILY_EMAIL in FamilyGate.tsx) unlocked by the family password; RLS allows only authenticated. The member picker is just a label. Why: user chose one family password over per-person logins.
- Lists read via client Supabase + Realtime (src/lib/live.ts) that invalidates React Query. Why: live updates across phones.
- AI (meal ideas, recipe PDF, receipt parsing) runs in TanStack server functions in src/lib/ai.functions.ts calling Google's Gemini API directly with the GEMINI_API_KEY project secret, not the Lovable AI Gateway or Supabase Edge Functions. Why: user wants AI billed to their own Gemini key; edge functions aren't supported on this stack.
- Grocery aisles always render in the fixed Hy-Vee route order defined in AISLES (src/lib/family.tsx).
- Storage buckets are named "Recipes" and "Receipts" (capitalised) in Supabase.
- Gemini calls (src/lib/ai.server.ts) retry 503/429 after 2s then 4s, then fall back to a lite model on 503. Why: user asked for resilience to Gemini high-demand errors.
