import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pkg from 'pg'

const { Pool } = pkg

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const envPath = path.join(__dirname, '..', '.env')

if (fs.existsSync(envPath)) {
  try {
    const envConfig = fs.readFileSync(envPath, 'utf8')
    for (const line of envConfig.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx === -1) continue
      const key = trimmed.slice(0, eqIdx).trim()
      const value = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '')
      if (key && process.env[key] === undefined) {
        process.env[key] = value
      }
    }
  } catch (err) {
    console.error('.env dosyası yüklenirken uyarı:', err.message)
  }
}

const rawConnectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  ''

function sanitizeConnectionString(urlStr) {
  if (!urlStr) return ''
  try {
    const parsed = new URL(urlStr)
    parsed.searchParams.delete('sslmode')
    parsed.searchParams.delete('uselibpqcompat')
    return parsed.toString()
  } catch {
    return urlStr
  }
}

const connectionString = sanitizeConnectionString(rawConnectionString)

function isLocalHost(hostOrUrl) {
  if (!hostOrUrl) return true
  const lower = hostOrUrl.toLowerCase()
  return (
    lower.includes('localhost') ||
    lower.includes('127.0.0.1') ||
    lower.includes('postgres-db')
  )
}

function resolveSslConfig() {
  if (process.env.DB_SSL === 'false') return false
  if (process.env.DB_SSL === 'true') return { rejectUnauthorized: false }
  const target = rawConnectionString || process.env.DB_HOST || process.env.POSTGRES_HOST || 'localhost'
  return isLocalHost(target) ? false : { rejectUnauthorized: false }
}

const poolConfig = connectionString
  ? {
      connectionString,
      ssl: resolveSslConfig(),
      max: process.env.VERCEL ? 5 : 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
    }
  : {
      user: process.env.DB_USER || process.env.POSTGRES_USER || 'postgres',
      password: process.env.DB_PASSWORD || process.env.POSTGRES_PASSWORD || '',
      host: process.env.DB_HOST || process.env.POSTGRES_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      database: process.env.DB_NAME || process.env.POSTGRES_DB || 'vocabase_db',
      ssl: resolveSslConfig(),
      max: process.env.VERCEL ? 5 : 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
    }

const pool = new Pool(poolConfig)

pool.on('error', (err) => {
  console.error('PostgreSQL havuz (pool) hatası:', err.message)
})

const schemaStatements = [
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    exam_goal VARCHAR(255),
    exam_field VARCHAR(50),
    target_score NUMERIC(5,2),
    has_taken_exam BOOLEAN DEFAULT FALSE,
    prev_exam_type VARCHAR(20),
    prev_exam_score NUMERIC(5,2),
    prev_exam_correct SMALLINT,
    prev_exam_wrong SMALLINT,
    avatar_url TEXT,
    bio TEXT DEFAULT '',
    study_note VARCHAR(160) DEFAULT '',
    xp INTEGER DEFAULT 0,
    streak_days INTEGER DEFAULT 0,
    last_active_date VARCHAR(50),
    daily_goal INTEGER DEFAULT 15,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS sections (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT DEFAULT '',
    color VARCHAR(50) DEFAULT '#6366f1',
    icon VARCHAR(50) DEFAULT 'book',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS words (
    id SERIAL PRIMARY KEY,
    section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    english VARCHAR(255) NOT NULL,
    turkish VARCHAR(255) NOT NULL,
    example TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    mastery_level INTEGER DEFAULT 0,
    last_quizzed TIMESTAMPTZ,
    word_type VARCHAR(50) DEFAULT 'Genel',
    synonyms TEXT DEFAULT '',
    antonyms TEXT DEFAULT '',
    difficulty INTEGER DEFAULT 2,
    is_favorite INTEGER DEFAULT 0,
    correct_count INTEGER DEFAULT 0,
    wrong_count INTEGER DEFAULT 0,
    next_review_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS study_notes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    note_date DATE NOT NULL DEFAULT CURRENT_DATE,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(60) DEFAULT 'Ders Kaydı',
    content TEXT DEFAULT '',
    duration_minutes INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS study_sessions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_date DATE NOT NULL DEFAULT CURRENT_DATE,
    mode VARCHAR(30) DEFAULT 'pomodoro',
    duration_minutes INTEGER NOT NULL,
    label VARCHAR(160) DEFAULT '',
    completed_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS study_note_files (
    id SERIAL PRIMARY KEY,
    note_id INTEGER NOT NULL REFERENCES study_notes(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(120) NOT NULL,
    file_size INTEGER NOT NULL,
    file_data BYTEA NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sections_user ON sections(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_words_section ON words(section_id)`,
  `CREATE INDEX IF NOT EXISTS idx_words_user ON words(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_study_notes_user_date ON study_notes(user_id, note_date DESC, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_study_sessions_user_date ON study_sessions(user_id, session_date DESC, completed_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_study_note_files_note ON study_note_files(note_id, created_at ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_study_note_files_user ON study_note_files(user_id)`,
]

const migrations = [
  ['users', 'exam_field', 'VARCHAR(50)'],
  ['users', 'target_score', 'NUMERIC(5,2)'],
  ['users', 'has_taken_exam', 'BOOLEAN DEFAULT FALSE'],
  ['users', 'prev_exam_type', 'VARCHAR(20)'],
  ['users', 'prev_exam_score', 'NUMERIC(5,2)'],
  ['users', 'prev_exam_correct', 'SMALLINT'],
  ['users', 'prev_exam_wrong', 'SMALLINT'],
  ['users', 'avatar_url', 'TEXT'],
  ['users', 'bio', "TEXT DEFAULT ''"],
  ['users', 'study_note', "VARCHAR(160) DEFAULT ''"],
  ['users', 'xp', 'INTEGER DEFAULT 0'],
  ['users', 'streak_days', 'INTEGER DEFAULT 0'],
  ['users', 'last_active_date', 'VARCHAR(50)'],
  ['users', 'daily_goal', 'INTEGER DEFAULT 15'],
  ['words', 'word_type', "VARCHAR(50) DEFAULT 'Genel'"],
  ['words', 'synonyms', "TEXT DEFAULT ''"],
  ['words', 'antonyms', "TEXT DEFAULT ''"],
  ['words', 'difficulty', 'INTEGER DEFAULT 2'],
  ['words', 'is_favorite', 'INTEGER DEFAULT 0'],
  ['words', 'correct_count', 'INTEGER DEFAULT 0'],
  ['words', 'wrong_count', 'INTEGER DEFAULT 0'],
  ['words', 'next_review_at', 'TIMESTAMPTZ'],
]

export async function initDb() {
  const client = await pool.connect()
  try {
    for (const stmt of schemaStatements) {
      await client.query(stmt)
    }

    for (const [table, col, def] of migrations) {
      try {
        await client.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${col} ${def}`)
      } catch {
        // Kolon zaten mevcutsa yok say
      }
    }
    console.log('PostgreSQL veritabanı ve tabloları hazırlandı.')
  } finally {
    client.release()
  }
}

let initPromise = null

export function ensureDbInitialized() {
  if (process.env.SKIP_DB_INIT === 'true') {
    return Promise.resolve()
  }
  if (!initPromise) {
    initPromise = initDb().catch((err) => {
      initPromise = null
      throw err
    })
  }
  return initPromise
}

export const query = (text, params) => pool.query(text, params)
export const getClient = () => pool.connect()

export default {
  query,
  getClient,
  initDb,
  ensureDbInitialized,
}
