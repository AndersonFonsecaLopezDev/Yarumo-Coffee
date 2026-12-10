-- Migración: Método de pago en comandas y reporte de ventas diarias (202612100001_order_payment_method.sql)

-- 1. Añadir columnas payment_method y paid_at en public.order_requests
alter table public.order_requests
  add column if not exists payment_method text null,
  add column if not exists paid_at timestamptz null;

alter table public.order_requests
  drop constraint if exists order_requests_payment_method_check;

alter table public.order_requests
  add constraint order_requests_payment_method_check
  check (payment_method is null or payment_method in ('cash', 'transfer', 'card'));

-- 2. Índices para consultas de ventas diarias y filtrado por método de pago
create index if not exists order_requests_created_status_idx
  on public.order_requests (created_at desc, status);

create index if not exists order_requests_payment_method_idx
  on public.order_requests (payment_method);

-- 3. Proteger columnas inmutables de order_requests frente a actualizaciones de staff
create or replace function public.protect_order_requests_immutable_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Permitir mantenimiento directo por service_role / postgres
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  if new.table_id is distinct from old.table_id
     or new.table_token is distinct from old.table_token
     or new.source is distinct from old.source
     or new.created_at is distinct from old.created_at then
    raise exception 'No está permitido modificar columnas inmutables de la comanda.';
  end if;

  return new;
end;
$$;

drop trigger if exists order_requests_protect_immutable on public.order_requests;
create trigger order_requests_protect_immutable
  before update on public.order_requests
  for each row execute function public.protect_order_requests_immutable_columns();

-- 4. RPC segura para que únicamente is_staff() actualice payment_method y paid_at
create or replace function public.update_order_payment_method(
  p_order_id uuid,
  p_payment_method text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_paid_at timestamptz;
  v_updated_id uuid;
begin
  if not public.is_staff() then
    raise exception 'No autorizado. Solo el personal de staff puede registrar el método de pago.';
  end if;

  if p_payment_method is not null and p_payment_method not in ('cash', 'transfer', 'card') then
    raise exception 'Método de pago inválido. Valores permitidos: cash, transfer, card o null.';
  end if;

  update public.order_requests
  set
    payment_method = p_payment_method,
    paid_at = case
      when p_payment_method is not null then coalesce(paid_at, now())
      else null
    end,
    handled_by = coalesce(handled_by, auth.uid())
  where id = p_order_id
  returning id, paid_at into v_updated_id, v_paid_at;

  if v_updated_id is null then
    raise exception 'Comanda no encontrada.';
  end if;

  return jsonb_build_object(
    'id', v_updated_id,
    'payment_method', p_payment_method,
    'paid_at', v_paid_at
  );
end;
$$;

revoke all on function public.update_order_payment_method(uuid, text) from public;
grant execute on function public.update_order_payment_method(uuid, text) to authenticated;

-- 5. RPC get_daily_sales(p_date date): ventas entregadas del día en zona America/Bogota
-- Nota de esquema: order_request_items.price_cop_snapshot ya almacena el precio unitario efectivo
-- (precio base + sumatoria de price_delta_cop calculados en submit_order_request / staff_submit_order_request).
create or replace function public.get_daily_sales(p_date date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_result jsonb;
begin
  if not public.is_staff() then
    raise exception 'No autorizado. Solo el personal de staff puede consultar las ventas diarias.';
  end if;

  if p_date is null then
    raise exception 'Fecha inválida.';
  end if;

  v_start := (p_date::timestamp at time zone 'America/Bogota');
  v_end := ((p_date + 1)::timestamp at time zone 'America/Bogota');

  with delivered_orders as (
    select
      o.id,
      coalesce(o.payment_method, 'unset') as method_key,
      coalesce(sum(i.price_cop_snapshot::bigint * i.quantity::bigint), 0) as order_total
    from public.order_requests o
    left join public.order_request_items i on i.order_request_id = o.id
    where o.status = 'delivered'
      and o.created_at >= v_start
      and o.created_at < v_end
    group by o.id, o.payment_method
  )
  select jsonb_build_object(
    'date', to_char(p_date, 'YYYY-MM-DD'),
    'total_cop', coalesce(sum(order_total), 0),
    'orders_count', count(*),
    'by_method', jsonb_build_object(
      'cash', jsonb_build_object(
        'total_cop', coalesce(sum(order_total) filter (where method_key = 'cash'), 0),
        'count', count(*) filter (where method_key = 'cash')
      ),
      'transfer', jsonb_build_object(
        'total_cop', coalesce(sum(order_total) filter (where method_key = 'transfer'), 0),
        'count', count(*) filter (where method_key = 'transfer')
      ),
      'card', jsonb_build_object(
        'total_cop', coalesce(sum(order_total) filter (where method_key = 'card'), 0),
        'count', count(*) filter (where method_key = 'card')
      ),
      'unset', jsonb_build_object(
        'total_cop', coalesce(sum(order_total) filter (where method_key = 'unset'), 0),
        'count', count(*) filter (where method_key = 'unset')
      )
    )
  )
  into v_result
  from delivered_orders;

  return v_result;
end;
$$;

revoke all on function public.get_daily_sales(date) from public;
grant execute on function public.get_daily_sales(date) to authenticated;
