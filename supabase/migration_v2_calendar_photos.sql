-- RecompForge v2 Migration: Kalender Mingguan & Foto Bukti Latihan (Opsional)
-- Aman dijalankan berulang kali (idempotent) di Supabase SQL Editor.

alter table public.profiles
  add column if not exists schedule_mode text not null default 'calendar'
    check (schedule_mode in ('calendar', 'rolling')),
  add column if not exists weekly_schedule jsonb not null default '{"1":"20000000-0000-4000-8000-000000000001","2":"20000000-0000-4000-8000-000000000002","3":null,"4":"20000000-0000-4000-8000-000000000003","5":"20000000-0000-4000-8000-000000000004","6":"20000000-0000-4000-8000-000000000005","7":null}'::jsonb
    check (jsonb_typeof(weekly_schedule) = 'object' and octet_length(weekly_schedule::text) <= 2048),
  add column if not exists date_overrides jsonb not null default '{}'::jsonb
    check (jsonb_typeof(date_overrides) = 'object' and octet_length(date_overrides::text) <= 16384);

create table if not exists public.session_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid,
  recorded_date date not null,
  caption text check (caption is null or char_length(caption) <= 240),
  mime_type text not null default 'image/jpeg' check (mime_type in ('image/jpeg', 'image/webp')),
  data_url text not null check (octet_length(data_url) <= 700000 and data_url ~ '^data:image/(jpeg|webp);base64,[A-Za-z0-9+/=]+$'),
  width integer not null check (width between 1 and 4096),
  height integer not null check (height between 1 and 4096),
  size_bytes integer not null check (size_bytes between 1 and 700000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  constraint fk_session_photos_session_own
    foreign key (user_id, session_id)
    references public.workout_sessions (user_id, id)
    on delete set null (session_id)
);

-- Pastikan constraint FK dan format data_url ikut terpasang bila tabel sudah dibuat versi sebelumnya
do $$
begin
  alter table public.session_photos
    add constraint fk_session_photos_session_own
    foreign key (user_id, session_id)
    references public.workout_sessions (user_id, id)
    on delete set null (session_id);
exception when duplicate_object then null;
end $$;

do $$
begin
  alter table public.session_photos
    add constraint chk_session_photos_data_url_mime
    check (data_url ~ '^data:image/(jpeg|webp);base64,[A-Za-z0-9+/=]+$');
exception when duplicate_object then null;
end $$;

create index if not exists idx_session_photos_user_date
  on public.session_photos (user_id, recorded_date desc);

drop trigger if exists trg_session_photos_updated on public.session_photos;
create trigger trg_session_photos_updated
  before insert or update on public.session_photos
  for each row execute function public.set_updated_at();

alter table public.session_photos enable row level security;

drop policy if exists "session_photos_all_own" on public.session_photos;
create policy "session_photos_all_own" on public.session_photos
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
