# Guía de Activación y Gestión de Autenticación Multifactor (MFA / 2FA)
## Yarumo Coffee · Panel de Staff (`/staff`)

Esta guía describe el procedimiento técnico y operativo para habilitar la **Autenticación en Dos Pasos (TOTP / Authenticator)** en Supabase Auth, protegiendo las cuentas con roles críticos (`owner` y `manager`).

---

### 1. ¿Por qué es fundamental para Yarumo Coffee?
El panel `/staff` gestiona precios, catálogo comercial, comandas de mesas en tiempo real y credenciales de empleados. La activación de MFA impide accesos no autorizados incluso ante filtraciones accidentales de contraseña o ataques de phishing.

---

### 2. Activación en el Dashboard de Supabase
1. Ingresa a [https://supabase.com/dashboard](https://supabase.com/dashboard) y selecciona el proyecto de Yarumo Coffee.
2. En la barra lateral izquierda, dirígete a **Authentication** > **Providers** (o **Configuration** > **Auth**).
3. Localiza la sección **Multi-Factor Authentication (MFA)**.
4. Asegúrate de que **TOTP (Time-based One-time Password)** esté en estado **Enabled**.
5. Configura la política de aplicación recomendada:
   - **Max Enrolled Factors Per User:** `2` (permite registrar un factor principal y uno de respaldo).

---

### 3. Procedimiento de Inscripción en `/staff` (Pendiente de UI)
> **Estado actual:** La interfaz de inscripción TOTP dentro de `/staff` todavía no está implementada; esta sección documenta el flujo previsto de Supabase Auth para cuando se incorpore en el panel.

1. Iniciar sesión normalmente con correo y contraseña en `/staff`.
2. Una vez implementada la sección de seguridad en **Configuración** (`settings`) o perfil de usuario:
   - La app invocará el flujo nativo de Supabase Auth:
     ```ts
     const { data, error } = await supabase.auth.mfa.enroll({
       factorType: 'totp',
       friendlyName: 'Yarumo Authenticator'
     })
     ```
   - Se presentará un código QR en pantalla o la clave secreta manual.
3. El usuario escanea el código QR con su aplicación de autenticación preferida:
   - **Google Authenticator** (Android / iOS)
   - **1Password** o **Bitwarden**
   - **Microsoft Authenticator**
4. Se introduce el código temporal de 6 dígitos para verificar y activar el factor:
   ```ts
   await supabase.auth.mfa.challengeAndVerify({
     factorId: data.id,
     code: '123456'
   })
   ```

---

### 4. Aplicación de Políticas RLS y Nivel de Garantía (AAL2)
> **Importante:** No apliques `as restrictive for all` sobre `staff_profiles`, ya que bloquearía `SELECT` del propio perfil antes de completar el desafío MFA. Restringe únicamente mutaciones (`INSERT`, `UPDATE`, `DELETE`) y exige AAL2 en el servidor dentro de `/api/admin/users` (que usa `service_role` y omite RLS).

```sql
-- Ejemplo de políticas Postgres RLS restrictivas solo para escrituras (requiere AAL2)
create policy "Solo administradores con MFA pueden crear perfiles"
on public.staff_profiles
as restrictive
for insert
to authenticated
with check (
  auth.jwt()->>'aal' = 'aal2'
);

create policy "Solo administradores con MFA pueden editar perfiles"
on public.staff_profiles
as restrictive
for update
to authenticated
using (
  auth.jwt()->>'aal' = 'aal2'
)
with check (
  auth.jwt()->>'aal' = 'aal2'
);

create policy "Solo administradores con MFA pueden eliminar perfiles"
on public.staff_profiles
as restrictive
for delete
to authenticated
using (
  auth.jwt()->>'aal' = 'aal2'
);
```

Además, en el endpoint de servidor `/api/admin/users` (que opera con `createAdminClient()`), verifica explícitamente el nivel AAL del usuario autenticado usando `supabase.auth.mfa.getAuthenticatorAssuranceLevel()` y rechaza peticiones con `currentLevel !== 'aal2'` cuando `nextLevel === 'aal2'`.

---

### 5. Plan de Contingencia y Recuperación
- **¿Qué hacer si un administrador pierde su teléfono?**
  1. El usuario con rol `owner` ingresa a Supabase Dashboard > **Authentication** > **Users**.
  2. Localiza al usuario afectado y hace clic en **View User Factors**.
  3. Desvincula el factor TOTP perdido.
  4. El empleado vuelve a iniciar sesión con contraseña e inscribe su nuevo dispositivo.
