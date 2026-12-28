-- =====================================================================
-- Bingo de Nochevieja — esquema de Supabase
-- Ejecutar completo en: Supabase > SQL Editor > New query > Run.
-- Es idempotente en lo posible (se puede volver a ejecutar).
-- Después: añadir el correo del administrador en public.admins (ver final).
-- Modelo: bingo de 50 bolas; cada elemento aprobado se asocia a un número.
-- Si la base de datos viene de la versión con categorías, este script la migra
-- (elimina la tabla de categorías y añade el número de bola a los elementos).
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
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  kind text not null check (kind in ('image', 'video', 'audio', 'text')),
  title text not null check (char_length(title) between 1 and 60),
  text_content text check (text_content is null or char_length(text_content) between 1 and 280),
  storage_path text,
  deezer_id bigint,
  thumb_path text,
  mime text,
  size_bytes bigint,
  duration_s real,
  clip_start real,
  clip_end real,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  ball_number int check (ball_number between 1 and 50),
  uploader_id uuid,
  uploader_name text check (uploader_name is null or char_length(uploader_name) <= 40),
  created_at timestamptz not null default now(),
  constraint items_text_kind check ((kind = 'text') = (text_content is not null)),
  constraint items_clip check (clip_start is null or clip_end is null or clip_end > clip_start)
);
-- Migración idempotente a 50 bolas (limpia asignaciones > 50 antes de ajustar la restricción).
alter table public.items add column if not exists ball_number int;
alter table public.items drop constraint if exists items_ball_number_check;
update public.items set ball_number = null where ball_number > 50;
alter table public.items add constraint items_ball_number_check check (ball_number between 1 and 50);
alter table public.items drop column if exists category_id;
-- Canciones de Deezer: audio sin fichero propio. Solo se guarda el identificador de la canción;
-- el título lo escribe quien la envía y el sonido se reproduce desde Deezer.
alter table public.items add column if not exists deezer_id bigint;
alter table public.items drop constraint if exists items_media_path;
alter table public.items add constraint items_media_path
  check (kind = 'text' or storage_path is not null or (kind = 'audio' and deezer_id is not null));
alter table public.items drop constraint if exists items_deezer;
alter table public.items add constraint items_deezer
  check (deezer_id is null or (deezer_id > 0 and kind = 'audio' and storage_path is null));
alter table public.events drop column if exists card_categories;
drop table if exists public.categories cascade;

create index if not exists items_event_idx on public.items(event_id);
-- Un número de bola por elemento dentro de cada evento.
create unique index if not exists items_ball_uidx on public.items(event_id, ball_number) where ball_number is not null;
create index if not exists items_uploader_idx on public.items(event_id, uploader_id);

create table if not exists public.cards (
  event_id uuid not null references public.events(id) on delete cascade,
  number int not null,
  player_name text check (player_name is null or char_length(player_name) <= 40),
  channel text check (channel in ('digital', 'impreso')),
  claimed_at timestamptz,
  primary key (event_id, number)
);
-- Tótem del jugador (identificador del catálogo del frontend) y clave privada que recibe
-- el móvil al pedir el cartón, para poder cambiar después su tótem sin tener cuenta.
alter table public.cards add column if not exists totem text
  check (totem is null or totem ~ '^[a-z0-9-]{1,24}$');
alter table public.cards add column if not exists player_token uuid;

-- ---------- Permisos de tabla ----------
-- Desde el 30/05/2026 Supabase no concede permisos automáticos sobre las tablas
-- nuevas de "public" (changelog 45329). Se conceden explícitamente al rol
-- "authenticated"; las reglas RLS de abajo limitan el acceso real a los
-- administradores. "anon" no recibe permisos de tabla: el acceso público
-- pasa únicamente por las funciones de más abajo. "admins" no se expone.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.events, public.items, public.cards to authenticated;
revoke all on public.admins from anon, authenticated;

-- ---------- RLS: acceso directo solo para administradores ----------
alter table public.events enable row level security;
alter table public.items enable row level security;
alter table public.cards enable row level security;

drop policy if exists admin_all on public.events;
create policy admin_all on public.events for all to authenticated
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
    'num_cards', e.num_cards)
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
    'songs', true, -- la base de datos admite canciones de Deezer (la web muestra el buscador)
    'max_clip_seconds', coalesce((e.settings ->> 'maxClipSeconds')::int, 20));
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
  -- Los ficheros deben estar en la carpeta del propio usuario.
  if (v_path is not null and split_part(v_path, '/', 1) <> v_uid::text)
     or (v_thumb is not null and split_part(v_thumb, '/', 1) <> v_uid::text) then
    raise exception 'Ruta de fichero no válida';
  end if;
  select count(*) into v_count from public.items where event_id = e.id and uploader_id = v_uid;
  if v_count >= 50 then raise exception 'Has alcanzado el máximo de 50 envíos'; end if;

  insert into public.items (event_id, kind, title, text_content, storage_path, deezer_id,
    thumb_path, mime, size_bytes, duration_s, clip_start, clip_end, uploader_id, uploader_name)
  values (e.id, p_item ->> 'kind', p_item ->> 'title',
    p_item ->> 'text_content', v_path, (p_item ->> 'deezer_id')::bigint, v_thumb, p_item ->> 'mime',
    (p_item ->> 'size_bytes')::bigint, (p_item ->> 'duration_s')::real,
    (p_item ->> 'clip_start')::real, (p_item ->> 'clip_end')::real, v_uid,
    nullif(p_item ->> 'uploader_name', ''))
  returning id into v_id;
  return v_id;
end $$;

-- Asigna el cartón libre de menor número (concurrencia segura con SKIP LOCKED).
-- Devuelve {number, token}: el token permite al móvil cambiar su tótem (set_card_totem).
drop function if exists public.claim_card(text, text); -- versión anterior (devolvía int)
create or replace function public.claim_card(p_slug text, p_name text, p_totem text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare e public.events; v_num int; v_token uuid := gen_random_uuid();
begin
  if p_totem is not null and p_totem !~ '^[a-z0-9-]{1,24}$' then raise exception 'Tótem no válido'; end if;
  select * into e from public.events where slug = p_slug;
  if e.id is null then raise exception 'Evento no encontrado'; end if;
  if not e.frozen then raise exception 'Los cartones todavía no están generados'; end if;
  select number into v_num from public.cards
   where event_id = e.id and channel is null
   order by number limit 1 for update skip locked;
  if v_num is null then raise exception 'No quedan cartones libres'; end if;
  update public.cards set channel = 'digital', claimed_at = now(),
         player_name = nullif(left(trim(coalesce(p_name, '')), 40), ''),
         totem = p_totem, player_token = v_token
   where event_id = e.id and number = v_num;
  return jsonb_build_object('number', v_num, 'token', v_token);
end $$;

-- Cambia el tótem de un cartón: el jugador con su token o el organizador (p_token null),
-- que así asigna tótem también a los cartones impresos.
create or replace function public.set_card_totem(p_slug text, p_number int, p_token uuid, p_totem text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare e public.events;
begin
  if p_totem is not null and p_totem !~ '^[a-z0-9-]{1,24}$' then raise exception 'Tótem no válido'; end if;
  select * into e from public.events where slug = p_slug;
  if e.id is null then raise exception 'Evento no encontrado'; end if;
  update public.cards set totem = p_totem
   where event_id = e.id and number = p_number
     and (public.is_admin() or (p_token is not null and player_token = p_token));
  if not found then raise exception 'Cartón inexistente o sin permiso para cambiar su tótem'; end if;
end $$;

-- Números de bola: al generar los cartones se reparten al azar los números 1–50 entre
-- el contenido aprobado. Después, un elemento que se aprueba recibe un número libre al
-- azar y uno que deja de estar aprobado lo pierde (disparador de más abajo).
create or replace function public.freeze_event(p_event_id uuid, p_num_cards int) returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_n int;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if p_num_cards < 1 or p_num_cards > 999 then raise exception 'Número de cartones no válido'; end if;
  select count(*) into v_n from public.items where event_id = p_event_id and status = 'approved';
  if v_n > 50 then
    raise exception 'Hay % elementos aprobados y solo 50 bolas: rechaza %', v_n, v_n - 50;
  end if;
  update public.events set frozen = true, card_seed = gen_random_uuid()::text, num_cards = p_num_cards
   where id = p_event_id;
  update public.items set ball_number = null where event_id = p_event_id;
  with b as (select g as ball, row_number() over (order by random()) as k from generate_series(1, 50) g),
       i as (select id, row_number() over (order by random()) as k
               from public.items where event_id = p_event_id and status = 'approved')
  update public.items it set ball_number = b.ball from i join b using (k) where it.id = i.id;
  delete from public.cards where event_id = p_event_id;
  insert into public.cards (event_id, number) select p_event_id, g from generate_series(1, p_num_cards) g;
end $$;

create or replace function public.unfreeze_event(p_event_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  update public.events set frozen = false, card_seed = null, num_cards = 0 where id = p_event_id;
  update public.items set ball_number = null where event_id = p_event_id;
  delete from public.cards where event_id = p_event_id;
end $$;

create or replace function public.items_ball_rules() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'approved' then
    new.ball_number := null;
  elsif new.ball_number is null
        and (tg_op = 'INSERT' or old.status <> 'approved')
        and exists (select 1 from public.events e where e.id = new.event_id and e.frozen) then
    -- Bloquea el evento para que dos aprobaciones simultáneas no elijan el mismo número.
    perform 1 from public.events where id = new.event_id for update;
    select g into new.ball_number from generate_series(1, 50) g
     where not exists (select 1 from public.items x
                        where x.event_id = new.event_id and x.ball_number = g and x.id <> new.id)
     order by random() limit 1;
    if new.ball_number is null then
      raise exception 'Ya hay 50 elementos con número de bola: rechaza alguno antes.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists items_ball_rules on public.items;
create trigger items_ball_rules before insert or update of status, ball_number on public.items
  for each row execute function public.items_ball_rules();

-- Reasignación manual: si el número ya lo tiene otro elemento, se intercambian.
create or replace function public.set_ball_number(p_item_id uuid, p_ball int) returns void
language plpgsql volatile security definer set search_path = public as $$
declare it public.items; v_other uuid;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if p_ball is null or p_ball < 1 or p_ball > 50 then raise exception 'Número de bola no válido'; end if;
  select * into it from public.items where id = p_item_id for update;
  if it.id is null or it.status <> 'approved' then
    raise exception 'Solo se puede numerar contenido aprobado';
  end if;
  if it.ball_number = p_ball then return; end if;
  select id into v_other from public.items
   where event_id = it.event_id and ball_number = p_ball and id <> it.id for update;
  update public.items set ball_number = null where id = it.id;
  if v_other is not null then
    -- Si el elemento no tenía número, el otro se queda sin él hasta que se le asigne uno libre.
    update public.items set ball_number = it.ball_number where id = v_other;
  end if;
  update public.items set ball_number = p_ball where id = it.id;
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
revoke all on function public.set_ball_number(uuid, int) from public, anon;
grant execute on function public.set_ball_number(uuid, int) to authenticated;
revoke all on function public.items_ball_rules() from public, anon, authenticated;
grant execute on function public.freeze_event(uuid, int) to authenticated;
grant execute on function public.unfreeze_event(uuid) to authenticated;
grant execute on function public.mark_printed(uuid, int, int) to authenticated;
grant execute on function public.get_public_event(text) to anon, authenticated;
grant execute on function public.get_upload_context(text, text) to anon, authenticated;
revoke all on function public.submit_item(text, text, jsonb) from public, anon;
grant execute on function public.submit_item(text, text, jsonb) to authenticated;
grant execute on function public.claim_card(text, text, text) to anon, authenticated;
grant execute on function public.set_card_totem(text, int, uuid, text) to anon, authenticated;

-- ---------- Tiempo real: canales privados de Broadcast ----------
-- «bombo:<slug>»: la pantalla del bombo publica el estado de la partida; lo reciben todos.
-- «sala:<slug>»: los móviles avisan a la pantalla (toques, cantos); solo la recibe el
-- organizador, así cada aviso no se reparte a todos los teléfonos.
-- Los móviles abren sesión anónima (rol authenticated, como en las subidas).
-- Realtime comprueba estas reglas al unirse a un canal y al enviar por REST, no en cada
-- mensaje. RLS ya está activado en realtime.messages: no ejecutar ALTER TABLE sobre ella.
drop policy if exists bingo_bombo_leer on realtime.messages;
create policy bingo_bombo_leer on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) like 'bombo:%');
drop policy if exists bingo_bombo_enviar on realtime.messages;
create policy bingo_bombo_enviar on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and (select realtime.topic()) like 'bombo:%'
              and (select public.is_admin()));
drop policy if exists bingo_sala_leer on realtime.messages;
create policy bingo_sala_leer on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) like 'sala:%'
         and (select public.is_admin()));
drop policy if exists bingo_sala_enviar on realtime.messages;
create policy bingo_sala_enviar on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and (select realtime.topic()) like 'sala:%');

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
