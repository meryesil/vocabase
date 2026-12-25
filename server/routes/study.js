import { Router } from 'express'
import db from '../db.js'
import { authMiddleware } from '../middleware/auth.js'

const router = Router()
router.use(authMiddleware)

const ALLOWED_MODES = new Set(['focus', 'pomodoro', 'deep', 'custom', 'short_break', 'stopwatch'])
const ALLOWED_CATEGORIES = new Set([
  'Ders Kaydı',
  'Gramer Notu',
  'Okuma / Paragraf',
  'Kelime Tekrarı',
  'Deneme Analizi',
  'Genel Etüt',
])

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function formatDateIso(val) {
  if (!val) return new Date().toISOString().slice(0, 10)
  if (typeof val === 'string' && DATE_RE.test(val.trim())) return val.trim()
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10)
  return d.toISOString().slice(0, 10)
}

function serializeNote(row) {
  const dateStr =
    row.note_date instanceof Date
      ? row.note_date.toISOString().slice(0, 10)
      : String(row.note_date || '').slice(0, 10)
  return {
    id: row.id,
    note_date: dateStr,
    title: row.title,
    category: row.category || 'Ders Kaydı',
    content: row.content || '',
    duration_minutes: Number(row.duration_minutes) || 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

function serializeSession(row) {
  const dateStr =
    row.session_date instanceof Date
      ? row.session_date.toISOString().slice(0, 10)
      : String(row.session_date || '').slice(0, 10)
  return {
    id: row.id,
    session_date: dateStr,
    mode: row.mode || 'pomodoro',
    duration_minutes: Number(row.duration_minutes) || 0,
    label: row.label || '',
    completed_at: row.completed_at,
  }
}

router.get('/summary', async (req, res) => {
  try {
    const todayStr = formatDateIso(req.query.today)

    const [{ rows: aggRows }, { rows: dailyRows }, { rows: recentRows }] = await Promise.all([
      db.query(
        `SELECT
           COALESCE(SUM(CASE WHEN session_date = $2::date THEN duration_minutes ELSE 0 END), 0)::int AS today_minutes,
           COALESCE(SUM(CASE WHEN session_date >= ($2::date - INTERVAL '6 days') THEN duration_minutes ELSE 0 END), 0)::int AS week_minutes,
           COALESCE(SUM(duration_minutes), 0)::int AS total_minutes,
           COUNT(*)::int AS total_sessions,
           COUNT(CASE WHEN session_date = $2::date THEN 1 END)::int AS today_sessions
         FROM study_sessions
         WHERE user_id = $1`,
        [req.userId, todayStr]
      ),
      db.query(
        `SELECT to_char(session_date, 'YYYY-MM-DD') AS day, COALESCE(SUM(duration_minutes), 0)::int AS minutes
         FROM study_sessions
         WHERE user_id = $1 AND session_date >= ($2::date - INTERVAL '6 days')
         GROUP BY session_date
         ORDER BY session_date ASC`,
        [req.userId, todayStr]
      ),
      db.query(
        `SELECT * FROM study_sessions
         WHERE user_id = $1
         ORDER BY completed_at DESC
         LIMIT 8`,
        [req.userId]
      ),
    ])

    const agg = aggRows[0] || {}
    res.json({
      summary: {
        todayMinutes: agg.today_minutes || 0,
        weekMinutes: agg.week_minutes || 0,
        totalMinutes: agg.total_minutes || 0,
        totalSessions: agg.total_sessions || 0,
        todaySessions: agg.today_sessions || 0,
        dailyMinutes: dailyRows,
        recentSessions: recentRows.map(serializeSession),
      },
    })
  } catch (err) {
    console.error('Etüt özeti alınamadı:', err)
    res.status(500).json({ error: 'Etüt özeti yüklenemedi.' })
  }
})

router.post('/sessions', async (req, res) => {
  const { mode, durationMinutes, label, sessionDate } = req.body || {}
  const mins = Number(durationMinutes)

  if (!Number.isInteger(mins) || mins < 1 || mins > 600) {
    return res.status(400).json({ error: 'Etüt süresi 1 ile 600 dakika arasında olmalıdır.' })
  }

  const safeMode = ALLOWED_MODES.has(mode) ? mode : 'pomodoro'
  const safeLabel = String(label || '').trim().slice(0, 160)
  const safeDate = formatDateIso(sessionDate)

  try {
    const { rows } = await db.query(
      `INSERT INTO study_sessions (user_id, session_date, mode, duration_minutes, label)
       VALUES ($1, $2::date, $3, $4, $5)
       RETURNING *`,
      [req.userId, safeDate, safeMode, mins, safeLabel]
    )
    res.status(201).json({ session: serializeSession(rows[0]) })
  } catch (err) {
    console.error('Etüt oturumu kaydedilemedi:', err)
    res.status(500).json({ error: 'Etüt oturumu kaydedilemedi.' })
  }
})

router.get('/notes', async (req, res) => {
  try {
    const { date, category, q } = req.query
    const params = [req.userId]
    const clauses = ['user_id = $1']

    if (date && DATE_RE.test(String(date).trim())) {
      params.push(String(date).trim())
      clauses.push(`note_date = $${params.length}::date`)
    }

    if (category && ALLOWED_CATEGORIES.has(String(category))) {
      params.push(String(category))
      clauses.push(`category = $${params.length}`)
    }

    if (q && String(q).trim()) {
      params.push(`%${String(q).trim().toLowerCase()}%`)
      clauses.push(`(LOWER(title) LIKE $${params.length} OR LOWER(content) LIKE $${params.length})`)
    }

    const { rows } = await db.query(
      `SELECT * FROM study_notes
       WHERE ${clauses.join(' AND ')}
       ORDER BY note_date DESC, updated_at DESC, id DESC`,
      params
    )

    res.json({ notes: rows.map(serializeNote) })
  } catch (err) {
    console.error('Çalışma notları alınamadı:', err)
    res.status(500).json({ error: 'Çalışma notları yüklenemedi.' })
  }
})

router.post('/notes', async (req, res) => {
  const { noteDate, title, category, content, durationMinutes } = req.body || {}
  const cleanTitle = String(title || '').trim()

  if (!cleanTitle) {
    return res.status(400).json({ error: 'Lütfen notunuz için bir başlık girin.' })
  }
  if (cleanTitle.length > 200) {
    return res.status(400).json({ error: 'Başlık en fazla 200 karakter olabilir.' })
  }

  const cleanContent = String(content || '').trim()
  if (cleanContent.length > 15000) {
    return res.status(400).json({ error: 'Not içeriği en fazla 15.000 karakter olabilir.' })
  }

  const safeCategory = ALLOWED_CATEGORIES.has(category) ? category : 'Ders Kaydı'
  const safeDate = formatDateIso(noteDate)
  const mins = durationMinutes === '' || durationMinutes === null || durationMinutes === undefined ? 0 : Number(durationMinutes)
  const safeDuration = Number.isInteger(mins) && mins >= 0 && mins <= 600 ? mins : 0

  try {
    const { rows } = await db.query(
      `INSERT INTO study_notes (user_id, note_date, title, category, content, duration_minutes)
       VALUES ($1, $2::date, $3, $4, $5, $6)
       RETURNING *`,
      [req.userId, safeDate, cleanTitle, safeCategory, cleanContent, safeDuration]
    )
    res.status(201).json({ note: serializeNote(rows[0]) })
  } catch (err) {
    console.error('Çalışma notu kaydedilemedi:', err)
    res.status(500).json({ error: 'Not kaydedilemedi.' })
  }
})

router.patch('/notes/:id', async (req, res) => {
  const noteId = Number(req.params.id)
  if (!Number.isInteger(noteId) || noteId <= 0) {
    return res.status(400).json({ error: 'Geçersiz not kimliği.' })
  }

  try {
    const { rows: existingRows } = await db.query(
      'SELECT * FROM study_notes WHERE id = $1 AND user_id = $2',
      [noteId, req.userId]
    )
    const existing = existingRows[0]
    if (!existing) {
      return res.status(404).json({ error: 'Not bulunamadı.' })
    }

    const { noteDate, title, category, content, durationMinutes } = req.body || {}
    const cleanTitle = title !== undefined ? String(title).trim() : existing.title
    if (!cleanTitle || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Başlık 1 ile 200 karakter arasında olmalıdır.' })
    }

    const cleanContent = content !== undefined ? String(content).trim() : existing.content
    if (cleanContent.length > 15000) {
      return res.status(400).json({ error: 'Not içeriği en fazla 15.000 karakter olabilir.' })
    }

    const safeCategory =
      category !== undefined && ALLOWED_CATEGORIES.has(category) ? category : existing.category
    const safeDate = noteDate !== undefined ? formatDateIso(noteDate) : existing.note_date
    let safeDuration = existing.duration_minutes
    if (durationMinutes !== undefined) {
      const m = Number(durationMinutes)
      safeDuration = Number.isInteger(m) && m >= 0 && m <= 600 ? m : 0
    }

    const { rows: updated } = await db.query(
      `UPDATE study_notes
       SET note_date = $1::date, title = $2, category = $3, content = $4, duration_minutes = $5, updated_at = CURRENT_TIMESTAMP
       WHERE id = $6 AND user_id = $7
       RETURNING *`,
      [safeDate, cleanTitle, safeCategory, cleanContent, safeDuration, noteId, req.userId]
    )

    res.json({ note: serializeNote(updated[0]) })
  } catch (err) {
    console.error('Çalışma notu güncellenemedi:', err)
    res.status(500).json({ error: 'Not güncellenemedi.' })
  }
})

router.delete('/notes/:id', async (req, res) => {
  const noteId = Number(req.params.id)
  if (!Number.isInteger(noteId) || noteId <= 0) {
    return res.status(400).json({ error: 'Geçersiz not kimliği.' })
  }

  try {
    const result = await db.query('DELETE FROM study_notes WHERE id = $1 AND user_id = $2', [
      noteId,
      req.userId,
    ])
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Not bulunamadı.' })
    }
    res.json({ ok: true })
  } catch (err) {
    console.error('Çalışma notu silinemedi:', err)
    res.status(500).json({ error: 'Not silinemedi.' })
  }
})

export default router
