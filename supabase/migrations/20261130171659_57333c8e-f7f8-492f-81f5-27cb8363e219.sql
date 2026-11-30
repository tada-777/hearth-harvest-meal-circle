DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['groceries','meal_plan','meal_templates','pantry','purchase_history','recipes'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'Family full access '||t, t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL)', 'Signed-in family access '||t, t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS "Family upload receipts and recipes" ON storage.objects;
CREATE POLICY "Family upload receipts and recipes" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = ANY (ARRAY['Receipts','Recipes']) AND owner = auth.uid());