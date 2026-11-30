-- Palavra Viva: agenda e pastas do usuário
-- Execute no SQL Editor do projeto Supabase antes de usar estas áreas.

create table if not exists public.sermon_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  color text not null default '#c9a45e',
  created_at timestamptz not null default now()
);

create table if not exists public.preaching_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  starts_at timestamptz not null,
  location text not null default '',
  sermon_id uuid null references public.sermons(id) on delete set null,
  reminder_minutes integer not null default 60 check (reminder_minutes in (0, 60, 1440)),
  notes text not null default '',
  created_at timestamptz not null default now()
);

alter table public.sermon_folders enable row level security;
alter table public.preaching_events enable row level security;

drop policy if exists "Users manage their own sermon folders" on public.sermon_folders;
create policy "Users manage their own sermon folders"
  on public.sermon_folders for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their own preaching events" on public.preaching_events;
create policy "Users manage their own preaching events"
  on public.preaching_events for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists sermon_folders_user_idx on public.sermon_folders(user_id);
create index if not exists preaching_events_user_start_idx on public.preaching_events(user_id, starts_at);

-- Permite organizar cada mensagem em uma pasta. Ao excluir a pasta,
-- a mensagem permanece salva e volta para "Sem pasta".
alter table public.sermons
  add column if not exists folder_id uuid
  references public.sermon_folders(id) on delete set null;

create index if not exists sermons_user_folder_idx
  on public.sermons(user_id, folder_id);
