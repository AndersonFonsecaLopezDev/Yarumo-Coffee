#!/usr/bin/env node
/**
 * Script de Copia de Seguridad Local para Yarumo Coffee
 * Archivo: scripts/backup-db.mjs
 *
 * Uso: npm run db:backup
 *
 * Genera un volcado completo (esquema DDL + datos) comprimido (.sql.gz)
 * en la carpeta local `backups/` (ignorada por Git).
 */

import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { pipeline } from 'node:stream/promises'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const projectRoot = path.resolve(__dirname, '..')

function loadEnv() {
  const envFiles = ['.env.local', '.env']
  const env = { ...process.env }

  for (const file of envFiles) {
    const fullPath = path.join(projectRoot, file)
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, 'utf8')
      for (const line of content.split('\n')) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) continue
        const eqIdx = trimmed.indexOf('=')
        if (eqIdx !== -1) {
          const key = trimmed.slice(0, eqIdx).trim()
          let val = trimmed.slice(eqIdx + 1).trim()
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1)
          }
          if (!env[key]) {
            env[key] = val
          }
        }
      }
    }
  }

  if (!env.SUPABASE_PROJECT_ID && env.NEXT_PUBLIC_SUPABASE_URL) {
    try {
      const u = new URL(env.NEXT_PUBLIC_SUPABASE_URL)
      const hostParts = u.hostname.split('.')
      if (hostParts.length >= 3 && hostParts[1] === 'supabase') {
        env.SUPABASE_PROJECT_ID = hostParts[0]
      }
    } catch {}
  }

  return env
}

function safeUnlink(filePath) {
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
  } catch {}
}

function getBogotaTimestamp() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  return `${map.year}-${map.month}-${map.day}_${map.hour}-${map.minute}-${map.second}`
}

async function run() {
  const env = loadEnv()
  const backupDir = path.join(projectRoot, 'backups')
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true })
  }

  const timestamp = getBogotaTimestamp()
  const baseFilename = `yarumo_db_${timestamp}`
  const schemaPath = path.join(backupDir, `${baseFilename}_schema.sql`)
  const dataPath = path.join(backupDir, `${baseFilename}_data.sql`)
  const sqlPath = path.join(backupDir, `${baseFilename}.sql`)
  const gzPath = path.join(backupDir, `${baseFilename}.sql.gz`)

  console.log('\n=============================================================')
  console.log('📦 Yarumo Coffee · Generador de Copia de Seguridad de BD')
  console.log('=============================================================')
  console.log(`Fecha (America/Bogota): ${timestamp}`)
  console.log(`Destino: backups/${baseFilename}.sql.gz`)

  const projectId = env.SUPABASE_PROJECT_ID
  const databaseUrl = env.DATABASE_URL || env.POSTGRES_URL
  const isWin = process.platform === 'win32'

  let backupSuccess = false

  // Estrategia A: Supabase CLI (--linked con esquema + datos, pasando contraseña por env)
  if (projectId) {
    console.log(`\n▶ Intentando respaldo completo con Supabase CLI (Proyecto: ${projectId})...`)
    const spawnOpts = {
      cwd: projectRoot,
      stdio: 'inherit',
      shell: isWin,
      env: { ...process.env, ...env },
    }

    const linkRes = spawnSync('npx', ['supabase', 'link', '--project-ref', projectId], spawnOpts)
    if (linkRes.error) {
      console.warn(`⚠️ Error ejecutando npx supabase link: ${linkRes.error.message}`)
    } else if (linkRes.status === 0) {
      const schemaRes = spawnSync('npx', ['supabase', 'db', 'dump', '--linked', '-f', schemaPath], spawnOpts)
      const dataRes = spawnSync('npx', ['supabase', 'db', 'dump', '--linked', '--data-only', '-f', dataPath], spawnOpts)

      const schemaOk = !schemaRes.error && schemaRes.status === 0 && fs.existsSync(schemaPath) && fs.statSync(schemaPath).size > 0
      const dataOk = !dataRes.error && dataRes.status === 0 && fs.existsSync(dataPath) && fs.statSync(dataPath).size > 0

      if (schemaOk && dataOk) {
        await pipeline(fs.createReadStream(schemaPath), fs.createWriteStream(sqlPath))
        await pipeline(fs.createReadStream(dataPath), fs.createWriteStream(sqlPath, { flags: 'a' }))
        safeUnlink(schemaPath)
        safeUnlink(dataPath)
        backupSuccess = fs.existsSync(sqlPath) && fs.statSync(sqlPath).size > 0
      } else {
        safeUnlink(schemaPath)
        safeUnlink(dataPath)
        console.warn('⚠️ Supabase CLI no pudo completar esquema + datos. Probando alternativas...')
      }
    } else {
      console.warn('⚠️ No se pudo vincular el proyecto en Supabase CLI. Probando alternativas...')
    }
  }

  // Estrategia B: pg_dump directo si existe DATABASE_URL (sin pasar credenciales como argumento visible)
  if (!backupSuccess && databaseUrl) {
    console.log('\n▶ Intentando respaldo mediante pg_dump...')
    const pgEnv = { ...process.env, ...env }
    let pgArgs = ['--clean', '--if-exists', '-f', sqlPath]

    try {
      const parsed = new URL(databaseUrl)
      if (parsed.hostname) pgEnv.PGHOST = parsed.hostname
      if (parsed.port) pgEnv.PGPORT = parsed.port
      if (parsed.username) pgEnv.PGUSER = decodeURIComponent(parsed.username)
      if (parsed.password) pgEnv.PGPASSWORD = decodeURIComponent(parsed.password)
      const dbName = parsed.pathname.replace(/^\//, '')
      if (dbName) pgEnv.PGDATABASE = dbName
      if (parsed.searchParams.get('sslmode')) {
        pgEnv.PGSSLMODE = parsed.searchParams.get('sslmode')
      }
    } catch {
      pgArgs = ['--clean', '--if-exists', '-f', sqlPath, databaseUrl]
    }

    const res = spawnSync('pg_dump', pgArgs, {
      cwd: projectRoot,
      stdio: 'inherit',
      shell: isWin,
      env: pgEnv,
    })

    if (res.error) {
      console.warn(`⚠️ pg_dump no está disponible en el PATH: ${res.error.message}`)
    } else if (res.status === 0 && fs.existsSync(sqlPath) && fs.statSync(sqlPath).size > 0) {
      backupSuccess = true
    }
  }

  if (!backupSuccess) {
    safeUnlink(sqlPath)
    safeUnlink(schemaPath)
    safeUnlink(dataPath)
    console.error('\n❌ No se pudo generar el respaldo automáticamente.')
    console.log('\n💡 Configura en .env.local:')
    console.log('   SUPABASE_PROJECT_ID=tu-id-de-proyecto')
    console.log('   SUPABASE_DB_PASSWORD=tu-contraseña-de-base-de-datos')
    console.log('   (o DATABASE_URL para pg_dump)\n')
    process.exit(1)
  }

  console.log('\n🗜️  Comprimiendo archivo SQL con gzip (streaming)...')
  try {
    const rawSizeKb = (fs.statSync(sqlPath).size / 1024).toFixed(1)
    await pipeline(
      fs.createReadStream(sqlPath),
      zlib.createGzip({ level: 9 }),
      fs.createWriteStream(gzPath),
    )
    const gzSizeKb = (fs.statSync(gzPath).size / 1024).toFixed(1)
    safeUnlink(sqlPath)

    console.log('\n✅ ¡Copia de seguridad completa (esquema + datos) generada con éxito!')
    console.log(`   📄 Archivo: backups/${baseFilename}.sql.gz`)
    console.log(`   📊 Tamaño original: ${rawSizeKb} KB  -->  Comprimido: ${gzSizeKb} KB\n`)
  } catch (err) {
    safeUnlink(sqlPath)
    safeUnlink(gzPath)
    console.error('❌ Error al comprimir el archivo:', err instanceof Error ? err.message : String(err))
    process.exit(1)
  }
}

void run()
