-- LIMPIEZA DE DATOS (IRREVERSIBLE). Deja el sistema como nuevo:
-- sin despachos ni cuadrillas, 2 sucursales, 3 materiales y los usuarios admin y user.
begin;

delete from public.dispatch_orders;          -- borra en cascada novedades e historial de cambios
delete from public.carriers;
delete from public.materials where name not in (
  'Nevera Samsung French Door 28ft³', 'Lavadora Samsung 18kg', 'Estufa Mabe 5 Quemadores');
delete from public.branches where name not in ('Sucursal Churchill', 'Sucursal Luperón');
delete from app_private.users where username not in ('admin', 'user');  -- y sus sesiones

commit;

select
  (select count(*) from public.dispatch_orders) as despachos,
  (select count(*) from public.novelties) as novedades,
  (select count(*) from public.order_changes) as cambios,
  (select count(*) from public.carriers) as cuadrillas,
  (select string_agg(name, ', ' order by name) from public.branches) as sucursales,
  (select string_agg(name, ', ' order by name) from public.materials) as materiales,
  (select string_agg(username, ', ' order by username) from app_private.users) as usuarios;
