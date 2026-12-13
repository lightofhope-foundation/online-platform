-- Additive: Notion source channel for EG „Meine Leads“ filters.
ALTER TABLE public.notion_pipeline_contacts
  ADD COLUMN IF NOT EXISTS source_channel text;

COMMENT ON COLUMN public.notion_pipeline_contacts.source_channel IS
  'bark | google | meta — Notion source DB for RP lead lists';

ALTER TABLE public.notion_pipeline_contacts
  DROP CONSTRAINT IF EXISTS notion_pipeline_contacts_source_channel_check;

ALTER TABLE public.notion_pipeline_contacts
  ADD CONSTRAINT notion_pipeline_contacts_source_channel_check
  CHECK (
    source_channel IS NULL
    OR source_channel IN ('bark', 'google', 'meta')
  );
