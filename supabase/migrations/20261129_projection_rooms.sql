-- Palavra Viva: projeção sincronizada entre dispositivos.
-- O código de 6 dígitos permite que o computador do telão leia apenas a sala ativa.
create table if not exists public.projection_rooms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[0-9]{6}$'),
  title text not null default 'Palavra Viva',
  slides jsonb not null default '[]'::jsonb,
  slide_index integer not null default 0 check (slide_index >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.projection_rooms enable row level security;
drop policy if exists "Owners manage projection rooms" on public.projection_rooms;
create policy "Owners manage projection rooms" on public.projection_rooms
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Anyone can view active projection by code" on public.projection_rooms;
create policy "Anyone can view active projection by code" on public.projection_rooms
  for select to anon, authenticated using (active = true);
create index if not exists projection_rooms_code_active_idx on public.projection_rooms(code, active);
do $$
begin
  alter publication supabase_realtime add table public.projection_rooms;
exception when duplicate_object then null;
end $$;
