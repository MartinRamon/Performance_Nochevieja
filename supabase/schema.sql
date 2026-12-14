-- =====================================================================
-- Bingo de Nochevieja — esquema de Supabase
-- Ejecutar completo en: Supabase > SQL Editor > New query > Run.
-- Es idempotente en lo posible (se puede volver a ejecutar).
-- Después: añadir el correo del administrador en public.admins (ver final).
-- =====================================================================

-- ---------- Administradores ----------
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security; -- sin políticas: solo SQL Editor

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and exists (
       select 1 from public.admins a
       where lower(a.email) = lower(auth.jwt() ->> 'email')
     );
$$;

-- ---------- Tablas ----------
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  upload_code text not null check (char_length(upload_code) between 4 and 20),
  uploads_open boolean not null default true,
  frozen boolean not null default false,
  card_seed text,
  num_cards int not null default 0 check (num_cards between 0 and 999),
  card_categories jsonb,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  sort int not null default 0,
  unique (event_id, name)
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  kind text not null check (kind in ('image', 'video', 'audio', 'text')),
  title text not null check (char_length(title) between 1 and 60),
  text_content text check (text_content is null or char_length(text_content) between 1 and 280),
  storage_path text,
  thumb_path text,
  mime text,
  size_bytes bigint,
  duration_s real,
  clip_start real,
  clip_end real,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  uploader_id uuid,
  uploader_name text check (uploader_name is null or char_length(uploader_name) <= 40),
  created_at timestamptz not null default now(),
  constraint items_text_kind check ((kind = 'text') = (text_content is not null)),
  constraint items_media_path check (kind = 'text' or storage_path is not null),
  constraint items_clip check (clip_start is null or clip_end is null or clip_end > clip_start)
);
create index if not exists items_event_idx on public.items(event_id);
create index if not exists items_uploader_idx on public.items(event_id, uploader_id);

create table if not exists public.cards (
  event_id uuid not null references public.events(id) on delete cascade,
  number int not null,
  player_name text check (player_name is null or char_length(player_name) <= 40),
  channel text check (channel in ('digital', 'impreso')),
  claimed_at timestamptz,
  primary key (event_id, number)
);

-- ---------- Permisos de tabla ----------
-- Desde el 30/05/2026 Supabase no concede permisos automáticos sobre las tablas
-- nuevas de "public" (changelog 45329). Se conceden explícitamente al rol
-- "authenticated"; las reglas RLS de abajo limitan el acceso real a los
-- administradores. "anon" no recibe permisos de tabla: el acceso público
-- pasa únicamente por las funciones de más abajo. "admins" no se expone.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.events, public.categories, public.items, public.cards to authenticated;
revoke all on public.admins from anon, authenticated;

-- ---------- RLS: acceso directo solo para administradores ----------
alter table public.events enable row level security;
alter table public.categories enable row level security;
alter table public.items enable row level security;
alter table public.cards enable row level security;

drop policy if exists admin_all on public.events;
create policy admin_all on public.events for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_all on public.categories;
create policy admin_all on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_all on public.items;
create policy admin_all on public.items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_all on public.cards;
create policy admin_all on public.cards for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- Funciones públicas (el acceso público pasa solo por aquí) ----------

-- Datos necesarios para dibujar cartones. La semilla de cartones es pública;
-- el orden del bombo NO se deriva de ella (se genera en la pantalla anfitrión).
create or replace function public.get_public_event(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  select jsonb_build_object(
    'slug', e.slug, 'name', e.name, 'frozen', e.frozen, 'card_seed', e.card_seed,
    'num_cards', e.num_cards, 'card_categories', e.card_categories)
  into r from public.events e where e.slug = p_slug;
  if r is null then raise exception 'Evento no encontrado'; end if;
  return r;
end $$;

create or replace function public.get_upload_context(p_slug text, p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.events;
begin
  select * into e from public.events where slug = p_slug;
  if e.id is null or upper(e.upload_code) <> upper(p_code) then
    raise exception 'Evento o código incorrecto';
  end if;
  return jsonb_build_object(
    'event_name', e.name,
    'uploads_open', e.uploads_open,
    'max_clip_seconds', coalesce((e.settings ->> 'maxClipSeconds')::int, 20),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort, c.name)
      from public.categories c where c.event_id = e.id), '[]'::jsonb));
end $$;

create or replace function public.submit_item(p_slug text, p_code text, p_item jsonb) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  e public.events;
  v_uid uuid := auth.uid();
  v_id uuid;
  v_count int;
  v_path text := p_item ->> 'storage_path';
  v_thumb text := p_item ->> 'thumb_path';
begin
  if v_uid is null then raise exception 'Sesión no iniciada'; end if;
  select * into e from public.events where slug = p_slug;
  if e.id is null or upper(e.upload_code) <> upper(p_code) then
    raise exception 'Evento o código incorrecto';
  end if;
  if not e.uploads_open then raise exception 'La recogida de contenido está cerrada'; end if;
  if not exists (select 1 from public.categories c
                 where c.id = (p_item ->> 'category_id')::uuid and c.event_id = e.id) then
    raise exception 'Categoría no válida';
  end if;
  -- Los ficheros deben estar en la carpeta del propio usuario.
  if (v_path is not null and split_part(v_path, '/', 1) <> v_uid::text)
     or (v_thumb is not null and split_part(v_thumb, '/', 1) <> v_uid::text) then
    raise exception 'Ruta de fichero no válida';
  end if;
  select count(*) into v_count from public.items where event_id = e.id and uploader_id = v_uid;
  if v_count >= 50 then raise exception 'Has alcanzado el máximo de 50 envíos'; end if;

  insert into public.items (event_id, category_id, kind, title, text_content, storage_path,
    thumb_path, mime, size_bytes, duration_s, clip_start, clip_end, uploader_id, uploader_name)
  values (e.id, (p_item ->> 'category_id')::uuid, p_item ->> 'kind', p_item ->> 'title',
    p_item ->> 'text_content', v_path, v_thumb, p_item ->> 'mime',
    (p_item ->> 'size_bytes')::bigint, (p_item ->> 'duration_s')::real,
    (p_item ->> 'clip_start')::real, (p_item ->> 'clip_end')::real, v_uid,
    nullif(p_item ->> 'uploader_name', ''))
  returning id into v_id;
  return v_id;
end $$;

-- Asigna el cartón libre de menor número (concurrencia segura con SKIP LOCKED).
create or replace function public.claim_card(p_slug text, p_name text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare e public.events; v_num int;
begin
  select * into e from public.events where slug = p_slug;
  if e.id is null then raise exception 'Evento no encontrado'; end if;
  if not e.frozen then raise exception 'Los cartones todavía no están generados'; end if;
  select number into v_num from public.cards
   where event_id = e.id and channel is null
   order by number limit 1 for update skip locked;
  if v_num is null then raise exception 'No quedan cartones libres'; end if;
  update public.cards set channel = 'digital', claimed_at = now(),
         player_name = nullif(left(trim(coalesce(p_name, '')), 40), '')
   where event_id = e.id and number = v_num;
  return v_num;
end $$;

create or replace function public.freeze_event(p_event_id uuid, p_num_cards int) returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_cats jsonb; v_n int;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if p_num_cards < 1 or p_num_cards > 999 then raise exception 'Número de cartones no válido'; end if;
  select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort, c.name), count(*)
    into v_cats, v_n
    from public.categories c
   where c.event_id = p_event_id
     and exists (select 1 from public.items i where i.category_id = c.id and i.status = 'approved');
  if coalesce(v_n, 0) < 15 then
    raise exception 'Se necesitan al menos 15 categorías con contenido aprobado (hay %)', coalesce(v_n, 0);
  end if;
  update public.events set frozen = true, uploads_open = false, card_categories = v_cats,
         card_seed = gen_random_uuid()::text, num_cards = p_num_cards
   where id = p_event_id;
  delete from public.cards where event_id = p_event_id;
  insert into public.cards (event_id, number) select p_event_id, g from generate_series(1, p_num_cards) g;
end $$;

create or replace function public.unfreeze_event(p_event_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  update public.events set frozen = false, card_categories = null, card_seed = null, num_cards = 0
   where id = p_event_id;
  delete from public.cards where event_id = p_event_id;
end $$;

create or replace function public.mark_printed(p_event_id uuid, p_from int, p_to int) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  update public.cards set channel = 'impreso', claimed_at = now()
   where event_id = p_event_id and number between p_from and p_to and channel is null;
end $$;

revoke all on function public.freeze_event(uuid, int) from public, anon;
revoke all on function public.unfreeze_event(uuid) from public, anon;
revoke all on function public.mark_printed(uuid, int, int) from public, anon;
grant execute on function public.freeze_event(uuid, int) to authenticated;
grant execute on function public.unfreeze_event(uuid) to authenticated;
grant execute on function public.mark_printed(uuid, int, int) to authenticated;
grant execute on function public.get_public_event(text) to anon, authenticated;
grant execute on function public.get_upload_context(text, text) to anon, authenticated;
revoke all on function public.submit_item(text, text, jsonb) from public, anon;
grant execute on function public.submit_item(text, text, jsonb) to authenticated;
grant execute on function public.claim_card(text, text) to anon, authenticated;

-- ---------- Almacenamiento: bucket privado "media" ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 52428800, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime',
  'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/webm'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Subida: cualquier sesión (también anónima) solo en su carpeta <uid>/...
drop policy if exists media_insert_own on storage.objects;
create policy media_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid()::text));
-- Lectura y borrado: solo administradores.
drop policy if exists media_admin_select on storage.objects;
create policy media_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_admin());
drop policy if exists media_admin_delete on storage.objects;
create policy media_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());

-- ---------- Alta del administrador (editar y ejecutar) ----------
-- insert into public.admins (email) values ('tu-correo@ejemplo.com') on conflict do nothing;
