-- Keeps the finished round (attempts, answer, per-guess feedback) with each daily
-- completion so the apps and web can show the completed board and attempt count
-- when the player reopens a game they have already played.
--
-- Written by the Qurator round API (service_role) after the completion is awarded.
-- NULL for completions recorded before this column existed.
ALTER TABLE public.qurator_game_completions
    ADD COLUMN IF NOT EXISTS round_result JSONB;
