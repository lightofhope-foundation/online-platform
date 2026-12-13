-- Team-Steckbrief: Profilbild (Bunny) + Unterzeile auf Team-Karten
alter table public.profiles
  add column if not exists team_profile_photo_url text,
  add column if not exists team_tagline text;

comment on column public.profiles.team_profile_photo_url is
  'Öffentliche CDN-URL, Ordner Online-Plattform/team/{vorname-nachname}/';
comment on column public.profiles.team_tagline is
  'Kurzzeile unter dem Namen auf der Team-Übersicht (z. B. Lichtbringer Erstkontakt)';