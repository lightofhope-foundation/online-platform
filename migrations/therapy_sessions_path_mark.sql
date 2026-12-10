-- Additive only: custom letter on path bubbles for Not-/Sondersitzungen.
-- NULL → UI defaults (N / S by kind).

ALTER TABLE public.therapy_sessions
  ADD COLUMN IF NOT EXISTS path_mark text;

COMMENT ON COLUMN public.therapy_sessions.path_mark IS
  'Optional 1-char mark on path bubble for special sessions; NULL → N/S default';
