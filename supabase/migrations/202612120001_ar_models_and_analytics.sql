-- Migración: Modelos 3D / Realidad Aumentada ("Ver en tu mesa") y analítica AR
-- Archivo: supabase/migrations/202612120001_ar_models_and_analytics.sql

-- 1. Columnas opcionales de modelos 3D en menu_items
alter table public.menu_items
  add column if not exists model_glb_url text,
  add column if not exists model_usdz_url text,
  add column if not exists model_poster_url text;

alter table public.menu_items
  drop constraint if exists menu_items_model_glb_url_len_check,
  add constraint menu_items_model_glb_url_len_check
    check (model_glb_url is null or char_length(model_glb_url) <= 500),
  drop constraint if exists menu_items_model_usdz_url_len_check,
  add constraint menu_items_model_usdz_url_len_check
    check (model_usdz_url is null or char_length(model_usdz_url) <= 500),
  drop constraint if exists menu_items_model_poster_url_len_check,
  add constraint menu_items_model_poster_url_len_check
    check (model_poster_url is null or char_length(model_poster_url) <= 500);

-- 2. Bucket público "product-models" en Supabase Storage (lectura pública, escritura solo admins)
-- Límite de 5 MB en el bucket para dar margen a USDZ; el panel valida <= 3 MB para .glb (ideal < 1.5 MB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-models',
  'product-models',
  true,
  5 * 1024 * 1024,
  array[
    'model/gltf-binary',
    'model/vnd.usdz+zip',
    'application/octet-stream',
    'image/webp',
    'image/jpeg',
    'image/png'
  ]
)
on conflict (id) do update set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'objects'
  ) then
    execute 'drop policy if exists "admins can select product models" on storage.objects';
    execute 'create policy "admins can select product models" on storage.objects for select to authenticated using (bucket_id = ''product-models'' and (select public.is_admin()))';

    execute 'drop policy if exists "admins can upload product models" on storage.objects';
    execute 'create policy "admins can upload product models" on storage.objects for insert to authenticated with check (bucket_id = ''product-models'' and (select public.is_admin()))';

    execute 'drop policy if exists "admins can update product models" on storage.objects';
    execute 'create policy "admins can update product models" on storage.objects for update to authenticated using (bucket_id = ''product-models'' and (select public.is_admin())) with check (bucket_id = ''product-models'' and (select public.is_admin()))';

    execute 'drop policy if exists "admins can delete product models" on storage.objects';
    execute 'create policy "admins can delete product models" on storage.objects for delete to authenticated using (bucket_id = ''product-models'' and (select public.is_admin()))';
  end if;
end $$;

-- 3. Tabla de analítica AR para medir interés por producto (ar_open y ar_launch)
create table if not exists public.ar_analytics_events (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  event_type text not null check (event_type in ('ar_open', 'ar_launch')),
  device_type text not null default 'unknown' check (char_length(device_type) <= 30),
  ar_mode text check (ar_mode is null or char_length(ar_mode) <= 40),
  created_at timestamptz not null default now()
);

create index if not exists ar_analytics_events_item_type_created_idx
  on public.ar_analytics_events (menu_item_id, event_type, created_at desc);

create index if not exists ar_analytics_events_created_idx
  on public.ar_analytics_events (created_at desc);

alter table public.ar_analytics_events enable row level security;

drop policy if exists "staff can read ar analytics events" on public.ar_analytics_events;
create policy "staff can read ar analytics events"
  on public.ar_analytics_events for select
  to authenticated
  using ((select public.is_staff()));

-- 4. RPC segura para registrar eventos AR (validada y sin abrir INSERT directo en tabla)
create or replace function public.log_ar_event(
  p_menu_item_id uuid,
  p_event_type text,
  p_device_type text default 'unknown',
  p_ar_mode text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_event_type not in ('ar_open', 'ar_launch') then
    return false;
  end if;

  if not exists (
    select 1 from public.menu_items
    where id = p_menu_item_id and available = true
  ) then
    return false;
  end if;

  insert into public.ar_analytics_events (
    menu_item_id,
    event_type,
    device_type,
    ar_mode
  )
  values (
    p_menu_item_id,
    p_event_type,
    left(coalesce(nullif(trim(p_device_type), ''), 'unknown'), 30),
    case
      when p_ar_mode is null or trim(p_ar_mode) = '' then null
      else left(trim(p_ar_mode), 40)
    end
  );

  return true;
end;
$$;

revoke all on function public.log_ar_event(uuid, text, text, text) from public;
grant execute on function public.log_ar_event(uuid, text, text, text) to anon, authenticated;

-- 5. Vincular modelo de prueba (taza CC0) al Cappuccino si aún no tiene modelo configurado
update public.menu_items
set model_glb_url = '/models/cappuccino-demo.glb'
where slug = 'cappuccino'
  and model_glb_url is null;
