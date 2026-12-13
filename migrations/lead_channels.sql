-- Manuelle Lead-Kanäle (Bark/Google/Meta + eigene, z. B. Empfehlung)
create table if not exists public.lead_channels (
  slug text primary key,
  label text not null,
  builtin boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  constraint lead_channels_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  constraint lead_channels_label_len check (char_length(label) between 1 and 60)
);

insert into public.lead_channels (slug, label, builtin, sort_order)
values
  ('bark', 'Bark', true, 1),
  ('google', 'Google Ads', true, 2),
  ('meta', 'Meta', true, 3)
on conflict (slug) do nothing;

alter table public.lead_channels enable row level security;

drop policy if exists lead_channels_select_authenticated on public.lead_channels;
create policy lead_channels_select_authenticated
  on public.lead_channels
  for select
  to authenticated
  using (true);

comment on table public.lead_channels is 'Lead-Kanäle. Schreiben nur über Service-Role.';
