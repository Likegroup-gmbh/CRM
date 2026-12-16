/**
 * share-view: öffentliche Ansicht eines Link-Zugangs (ohne Code). Nur Router.
 *
 *  - read (token → feste Spaltenliste der Masterliste / des Castings), lesen.ts
 *
 * Kein Gast-JWT, keine Supabase-Sitzung beim Gast. Gelesen wird mit der Service Role über
 * share_liste_lesen; leser/ kürzt die Antwort auf die erlaubten Felder.
 */

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, jsonRes } from '../_shared/zugang/http.ts';
import { lesen } from './lesen.ts';

const PRIVAT = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

serve(async (req: Request) => {
  const headers = { ...corsHeaders(req), ...PRIVAT };
  if (req.method === 'OPTIONS') return new Response('ok', { status: 200, headers });
  if (req.method !== 'POST') return jsonRes({ error: 'Method Not Allowed' }, 405, headers);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonRes({ error: 'Ungültiger JSON-Body.' }, 400, headers);
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  if (body.action === 'read') return lesen(req, admin, body, headers);
  return jsonRes({ error: 'Unbekannte Action.' }, 400, headers);
});
