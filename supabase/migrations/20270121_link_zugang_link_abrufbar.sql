-- Link-Zugang: der Link bleibt abrufbar ("Link kopieren" auch nach dem Versand).
--
-- Bisher speicherte ein Link-Zugang nur den Hash des Tokens. Wer den Link schon verschickt hatte,
-- konnte ihn nicht noch einmal kopieren, ohne ihn mit "Neuen Link erzeugen" zu ersetzen.
--
-- 1) token_enc: der Token, AES-256-GCM-verschluesselt mit einem Schluessel aus dem Server-Secret
--    der Edge Function (nie in der DB). Nur die Edge Function share-list liest und entschluesselt ihn.
-- 2) link_abrufbar: fuer Staff lesbar, ob es einen abrufbaren Link gibt (Klartext-Token oder token_enc).
--    Aeltere Link-Zugaenge haben keinen token_enc und bleiben "nicht abrufbar", bis ihr Link
--    einmal neu erzeugt wird.
-- 3) Spalten-Grant: Staff liest link_abrufbar, nie token_enc, code_hash oder token_hash.
--
-- ROLLBACK: GRANT-Zeile mit link_abrufbar zurueckfahren (REVOKE SELECT (link_abrufbar)),
-- dann ALTER TABLE public.list_shares DROP COLUMN link_abrufbar, DROP COLUMN token_enc.
-- Share-view und alle Hash-Pruefungen bleiben unberuehrt.

ALTER TABLE public.list_shares
  ADD COLUMN IF NOT EXISTS token_enc text;

ALTER TABLE public.list_shares
  ADD COLUMN IF NOT EXISTS link_abrufbar boolean
  GENERATED ALWAYS AS (token IS NOT NULL OR token_enc IS NOT NULL) STORED;

COMMENT ON COLUMN public.list_shares.token_enc IS
  'v1.<iv>.<ciphertext> (base64url), AES-256-GCM des Link-Tokens. Schluessel nur im Secret der Edge Function share-list. Staff liest die Spalte nicht.';
COMMENT ON COLUMN public.list_shares.link_abrufbar IS
  'true, wenn "Link kopieren" moeglich ist (Klartext-Token oder token_enc). Staff liest nur dieses Flag.';

GRANT SELECT (link_abrufbar) ON public.list_shares TO authenticated;
