alter table public.projection_rooms
  add column if not exists viewer_token uuid not null default gen_random_uuid();

create unique index if not exists projection_rooms_viewer_token_uidx
  on public.projection_rooms(viewer_token);
