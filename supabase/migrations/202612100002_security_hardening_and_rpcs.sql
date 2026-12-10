-- Migración: Endurecimiento integral de RLS, RPCs, integridad e índices (202612100002_security_hardening_and_rpcs.sql)
-- Resuelve: C-07 (SQL), C-08, C-11, C-12, A-13, A-14, A-15, A-16, A-18, A-19, A-25 (RPC), M-26, M-27, B-14.

-- 1. [C-12] Función RPC public.get_my_role()
create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.staff_profiles where user_id = auth.uid() limit 1;
$$;

revoke all on function public.get_my_role() from public;
grant execute on function public.get_my_role() to authenticated;

-- 2. [C-11 / A-14] Políticas RLS en public.service_requests
drop policy if exists "public can create request for matching active table" on public.service_requests;
create policy "public can create request for matching active table"
  on public.service_requests for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and acknowledged_at is null
    and completed_at is null
    and handled_by is null
    and public.can_create_request(table_id, table_token, type)
  );

drop policy if exists "staff can update requests" on public.service_requests;
create policy "staff can update requests"
  on public.service_requests for update
  to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

-- 3. [A-16] Foreign keys handled_by con ON DELETE SET NULL
alter table public.service_requests
  drop constraint if exists service_requests_handled_by_fkey,
  add constraint service_requests_handled_by_fkey
    foreign key (handled_by) references auth.users(id) on delete set null;

alter table public.order_requests
  drop constraint if exists order_requests_handled_by_fkey,
  add constraint order_requests_handled_by_fkey
    foreign key (handled_by) references auth.users(id) on delete set null;

-- 4. [C-07] Ampliar CHECK de item_notes a 500 caracteres
alter table public.order_request_items
  drop constraint if exists order_request_items_item_notes_check;

alter table public.order_request_items
  add constraint order_request_items_item_notes_check
  check (char_length(item_notes) <= 500);

-- 5. [C-08] Endurecer submit_order_request (bloqueo FOR UPDATE, límites, required, single, dedupe)
create or replace function public.submit_order_request(
  p_table_id uuid,
  p_table_token text,
  p_notes text default '',
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_item jsonb;
  v_menu_id uuid;
  v_qty int;
  v_item_notes text;
  v_menu_name text;
  v_menu_base_price int;
  v_effective_price int;
  v_menu_avail boolean;
  v_created_at timestamptz;
  v_choice_ids uuid[];
  v_choice_record record;
  v_choices_text text;
  v_final_notes text;
  v_missing_required text;
  v_duplicate_single text;
begin
  -- 1. Serializar anti-spam bloqueando la fila de la mesa
  perform 1
  from public.cafe_tables t
  where t.id = p_table_id
    and t.public_token = p_table_token
    and t.active = true
  for update;

  if not found then
    raise exception 'No es posible crear el pedido en este momento. Verifica tu mesa o espera unos segundos antes de reintentar.';
  end if;

  if exists (
    select 1
    from public.order_requests r
    where r.table_id = p_table_id
      and r.status in ('pending', 'acknowledged', 'preparing')
      and r.created_at > now() - interval '45 seconds'
  ) then
    raise exception 'No es posible crear el pedido en este momento. Verifica tu mesa o espera unos segundos antes de reintentar.';
  end if;

  -- 2. Validar formato y límites de p_notes y p_items
  if char_length(coalesce(p_notes, '')) > 500 then
    raise exception 'Las notas generales no pueden superar 500 caracteres.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Formato de carrito inválido.';
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'El carrito está vacío. Agrega productos antes de enviar el pedido.';
  end if;

  if jsonb_array_length(p_items) > 30 then
    raise exception 'Un pedido puede contener máximo 30 líneas de producto.';
  end if;

  -- 3. Crear cabecera de la orden
  insert into public.order_requests (table_id, table_token, notes, status)
  values (p_table_id, p_table_token, coalesce(trim(p_notes), ''), 'pending')
  returning id, created_at into v_order_id, v_created_at;

  -- 4. Validar e insertar cada ítem tomando snapshot de precio y disponibilidad actual
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_menu_id := (v_item->>'menu_item_id')::uuid;
    v_qty := coalesce((v_item->>'quantity')::int, 1);
    v_item_notes := left(trim(coalesce(v_item->>'item_notes', '')), 250);

    if v_qty < 1 or v_qty > 20 then
      raise exception 'Cantidad inválida para uno de los productos (debe ser entre 1 y 20).';
    end if;

    select name, price_cop, available
    into v_menu_name, v_menu_base_price, v_menu_avail
    from public.menu_items
    where id = v_menu_id;

    if not found then
      raise exception 'Uno de los productos seleccionados ya no existe en la carta.';
    end if;

    if not v_menu_avail then
      raise exception 'El producto "%" no está disponible en este momento.', v_menu_name;
    end if;

    -- Recolectar y deduplicar option_choice_ids
    v_choice_ids := '{}'::uuid[];
    if v_item ? 'option_choice_ids' and jsonb_typeof(v_item->'option_choice_ids') = 'array' then
      if jsonb_array_length(v_item->'option_choice_ids') > 20 then
        raise exception 'Demasiadas opciones seleccionadas para "%".', v_menu_name;
      end if;

      select coalesce(array_agg(distinct (val)::uuid), '{}'::uuid[])
      into v_choice_ids
      from jsonb_array_elements_text(v_item->'option_choice_ids') as val
      where val is not null and trim(val) <> '';
    end if;

    -- Verificar que todos los choice_ids pertenezcan a grupos activos del producto
    if coalesce(array_length(v_choice_ids, 1), 0) > 0 then
      if (
        select count(*)
        from public.menu_item_option_choices c
        join public.menu_item_option_groups g on g.id = c.group_id
        where c.id = any(v_choice_ids)
          and c.active = true
          and g.active = true
          and g.menu_item_id = v_menu_id
      ) <> array_length(v_choice_ids, 1) then
        raise exception 'Una de las opciones seleccionadas no es válida para el producto "%".', v_menu_name;
      end if;

      -- Validar grupos de selección única (kind = 'single')
      select g.name
      into v_duplicate_single
      from public.menu_item_option_choices c
      join public.menu_item_option_groups g on g.id = c.group_id
      where c.id = any(v_choice_ids)
        and g.kind = 'single'
      group by g.id, g.name
      having count(*) > 1
      limit 1;

      if v_duplicate_single is not null then
        raise exception 'Solo puedes elegir una opción en "%" para "%".', v_duplicate_single, v_menu_name;
      end if;
    end if;

    -- Validar grupos obligatorios (required = true con al menos una opción activa)
    select g.name
    into v_missing_required
    from public.menu_item_option_groups g
    where g.menu_item_id = v_menu_id
      and g.active = true
      and g.required = true
      and exists (
        select 1 from public.menu_item_option_choices c
        where c.group_id = g.id and c.active = true
      )
      and not exists (
        select 1 from public.menu_item_option_choices c
        where c.group_id = g.id and c.active = true and c.id = any(v_choice_ids)
      )
    limit 1;

    if v_missing_required is not null then
      raise exception 'Debes seleccionar una opción obligatoria en "%" para "%".', v_missing_required, v_menu_name;
    end if;

    -- Calcular precio efectivo y resumen ordenado de opciones
    v_effective_price := v_menu_base_price;
    v_choices_text := '';

    if coalesce(array_length(v_choice_ids, 1), 0) > 0 then
      for v_choice_record in
        select c.label, c.price_delta_cop
        from public.menu_item_option_choices c
        join public.menu_item_option_groups g on g.id = c.group_id
        where c.id = any(v_choice_ids)
        order by g.sort_order asc, c.sort_order asc, c.label asc
      loop
        v_effective_price := v_effective_price + v_choice_record.price_delta_cop;
        if v_choices_text <> '' then
          v_choices_text := v_choices_text || ', ';
        end if;
        v_choices_text := v_choices_text || v_choice_record.label;
      end loop;
    end if;

    if v_choices_text <> '' then
      if v_item_notes <> '' then
        v_final_notes := left(v_choices_text || ' | ' || v_item_notes, 500);
      else
        v_final_notes := left(v_choices_text, 500);
      end if;
    else
      v_final_notes := left(v_item_notes, 500);
    end if;

    insert into public.order_request_items (
      order_request_id,
      menu_item_id,
      name_snapshot,
      price_cop_snapshot,
      quantity,
      item_notes
    )
    values (
      v_order_id,
      v_menu_id,
      v_menu_name,
      v_effective_price,
      v_qty,
      v_final_notes
    );
  end loop;

  return jsonb_build_object(
    'success', true,
    'order_id', v_order_id,
    'created_at', v_created_at
  );
end;
$$;

revoke all on function public.submit_order_request(uuid, text, text, jsonb) from public;
grant execute on function public.submit_order_request(uuid, text, text, jsonb) to anon, authenticated;

-- 6. [C-08] Actualizar staff_submit_order_request para soportar option_choice_ids y price_delta_cop
create or replace function public.staff_submit_order_request(
  p_table_id uuid,
  p_notes text default '',
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table_token text;
  v_order_id uuid;
  v_item jsonb;
  v_menu_id uuid;
  v_qty int;
  v_item_notes text;
  v_menu_name text;
  v_menu_base_price int;
  v_effective_price int;
  v_menu_avail boolean;
  v_created_at timestamptz;
  v_choice_ids uuid[];
  v_choice_record record;
  v_choices_text text;
  v_final_notes text;
begin
  if not public.is_staff() then
    raise exception 'No autorizado. Solo el personal de staff puede usar esta función.';
  end if;

  if char_length(coalesce(p_notes, '')) > 500 then
    raise exception 'Las notas generales no pueden superar 500 caracteres.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Formato de carrito inválido.';
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'Debes seleccionar al menos un producto para la comanda.';
  end if;

  if jsonb_array_length(p_items) > 30 then
    raise exception 'Una comanda puede contener máximo 30 líneas de producto.';
  end if;

  select public_token into v_table_token
  from public.cafe_tables
  where id = p_table_id and active = true;

  if not found then
    raise exception 'La mesa seleccionada no está activa o no existe.';
  end if;

  insert into public.order_requests (table_id, table_token, notes, status, source, handled_by)
  values (p_table_id, v_table_token, coalesce(trim(p_notes), ''), 'pending', 'staff', auth.uid())
  returning id, created_at into v_order_id, v_created_at;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_menu_id := (v_item->>'menu_item_id')::uuid;
    v_qty := coalesce((v_item->>'quantity')::int, 1);
    v_item_notes := left(trim(coalesce(v_item->>'item_notes', '')), 250);

    if v_qty < 1 or v_qty > 20 then
      raise exception 'Cantidad inválida para uno de los productos (1 a 20).';
    end if;

    select name, price_cop, available
    into v_menu_name, v_menu_base_price, v_menu_avail
    from public.menu_items
    where id = v_menu_id;

    if not found then
      raise exception 'El producto seleccionado no existe en el catálogo.';
    end if;

    if not v_menu_avail then
      raise exception 'El producto "%" está marcado como no disponible.', v_menu_name;
    end if;

    v_choice_ids := '{}'::uuid[];
    if v_item ? 'option_choice_ids' and jsonb_typeof(v_item->'option_choice_ids') = 'array' then
      select coalesce(array_agg(distinct (val)::uuid), '{}'::uuid[])
      into v_choice_ids
      from jsonb_array_elements_text(v_item->'option_choice_ids') as val
      where val is not null and trim(val) <> '';
    end if;

    v_effective_price := v_menu_base_price;
    v_choices_text := '';

    if coalesce(array_length(v_choice_ids, 1), 0) > 0 then
      if (
        select count(*)
        from public.menu_item_option_choices c
        join public.menu_item_option_groups g on g.id = c.group_id
        where c.id = any(v_choice_ids)
          and c.active = true
          and g.active = true
          and g.menu_item_id = v_menu_id
      ) <> array_length(v_choice_ids, 1) then
        raise exception 'Una de las opciones seleccionadas no es válida para el producto "%".', v_menu_name;
      end if;

      for v_choice_record in
        select c.label, c.price_delta_cop
        from public.menu_item_option_choices c
        join public.menu_item_option_groups g on g.id = c.group_id
        where c.id = any(v_choice_ids)
        order by g.sort_order asc, c.sort_order asc, c.label asc
      loop
        v_effective_price := v_effective_price + v_choice_record.price_delta_cop;
        if v_choices_text <> '' then
          v_choices_text := v_choices_text || ', ';
        end if;
        v_choices_text := v_choices_text || v_choice_record.label;
      end loop;
    end if;

    if v_choices_text <> '' then
      if v_item_notes <> '' then
        v_final_notes := left(v_choices_text || ' | ' || v_item_notes, 500);
      else
        v_final_notes := left(v_choices_text, 500);
      end if;
    else
      v_final_notes := left(v_item_notes, 500);
    end if;

    insert into public.order_request_items (
      order_request_id,
      menu_item_id,
      name_snapshot,
      price_cop_snapshot,
      quantity,
      item_notes
    )
    values (
      v_order_id,
      v_menu_id,
      v_menu_name,
      v_effective_price,
      v_qty,
      v_final_notes
    );
  end loop;

  return jsonb_build_object(
    'success', true,
    'order_id', v_order_id,
    'created_at', v_created_at
  );
end;
$$;

revoke all on function public.staff_submit_order_request(uuid, text, jsonb) from public;
grant execute on function public.staff_submit_order_request(uuid, text, jsonb) to authenticated;

-- 7. [A-13] Restringir escritura en opciones de menú a is_admin()
drop policy if exists "staff can insert option groups" on public.menu_item_option_groups;
drop policy if exists "admins can insert option groups" on public.menu_item_option_groups;
create policy "admins can insert option groups"
  on public.menu_item_option_groups for insert
  to authenticated
  with check ((select public.is_admin()));

drop policy if exists "staff can update option groups" on public.menu_item_option_groups;
drop policy if exists "admins can update option groups" on public.menu_item_option_groups;
create policy "admins can update option groups"
  on public.menu_item_option_groups for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "staff can delete option groups" on public.menu_item_option_groups;
drop policy if exists "admins can delete option groups" on public.menu_item_option_groups;
create policy "admins can delete option groups"
  on public.menu_item_option_groups for delete
  to authenticated
  using ((select public.is_admin()));

drop policy if exists "staff can insert option choices" on public.menu_item_option_choices;
drop policy if exists "admins can insert option choices" on public.menu_item_option_choices;
create policy "admins can insert option choices"
  on public.menu_item_option_choices for insert
  to authenticated
  with check ((select public.is_admin()));

drop policy if exists "staff can update option choices" on public.menu_item_option_choices;
drop policy if exists "admins can update option choices" on public.menu_item_option_choices;
create policy "admins can update option choices"
  on public.menu_item_option_choices for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "staff can delete option choices" on public.menu_item_option_choices;
drop policy if exists "admins can delete option choices" on public.menu_item_option_choices;
create policy "admins can delete option choices"
  on public.menu_item_option_choices for delete
  to authenticated
  using ((select public.is_admin()));

-- 8. [A-15] Endurecer public.recommendations (longitud table_number, quitar DELETE a staff básico, bloquear bypass directo)
alter table public.recommendations
  drop constraint if exists recommendations_table_number_len_check;
alter table public.recommendations
  add constraint recommendations_table_number_len_check
  check (table_number is null or char_length(table_number) <= 30);

drop policy if exists "staff can manage recommendations" on public.recommendations;
drop policy if exists "staff can read all recommendations" on public.recommendations;
create policy "staff can read all recommendations"
  on public.recommendations for select
  to authenticated
  using ((select public.is_staff()));

drop policy if exists "staff can update recommendations" on public.recommendations;
create policy "staff can update recommendations"
  on public.recommendations for update
  to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

drop policy if exists "admins can delete recommendations" on public.recommendations;
create policy "admins can delete recommendations"
  on public.recommendations for delete
  to authenticated
  using ((select public.is_admin()));

-- Canalizar inserciones exclusivamente por POST /api/recommendations (service_role con honeypot + rate-limit)
drop policy if exists "public can insert recommendations" on public.recommendations;

-- 9. [A-18 / B-14] get_table_orders: filtrar también por table_token y ordenar ítems de forma determinista
create or replace function public.get_table_orders(
  p_table_id uuid,
  p_table_token text
)
returns table (
  id uuid,
  status text,
  notes text,
  source text,
  created_at timestamptz,
  acknowledged_at timestamptz,
  delivered_at timestamptz,
  items jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.cafe_tables
    where id = p_table_id and public_token = p_table_token and active = true
  ) then
    return;
  end if;

  return query
  select
    o.id,
    o.status,
    o.notes,
    o.source,
    o.created_at,
    o.acknowledged_at,
    o.delivered_at,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', i.id,
            'name_snapshot', i.name_snapshot,
            'price_cop_snapshot', i.price_cop_snapshot,
            'quantity', i.quantity,
            'item_notes', i.item_notes
          )
          order by i.created_at asc, i.id asc
        )
        from public.order_request_items i
        where i.order_request_id = o.id
      ),
      '[]'::jsonb
    ) as items
  from public.order_requests o
  where o.table_id = p_table_id
    and o.table_token = p_table_token
    and o.created_at >= now() - interval '6 hours'
  order by o.created_at desc;
end;
$$;

revoke all on function public.get_table_orders(uuid, text) from public;
grant execute on function public.get_table_orders(uuid, text) to anon, authenticated;

-- 10. [A-19] Eliminar política INSERT duplicada en order_requests y revocar can_create_order a anon/authenticated
drop policy if exists "staff can insert orders" on public.order_requests;
revoke execute on function public.can_create_order(uuid, text) from anon, authenticated;

-- 11. [A-25] RPC atómica para ajuste porcentual masivo de precios
create or replace function public.bulk_adjust_menu_prices(
  p_ids uuid[],
  p_percent numeric
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  if not public.is_admin() then
    raise exception 'No autorizado. Solo administradores pueden ajustar precios masivamente.';
  end if;

  if p_ids is null or coalesce(array_length(p_ids, 1), 0) = 0 then
    return 0;
  end if;

  if p_percent is null or p_percent = 0 or p_percent < -90 or p_percent > 300 then
    raise exception 'Porcentaje inválido (debe estar entre -90 y 300 y distinto de 0).';
  end if;

  update public.menu_items
  set price_cop = greatest(0, (round((price_cop * (1 + (p_percent / 100.0))) / 100.0) * 100)::integer)
  where id = any(p_ids);

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

revoke all on function public.bulk_adjust_menu_prices(uuid[], numeric) from public;
grant execute on function public.bulk_adjust_menu_prices(uuid[], numeric) to authenticated;

-- 12. [M-26] touch_updated_at con search_path fijo, trigger en site_settings y política SELECT en storage.objects
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists site_settings_touch_updated_at on public.site_settings;
create trigger site_settings_touch_updated_at
  before update on public.site_settings
  for each row execute function public.touch_updated_at();

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    execute 'drop policy if exists "admins can select menu images" on storage.objects';
    execute 'create policy "admins can select menu images" on storage.objects for select to authenticated using (bucket_id = ''menu-images'' and (select public.is_admin()))';
  end if;
end $$;

-- 13. [M-27 / B-14] Índices faltantes, constraints de integridad y limpieza de políticas duplicadas
drop policy if exists "admins can create categories" on public.menu_categories;

create index if not exists recommendations_status_created_idx
  on public.recommendations (status, created_at desc);

create index if not exists recommendations_table_created_idx
  on public.recommendations (table_number, created_at desc)
  where table_number is not null;

create index if not exists promotions_active_sort_idx
  on public.promotions (active, sort_order, starts_at, ends_at);

create index if not exists promotions_linked_menu_item_idx
  on public.promotions (linked_menu_item_id)
  where linked_menu_item_id is not null;

create index if not exists order_request_items_menu_item_idx
  on public.order_request_items (menu_item_id)
  where menu_item_id is not null;

create index if not exists service_requests_handled_by_idx
  on public.service_requests (handled_by)
  where handled_by is not null;

create index if not exists order_requests_handled_by_idx
  on public.order_requests (handled_by)
  where handled_by is not null;

create index if not exists menu_item_option_groups_item_sort_idx
  on public.menu_item_option_groups (menu_item_id, sort_order);

create index if not exists menu_item_option_choices_group_sort_idx
  on public.menu_item_option_choices (group_id, sort_order);

-- Integridad en promotions, tags y columnas multilingües / opciones
update public.promotions set ends_at = null where ends_at is not null and ends_at <= starts_at;
alter table public.promotions
  drop constraint if exists promotions_date_range_check;
alter table public.promotions
  add constraint promotions_date_range_check
  check (ends_at is null or ends_at > starts_at);

update public.menu_items set tags = '{}'::text[] where tags is null;
alter table public.menu_items alter column tags set default '{}'::text[];
alter table public.menu_items alter column tags set not null;

alter table public.menu_items
  drop constraint if exists menu_items_name_en_len_check,
  add constraint menu_items_name_en_len_check check (name_en is null or char_length(name_en) <= 120),
  drop constraint if exists menu_items_description_en_len_check,
  add constraint menu_items_description_en_len_check check (description_en is null or char_length(description_en) <= 600);

alter table public.menu_categories
  drop constraint if exists menu_categories_name_en_len_check,
  add constraint menu_categories_name_en_len_check check (name_en is null or char_length(name_en) <= 100);

alter table public.promotions
  drop constraint if exists promotions_title_en_len_check,
  add constraint promotions_title_en_len_check check (title_en is null or char_length(title_en) <= 140),
  drop constraint if exists promotions_description_en_len_check,
  add constraint promotions_description_en_len_check check (description_en is null or char_length(description_en) <= 600);

alter table public.menu_item_option_groups
  drop constraint if exists menu_item_option_groups_name_len_check,
  add constraint menu_item_option_groups_name_len_check check (char_length(trim(name)) between 1 and 80);

alter table public.menu_item_option_choices
  drop constraint if exists menu_item_option_choices_label_len_check,
  add constraint menu_item_option_choices_label_len_check check (char_length(trim(label)) between 1 and 80),
  drop constraint if exists menu_item_option_choices_price_delta_max_check,
  add constraint menu_item_option_choices_price_delta_max_check check (price_delta_cop >= 0 and price_delta_cop <= 500000);
