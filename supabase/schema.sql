-- RecompForge Supabase Schema (PostgreSQL + Strict RLS + Constraints + Seed Catalog)
-- Jalankan seluruh script ini di Supabase SQL Editor pada proyek baru Anda.

create extension if not exists "pgcrypto";

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.timezone('utc', pg_catalog.now());
  return new;
end;
$$;

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  weight_kg numeric(5,2) not null default 70 check (weight_kg > 0 and weight_kg <= 400),
  height_cm numeric(5,1) not null default 165 check (height_cm > 50 and height_cm <= 260),
  age integer not null default 26 check (age between 10 and 120),
  sex text not null default 'male' check (sex in ('male', 'female')),
  activity_multiplier numeric(3,2) not null default 1.55 check (activity_multiplier between 1 and 3),
  body_fat_pct numeric(4,1) check (body_fat_pct is null or (body_fat_pct between 2 and 75)),
  goal text not null default 'recomp' check (goal in ('recomp', 'cut', 'lean_bulk')),
  calorie_target integer not null default 2100 check (calorie_target between 800 and 10000),
  protein_target_g integer not null default 145 check (protein_target_g between 0 and 600),
  barbell_weight_kg numeric(4,1) not null default 20 check (barbell_weight_kg >= 0 and barbell_weight_kg <= 100),
  available_plates jsonb not null default '[20, 15, 10, 5, 2.5, 1.25]'::jsonb
    check (jsonb_typeof(available_plates) = 'array' and octet_length(available_plates::text) <= 1024),
  deload_interval_weeks integer not null default 6 check (deload_interval_weeks between 1 and 52),
  is_deload_active boolean not null default false,
  last_deload_at timestamptz,
  sound_enabled boolean not null default true,
  vibration_enabled boolean not null default true,
  schedule_mode text not null default 'calendar' check (schedule_mode in ('calendar', 'rolling')),
  weekly_schedule jsonb not null default '{"1":"20000000-0000-4000-8000-000000000001","2":"20000000-0000-4000-8000-000000000002","3":null,"4":"20000000-0000-4000-8000-000000000003","5":"20000000-0000-4000-8000-000000000004","6":"20000000-0000-4000-8000-000000000005","7":null}'::jsonb
    check (jsonb_typeof(weekly_schedule) = 'object' and octet_length(weekly_schedule::text) <= 2048),
  date_overrides jsonb not null default '{}'::jsonb
    check (jsonb_typeof(date_overrides) = 'object' and octet_length(date_overrides::text) <= 16384),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

-- 2. Exercises (katalog bawaan is_system=true + custom milik user)
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  is_system boolean not null default false,
  name text not null check (char_length(name) between 1 and 160),
  category text not null check (category in ('compound', 'isolation')),
  equipment text not null check (char_length(equipment) between 1 and 80),
  primary_muscles text[] not null default '{}',
  secondary_muscles text[] not null default '{}',
  form_cues jsonb not null default '[]'::jsonb
    check (jsonb_typeof(form_cues) = 'array' and octet_length(form_cues::text) <= 8192),
  common_mistakes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(common_mistakes) = 'array' and octet_length(common_mistakes::text) <= 8192),
  swap_ids uuid[] not null default '{}',
  default_rest_sec integer not null default 90 check (default_rest_sec between 0 and 900),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  constraint chk_exercises_owner check ((is_system = true and user_id is null) or (is_system = false and user_id is not null))
);

-- 3. Workout Templates (ULPPL Rolling)
create table if not exists public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  focus_tag text not null check (char_length(focus_tag) <= 200),
  order_index integer not null check (order_index >= 0),
  is_optional boolean not null default false,
  estimated_duration_min integer not null default 75 check (estimated_duration_min between 1 and 600),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  constraint uq_templates_user_id unique (user_id, id)
);

-- 4. Template Exercises
create table if not exists public.template_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid not null,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  order_index integer not null check (order_index >= 0),
  superset_group text check (superset_group is null or char_length(superset_group) <= 16),
  target_sets integer not null default 3 check (target_sets between 1 and 30),
  rep_min integer not null default 8 check (rep_min >= 1 and rep_min <= 100),
  rep_max integer not null default 12 check (rep_max >= rep_min and rep_max <= 100),
  target_rir_min numeric(3,1) not null default 1 check (target_rir_min >= 0 and target_rir_min <= 10),
  target_rir_max numeric(3,1) not null default 2 check (target_rir_max >= target_rir_min and target_rir_max <= 10),
  rest_seconds integer not null default 90 check (rest_seconds between 0 and 900),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  constraint fk_te_template_own foreign key (user_id, template_id)
    references public.workout_templates (user_id, id) on delete cascade
);

-- 5. Workout Sessions
create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid,
  session_name text not null check (char_length(session_name) between 1 and 120),
  started_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz check (completed_at is null or completed_at >= started_at),
  is_deload boolean not null default false,
  cardio_type text check (cardio_type is null or char_length(cardio_type) <= 80),
  cardio_minutes integer check (cardio_minutes is null or (cardio_minutes between 0 and 600)),
  cardio_incline numeric(4,1) check (cardio_incline is null or (cardio_incline between 0 and 45)),
  cardio_speed numeric(4,1) check (cardio_speed is null or (cardio_speed between 0 and 40)),
  notes text check (notes is null or char_length(notes) <= 4000),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  exercise_order_ids uuid[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  constraint uq_sessions_user_id unique (user_id, id),
  constraint fk_sessions_template_own foreign key (user_id, template_id)
    references public.workout_templates (user_id, id) on delete set null (template_id)
);

-- 6. Workout Sets
create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  set_order integer not null check (set_order >= 1),
  set_type text not null default 'working' check (set_type in ('warmup', 'working', 'dropset')),
  weight_kg numeric(6,2) not null default 0 check (weight_kg >= 0 and weight_kg <= 2000),
  reps integer not null default 0 check (reps between 0 and 1000),
  rir numeric(3,1) check (rir is null or (rir between 0 and 10)),
  is_completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  constraint fk_sets_session_own foreign key (user_id, session_id)
    references public.workout_sessions (user_id, id) on delete cascade
);

-- 7. Body Metrics
create table if not exists public.body_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_date date not null,
  weight_kg numeric(5,2) check (weight_kg is null or (weight_kg > 0 and weight_kg <= 400)),
  waist_cm numeric(5,1) check (waist_cm is null or (waist_cm > 20 and waist_cm <= 300)),
  steps integer check (steps is null or (steps >= 0 and steps <= 200000)),
  sleep_hours numeric(3,1) check (sleep_hours is null or (sleep_hours between 0 and 24)),
  calories_logged integer check (calories_logged is null or (calories_logged >= 0 and calories_logged <= 20000)),
  protein_logged_g integer check (protein_logged_g is null or (protein_logged_g >= 0 and protein_logged_g <= 1000)),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

-- 8. Session Photos (Opsional foto bukti latihan terkompresi)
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

-- Guard exercise_id ownership across tenants
create or replace function public.assert_exercise_accessible()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.exercises e
    where e.id = new.exercise_id
      and (e.is_system = true or e.user_id = new.user_id)
  ) then
    raise exception 'exercise_id not accessible for user';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_te_assert_exercise on public.template_exercises;
create trigger trg_te_assert_exercise
  before insert or update on public.template_exercises
  for each row execute function public.assert_exercise_accessible();

drop trigger if exists trg_sets_assert_exercise on public.workout_sets;
create trigger trg_sets_assert_exercise
  before insert or update on public.workout_sets
  for each row execute function public.assert_exercise_accessible();

-- Indexes
create index if not exists idx_exercises_primary_muscles_gin on public.exercises using gin (primary_muscles);
create index if not exists idx_templates_user_order on public.workout_templates (user_id, order_index);
create index if not exists idx_template_exercises_tpl_order on public.template_exercises (template_id, order_index);
create index if not exists idx_sessions_user_started on public.workout_sessions (user_id, started_at desc);
create index if not exists idx_sets_user_ex_completed on public.workout_sets (user_id, exercise_id, completed_at desc);
create index if not exists idx_sets_session on public.workout_sets (session_id, set_order);
create unique index if not exists idx_body_metrics_user_date_active
  on public.body_metrics (user_id, recorded_date)
  where deleted_at is null;
create index if not exists idx_session_photos_user_date
  on public.session_photos (user_id, recorded_date desc);

-- Server-authoritative updated_at triggers (insert & update)
drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before insert or update on public.profiles for each row execute function public.set_updated_at();

drop trigger if exists trg_exercises_updated on public.exercises;
create trigger trg_exercises_updated before insert or update on public.exercises for each row execute function public.set_updated_at();

drop trigger if exists trg_templates_updated on public.workout_templates;
create trigger trg_templates_updated before insert or update on public.workout_templates for each row execute function public.set_updated_at();

drop trigger if exists trg_template_exercises_updated on public.template_exercises;
create trigger trg_template_exercises_updated before insert or update on public.template_exercises for each row execute function public.set_updated_at();

drop trigger if exists trg_sessions_updated on public.workout_sessions;
create trigger trg_sessions_updated before insert or update on public.workout_sessions for each row execute function public.set_updated_at();

drop trigger if exists trg_sets_updated on public.workout_sets;
create trigger trg_sets_updated before insert or update on public.workout_sets for each row execute function public.set_updated_at();

drop trigger if exists trg_body_metrics_updated on public.body_metrics;
create trigger trg_body_metrics_updated before insert or update on public.body_metrics for each row execute function public.set_updated_at();

drop trigger if exists trg_session_photos_updated on public.session_photos;
create trigger trg_session_photos_updated before insert or update on public.session_photos for each row execute function public.set_updated_at();

-- Enable Row-Level Security
alter table public.profiles enable row level security;
alter table public.exercises enable row level security;
alter table public.workout_templates enable row level security;
alter table public.template_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_sets enable row level security;
alter table public.body_metrics enable row level security;
alter table public.session_photos enable row level security;

-- RLS Policies: profiles
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles_delete_own" on public.profiles for delete to authenticated using (auth.uid() = id);

-- RLS Policies: exercises
drop policy if exists "exercises_select_system_or_own" on public.exercises;
drop policy if exists "exercises_insert_own" on public.exercises;
drop policy if exists "exercises_update_own" on public.exercises;
drop policy if exists "exercises_delete_own" on public.exercises;
create policy "exercises_select_system_or_own" on public.exercises
  for select to authenticated using (is_system = true or auth.uid() = user_id);
create policy "exercises_insert_own" on public.exercises
  for insert to authenticated with check (is_system = false and auth.uid() = user_id);
create policy "exercises_update_own" on public.exercises
  for update to authenticated using (is_system = false and auth.uid() = user_id)
  with check (is_system = false and auth.uid() = user_id);
create policy "exercises_delete_own" on public.exercises
  for delete to authenticated using (is_system = false and auth.uid() = user_id);

-- RLS Policies: user-owned tables
drop policy if exists "templates_all_own" on public.workout_templates;
create policy "templates_all_own" on public.workout_templates
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "template_exercises_all_own" on public.template_exercises;
create policy "template_exercises_all_own" on public.template_exercises
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "sessions_all_own" on public.workout_sessions;
create policy "sessions_all_own" on public.workout_sessions
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "sets_all_own" on public.workout_sets;
create policy "sets_all_own" on public.workout_sets
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "body_metrics_all_own" on public.body_metrics;
create policy "body_metrics_all_own" on public.body_metrics
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "session_photos_all_own" on public.session_photos;
create policy "session_photos_all_own" on public.session_photos
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Seed Built-in System Exercises (68 rows)
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000001', null, true, 'Incline DB Press', 'compound', 'Dumbbell', ARRAY['upper_chest']::text[], ARRAY['chest','front_delts','triceps']::text[], '["Setel bangku di sudut 30° agar fokus ke dada atas tanpa bahu terlalu dominan.","Tarik belikat ke belakang & bawah (retracted + depressed) sebelum menurunkan dumbbell.","Turunkan dumbbell terkontrol 2–3 detik ke arah samping dada atas dengan siku membentuk sudut ~45°."]'::jsonb, '["Sudut bangku terlalu tegak (45°+) sehingga kerja pindah ke bahu depan.","Siku melebar 90° keluar sehingga menekan sendi bahu."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000006']::uuid[], 165) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000002', null, true, 'Barbell Bench Press', 'compound', 'Barbell', ARRAY['chest']::text[], ARRAY['upper_chest','front_delts','triceps']::text[], '["Pijak lantai kuat (leg drive), buat lengkungan punggung bawah alami dengan bokong tetap menempel.","Turunkan barbel ke garis puting/dada bawah dengan pergelangan tangan lurus.","Dorong barbel sedikit ke belakang arah bahu di fase naik untuk leverage optimal."]'::jsonb, '["Memantulkan barbel di dada.","Bahu terangkat maju saat lockout sehingga kehilangan ketegangan dada."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000005']::uuid[], 180) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000003', null, true, 'Incline Smith Press', 'compound', 'Smith Machine', ARRAY['upper_chest']::text[], ARRAY['front_delts','triceps']::text[], '["Posisikan bangku ~30° sehingga jalur bar jatuh tepat di dada atas dekat tulang selangka.","Kontrol fase turun hingga menyentuh ringan dada atas lalu dorong meledak tanpa mengunci siku keras.","Jaga lengan bawah tegak lurus lantai di posisi terbawah."]'::jsonb, '["Bangku terlalu maju atau mundur sehingga pergelangan tangan tertekuk.","Mengurangi ROM dengan berhenti jauh di atas dada."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000007']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000004', null, true, 'Flat DB Press', 'compound', 'Dumbbell', ARRAY['chest']::text[], ARRAY['front_delts','triceps']::text[], '["Gunakan sudut siku ~45° dari torso, bukan sejajar bahu.","Raih stretch dalam di bawah sejajar dada lalu dorong sedikit melengkung ke dalam tanpa membenturkan dumbbell.","Jaga kaki menapak stabil agar torso tidak bergoyang."]'::jsonb, '["Membenturkan dumbbell di puncak (kehilangan tensi).","Menurunkan beban terlalu cepat tanpa kontrol eksentrik."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000002']::uuid[], 150) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000005', null, true, 'Machine Chest Press', 'compound', 'Machine', ARRAY['chest']::text[], ARRAY['front_delts','triceps']::text[], '["Atur ketinggian kursi supaya pegangan sejajar dengan dada tengah/bawah.","Tempelkan belikat ke bantalan punggung sepanjang set.","Berhenti sesaat di titik stretch penuh sebelum mendorong."]'::jsonb, '["Bahu ikut terangkat ke depan saat mendorong beban berat.","Kursi terlalu rendah sehingga bahu depan mengambil alih."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002']::uuid[], 135) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000006', null, true, 'Incline Machine Press', 'compound', 'Machine', ARRAY['upper_chest']::text[], ARRAY['front_delts','triceps']::text[], '["Setel kursi agar pegangan mulai di garis dada atas.","Jaga dada tetap membusung dan bahu tetap di bawah.","Fokus merasakan kontraksi dada atas saat mendorong ke depan atas."]'::jsonb, '["Mengayun badan lepas dari sandaran saat mulai lelah.","Terlalu cepat mengunci siku."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000007', null, true, 'Low-to-High Cable Fly', 'isolation', 'Cable', ARRAY['upper_chest']::text[], ARRAY['front_delts']::text[], '["Pasang katrol di posisi terendah, langkahkan satu kaki ke depan untuk stabilitas.","Jaga tekukan siku konsisten (~15°) lalu sapu tangan ke atas depan setinggi dagu.","Tahan puncak kontraksi 1 detik dengan membayangkan menyatukan bisep, bukan sekadar telapak tangan."]'::jsonb, '["Menekuk dan meluruskan siku sehingga berubah menjadi gerakan press.","Beban terlalu berat sampai torso membungkuk."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000008']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000008', null, true, 'Pec Deck Fly', 'isolation', 'Machine', ARRAY['chest']::text[], ARRAY['front_delts']::text[], '["Atur kursi agar lengan sejajar dada dan siku sedikit menekuk.","Dorong melalui siku bagian dalam, bukan menggenggam pegangan terlalu kencang.","Buka lengan sampai terasa stretch dada yang nyaman tanpa bahu tertarik maju."]'::jsonb, '["Bahu maju ke depan saat lengan membuka ke belakang.","Menggunakan momentum badan untuk menutup bantalan."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000010']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000009', null, true, 'Seated Cable Chest Fly', 'isolation', 'Cable', ARRAY['chest']::text[], ARRAY['front_delts']::text[], '["Posisikan bangku di tengah mesin cable setinggi dada.","Gerakkan lengan dalam busur lebar sambil menjaga dada membusung.","Kontrol fase kembali hingga terasa regangan penuh di dada."]'::jsonb, '["Lengan terlalu turun ke pinggang sehingga dada tengah kurang kena.","Menekuk siku berlebihan saat berat."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000010']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000010', null, true, 'DB Flat Fly', 'isolation', 'Dumbbell', ARRAY['chest']::text[], ARRAY['front_delts']::text[], '["Buka lengan membentuk busur lebar dengan siku sedikit ditekuk terkunci.","Berhenti di posisi bawah saat dada terasa teregang penuh sejajar bahu.","Berhenti sedikit sebelum dumbbell menyentuh di atas agar tensi dada tetap terjaga."]'::jsonb, '["Menurunkan terlalu rendah hingga sendi bahu depan tertekan.","Menjadikannya press karena beban terlalu berat."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000009']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000011', null, true, 'Weighted Pull-Up', 'compound', 'Bodyweight', ARRAY['lats']::text[], ARRAY['mid_back','biceps','forearms']::text[], '["Mulai dari dead hang aktif: turunkan bahu (depress scapula) sebelum menekuk siku.","Tarik dada atas ke arah palang dengan membayangkan mengarahkan siku ke saku celana.","Turun penuh terkontrol 2 detik hingga lengan lurus kembali."]'::jsonb, '["Mengayun kaki (kipping) untuk melewati titik tersulit.","Setengah rep dengan tidak meluruskan lengan di bawah."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000012','10000000-0000-4000-8000-000000000013']::uuid[], 150) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000012', null, true, 'Lat Pulldown (Wide)', 'compound', 'Cable', ARRAY['lats']::text[], ARRAY['mid_back','biceps']::text[], '["Pegang bar sedikit lebih lebar dari bahu; condongkan badan sedikit ke belakang (~10–15°).","Tarik bar ke arah dada atas sambil mengarahkan siku lurus ke bawah.","Biarkan bahu sedikit terangkat di atas untuk stretch penuh pada lats."]'::jsonb, '["Mengayun punggung terlalu jauh ke belakang seperti row.","Menarik bar terlalu rendah ke perut sehingga bahu menggulung ke depan."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000018']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000013', null, true, 'Assisted Pull-Up', 'compound', 'Machine', ARRAY['lats']::text[], ARRAY['mid_back','biceps']::text[], '["Gunakan bantalan lutut seperlunya hanya untuk menjaga target rep rapi.","Busungkan dada ke arah palang dan jaga torso stabil.","Kontrol fase turun 2–3 detik agar lats bekerja maksimal."]'::jsonb, '["Bantalan memantul di bawah.","Siku ditarik ke belakang jauh melewati torso di puncak."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000012','10000000-0000-4000-8000-000000000011']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000014', null, true, 'Chest-Supported Row', 'compound', 'Machine', ARRAY['mid_back','traps']::text[], ARRAY['lats','rear_delts','biceps']::text[], '["Tempelkan dada erat pada bantalan sepanjang set untuk mencegah curang momentum.","Biarkan belikat melebar ke depan di fase stretch, lalu tarik siku ke belakang dan satukan belikat.","Tahan 0,5–1 detik di posisi kontraksi puncak."]'::jsonb, '["Mengangkat dada lepas dari bantalan saat beban berat.","Mengangkat bahu (shrugging) ke telinga."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000015','10000000-0000-4000-8000-000000000016','10000000-0000-4000-8000-000000000017']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000015', null, true, 'T-Bar Row', 'compound', 'Machine', ARRAY['mid_back','lats']::text[], ARRAY['rear_delts','biceps','lower_back']::text[], '["Jaga punggung tetap netral/lurus dengan sudut torso konsisten.","Tarik beban dengan siku mengarah ke pinggang untuk bias lats atau lebih terbuka untuk mid-back.","Kontrol penuh saat menurunkan beban hingga lengan memanjang."]'::jsonb, '["Membungkukkan punggung bawah.","Menghentak torso naik-turun di setiap repetisi."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000014','10000000-0000-4000-8000-000000000016']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000016', null, true, 'Seated Cable Row (Wide)', 'compound', 'Cable', ARRAY['mid_back','traps']::text[], ARRAY['rear_delts','lats','biceps']::text[], '["Duduk tegak dengan lutut sedikit menekuk, pegang attachment lebar setinggi dada bawah.","Buka belikat ke depan di fase awal untuk stretch punggung tengah.","Tarik ke arah sternum sambil memeras belikat tanpa mengayun badan ke belakang."]'::jsonb, '["Menggunakan ayunan pinggang berlebihan.","Menekuk pergelangan tangan saat menarik."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000014','10000000-0000-4000-8000-000000000017']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000017', null, true, 'Machine Row', 'compound', 'Machine', ARRAY['mid_back']::text[], ARRAY['lats','rear_delts','biceps']::text[], '["Setel ketinggian kursi agar pegangan mengarah ke ulu hati/perut atas.","Tarik siku lurus ke belakang dan tahan kontraksi singkat.","Jaga leher rileks tanpa mengangkat bahu."]'::jsonb, '["Memendekkan ROM sehingga belikat tidak pernah teregang penuh.","Menggunakan momentum badan."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000016','10000000-0000-4000-8000-000000000014']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000018', null, true, 'Neutral-Grip Lat Pulldown', 'compound', 'Cable', ARRAY['lats']::text[], ARRAY['biceps','mid_back']::text[], '["Gunakan pegangan netral selebar bahu, kunci paha rapat di bawah bantalan.","Arahkan siku turun di depan tubuh ke arah pinggul (bukan ke belakang).","Regangkan lats penuh di posisi puncak sebelum menarik lagi."]'::jsonb, '["Siku melebar keluar sehingga kerja pindah ke upper back.","Badan terlalu rebah ke belakang."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000019','10000000-0000-4000-8000-000000000020']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000019', null, true, 'Single-Arm Lat Pulldown', 'isolation', 'Cable', ARRAY['lats']::text[], ARRAY['biceps','forearms']::text[], '["Condongkan torso sangat sedikit ke sisi yang menarik untuk menyelaraskan serat lats.","Tarik D-handle dengan siku mengarah ke pinggul sampai sejajar torso.","Izinkan rotasi ringan pergelangan tangan ke posisi netral di bawah."]'::jsonb, '["Menarik siku jauh ke belakang pinggul.","Menggunakan beban terlalu berat sehingga bahu depan menggulung."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000018','10000000-0000-4000-8000-000000000021']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000020', null, true, 'Close-Grip Pull-Up', 'compound', 'Bodyweight', ARRAY['lats']::text[], ARRAY['biceps','forearms']::text[], '["Genggam palang netral/supinated selebar bahu.","Tarik hingga dagu melewati palang sambil menjaga siku dekat dengan rusuk.","Turun sampai lengan lurus penuh di setiap rep."]'::jsonb, '["Mengayun lutut ke depan.","Memotong ROM di bagian bawah."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000018','10000000-0000-4000-8000-000000000011']::uuid[], 135) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000021', null, true, 'Straight-Arm Pulldown', 'isolation', 'Cable', ARRAY['lats']::text[], ARRAY['rear_delts','triceps']::text[], '["Berdiri mundur 1–2 langkah, condongkan torso ~30° dengan punggung lurus.","Kunci siku sedikit menekuk lalu tekan bar ke arah paha dengan mengandalkan lats.","Naikkan lengan setinggi mungkin di atas kepala sampai lats terasa teregang."]'::jsonb, '["Menekuk siku terlalu banyak sehingga berubah menjadi triceps pushdown.","Bahu terangkat ke telinga saat posisi atas."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000022','10000000-0000-4000-8000-000000000023']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000022', null, true, 'Dumbbell Pullover', 'isolation', 'Dumbbell', ARRAY['lats']::text[], ARRAY['chest','triceps']::text[], '["Sandarkan punggung atas melintang atau sejajar bangku dengan pinggul agak rendah.","Turunkan dumbbell di belakang kepala dengan siku sedikit menekuk hingga lats teregang.","Tarik kembali hanya sampai di atas dada agar tensi lats tidak hilang."]'::jsonb, '["Menarik terlalu jauh ke atas perut di mana gravitasi tidak lagi melawan lats.","Pinggul ikut naik terlalu tinggi."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000021','10000000-0000-4000-8000-000000000023']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000023', null, true, 'Machine Pullover', 'isolation', 'Machine', ARRAY['lats']::text[], ARRAY['abs','chest']::text[], '["Sejajarkan sumbu rotasi mesin dengan sendi bahu Anda.","Dorong bantalan dengan siku ke arah pinggul dan tahan kontraksi 1 detik.","Biarkan lengan naik penuh untuk stretch lats maksimal."]'::jsonb, '["Menggunakan tangan untuk menarik pad alih-alih mendorong lewat siku.","Punggung bawah melengkung berlebihan."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000021','10000000-0000-4000-8000-000000000022']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000024', null, true, 'Overhead Press (DB)', 'compound', 'Dumbbell', ARRAY['front_delts','side_delts']::text[], ARRAY['triceps','traps']::text[], '["Setel bangku sedikit miring (75–85°), bukan tegak lurus 90° agar lebih nyaman untuk bahu.","Bawa siku sedikit maju (~30° di depan garis tubuh / scapular plane).","Turunkan dumbbell hingga menyentuh ringan dekat bahu lalu dorong vertikal stabil."]'::jsonb, '["Punggung bawah melengkung berlebihan (hyperextension).","Siku sejajar lurus ke samping sehingga bahu terjepit."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000025','10000000-0000-4000-8000-000000000026']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000025', null, true, 'Machine Shoulder Press', 'compound', 'Machine', ARRAY['front_delts','side_delts']::text[], ARRAY['triceps']::text[], '["Atur kursi sehingga pegangan sejajar dengan dagu/bahu atas saat posisi mulai.","Kencangkan core dan tempelkan punggung ke sandaran.","Turunkan terkontrol tanpa membenturkan tumpukan beban antar rep."]'::jsonb, '["Mengangkat bokong dari kursi saat beban berat.","Menjatuhkan beban terlalu cepat di fase turun."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000024','10000000-0000-4000-8000-000000000026']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000026', null, true, 'Barbell Overhead Press', 'compound', 'Barbell', ARRAY['front_delts']::text[], ARRAY['side_delts','triceps','abs']::text[], '["Kencangkan glutes dan perut agar tulang belakang tidak melengkung.","Tarik dagu sedikit ke belakang saat barbel melintas wajah lalu dorong kepala sedikit maju setelah bar lewat.","Jaga pergelangan tangan di atas siku sepanjang dorongan."]'::jsonb, '["Memakai dorongan lutut (push press) saat targetnya strict press.","Mendorong barbel melingkar jauh ke depan."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000024','10000000-0000-4000-8000-000000000025']::uuid[], 150) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000027', null, true, 'Cable Lateral Raise', 'isolation', 'Cable', ARRAY['side_delts']::text[], ARRAY['traps']::text[], '["Setel katrol setinggi pergelangan tangan/paha untuk profil resistensi terbaik di posisi bawah.","Angkat lengan menyamping sedikit ke depan (~20–30°) dengan membayangkan mendorong dinding samping, bukan mengangkat ke atas.","Berhenti sejajar bahu dan turunkan 2 detik terkontrol."]'::jsonb, '["Mengangkat bahu (shrugging) sehingga upper traps mengambil alih.","Mengayun pinggul setiap rep."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000028','10000000-0000-4000-8000-000000000029']::uuid[], 75) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000028', null, true, 'DB Lateral Raise', 'isolation', 'Dumbbell', ARRAY['side_delts']::text[], ARRAY['traps']::text[], '["Condongkan torso sangat sedikit ke depan (~10°), mulai dumbbell di samping paha.","Pimpin gerakan dengan siku dan pergelangan tangan sejajar bahu (hindari menuang teko berlebihan).","Kontrol fase turun sebelum dumbbell membentur paha."]'::jsonb, '["Memakai beban terlalu berat hingga siku tertekuk 90° dan badan mengayun.","Mengangkat terlalu tinggi di atas garis bahu."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000027','10000000-0000-4000-8000-000000000029']::uuid[], 75) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000029', null, true, 'Machine Lateral Raise', 'isolation', 'Machine', ARRAY['side_delts']::text[], ARRAY['traps']::text[], '["Sejajarkan sendi bahu dengan poros mesin.","Dorong bantalan lewat siku luar hingga sejajar bahu.","Tahan 0,5 detik di puncak lalu turunkan perlahan."]'::jsonb, '["Duduk terlalu rendah sehingga bantalan menekan leher/traps.","Memantul di posisi bawah."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000027','10000000-0000-4000-8000-000000000028']::uuid[], 75) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000030', null, true, 'Reverse Pec Deck', 'isolation', 'Machine', ARRAY['rear_delts']::text[], ARRAY['mid_back','traps']::text[], '["Gunakan pegangan netral atau pronated dengan siku hampir lurus dan bahu tetap turun.","Sapu lengan ke samping belakang (bukan menyatukan belikat penuh) untuk mengisolasi rear delt.","Berhenti saat lengan sejajar garis punggung agar mid-back tidak mendominasi."]'::jsonb, '["Menyatukan belikat terlalu keras di belakang sehingga traps mengambil alih.","Beban terlalu berat membuat kepala maju."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000031','10000000-0000-4000-8000-000000000032']::uuid[], 75) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000031', null, true, 'Cable Face Pull', 'isolation', 'Cable', ARRAY['rear_delts','mid_back']::text[], ARRAY['traps']::text[], '["Pasang tali (rope) setinggi dahi/mata, pegang dengan ibu jari mengarah ke belakang.","Tarik tali menuju dahi sambil membuka tangan ke luar dan memutar bahu keluar.","Tahan 1 detik di posisi pose double-biceps sebelum meluruskan lengan penuh."]'::jsonb, '["Menarik ke arah dada dengan siku ke bawah (berubah jadi row).","Melangkah mundur dengan momentum pinggang."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000030','10000000-0000-4000-8000-000000000032']::uuid[], 75) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000032', null, true, 'Bent-Over DB Rear Raise', 'isolation', 'Dumbbell', ARRAY['rear_delts']::text[], ARRAY['mid_back']::text[], '["Engsel pinggul hingga torso hampir sejajar lantai (atau topang dada di bangku miring).","Angkat dumbbell ke samping sedikit mengarah ke belakang dengan siku hampir lurus.","Kontrol tempo turun tanpa membiarkan dumbbell mengayun di bawah."]'::jsonb, '["Mengayunkan torso atas-bawah.","Menarik beban dengan momentum siku."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000030','10000000-0000-4000-8000-000000000031']::uuid[], 75) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000033', null, true, 'Incline DB Curl', 'isolation', 'Dumbbell', ARRAY['biceps']::text[], ARRAY['forearms']::text[], '["Setel bangku 45–60°, biarkan lengan menggantung vertikal di belakang garis torso.","Kunci posisi siku tetap diam di tempat; putar telapak tangan ke atas saat menekuk.","Turunkan hingga lengan lurus penuh untuk memanfaatkan stretch maksimal."]'::jsonb, '["Memajukan siku ke depan saat mengangkat beban.","Tidak menurunkan lengan hingga lurus penuh."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000034','10000000-0000-4000-8000-000000000035']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000034', null, true, 'Bayesian Cable Curl', 'isolation', 'Cable', ARRAY['biceps']::text[], ARRAY['forearms']::text[], '["Berdiri membelakangi katrol rendah 1–2 langkah agar lengan tertarik sedikit ke belakang tubuh.","Jaga bahu turun dan siku tidak bergeser jauh ke depan saat menekuk.","Kontrol penuh fase kembali sampai lengan lurus."]'::jsonb, '["Membungkukkan bahu ke depan saat rep berat.","Terlalu jauh dari tiang kabel sehingga bahu tidak nyaman."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000033','10000000-0000-4000-8000-000000000037']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000035', null, true, 'EZ-Bar Curl', 'isolation', 'Barbell', ARRAY['biceps']::text[], ARRAY['forearms']::text[], '["Berdiri stabil dengan siku menempel ringan di sisi rusuk.","Tekuk lengan hingga kontraksi penuh tanpa mengangkat bahu atau memajukan siku terlalu jauh.","Turunkan barbel terkontrol 2 detik."]'::jsonb, '["Mengayun punggung bawah untuk memulai gerakan.","Menggeliatkan pergelangan tangan ke belakang."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000036','10000000-0000-4000-8000-000000000037']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000036', null, true, 'Preacher Curl', 'isolation', 'Barbell', ARRAY['biceps']::text[], ARRAY['forearms']::text[], '["Tempelkan ketiak dan lengan atas rapat ke bantalan miring.","Turunkan beban terkontrol hingga hampir lurus tanpa menghentak sendi siku di dasar.","Berhenti di ~110° di atas (tepat sebelum beban terasa \"ringan\" di vertikal)."]'::jsonb, '["Mengangkat bokong dari bangku saat rep berat.","Menjatuhkan beban cepat di seperempat bawah."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000037','10000000-0000-4000-8000-000000000035']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000037', null, true, 'Cable Curl', 'isolation', 'Cable', ARRAY['biceps']::text[], ARRAY['forearms']::text[], '["Gunakan straight bar atau EZ attachment di katrol bawah.","Jaga siku di samping tubuh dengan tensi konstan dari bawah hingga puncak.","Tahan puncak 0,5 detik sebelum menurunkan perlahan."]'::jsonb, '["Berdiri terlalu dekat sehingga beban menyentuh stack.","Mengayun bahu ke belakang."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000036','10000000-0000-4000-8000-000000000035']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000038', null, true, 'Hammer Curl', 'isolation', 'Dumbbell', ARRAY['forearms','biceps']::text[], '{}'::text[], '["Pegang dumbbell dengan telapak menghadap ke dalam (netral) sepanjang gerakan.","Tekuk siku ke atas menjaga bahu tetap tenang dan punggung tegak.","Turunkan terkontrol tanpa memantul di pinggul."]'::jsonb, '["Mengayun dumbbell secara bergantian terlalu cepat.","Memutar pergelangan tangan di tengah set."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000039','10000000-0000-4000-8000-000000000040']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000039', null, true, 'Rope Cable Hammer Curl', 'isolation', 'Cable', ARRAY['forearms','biceps']::text[], '{}'::text[], '["Pasang tali pada katrol bawah, genggam netral.","Tarik tali ke arah bahu tanpa membiarkan siku mundur atau maju berlebihan.","Rasakan tensi stabil hingga lengan lurus kembali."]'::jsonb, '["Membungkuk ke depan mengikuti tarikan kabel.","Menyentakkan pinggang di awal rep."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000038','10000000-0000-4000-8000-000000000040']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000040', null, true, 'Cross-Body Hammer Curl', 'isolation', 'Dumbbell', ARRAY['forearms','biceps']::text[], '{}'::text[], '["Tekuk dumbbell menyilang ke arah bahu berlawanan sambil mempertahankan grip netral.","Kontrol tempo turun di garis yang sama.","Bergantian kiri dan kanan dengan tempo rapi."]'::jsonb, '["Memutar torso mengikuti arah lengan.","Siku terlalu naik ke depan dada."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000038','10000000-0000-4000-8000-000000000039']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000041', null, true, 'Triceps Pushdown', 'isolation', 'Cable', ARRAY['triceps']::text[], '{}'::text[], '["Kunci siku di samping tubuh sedikit di depan garis pinggul.","Tekuk siku penuh ke atas di fase naik agar triceps mendapat stretch penuh sebelum menekan turun.","Kunci siku kuat di bawah selama 0,5 detik."]'::jsonb, '["Membiarkan siku maju-mundur seperti gerakan pullover.","Membungkukkan badan ke atas bar untuk menekan beban berat."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000042','10000000-0000-4000-8000-000000000043']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000042', null, true, 'Rope Triceps Pushdown', 'isolation', 'Cable', ARRAY['triceps']::text[], '{}'::text[], '["Condongkan tubuh sangat sedikit ke depan agar tali bebas bergerak.","Tekan ke bawah sambil sedikit memisahkan ujung tali di posisi bawah hingga lengan lurus.","Biarkan tangan naik tinggi setinggi dada atas di fase eksentrik."]'::jsonb, '["Hanya menggerakkan lengan di seperempat bawah.","Bahu menggulung ke depan di akhir gerakan."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000041','10000000-0000-4000-8000-000000000043']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000043', null, true, 'Machine Dip', 'compound', 'Machine', ARRAY['triceps']::text[], ARRAY['chest','front_delts']::text[], '["Duduk tegak (untuk bias triceps) dan jaga siku mengarah lurus ke belakang.","Turunkan pegangan hingga lengan atas sejajar lantai atau sudut siku ~90°.","Dorong ke bawah sampai lengan lurus tanpa mengangkat bahu ke telinga."]'::jsonb, '["Bahu terangkat naik di posisi terbawah.","Condong terlalu depan kalau fokusnya isolasi triceps."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000042','10000000-0000-4000-8000-000000000041']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000044', null, true, 'Overhead Cable Triceps Extension', 'isolation', 'Cable', ARRAY['triceps']::text[], '{}'::text[], '["Setel katrol setinggi pinggul/perut, menghadap menjauh dengan satu kaki maju.","Biarkan siku mengarah ke depan-atas dengan peregangan dalam di belakang kepala.","Ekstensikan lengan ke depan-atas tanpa menggeser bahu."]'::jsonb, '["Siku melebar keluar berlebihan.","Punggung bawah melengkung karena beban terlalu berat."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000045','10000000-0000-4000-8000-000000000046']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000045', null, true, 'Skullcrusher (EZ-Bar)', 'isolation', 'Barbell', ARRAY['triceps']::text[], '{}'::text[], '["Condongkan lengan atas sedikit ke belakang (~15° melewati vertikal) agar tensi tetap ada di puncak.","Turunkan bar ke belakang dahi/puncak kepala untuk stretch long-head triceps lebih baik.","Dorong kembali tanpa mengubah sudut bahu."]'::jsonb, '["Siku terlalu melebar ke samping.","Lengan berhenti tegak lurus lantai di mana beban terasa hilang."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000044','10000000-0000-4000-8000-000000000046']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000046', null, true, 'Single-Arm DB Overhead Ext.', 'isolation', 'Dumbbell', ARRAY['triceps']::text[], '{}'::text[], '["Duduk di bangku bersandaran pendek, arahkan siku sedikit maju dalam bidang skapula.","Turunkan dumbbell sedalam mungkin di belakang kepala dengan kontrol penuh.","Ekstensikan lengan ke atas lurus."]'::jsonb, '["Membiarkan siku jatuh ke samping luar.","Leher terdorong ke depan menghindari dumbbell."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000044','10000000-0000-4000-8000-000000000045']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000047', null, true, 'Back Squat', 'compound', 'Barbell', ARRAY['quads','glutes']::text[], ARRAY['lower_back','abs']::text[], '["Ambil napas dalam ke perut (bracing) sebelum menekuk lutut dan pinggul bersamaan.","Arahkan lutut searah ujung jari kaki; turunkan minimal hingga paha sejajar lantai.","Dorong lantai merata lewat seluruh telapak kaki saat berdiri."]'::jsonb, '["Tumit terangkat dari lantai (butuh ankle mobility atau heel elevation).","Pinggul naik lebih cepat dari dada di awal fase berdiri (good-morning squat)."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000048','10000000-0000-4000-8000-000000000049']::uuid[], 180) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000048', null, true, 'Hack Squat', 'compound', 'Machine', ARRAY['quads']::text[], ARRAY['glutes']::text[], '["Letakkan kaki sedikit lebih rendah di platform untuk memaksimalkan tekukan lutut (bias quads).","Tempelkan punggung bawah dan bokong rapat ke bantalan sepanjang gerakan.","Turun sedalam mungkin sampai hamstring menyentuh betis bila mobilitas mengizinkan."]'::jsonb, '["Mengangkat bokong dari bantalan di posisi paling bawah.","Mengunci lutut keras dengan hentakan di atas."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000047','10000000-0000-4000-8000-000000000049','10000000-0000-4000-8000-000000000055']::uuid[], 165) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000049', null, true, 'Smith Machine Squat', 'compound', 'Smith Machine', ARRAY['quads','glutes']::text[], ARRAY['abs']::text[], '["Letakkan kaki sedikit di depan garis bar (sekitar 15–25 cm) agar torso bisa lebih tegak.","Turun penuh dengan tempo terkontrol 2–3 detik.","Jaga lutut stabil searah jari kaki."]'::jsonb, '["Menaruh kaki tepat di bawah bar seperti free squat sehingga punggung bawah tertekan.","Memotong kedalaman squat."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000048','10000000-0000-4000-8000-000000000047']::uuid[], 150) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000050', null, true, 'Romanian Deadlift (RDL)', 'compound', 'Barbell', ARRAY['hamstrings','glutes']::text[], ARRAY['lower_back','forearms']::text[], '["Tekuk lutut sedikit (~15°) lalu kunci sudut lutut tersebut sepanjang set.","Dorong pinggul lurus ke belakang sambil menjaga barbel menempel dekat paha/tulang kering.","Berhenti saat pinggul berhenti mundur (biasanya pertengahan tulang kering), lalu dorong pinggul maju."]'::jsonb, '["Terus menurunkan barbel dengan membungkukkan punggung bawah setelah pinggul mentok.","Barbel menjauh dari kaki."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000051','10000000-0000-4000-8000-000000000052']::uuid[], 165) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000051', null, true, 'Dumbbell RDL', 'compound', 'Dumbbell', ARRAY['hamstrings','glutes']::text[], ARRAY['lower_back','forearms']::text[], '["Tahan dumbbell di depan-samping paha dengan bahu terkunci ke belakang.","Dorong pinggul ke belakang seperti menutup pintu mobil dengan bokong.","Fokus pada regangan hamstring sebelum mengencangkan glutes untuk berdiri."]'::jsonb, '["Menjadikannya squat dengan menekuk lutut terlalu banyak.","Melihat cermin ke atas sehingga leher mendongak."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000050','10000000-0000-4000-8000-000000000052']::uuid[], 150) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000052', null, true, 'Stiff-Leg Deadlift', 'compound', 'Barbell', ARRAY['hamstrings','glutes']::text[], ARRAY['lower_back']::text[], '["Mulai tiap rep dengan menyentuh lantai ringan atau berhenti di ROM terdalam dengan lutut nyaris lurus.","Jaga punggung tetap rata dan bracing perut kuat sebelum menarik.","Kontrol fase turun perlahan untuk memaksimalkan ketegangan hamstring."]'::jsonb, '["Menarik dengan punggung melengkung bulat.","Memantulkan piringan di lantai."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000050','10000000-0000-4000-8000-000000000051']::uuid[], 180) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000053', null, true, 'Leg Press', 'compound', 'Machine', ARRAY['quads']::text[], ARRAY['glutes']::text[], '["Taruh kaki di bagian tengah-bawah platform selebar bahu untuk memaksimalkan kerja quads.","Genggam pegangan samping kuat agar pinggul terkunci ke kursi.","Turunkan sled hingga sudut lutut sangat dalam tanpa membuat pinggul bawah terangkat."]'::jsonb, '["Bokong terangkat dari bantalan (menyebabkan tekukan berbahaya di punggung bawah).","Menaruh tangan di atas lutut untuk membantu mendorong."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000054','10000000-0000-4000-8000-000000000055']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000054', null, true, 'Bulgarian Split Squat', 'compound', 'Dumbbell', ARRAY['quads','glutes']::text[], ARRAY['abs']::text[], '["Ambil jarak langkah sedang; condongkan torso sedikit ke depan untuk stabilitas & aktivasi glute/quad.","Turunkan pinggul lurus ke bawah-sedikit ke belakang sampai lutut belakang mendekati lantai.","Dorong lewat tumit dan bagian tengah telapak kaki depan."]'::jsonb, '["Berdiri di satu garis lurus seperti meniti tali sehingga mudah goyah.","Terlalu bertumpu pada kaki belakang."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000053','10000000-0000-4000-8000-000000000057']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000055', null, true, 'Pendulum Squat', 'compound', 'Machine', ARRAY['quads']::text[], ARRAY['glutes']::text[], '["Manfaatkan lintasan lengkung mesin untuk mendapatkan tekukan lutut penuh.","Turun perlahan ke stopper bawah dengan tumit tetap menapak.","Dorong naik lancar menjaga tensi konstan di quads."]'::jsonb, '["Mengangkat tumit dari platform.","Beban terlalu berat sampai lutut goyah ke dalam (valgus)."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000048','10000000-0000-4000-8000-000000000053']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000056', null, true, 'Leg Press (Kaki Tinggi)', 'compound', 'Machine', ARRAY['glutes','hamstrings']::text[], ARRAY['quads']::text[], '["Posisikan kaki di bagian atas platform agar sudut tekukan pinggul lebih besar.","Dorong melalui tumit sambil menjaga punggung bawah tetap menempel bantalan.","Turunkan dalam-dalam untuk memaksimalkan regangan glutes."]'::jsonb, '["Mengangkat punggung bawah saat sled turun.","Mengunci lutut penuh di puncak."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000057','10000000-0000-4000-8000-000000000058']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000057', null, true, 'Walking Lunges', 'compound', 'Dumbbell', ARRAY['glutes','quads']::text[], ARRAY['hamstrings','abs']::text[], '["Ambil langkah sedang-lebar untuk bias glutes & hamstring, jaga tubuh condong sedikit ke depan.","Sentuhkan ringan atau dekatkan lutut belakang ke lantai tanpa membentur keras.","Dorong tubuh maju memakai kaki depan."]'::jsonb, '["Langkah terlalu sempit hingga lutut sakit.","Melangkah terlalu cepat tanpa keseimbangan."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000056','10000000-0000-4000-8000-000000000054']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000058', null, true, 'Barbell / Machine Hip Thrust', 'compound', 'Barbell', ARRAY['glutes']::text[], ARRAY['hamstrings']::text[], '["Sandarkan ujung bawah belikat pada bangku; arahkan tulang kering tegak lurus lantai di posisi puncak.","Lipat dagu ke dada (tatap lurus ke depan) dan tahan tulang rusuk turun agar punggung tidak melengkung.","Peras glutes kuat selama 1 detik di posisi horizontal."]'::jsonb, '["Menggunakan punggung bawah untuk memaksa naik lebih tinggi.","Kaki terlalu jauh ke depan (hamstring mengambil alih) atau terlalu dekat (quads dominan)."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000056','10000000-0000-4000-8000-000000000057']::uuid[], 120) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000059', null, true, 'Seated Leg Curl', 'isolation', 'Machine', ARRAY['hamstrings']::text[], ARRAY['calves']::text[], '["Kunci bantalan paha rapat; posisi duduk memberi peregangan hamstring lebih optimal.","Condongkan torso sedikit ke depan bila perlu untuk menambah stretch di pangkal hamstring.","Tarik tumit penuh ke bawah kursi lalu tahan 2 detik saat kembali naik."]'::jsonb, '["Memendekkan gerakan di akhir agar stack tidak berisik.","Paha terangkat karena bantalan kurang ketat."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000060']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000060', null, true, 'Lying Leg Curl', 'isolation', 'Machine', ARRAY['hamstrings']::text[], ARRAY['calves']::text[], '["Tekan tulang panggul ke bangku dengan mengencangkan glutes ringan agar pinggul tidak terangkat.","Sejajarkan sendi lutut dengan poros mesin.","Tarik bantalan ke arah bokong lalu turunkan terkontrol hingga kaki hampir lurus."]'::jsonb, '["Mengangkat pinggul dari bantalan saat mulai lelah.","Memantulkan beban di posisi bawah."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000059']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000061', null, true, 'Leg Extension', 'isolation', 'Machine', ARRAY['quads']::text[], '{}'::text[], '["Setel sandaran agak ke belakang untuk peregangan lebih baik pada rectus femoris.","Pegangan samping ditarik kuat untuk mengunci pinggul di kursi.","Luruskan penuh dan tahan 0,5 detik di puncak, lalu turunkan perlahan."]'::jsonb, '["Menendang beban terlalu cepat dengan momentum.","Bokong ikut terangkat saat ekstensi."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000062','10000000-0000-4000-8000-000000000053']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000062', null, true, 'Assisted Sissy Squat', 'isolation', 'Bodyweight', ARRAY['quads']::text[], '{}'::text[], '["Pegang tiang ringan untuk keseimbangan; jaga garis lurus dari lutut hingga bahu.","Dorong lutut sejauh mungkin ke depan sambil tumit terangkat.","Rasakan regangan dalam di seluruh paha depan."]'::jsonb, '["Menekuk pinggul ke belakang seperti squat biasa.","Turun terlalu cepat tanpa kontrol."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000061']::uuid[], 90) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000063', null, true, 'Standing Calf Raise', 'isolation', 'Machine', ARRAY['calves']::text[], '{}'::text[], '["Turunkan tumit serendah mungkin dan PAUSE 1–2 detik penuh di posisi stretch bawah.","Dorong naik lewat pangkal jempol dan jari kaki hingga jinjit penuh.","Jaga lutut hampir lurus (sedikit lembut, jangan menekuk)."]'::jsonb, '["Memantul cepat memanfaatkan elastisitas tendon Achilles.","Menggerakkan hanya setengah atas ROM."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000065','10000000-0000-4000-8000-000000000064']::uuid[], 75) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000064', null, true, 'Seated Calf Raise', 'isolation', 'Machine', ARRAY['calves']::text[], '{}'::text[], '["Pause 1–2 detik penuh di posisi stretch terbawah pada setiap repetisi.","Naikkan perlahan dan tahan kontraksi puncak 1 detik.","Fokus penuh pada gerakan pergelangan kaki."]'::jsonb, '["Memantul seperti pegas di bagian bawah.","Membantu angkatan dengan pinggul/torso."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000063','10000000-0000-4000-8000-000000000065']::uuid[], 75) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000065', null, true, 'Leg-Press Calf Raise', 'isolation', 'Machine', ARRAY['calves']::text[], '{}'::text[], '["Taruh ujung bola telapak kaki di bibir terbawah platform dengan kunci pengaman tetap siaga.","Jaga lutut nyaris lurus sepanjang set dan pause di stretch penuh bawah.","Dorong penuh melalui pergelangan kaki."]'::jsonb, '["Menekuk lutut untuk membantu mendorong beban berat.","Ujung kaki terlalu tipis menapak sehingga berisiko terpeleset."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000063','10000000-0000-4000-8000-000000000064']::uuid[], 75) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000066', null, true, 'Hanging Leg Raise', 'isolation', 'Bodyweight', ARRAY['abs']::text[], ARRAY['forearms']::text[], '["Mulai dari posisi menggantung stabil (pakai strap bila grip cepat lelah).","Kunci gerakan inti: gulung tulang panggul ke atas menuju tulang rusuk (posterior pelvic tilt), bukan sekadar mengangkat kaki lurus.","Turunkan kaki perlahan tanpa mengayun tubuh ke belakang."]'::jsonb, '["Hanya menekuk pinggul (hip flexor) tanpa menggulung tulang belakang bawah.","Menggunakan ayunan tubuh seperti bandul."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000067','10000000-0000-4000-8000-000000000068']::uuid[], 75) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000067', null, true, 'Cable Crunch', 'isolation', 'Cable', ARRAY['abs']::text[], '{}'::text[], '["Berlutut 1 meter dari katrol atas, kunci tali di samping pelipis/dahi.","Jaga pinggul diam di tempat dan gulung tulang rusuk ke arah panggul seperti huruf C.","Buka punggung sedikit ke atas di fase naik untuk peregangan otot perut."]'::jsonb, '["Duduk turun ke tumit (gerakan hip hinge) sehingga pinggul yang bekerja.","Menarik tali dengan tangan/lengan."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000068','10000000-0000-4000-8000-000000000066']::uuid[], 75) on conflict (id) do nothing;
insert into public.exercises (id, user_id, is_system, name, category, equipment, primary_muscles, secondary_muscles, form_cues, common_mistakes, swap_ids, default_rest_sec) values ('10000000-0000-4000-8000-000000000068', null, true, 'Ab Wheel Rollout', 'isolation', 'Bodyweight', ARRAY['abs']::text[], ARRAY['lats','lower_back']::text[], '["Kencangkan glutes & tarik pusar ke dalam (hollow body) sebelum mendorong roda maju.","Dorong sejauh mungkin selama punggung bawah tetap rata dan tidak melengkung turun.","Tarik kembali dengan mengencangkan perut, bukan menarik dengan pinggul."]'::jsonb, '["Punggung bawah melengkung jatuh ke lantai di posisi terjauh.","Hanya mengayun bokong ke belakang."]'::jsonb, ARRAY['10000000-0000-4000-8000-000000000067','10000000-0000-4000-8000-000000000066']::uuid[], 75) on conflict (id) do nothing;
