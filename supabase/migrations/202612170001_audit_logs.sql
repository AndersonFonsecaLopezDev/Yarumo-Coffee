-- Migración: Registro persistente e inmutable de auditoría (202612170001_audit_logs.sql)
-- Cubre trazabilidad de acciones administrativas, cambios de precios/configuración/pagos
-- y eventos de seguridad (401/403/429).

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  actor_email text check (actor_email is null or char_length(actor_email) <= 255),
  actor_role text check (actor_role is null or char_length(actor_role) <= 30),
  action text not null check (char_length(action) between 2 and 80),
  resource_type text not null check (char_length(resource_type) between 2 and 60),
  resource_id text check (resource_id is null or char_length(resource_id) <= 120),
  status text not null default 'success' check (status in ('success', 'denied', 'error', 'rate_limited')),
  ip_address text check (ip_address is null or char_length(ip_address) <= 64),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_at_idx
  on public.audit_logs (created_at desc);

create index if not exists audit_logs_action_created_idx
  on public.audit_logs (action, created_at desc);

create index if not exists audit_logs_actor_created_idx
  on public.audit_logs (actor_id, created_at desc)
  where actor_id is not null;

alter table public.audit_logs enable row level security;

-- Solo administradores (owner / manager) pueden leer los logs de auditoría.
-- No se definen políticas de INSERT/UPDATE/DELETE para anon ni authenticated:
-- las escrituras provienen únicamente de service_role o triggers SECURITY DEFINER.
drop policy if exists "admins can read audit logs" on public.audit_logs;
create policy "admins can read audit logs"
  on public.audit_logs for select
  to authenticated
  using ((select public.is_admin()));

-- Inmutabilidad: impedir modificación o borrado accidental/malicioso de registros de auditoría
create or replace function public.protect_audit_logs_immutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('postgres', 'supabase_admin') then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  raise exception 'Los registros de auditoría son inmutables y no pueden modificarse ni eliminarse.';
end;
$$;

drop trigger if exists audit_logs_prevent_update on public.audit_logs;
create trigger audit_logs_prevent_update
  before update on public.audit_logs
  for each row execute function public.protect_audit_logs_immutable();

drop trigger if exists audit_logs_prevent_delete on public.audit_logs;
create trigger audit_logs_prevent_delete
  before delete on public.audit_logs
  for each row execute function public.protect_audit_logs_immutable();

-- Función interna para registrar eventos desde triggers de BD (SECURITY DEFINER)
create or replace function public.log_db_audit_event(
  p_action text,
  p_resource_type text,
  p_resource_id text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_actor_role text;
begin
  v_actor_id := auth.uid();

  if v_actor_id is not null then
    select role into v_actor_role
    from public.staff_profiles
    where user_id = v_actor_id
    limit 1;
  end if;

  insert into public.audit_logs (
    actor_id,
    actor_role,
    action,
    resource_type,
    resource_id,
    status,
    metadata
  )
  values (
    v_actor_id,
    v_actor_role,
    p_action,
    p_resource_type,
    p_resource_id,
    'success',
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_db_audit_event(text, text, text, jsonb) from public;

-- Trigger 1: Cambios de precio en menu_items (individuales o masivos vía bulk_adjust_menu_prices)
create or replace function public.audit_menu_item_price_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.price_cop is distinct from old.price_cop then
    perform public.log_db_audit_event(
      'menu_item.price_changed',
      'menu_item',
      new.id::text,
      jsonb_build_object(
        'name', new.name,
        'old_price_cop', old.price_cop,
        'new_price_cop', new.price_cop
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists menu_items_audit_price_change on public.menu_items;
create trigger menu_items_audit_price_change
  after update of price_cop on public.menu_items
  for each row execute function public.audit_menu_item_price_change();

-- Trigger 2: Cambios de método de pago en order_requests
create or replace function public.audit_order_payment_method_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.payment_method is distinct from old.payment_method then
    perform public.log_db_audit_event(
      'order.payment_method_changed',
      'order_request',
      new.id::text,
      jsonb_build_object(
        'old_payment_method', old.payment_method,
        'new_payment_method', new.payment_method,
        'status', new.status
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists order_requests_audit_payment_method on public.order_requests;
create trigger order_requests_audit_payment_method
  after update of payment_method on public.order_requests
  for each row execute function public.audit_order_payment_method_change();

-- Trigger 3: Cambios en site_settings
create or replace function public.audit_site_settings_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.log_db_audit_event(
      'site_settings.deleted',
      'site_setting',
      old.key,
      jsonb_build_object('old_value_preview', left(old.value, 120))
    );
    return old;
  end if;

  if tg_op = 'INSERT' or new.value is distinct from old.value then
    perform public.log_db_audit_event(
      case when tg_op = 'INSERT' then 'site_settings.created' else 'site_settings.updated' end,
      'site_setting',
      new.key,
      jsonb_build_object(
        'old_value_preview', case when tg_op = 'UPDATE' then left(old.value, 120) else null end,
        'new_value_preview', left(new.value, 120)
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists site_settings_audit_change on public.site_settings;
create trigger site_settings_audit_change
  after insert or update or delete on public.site_settings
  for each row execute function public.audit_site_settings_change();

-- Trigger 4: Cambios en staff_profiles (creación, cambio de rol o eliminación)
create or replace function public.audit_staff_profile_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.log_db_audit_event(
      'staff_profile.deleted',
      'staff_profile',
      old.user_id::text,
      jsonb_build_object('role', old.role, 'display_name', old.display_name)
    );
    return old;
  end if;

  if tg_op = 'INSERT' then
    perform public.log_db_audit_event(
      'staff_profile.created',
      'staff_profile',
      new.user_id::text,
      jsonb_build_object('role', new.role, 'display_name', new.display_name)
    );
    return new;
  end if;

  if new.role is distinct from old.role or new.display_name is distinct from old.display_name then
    perform public.log_db_audit_event(
      'staff_profile.updated',
      'staff_profile',
      new.user_id::text,
      jsonb_build_object(
        'old_role', old.role,
        'new_role', new.role,
        'old_display_name', old.display_name,
        'new_display_name', new.display_name
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists staff_profiles_audit_change on public.staff_profiles;
create trigger staff_profiles_audit_change
  after insert or update or delete on public.staff_profiles
  for each row execute function public.audit_staff_profile_change();
