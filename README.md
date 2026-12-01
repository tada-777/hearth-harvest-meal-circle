# Hearth Harvest Meal Circle

Build a mobile-first Progressive Web App (PWA) for our family of four (Tada, Kera, Levon, and Rae) connected to my existing Supabase project and Edge Functions.



### 1. Family Profile Switcher & Access

- Add a clean "Who's using the app?" quick-select bar at the top with buttons for Tada, Kera, Levon, and Rae (remembering the choice in localStorage) so every added grocery item, meal request, or vote is automatically tagged with their name.



### 2. Five Main Tabs (Bottom Navigation Bar for Mobile)

1. **Groceries (`groceries` table):**

   - Quick-add bar with item name, quantity, aisle category, and notes.

   - Group items strictly in this exact Windsor Heights Hy-Vee store route order:

     1. Produce

     2. Deli

     3. Bakery

     4. Pantry

     5. Household

     6. Dairy

     7. Meats

     8. Frozen

   - Tap to check off purchased items; add a "Move Purchased to Pantry" button that copies checked items into the `pantry` table and clears them from the active list.



2. **Dinner Plan & Votes (`meal_plan` & `meal_templates` tables):**

   - Weekly view (Sunday through Saturday) where anyone can request a dinner (picking from the Recipe Library or typing a custom meal).

   - Each requested meal shows who requested it, an upvote button (storing family member names in the `votes` array), and a status badge (`Requested`, `Approved`, `Cooked`).

   - Add "Save Week as Template" and "Load Template" buttons connected to `meal_templates`.



3. **Pantry & Fridge (`pantry` table):**

   - Inventory list grouped by Pantry, Fridge, and Freezer with optional expiration date badges (highlighting items expiring within 4 days).

   - Include a "What Can We Make?" button that calls a Supabase Edge Function (`ai-chef`) using `GEMINI_API_KEY` (model `gemini-2.5-flash`) to compare current `pantry` items and `purchase_history` against our `recipes` table—suggesting 3 meals we can make right now from our library plus 2 new meal ideas.



4. **Recipes (`recipes` table + `recipes` storage bucket):**

   - Searchable recipe cards showing title, source, prep time, star rating (1–5), favorite toggle, nutrition/BODi container tags, ingredients, and instructions.

   - Include a "Batch Upload BODi PDFs" button that uploads PDFs to the `recipes` storage bucket and calls a Supabase Edge Function (`parse-recipe`) using `GEMINI_API_KEY` (`gemini-2.5-flash`) to extract the title, prep time, ingredients JSON, instructions, and nutrition/container tags directly into the `recipes` table.



5. **Scan Receipt (`purchase_history` table + `receipts` storage bucket):**

   - Camera/file upload button to snap or upload a Hy-Vee receipt photo/PDF to the `receipts` bucket.

   - Calls a Supabase Edge Function (`parse-receipt`) using `GEMINI_API_KEY` (`gemini-2.5-flash`) to extract each line item, price, and Hy-Vee aisle category, letting me review and save them to `purchase_history` (and optionally add staples to `pantry`).



Use a warm, clean, modern kitchen aesthetic with large tap targets for phones, real-time Supabase subscriptions so lists update live across devices, and a web app manifest so it can be added to iPhone and Android home screens.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://hearth-harvest-meal-circle.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/61de50c9-181a-45ce-afb8-3f6d71f76bde).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
