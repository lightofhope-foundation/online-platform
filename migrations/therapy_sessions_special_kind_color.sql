-- Additive only: no existing rows rewritten.
-- Existing is_special sessions keep working via app defaults (→ notsitzung / red).

ALTER TABLE public.therapy_sessions
  ADD COLUMN IF NOT EXISTS special_kind text
    CHECK (special_kind IS NULL OR special_kind IN ('notsitzung', 'sondersitzung'));

ALTER TABLE public.therapy_sessions
  ADD COLUMN IF NOT EXISTS accent_color text;

COMMENT ON COLUMN public.therapy_sessions.special_kind IS 'notsitzung | sondersitzung; NULL = standard session';
COMMENT ON COLUMN public.therapy_sessions.accent_color IS 'Optional hex accent for special sessions UI';
