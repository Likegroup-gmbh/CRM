-- Agenten sehen im Player die Versionen und Varianten eines Videos
-- (Feedbackschleifen, finale Formate). Nur Lesen: Schreiben sperren
-- weiterhin die restriktiven agent_nur_lesen_*-Policies.

DROP POLICY IF EXISTS kooperation_video_asset_agent_select ON public.kooperation_video_asset;

CREATE POLICY kooperation_video_asset_agent_select
  ON public.kooperation_video_asset
  FOR SELECT
  USING ((SELECT public.is_agent()));
