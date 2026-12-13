alter table public.profiles
  add column if not exists therapy_slot_capacity integer,
  add column if not exists therapy_slot_notes text;

comment on column public.profiles.therapy_slot_capacity is
  'Max. aktive Therapieplätze; Anzeige z. B. 10/12';
comment on column public.profiles.therapy_slot_notes is
  'Kurzer Hinweis auf der Therapieplätze-Karte';