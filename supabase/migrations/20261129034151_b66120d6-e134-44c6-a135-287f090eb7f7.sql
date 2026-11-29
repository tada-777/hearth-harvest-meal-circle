DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['groceries','meal_plan','meal_templates','pantry','purchase_history','recipes'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename=t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.groceries, public.meal_plan, public.meal_templates, public.pantry, public.purchase_history, public.recipes TO anon, authenticated;
GRANT ALL ON public.groceries, public.meal_plan, public.meal_templates, public.pantry, public.purchase_history, public.recipes TO service_role;

DROP POLICY IF EXISTS "Family upload receipts and recipes" ON storage.objects;
CREATE POLICY "Family upload receipts and recipes" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id IN ('Receipts','Recipes'));
DROP POLICY IF EXISTS "Family read receipts and recipes" ON storage.objects;
CREATE POLICY "Family read receipts and recipes" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id IN ('Receipts','Recipes'));