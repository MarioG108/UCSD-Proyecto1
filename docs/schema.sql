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
