-- ============================================================================
-- Yarumo Coffee — Snapshot consolidado del esquema (sincronizado con migrations/)
-- Fuente de verdad ejecutable para aprovisionamiento: supabase/migrations/*
-- ============================================================================

create extension if not exists pgcrypto;

do $$
begin
  create type public.request_type as enum ('waiter', 'bill');
exception when duplicate_object then
  null;
end $$;

do $$
begin
  create type public.request_status as enum ('pending', 'acknowledged', 'done', 'cancelled');
exception when duplicate_object then
  null;
end $$;

-- 1. Tablas núcleo
create table if not exists public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 80),
  name_en text check (name_en is null or char_length(name_en) <= 100),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  icon text not null default '✨' check (char_length(icon) <= 10),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.menu_categories(id) on delete restrict,
  name text not null check (char_length(name) between 2 and 100),
  name_en text check (name_en is null or char_length(name_en) <= 120),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  description text not null default '' check (char_length(description) <= 500),
  description_en text check (description_en is null or char_length(description_en) <= 600),
  price_cop integer not null check (price_cop >= 0),
  category text not null,
  image_url text,
  gallery_urls text[] not null default '{}',
  tags text[] not null default '{}',
  model_glb_url text check (model_glb_url is null or char_length(model_glb_url) <= 500),
  model_usdz_url text check (model_usdz_url is null or char_length(model_usdz_url) <= 500),
  model_poster_url text check (model_poster_url is null or char_length(model_poster_url) <= 500),
  available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.menu_item_option_groups (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  kind text not null default 'single' check (kind in ('single', 'multi')),
  required boolean not null default false,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.menu_item_option_choices (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.menu_item_option_groups(id) on delete cascade,
  label text not null check (char_length(trim(label)) between 1 and 80),
  price_delta_cop integer not null default 0 check (price_delta_cop >= 0 and price_delta_cop <= 500000),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.staff_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'staff' check (role in ('owner', 'manager', 'staff')),
  created_at timestamptz not null default now()
);

create table if not exists public.cafe_tables (
  id uuid primary key default gen_random_uuid(),
  label text not null unique,
  public_token text not null unique default encode(gen_random_bytes(18), 'hex'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.cafe_tables(id),
  table_token text not null,
  type public.request_type not null,
  status public.request_status not null default 'pending',
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  completed_at timestamptz,
  handled_by uuid references auth.users(id) on delete set null
);

create table if not exists public.order_requests (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.cafe_tables(id),
  table_token text not null,
  status text not null default 'pending' check (status in ('pending', 'acknowledged', 'preparing', 'delivered', 'cancelled')),
  source text not null default 'customer' check (source in ('customer', 'staff')),
  notes text not null default '' check (char_length(notes) <= 500),
  payment_method text null check (payment_method is null or payment_method in ('cash', 'transfer', 'card')),
  paid_at timestamptz null,
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  delivered_at timestamptz,
  handled_by uuid references auth.users(id) on delete set null
);

create table if not exists public.order_request_items (
  id uuid primary key default gen_random_uuid(),
  order_request_id uuid not null references public.order_requests(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  name_snapshot text not null check (char_length(name_snapshot) >= 1),
  price_cop_snapshot integer not null check (price_cop_snapshot >= 0),
  quantity integer not null check (quantity between 1 and 20),
  item_notes text not null default '' check (char_length(item_notes) <= 500),
  created_at timestamptz not null default now()
);

create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 120),
  title_en text check (title_en is null or char_length(title_en) <= 140),
  description text not null default '' check (char_length(description) <= 500),
  description_en text check (description_en is null or char_length(description_en) <= 600),
  badge_text text check (char_length(badge_text) <= 30),
  image_url text,
  linked_menu_item_id uuid references public.menu_items(id) on delete set null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint promotions_date_range_check check (ends_at is null or ends_at > starts_at)
);

create table if not exists public.recommendations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text not null check (char_length(comment) between 5 and 1000),
  table_number text check (table_number is null or char_length(table_number) <= 30),
  status text not null default 'pending' check (status in ('published', 'pending', 'hidden')),
  created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  key text primary key check (char_length(key) between 1 and 60),
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.ar_analytics_events (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  event_type text not null check (event_type in ('ar_open', 'ar_launch')),
  device_type text not null default 'unknown' check (char_length(device_type) <= 30),
  ar_mode text check (ar_mode is null or char_length(ar_mode) <= 40),
  created_at timestamptz not null default now()
);

-- 2. RLS habilitada en todas las tablas
alter table public.staff_profiles enable row level security;
alter table public.cafe_tables enable row level security;
alter table public.service_requests enable row level security;
alter table public.order_requests enable row level security;
alter table public.order_request_items enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_item_option_groups enable row level security;
alter table public.menu_item_option_choices enable row level security;
alter table public.promotions enable row level security;
alter table public.recommendations enable row level security;
alter table public.site_settings enable row level security;
alter table public.ar_analytics_events enable row level security;

-- 3. Funciones auxiliares y triggers
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.staff_profiles where user_id = auth.uid());
$$;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.staff_profiles where user_id = auth.uid() and role in ('owner', 'manager'));
$$;

create or replace function public.get_my_role() returns text language sql stable security definer set search_path = public as $$
  select role from public.staff_profiles where user_id = auth.uid() limit 1;
$$;
revoke all on function public.get_my_role() from public;
grant execute on function public.get_my_role() to authenticated;

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists menu_items_touch_updated_at on public.menu_items;
create trigger menu_items_touch_updated_at before update on public.menu_items for each row execute function public.touch_updated_at();

drop trigger if exists site_settings_touch_updated_at on public.site_settings;
create trigger site_settings_touch_updated_at before update on public.site_settings for each row execute function public.touch_updated_at();

-- Nota: Las RPCs completas (submit_order_request, staff_submit_order_request, get_table_orders,
-- update_order_payment_method, get_daily_sales, bulk_adjust_menu_prices) y políticas RLS están
-- versionadas en supabase/migrations/202612100001_order_payment_method.sql y
-- supabase/migrations/202612100002_security_hardening_and_rpcs.sql.
