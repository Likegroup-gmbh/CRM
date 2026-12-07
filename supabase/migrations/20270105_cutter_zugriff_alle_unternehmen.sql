-- Cutter Jonas Zühlke, Pascal Haibach und Annika Maier bekommen Zugriff auf alle Unternehmen.
-- Was sie dort dürfen, bestimmt weiterhin ihre Mitarbeiter-Klasse (Cutter); hier geht es nur um die Zuordnung.
-- Der Trigger ablage_rechte_faellig stösst den Abgleich der SharePoint-Rechte an.
-- Neue Unternehmen werden nicht automatisch zugeordnet.

INSERT INTO public.mitarbeiter_unternehmen (mitarbeiter_id, unternehmen_id, role)
SELECT b.id, u.id, 'mitarbeiter'
FROM public.benutzer b
CROSS JOIN public.unternehmen u
WHERE b.id IN (
  'ea91a0ce-dfe3-4ca0-ae95-cb94a7b607df', -- Jonas Zühlke
  '272a7d7c-650f-4aba-8f57-ee217ae8dc09', -- Pascal Haibach
  '98b3f2e2-72d5-4409-b8ce-8c68609daa6e'  -- Annika Maier
)
ON CONFLICT (mitarbeiter_id, unternehmen_id, role) DO NOTHING;
