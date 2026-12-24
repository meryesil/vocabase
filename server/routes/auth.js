import { Router } from 'express'
import bcrypt from 'bcryptjs'
import db from '../db.js'
import { signToken, authMiddleware } from '../middleware/auth.js'

const router = Router()

const ALLOWED_EXAM_GOALS = new Set(['yokdil', 'yds'])
const ALLOWED_YOKDIL_FIELDS = new Set(['fen', 'saglik', 'sosyal'])

const USER_SELECT_FIELDS = `
  id, email, display_name, exam_goal, exam_field,
  target_score, has_taken_exam, prev_exam_type,
  prev_exam_score, prev_exam_correct, prev_exam_wrong,
  created_at
`

function serializeUser(row) {
  if (!row) return null
  return {
    id: row.id,
    email: row.email,
    display_name: row.display_name,
    exam_goal: row.exam_goal || null,
    exam_field: row.exam_field || null,
    target_score: row.target_score !== null && row.target_score !== undefined ? Number(row.target_score) : null,
    has_taken_exam: Boolean(row.has_taken_exam),
    prev_exam_type: row.prev_exam_type || null,
    prev_exam_score:
      row.prev_exam_score !== null && row.prev_exam_score !== undefined ? Number(row.prev_exam_score) : null,
    prev_exam_correct:
      row.prev_exam_correct !== null && row.prev_exam_correct !== undefined ? Number(row.prev_exam_correct) : null,
    prev_exam_wrong:
      row.prev_exam_wrong !== null && row.prev_exam_wrong !== undefined ? Number(row.prev_exam_wrong) : null,
    created_at: row.created_at,
  }
}

function parseOptionalScore(val) {
  if (val === null || val === undefined || val === '') return { ok: true, value: null }
  const num = Number(val)
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return { ok: false, error: 'Puan değeri 0 ile 100 arasında olmalıdır.' }
  }
  return { ok: true, value: Math.round(num * 100) / 100 }
}

function parseOptionalCount(val, label) {
  if (val === null || val === undefined || val === '') return { ok: true, value: null }
  const num = Number(val)
  if (!Number.isInteger(num) || num < 0 || num > 80) {
    return { ok: false, error: `${label} 0 ile 80 arasında tam sayı olmalıdır.` }
  }
  return { ok: true, value: num }
}

router.post('/register', async (req, res) => {
  const { email, password, displayName } = req.body

  if (!email?.trim() || !password || !displayName?.trim()) {
    return res
      .status(400)
      .json({ error: 'Lütfen ad-soyad, e-posta ve şifre alanlarının tamamını eksiksiz doldurun.' })
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Güvenliğiniz için şifreniz en az 6 karakterden oluşmalıdır.' })
  }

  try {
    const { rows: existing } = await db.query('SELECT id FROM users WHERE email = $1', [email.trim().toLowerCase()])
    if (existing.length > 0) {
      return res.status(409).json({
        error:
          'Bu e-posta adresi ile daha önce üye olunmuş! Lütfen giriş yapmayı deneyin veya farklı bir e-posta adresi kullanın.',
      })
    }

    const hash = await bcrypt.hash(password, 10)
    const { rows: inserted } = await db.query(
      `INSERT INTO users (email, password_hash, display_name)
       VALUES ($1, $2, $3)
       RETURNING ${USER_SELECT_FIELDS}`,
      [email.trim().toLowerCase(), hash, displayName.trim()]
    )

    const user = serializeUser(inserted[0])
    const token = signToken(user)
    res.status(201).json({ token, user })
  } catch (err) {
    console.error('Kayıt hatası:', err)
    res.status(500).json({ error: 'Sunucuda bir hata oluştu, lütfen tekrar deneyin.' })
  }
})

router.post('/login', async (req, res) => {
  const { email, password } = req.body

  if (!email?.trim() || !password) {
    return res.status(400).json({ error: 'Lütfen e-posta adresinizi ve şifrenizi girin.' })
  }

  try {
    const { rows } = await db.query(
      `SELECT password_hash, ${USER_SELECT_FIELDS} FROM users WHERE email = $1`,
      [email.trim().toLowerCase()]
    )
    const row = rows[0]

    if (!row || !(await bcrypt.compare(password, row.password_hash))) {
      return res.status(401).json({
        error: 'E-posta adresiniz veya şifreniz hatalı! Lütfen bilgilerinizi kontrol edip tekrar deneyin.',
      })
    }

    const user = serializeUser(row)
    const token = signToken(user)
    res.json({ token, user })
  } catch (err) {
    console.error('Giriş hatası:', err)
    res.status(500).json({ error: 'Sunucuda bir hata oluştu, lütfen tekrar deneyin.' })
  }
})

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const { rows } = await db.query(`SELECT ${USER_SELECT_FIELDS} FROM users WHERE id = $1`, [req.userId])
    const user = serializeUser(rows[0])

    if (!user) return res.status(404).json({ error: 'Kullanıcı bulunamadı' })
    res.json({ user })
  } catch (err) {
    console.error('Kullanıcı bilgisi alma hatası:', err)
    res.status(500).json({ error: 'Kullanıcı bilgileri alınamadı' })
  }
})

router.patch('/me', authMiddleware, async (req, res) => {
  const {
    displayName,
    examGoal,
    examField,
    targetScore,
    hasTakenExam,
    prevExamType,
    prevExamScore,
    prevExamCorrect,
    prevExamWrong,
  } = req.body

  const updates = []
  const values = []

  const addUpdate = (column, value) => {
    values.push(value)
    updates.push(`${column} = $${values.length}`)
  }

  if (displayName !== undefined) {
    const trimmed = String(displayName).trim()
    if (trimmed.length < 2) {
      return res.status(400).json({ error: 'Ad soyad en az 2 karakter olmalıdır.' })
    }
    addUpdate('display_name', trimmed)
  }

  let normalizedGoal = null
  if (examGoal !== undefined) {
    normalizedGoal = String(examGoal).trim().toLowerCase()
    if (!ALLOWED_EXAM_GOALS.has(normalizedGoal)) {
      return res.status(400).json({ error: 'Geçersiz sınav hedefi. Sadece YÖKDİL veya YDS seçilebilir.' })
    }
    addUpdate('exam_goal', normalizedGoal)
    if (normalizedGoal === 'yds') {
      addUpdate('exam_field', null)
    }
  }

  if (examField !== undefined && normalizedGoal !== 'yds') {
    if (examField === null || examField === '') {
      addUpdate('exam_field', null)
    } else {
      const normalizedField = String(examField).trim().toLowerCase()
      if (!ALLOWED_YOKDIL_FIELDS.has(normalizedField)) {
        return res.status(400).json({ error: 'Geçersiz YÖKDİL alanı. Fen, Sağlık veya Sosyal seçilebilir.' })
      }
      addUpdate('exam_field', normalizedField)
    }
  }

  if (targetScore !== undefined) {
    const parsedTarget = parseOptionalScore(targetScore)
    if (!parsedTarget.ok) return res.status(400).json({ error: parsedTarget.error })
    addUpdate('target_score', parsedTarget.value)
  }

  if (hasTakenExam !== undefined) {
    const taken = Boolean(hasTakenExam)
    addUpdate('has_taken_exam', taken)

    if (!taken) {
      addUpdate('prev_exam_type', null)
      addUpdate('prev_exam_score', null)
      addUpdate('prev_exam_correct', null)
      addUpdate('prev_exam_wrong', null)
    }
  }

  const shouldProcessPrevFields = hasTakenExam === undefined || Boolean(hasTakenExam)
  if (shouldProcessPrevFields) {
    if (prevExamType !== undefined) {
      if (prevExamType === null || prevExamType === '') {
        addUpdate('prev_exam_type', null)
      } else {
        const normPrev = String(prevExamType).trim().toLowerCase()
        if (!ALLOWED_EXAM_GOALS.has(normPrev)) {
          return res.status(400).json({ error: 'Önceki sınav türü yalnızca YÖKDİL veya YDS olabilir.' })
        }
        addUpdate('prev_exam_type', normPrev)
      }
    }

    if (prevExamScore !== undefined) {
      const parsedScore = parseOptionalScore(prevExamScore)
      if (!parsedScore.ok) return res.status(400).json({ error: parsedScore.error })
      addUpdate('prev_exam_score', parsedScore.value)
    }

    let parsedCorrectVal = null
    let parsedWrongVal = null

    if (prevExamCorrect !== undefined) {
      const parsedCorrect = parseOptionalCount(prevExamCorrect, 'Doğru sayısı')
      if (!parsedCorrect.ok) return res.status(400).json({ error: parsedCorrect.error })
      parsedCorrectVal = parsedCorrect.value
      addUpdate('prev_exam_correct', parsedCorrect.value)
    }

    if (prevExamWrong !== undefined) {
      const parsedWrong = parseOptionalCount(prevExamWrong, 'Yanlış sayısı')
      if (!parsedWrong.ok) return res.status(400).json({ error: parsedWrong.error })
      parsedWrongVal = parsedWrong.value
      addUpdate('prev_exam_wrong', parsedWrong.value)
    }

    if (parsedCorrectVal !== null && parsedWrongVal !== null && parsedCorrectVal + parsedWrongVal > 80) {
      return res.status(400).json({ error: 'Doğru ve yanlış sayılarının toplamı 80 soruyu geçemez.' })
    }
  }

  try {
    if (updates.length > 0) {
      values.push(req.userId)
      await db.query(`UPDATE users SET ${updates.join(', ')} WHERE id = $${values.length}`, values)
    }

    const { rows } = await db.query(`SELECT ${USER_SELECT_FIELDS} FROM users WHERE id = $1`, [req.userId])
    res.json({ user: serializeUser(rows[0]) })
  } catch (err) {
    console.error('Profil güncelleme hatası:', err)
    res.status(500).json({ error: 'Profil güncellenemedi' })
  }
})

export default router
