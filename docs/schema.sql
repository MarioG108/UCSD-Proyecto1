-- Esquema de la base de datos (Supabase / Postgres) de Control de Despachos.
-- Ejecutar en el SQL Editor de un proyecto Supabase nuevo para recrear las tablas.
-- No incluye datos de ejemplo: cree despachos desde la app (admin) o inserte filas a mano.

create table public.dispatch_orders (
  id text primary key,
  item text not null,
  meta text not null default '',
  note text,
  client text not null,
  branch text not null,
  category text not null default 'Línea Blanca (Electro-Hogar)',
  crew text not null,
  driver text not null,
  vehicle text not null,
  status text not null check (status in (
    'Entregado conforme', 'En camino', 'En punto de entrega',
    'Asignado a ruta', 'Novedad en ruta', 'En preparación')),
  customer_cedula text not null default '001-0849201-4',
  address text not null default 'C/ Federico Geraldino #45, Apt 5-B, Ensanche Piantini, Santo Domingo D.N.',
  phone text not null default '809-220-1111',
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.novelties (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.dispatch_orders(id) on delete cascade,
  type text not null,
  description text not null default '',
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index novelties_order_id_idx on public.novelties(order_id);

alter table public.dispatch_orders enable row level security;
alter table public.novelties enable row level security;

-- MVP DE DEMOSTRACIÓN: el login admin/user es del lado del cliente, por eso el rol
-- `anon` tiene acceso total. ANTES DE PRODUCCIÓN: migrar a Supabase Auth y reemplazar
-- estas políticas por reglas basadas en auth.uid() / roles en app_metadata.
create policy "mvp anon select orders" on public.dispatch_orders for select to anon using (true);
create policy "mvp anon insert orders" on public.dispatch_orders for insert to anon with check (true);
create policy "mvp anon update orders" on public.dispatch_orders for update to anon using (true) with check (true);
create policy "mvp anon delete orders" on public.dispatch_orders for delete to anon using (true);
create policy "mvp anon select novelties" on public.novelties for select to anon using (true);
create policy "mvp anon insert novelties" on public.novelties for insert to anon with check (true);
create policy "mvp anon update novelties" on public.novelties for update to anon using (true) with check (true);
create policy "mvp anon delete novelties" on public.novelties for delete to anon using (true);

grant select, insert, update, delete on public.dispatch_orders to anon;
grant select, insert, update, delete on public.novelties to anon;

-- ===== Módulo de mantenimiento =====
create table public.carriers (
  id bigint generated always as identity primary key,
  crew text not null unique,
  driver text not null,
  helper text not null default '',
  vehicle text not null,
  phone text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.materials (
  id bigint generated always as identity primary key,
  name text not null unique,
  category text not null,
  sku text unique,
  weight_kg numeric(8,2) check (weight_kg is null or weight_kg > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
-- La dirección de entrega pertenece al despacho, no al cliente.
alter table public.dispatch_orders
  add column carrier_id bigint references public.carriers(id),
  add column material_id bigint references public.materials(id),
  add column recipient_name text,
  add column address_reference text;
create index dispatch_orders_carrier_id_idx on public.dispatch_orders(carrier_id);
create index dispatch_orders_material_id_idx on public.dispatch_orders(material_id);
create table public.order_changes (
  id bigint generated always as identity primary key,
  order_id text not null references public.dispatch_orders(id) on delete cascade,
  field text not null,
  old_value text,
  new_value text,
  changed_by text not null,
  reason text not null,
  changed_at timestamptz not null default now()
);
create index order_changes_order_id_idx on public.order_changes(order_id);

alter table public.carriers enable row level security;
alter table public.materials enable row level security;
alter table public.order_changes enable row level security;
create policy "mvp anon select carriers" on public.carriers for select to anon using (true);
create policy "mvp anon insert carriers" on public.carriers for insert to anon with check (true);
create policy "mvp anon update carriers" on public.carriers for update to anon using (true) with check (true);
create policy "mvp anon select materials" on public.materials for select to anon using (true);
create policy "mvp anon insert materials" on public.materials for insert to anon with check (true);
create policy "mvp anon update materials" on public.materials for update to anon using (true) with check (true);
create policy "mvp anon select order_changes" on public.order_changes for select to anon using (true);
create policy "mvp anon insert order_changes" on public.order_changes for insert to anon with check (true);
revoke all on public.carriers, public.materials, public.order_changes from anon, authenticated;
grant select, insert, update on public.carriers, public.materials to anon;
grant select, insert on public.order_changes to anon;

create function public.lock_delivered_order() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'Entregado conforme' and
     (new.client, new.customer_cedula, new.phone, new.address, new.recipient_name, new.address_reference)
     is distinct from
     (old.client, old.customer_cedula, old.phone, old.address, old.recipient_name, old.address_reference) then
    raise exception 'La orden % ya fue entregada y no se puede editar', old.id;
  end if;
  return new;
end $$;
create trigger dispatch_orders_lock_delivered before update on public.dispatch_orders
for each row execute function public.lock_delivered_order();

create function public.update_delivery_data(
  p_order_id text, p_client text, p_cedula text, p_phone text, p_address text,
  p_recipient text, p_reference text, p_user text, p_reason text
) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  o public.dispatch_orders;
  n integer;
begin
  select * into o from public.dispatch_orders where id = p_order_id for update;
  if not found then raise exception 'Orden % no encontrada', p_order_id; end if;
  if o.status = 'Entregado conforme' then
    raise exception 'La orden % ya fue entregada y no se puede editar', p_order_id;
  end if;
  if coalesce(trim(p_client),'') = '' or coalesce(trim(p_address),'') = '' or coalesce(trim(p_phone),'') = '' then
    raise exception 'Cliente, dirección y teléfono son obligatorios';
  end if;
  if coalesce(trim(p_reason),'') = '' then raise exception 'Indique el motivo del cambio'; end if;

  insert into public.order_changes (order_id, field, old_value, new_value, changed_by, reason)
  select p_order_id, v.field, v.old_value, v.new_value, p_user, trim(p_reason)
  from (values
    ('client', o.client, trim(p_client)),
    ('customer_cedula', o.customer_cedula, trim(p_cedula)),
    ('phone', o.phone, trim(p_phone)),
    ('address', o.address, trim(p_address)),
    ('recipient_name', o.recipient_name, nullif(trim(p_recipient),'')),
    ('address_reference', o.address_reference, nullif(trim(p_reference),''))
  ) as v(field, old_value, new_value)
  where v.old_value is distinct from v.new_value;
  get diagnostics n = row_count;

  if n > 0 then
    update public.dispatch_orders set
      client = trim(p_client), customer_cedula = trim(p_cedula), phone = trim(p_phone),
      address = trim(p_address), recipient_name = nullif(trim(p_recipient),''),
      address_reference = nullif(trim(p_reference),''), updated_at = now()
    where id = p_order_id;
  end if;
  return n;
end $$;
revoke execute on function public.update_delivery_data(text,text,text,text,text,text,text,text,text) from public;
grant execute on function public.update_delivery_data(text,text,text,text,text,text,text,text,text) to anon;

-- ===== Módulo de usuarios =====
-- Módulo de usuarios: tablas privadas, sesiones y funciones de acceso.
-- Solo agrega objetos; no modifica ni borra datos existentes.

create extension if not exists pgcrypto with schema extensions;

-- Esquema no expuesto por la Data API: el navegador no puede leer estas tablas.
create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

create table app_private.users (
  id bigint generated always as identity primary key,
  username text not null unique check (username ~ '^[a-z0-9._-]{3,30}$'),
  full_name text not null default '',
  role text not null check (role in ('admin','user')),
  password_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table app_private.sessions (
  token uuid primary key default gen_random_uuid(),
  user_id bigint not null references app_private.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days'
);
create index sessions_user_id_idx on app_private.sessions(user_id);
alter table app_private.users enable row level security;
alter table app_private.sessions enable row level security;

-- Cuentas de demostración.
insert into app_private.users (username, full_name, role, password_hash) values
('admin','Administrador','admin', extensions.crypt('admin', extensions.gen_salt('bf'))),
('user','Usuario','user', extensions.crypt('user', extensions.gen_salt('bf')));

create function app_private.session_user_row(p_token uuid) returns app_private.users
language sql stable set search_path = '' as $$
  select u.* from app_private.sessions s join app_private.users u on u.id = s.user_id
  where s.token = p_token and s.expires_at > now() and u.active
$$;

create function app_private.require_admin(p_token uuid) returns bigint
language plpgsql set search_path = '' as $$
declare u app_private.users;
begin
  u := app_private.session_user_row(p_token);
  if u.id is null or u.role <> 'admin' then
    raise exception 'Sesión sin permisos de administrador. Vuelva a iniciar sesión.';
  end if;
  return u.id;
end $$;

-- Funciones SECURITY DEFINER: única puerta a las tablas privadas; cada una valida.
create function public.app_login(p_username text, p_password text)
returns table (token uuid, username text, full_name text, role text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare u app_private.users; t uuid;
begin
  select * into u from app_private.users x
  where x.username = lower(trim(p_username)) and x.active
    and x.password_hash = extensions.crypt(p_password, x.password_hash);
  if u.id is null then return; end if;
  delete from app_private.sessions s where s.expires_at <= now();
  insert into app_private.sessions (user_id) values (u.id) returning sessions.token into t;
  return query select t, u.username, u.full_name, u.role;
end $$;

create function public.app_session(p_token uuid)
returns table (username text, full_name text, role text)
language sql security definer set search_path = '' as $$
  select u.username, u.full_name, u.role from app_private.session_user_row(p_token) u
  where u.id is not null
$$;

create function public.app_logout(p_token uuid) returns void
language sql security definer set search_path = '' as $$
  delete from app_private.sessions where token = p_token
$$;

create function public.app_list_users(p_token uuid)
returns table (id bigint, username text, full_name text, role text, active boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app_private.require_admin(p_token);
  return query select u.id, u.username, u.full_name, u.role, u.active
    from app_private.users u order by u.username;
end $$;

create function public.app_save_user(
  p_token uuid, p_id bigint, p_username text, p_full_name text,
  p_role text, p_password text, p_active boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare me bigint; pass text := nullif(p_password, '');
begin
  me := app_private.require_admin(p_token);
  if lower(trim(p_username)) !~ '^[a-z0-9._-]{3,30}$' then
    raise exception 'Usuario: 3 a 30 caracteres (letras, números, punto, guion).';
  end if;
  if pass is not null and length(pass) < 4 then
    raise exception 'La contraseña debe tener al menos 4 caracteres.';
  end if;
  if p_id is null then
    if pass is null then raise exception 'La contraseña es obligatoria.'; end if;
    insert into app_private.users (username, full_name, role, password_hash, active)
    values (lower(trim(p_username)), trim(p_full_name), p_role,
            extensions.crypt(pass, extensions.gen_salt('bf')), p_active);
  else
    if p_id = me and (p_role <> 'admin' or not p_active) then
      raise exception 'No puede desactivarse ni quitarse el rol de administrador a sí mismo.';
    end if;
    update app_private.users u set
      username = lower(trim(p_username)), full_name = trim(p_full_name), role = p_role,
      active = p_active, updated_at = now(),
      password_hash = case when pass is null then u.password_hash
                      else extensions.crypt(pass, extensions.gen_salt('bf')) end
    where u.id = p_id;
    if not found then raise exception 'Usuario no encontrado.'; end if;
    -- Cambiar contraseña o desactivar cierra las sesiones abiertas de esa cuenta.
    if p_id <> me and (pass is not null or not p_active) then
      delete from app_private.sessions s where s.user_id = p_id;
    end if;
  end if;
end $$;

revoke execute on function public.app_login(text,text), public.app_session(uuid), public.app_logout(uuid),
  public.app_list_users(uuid), public.app_save_user(uuid,bigint,text,text,text,text,boolean) from public;
grant execute on function public.app_login(text,text), public.app_session(uuid), public.app_logout(uuid),
  public.app_list_users(uuid), public.app_save_user(uuid,bigint,text,text,text,text,boolean) to anon;

-- ===== Catálogo de sucursales =====
create table public.branches (
  id bigint generated always as identity primary key,
  name text not null unique check (trim(name) <> ''),
  address text not null default '',
  phone text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.branches enable row level security;
create policy "mvp anon select branches" on public.branches for select to anon using (true);
create policy "mvp anon insert branches" on public.branches for insert to anon with check (true);
create policy "mvp anon update branches" on public.branches for update to anon using (true) with check (true);
revoke all on public.branches from anon, authenticated;
grant select, insert, update on public.branches to anon;
insert into public.branches (name)
select unnest(array['Sucursal Churchill','Sucursal Luperón','Sucursal San Isidro','Sucursal Villa Mella'])
union select branch from public.dispatch_orders;
-- Renombrar una sucursal actualiza sus despachos.
alter table public.dispatch_orders
  add constraint dispatch_orders_branch_fkey foreign key (branch)
  references public.branches(name) on update cascade;
create index dispatch_orders_branch_idx on public.dispatch_orders(branch);

-- ===== Configuración de la empresa (una sola fila) =====
create table public.app_settings (
  id boolean primary key default true check (id),
  company_name text not null check (trim(company_name) <> ''),
  subtitle text not null default 'Control de Despachos',
  logo_url text not null default '' check (logo_url = '' or logo_url ~ '^https://'),
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
create policy "mvp anon select settings" on public.app_settings for select to anon using (true);
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon;
insert into public.app_settings (company_name) values ('Mi Empresa');
create function public.app_save_settings(p_token uuid, p_company text, p_subtitle text, p_logo text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.require_admin(p_token);
  update public.app_settings set company_name = trim(p_company), subtitle = trim(p_subtitle),
    logo_url = trim(p_logo), updated_at = now() where id;
end $$;
revoke execute on function public.app_save_settings(uuid,text,text,text) from public;
grant execute on function public.app_save_settings(uuid,text,text,text) to anon;

-- ===== Catálogo de categorías =====
create table public.categories (
  id bigint generated always as identity primary key,
  name text not null unique check (trim(name) <> ''),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.categories enable row level security;
create policy "mvp anon select categories" on public.categories for select to anon using (true);
create policy "mvp anon insert categories" on public.categories for insert to anon with check (true);
create policy "mvp anon update categories" on public.categories for update to anon using (true) with check (true);
revoke all on public.categories from anon, authenticated;
grant select, insert, update on public.categories to anon;
insert into public.categories (name)
select unnest(array['Línea Blanca (Electro-Hogar)','Electrónica Menor','Muebles & Terraza','Supermercado Seco'])
union select category from public.materials
union select category from public.dispatch_orders;
-- Renombrar una categoría actualiza sus materiales y despachos.
alter table public.materials add constraint materials_category_fkey
  foreign key (category) references public.categories(name) on update cascade;
alter table public.dispatch_orders add constraint dispatch_orders_category_fkey
  foreign key (category) references public.categories(name) on update cascade;
create index materials_category_idx on public.materials(category);
create index dispatch_orders_category_idx on public.dispatch_orders(category);
