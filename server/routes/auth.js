import { Router } from 'express'
import bcrypt from 'bcryptjs'
import db from '../db.js'
import { signToken, authMiddleware } from '../middleware/auth.js'

const router = Router()

const ALLOWED_EXAM_GOALS = new Set(['yokdil', 'yds'])
const ALLOWED_YOKDIL_FIELDS = new Set(['fen', 'saglik', 'sosyal'])
const AVATAR_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/
const MAX_AVATAR_LENGTH = 350000
const PASSWORD_HAS_LETTER_RE = /[A-Za-zÇĞİÖŞÜçğıöşü]/
const PASSWORD_HAS_DIGIT_RE = /\d/

function validateStrongPassword(pw) {
  const str = String(pw || '')
  if (str.length < 8) {
    return 'Şifreniz en az 8 karakter uzunluğunda olmalıdır.'
  }
  if (!PASSWORD_HAS_LETTER_RE.test(str) || !PASSWORD_HAS_DIGIT_RE.test(str)) {
    return 'Şifreniz en az bir harf ve bir rakam içermelidir.'
  }
  return null
}

const USER_SELECT_FIELDS = `
  id, email, display_name, exam_goal, exam_field,
  target_score, has_taken_exam, prev_exam_type,
  prev_exam_score, prev_exam_correct, prev_exam_wrong,
  avatar_url, bio, study_note, daily_goal, xp, streak_days,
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
    avatar_url: row.avatar_url || null,
    bio: row.bio || '',
    study_note: row.study_note || '',
    daily_goal: row.daily_goal !== null && row.daily_goal !== undefined ? Number(row.daily_goal) : 15,
    xp: row.xp || 0,
    streak_days: row.streak_days || 0,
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
  const pwError = validateStrongPassword(password)
  if (pwError) {
    return res.status(400).json({ error: pwError })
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
    avatarUrl,
    bio,
    studyNote,
    dailyGoal,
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
    if (trimmed.length > 80) {
      return res.status(400).json({ error: 'Ad soyad en fazla 80 karakter olabilir.' })
    }
    addUpdate('display_name', trimmed)
  }

  if (avatarUrl !== undefined) {
    if (avatarUrl === null || avatarUrl === '') {
      addUpdate('avatar_url', null)
    } else {
      const str = String(avatarUrl).trim()
      if (str.length > MAX_AVATAR_LENGTH || !AVATAR_DATA_URL_RE.test(str)) {
        return res.status(400).json({
          error: 'Geçersiz profil fotoğrafı formatı veya boyutu. Lütfen JPG, PNG veya WebP görsel seçin.',
        })
      }
      addUpdate('avatar_url', str)
    }
  }

  if (bio !== undefined) {
    const trimmedBio = String(bio ?? '').trim()
    if (trimmedBio.length > 400) {
      return res.status(400).json({ error: 'Hakkımda alanı en fazla 400 karakter olabilir.' })
    }
    addUpdate('bio', trimmedBio)
  }

  if (studyNote !== undefined) {
    const trimmedNote = String(studyNote ?? '').trim()
    if (trimmedNote.length > 160) {
      return res.status(400).json({ error: 'Akademik hedef notu en fazla 160 karakter olabilir.' })
    }
    addUpdate('study_note', trimmedNote)
  }

  if (dailyGoal !== undefined) {
    const goalNum = Number(dailyGoal)
    if (!Number.isInteger(goalNum) || goalNum < 5 || goalNum > 200) {
      return res.status(400).json({ error: 'Günlük kelime hedefi 5 ile 200 arasında tam sayı olmalıdır.' })
    }
    addUpdate('daily_goal', goalNum)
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

router.post('/change-password', authMiddleware, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {}

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Mevcut şifrenizi ve yeni şifrenizi eksiksiz girin.' })
  }
  const pwError = validateStrongPassword(newPassword)
  if (pwError) {
    return res.status(400).json({ error: pwError })
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ error: 'Yeni şifre mevcut şifrenizle aynı olamaz.' })
  }

  try {
    const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.userId])
    const row = rows[0]
    if (!row) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' })

    const valid = await bcrypt.compare(currentPassword, row.password_hash)
    if (!valid) {
      return res.status(401).json({ error: 'Mevcut şifreniz hatalı.' })
    }

    const newHash = await bcrypt.hash(String(newPassword), 10)
    await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, req.userId])
    res.json({ ok: true, message: 'Şifreniz başarıyla güncellendi.' })
  } catch (err) {
    console.error('Şifre güncelleme hatası:', err)
    res.status(500).json({ error: 'Şifre güncellenemedi. Lütfen tekrar deneyin.' })
  }
})

router.post('/change-email', authMiddleware, async (req, res) => {
  const { newEmail, currentPassword } = req.body || {}
  const normalized = String(newEmail || '').trim().toLowerCase()

  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return res.status(400).json({ error: 'Lütfen geçerli bir yeni e-posta adresi girin.' })
  }
  if (!currentPassword) {
    return res.status(400).json({ error: 'Güvenlik doğrulaması için mevcut şifrenizi girin.' })
  }

  try {
    const { rows } = await db.query(
      `SELECT password_hash, ${USER_SELECT_FIELDS} FROM users WHERE id = $1`,
      [req.userId]
    )
    const row = rows[0]
    if (!row) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' })

    if (row.email === normalized) {
      return res.status(400).json({ error: 'Yeni e-posta adresi mevcut adresinizle aynı.' })
    }

    const valid = await bcrypt.compare(currentPassword, row.password_hash)
    if (!valid) {
      return res.status(401).json({ error: 'Mevcut şifreniz hatalı.' })
    }

    const { rows: existing } = await db.query('SELECT id FROM users WHERE email = $1 AND id <> $2', [
      normalized,
      req.userId,
    ])
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Bu e-posta adresi başka bir hesap tarafından kullanılıyor.' })
    }

    const { rows: updated } = await db.query(
      `UPDATE users SET email = $1 WHERE id = $2 RETURNING ${USER_SELECT_FIELDS}`,
      [normalized, req.userId]
    )
    const user = serializeUser(updated[0])
    const token = signToken(user)
    res.json({ token, user })
  } catch (err) {
    console.error('E-posta güncelleme hatası:', err)
    res.status(500).json({ error: 'E-posta güncellenemedi. Lütfen tekrar deneyin.' })
  }
})

router.delete('/me', authMiddleware, async (req, res) => {
  const { currentPassword } = req.body || {}
  if (!currentPassword) {
    return res.status(400).json({ error: 'Hesabı silmek için mevcut şifrenizi onaylamanız gerekir.' })
  }

  try {
    const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.userId])
    const row = rows[0]
    if (!row) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' })

    const valid = await bcrypt.compare(currentPassword, row.password_hash)
    if (!valid) {
      return res.status(401).json({ error: 'Şifreniz hatalı. Hesap silme işlemi iptal edildi.' })
    }

    await db.query('DELETE FROM users WHERE id = $1', [req.userId])
    res.json({ ok: true })
  } catch (err) {
    console.error('Hesap silme hatası:', err)
    res.status(500).json({ error: 'Hesap silinemedi. Lütfen tekrar deneyin.' })
  }
})

export default router
