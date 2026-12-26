-- Migración: Políticas RLS restrictivas de MFA (AAL2) para mutaciones en public.staff_profiles
-- Solo restringe INSERT, UPDATE y DELETE para no bloquear SELECT del propio perfil antes de completar el desafío MFA.

drop policy if exists "Solo administradores con MFA pueden crear perfiles" on public.staff_profiles;
create policy "Solo administradores con MFA pueden crear perfiles"
  on public.staff_profiles
  as restrictive
  for insert
  to authenticated
  with check (
    (select auth.jwt()->>'aal') = 'aal2'
  );

drop policy if exists "Solo administradores con MFA pueden editar perfiles" on public.staff_profiles;
create policy "Solo administradores con MFA pueden editar perfiles"
  on public.staff_profiles
  as restrictive
  for update
  to authenticated
  using (
    (select auth.jwt()->>'aal') = 'aal2'
  )
  with check (
    (select auth.jwt()->>'aal') = 'aal2'
  );

drop policy if exists "Solo administradores con MFA pueden eliminar perfiles" on public.staff_profiles;
create policy "Solo administradores con MFA pueden eliminar perfiles"
  on public.staff_profiles
  as restrictive
  for delete
  to authenticated
  using (
    (select auth.jwt()->>'aal') = 'aal2'
  );
