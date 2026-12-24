import { Router } from 'express'
import db from '../db.js'
import { authMiddleware } from '../middleware/auth.js'

const router = Router()
router.use(authMiddleware)

function parsePositiveId(value) {
  const num = Number(value)
  return Number.isInteger(num) && num > 0 ? num : null
}

function cleanLabel(name) {
  if (!name || typeof name !== 'string') return ''
  return name.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '').trim() || name.trim()
}

function parseDifficulty(value, fallback = 2) {
  if (value === undefined || value === null || value === '') return fallback
  const num = Number(value)
  if (!Number.isInteger(num) || num < 1 || num > 3) return fallback
  return num
}

async function verifySection(userId, sectionId) {
  const id = parsePositiveId(sectionId)
  if (!id) return null
  const { rows } = await db.query('SELECT id, name FROM sections WHERE id = $1 AND user_id = $2', [id, userId])
  return rows[0] || null
}

router.get('/all', async (req, res) => {
  try {
    const { rows: words } = await db.query(
      `SELECT w.*, s.name as section_name, s.icon as section_icon, s.color as section_color
       FROM words w
       JOIN sections s ON s.id = w.section_id
       WHERE w.user_id = $1
       ORDER BY w.is_favorite DESC, w.created_at DESC`,
      [req.userId]
    )
    res.json({ words })
  } catch (err) {
    console.error('Tüm kelimeler alınırken hata:', err)
    res.status(500).json({ error: 'Kelimeler alınamadı' })
  }
})

router.get('/section/:sectionId', async (req, res) => {
  const sectionId = parsePositiveId(req.params.sectionId)
  if (!sectionId) return res.status(400).json({ error: 'Geçersiz bölüm kimliği.' })

  try {
    if (!(await verifySection(req.userId, sectionId))) {
      return res.status(404).json({ error: 'Bölüm bulunamadı' })
    }

    const { rows: words } = await db.query(
      'SELECT * FROM words WHERE section_id = $1 AND user_id = $2 ORDER BY is_favorite DESC, created_at DESC',
      [sectionId, req.userId]
    )
    res.json({ words })
  } catch (err) {
    console.error('Bölüm kelimeleri alınırken hata:', err)
    res.status(500).json({ error: 'Kelimeler alınamadı' })
  }
})

function normalizeTokens(str) {
  if (!str || typeof str !== 'string') return []
  return str
    .split(/[/;,|\n\t]|(?:\s+or\s+)|(?:\s+veya\s+)|(?:\s+-\s+)/i)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 0)
}

function findDuplicateWord(allWords, newEnglish, excludeWordId = null) {
  const newTokens = normalizeTokens(newEnglish)
  if (newTokens.length === 0) return null

  for (const w of allWords) {
    if (excludeWordId !== null && Number(w.id) === Number(excludeWordId)) continue
    const existingTokens = normalizeTokens(w.english)
    if (w.english.trim().toLowerCase() === newEnglish.trim().toLowerCase()) {
      return {
        duplicate: w,
        matchedToken: newEnglish.trim(),
        existingEnglish: w.english,
        sectionName: cleanLabel(w.section_name),
      }
    }
    for (const t of newTokens) {
      if (existingTokens.includes(t)) {
        return {
          duplicate: w,
          matchedToken: t,
          existingEnglish: w.english,
          sectionName: cleanLabel(w.section_name),
        }
      }
    }
  }
  return null
}

router.post('/', async (req, res) => {
  const { sectionId, english, turkish, example, notes, wordType, synonyms, antonyms, difficulty } = req.body
  const secId = parsePositiveId(sectionId)

  if (!secId || !english?.trim() || !turkish?.trim()) {
    return res.status(400).json({ error: 'Bölüm, İngilizce kelime ve Türkçe anlam alanları zorunludur.' })
  }
  try {
    const targetSection = await verifySection(req.userId, secId)
    if (!targetSection) {
      return res.status(404).json({ error: 'Seçilen bölüm bulunamadı.' })
    }

    const { rows: allUserWords } = await db.query(
      `SELECT w.id, w.english, s.name as section_name
       FROM words w
       JOIN sections s ON s.id = w.section_id
       WHERE w.user_id = $1`,
      [req.userId]
    )

    const dup = findDuplicateWord(allUserWords, english)
    if (dup) {
      const msg =
        dup.existingEnglish.toLowerCase() !== english.trim().toLowerCase()
          ? `"${english.trim()}" (veya "${dup.matchedToken}") zaten "${dup.sectionName}" bölümünde "${dup.existingEnglish}" olarak kayıtlı.`
          : `"${english.trim()}" kelimesi zaten "${dup.sectionName}" bölümünde kayıtlı.`
      return res.status(409).json({
        error: msg,
        duplicateSectionName: dup.sectionName,
      })
    }

    const isLearnedSec = targetSection.name.includes('Öğrenilen')
    const initialMastery = isLearnedSec ? 5 : 0

    const { rows } = await db.query(
      `INSERT INTO words (section_id, user_id, english, turkish, example, notes, word_type, synonyms, antonyms, difficulty, mastery_level)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [
        secId,
        req.userId,
        english.trim(),
        turkish.trim(),
        example?.trim() || '',
        notes?.trim() || '',
        wordType || 'Genel',
        synonyms?.trim() || '',
        antonyms?.trim() || '',
        parseDifficulty(difficulty, 2),
        initialMastery,
      ]
    )
    res.status(201).json({ word: rows[0] })
  } catch (err) {
    console.error('Kelime ekleme hatası:', err)
    res.status(500).json({ error: 'Kelime eklenemedi' })
  }
})

router.post('/batch-import', async (req, res) => {
  const { sectionId, words } = req.body
  const secId = parsePositiveId(sectionId)

  if (!secId || !Array.isArray(words) || words.length === 0) {
    return res.status(400).json({ error: 'Geçersiz bölüm veya kelime listesi' })
  }
  try {
    if (!(await verifySection(req.userId, secId))) {
      return res.status(404).json({ error: 'Bölüm bulunamadı' })
    }

    const { rows: existingWords } = await db.query(
      'SELECT id, english FROM words WHERE user_id = $1',
      [req.userId]
    )
    const existingSet = new Set(existingWords.map((w) => w.english.trim().toLowerCase()))

    const client = await db.getClient()
    let added = 0
    let skipped = 0
    try {
      await client.query('BEGIN')
      for (const w of words) {
        const eng = w?.english?.trim()
        const tr = w?.turkish?.trim()
        if (!eng || !tr) {
          skipped++
          continue
        }
        const key = eng.toLowerCase()
        if (existingSet.has(key)) {
          skipped++
          continue
        }
        existingSet.add(key)

        await client.query(
          `INSERT INTO words (section_id, user_id, english, turkish, example, notes, word_type, synonyms, difficulty)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            secId,
            req.userId,
            eng,
            tr,
            w.example?.trim() || '',
            w.notes?.trim() || '',
            w.word_type || w.wordType || 'Genel',
            w.synonyms?.trim() || '',
            parseDifficulty(w.difficulty, 2),
          ]
        )
        added++
      }
      await client.query('COMMIT')
      res.status(201).json({ added, skipped })
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  } catch (err) {
    console.error('Toplu kelime ekleme hatası:', err)
    res.status(500).json({ error: 'Toplu kelime ekleme başarısız' })
  }
})

router.patch('/:id/favorite', async (req, res) => {
  const wordId = parsePositiveId(req.params.id)
  if (!wordId) return res.status(400).json({ error: 'Geçersiz kelime kimliği.' })

  try {
    const { rows: wRows } = await db.query('SELECT id, is_favorite FROM words WHERE id = $1 AND user_id = $2', [
      wordId,
      req.userId,
    ])
    const word = wRows[0]
    if (!word) return res.status(404).json({ error: 'Kelime bulunamadı' })

    const newFav = word.is_favorite ? 0 : 1
    await db.query('UPDATE words SET is_favorite = $1 WHERE id = $2', [newFav, word.id])
    res.json({ id: word.id, is_favorite: newFav })
  } catch (err) {
    console.error('Favori güncelleme hatası:', err)
    res.status(500).json({ error: 'Favori güncellenemedi' })
  }
})

router.patch('/:id', async (req, res) => {
  const wordId = parsePositiveId(req.params.id)
  if (!wordId) return res.status(400).json({ error: 'Geçersiz kelime kimliği.' })

  try {
    const { rows: wRows } = await db.query('SELECT * FROM words WHERE id = $1 AND user_id = $2', [wordId, req.userId])
    const word = wRows[0]
    if (!word) return res.status(404).json({ error: 'Kelime bulunamadı' })

    const { english, turkish, example, notes, masteryLevel, wordType, synonyms, antonyms, difficulty, isFavorite } =
      req.body

    const nextEnglish = english !== undefined ? english.trim() : word.english
    const nextTurkish = turkish !== undefined ? turkish.trim() : word.turkish

    if (!nextEnglish || !nextTurkish) {
      return res.status(400).json({ error: 'İngilizce kelime ve Türkçe anlam boş bırakılamaz.' })
    }

    if (nextEnglish.toLowerCase() !== word.english.trim().toLowerCase()) {
      const { rows: allUserWords } = await db.query(
        `SELECT w.id, w.english, s.name as section_name
         FROM words w
         JOIN sections s ON s.id = w.section_id
         WHERE w.user_id = $1`,
        [req.userId]
      )
      const dup = findDuplicateWord(allUserWords, nextEnglish, word.id)
      if (dup) {
        return res.status(409).json({
          error: `"${nextEnglish}" kelimesi zaten "${dup.sectionName}" bölümünde "${dup.existingEnglish}" olarak kayıtlı.`,
        })
      }
    }

    const { rows: updated } = await db.query(
      `UPDATE words SET
        english = $1, turkish = $2, example = $3, notes = $4,
        mastery_level = $5, last_quizzed = $6, word_type = $7, synonyms = $8, antonyms = $9, difficulty = $10, is_favorite = $11
       WHERE id = $12 RETURNING *`,
      [
        nextEnglish,
        nextTurkish,
        example !== undefined ? example.trim() : word.example,
        notes !== undefined ? notes.trim() : word.notes,
        masteryLevel !== undefined ? masteryLevel : word.mastery_level,
        masteryLevel !== undefined ? new Date().toISOString() : word.last_quizzed,
        wordType !== undefined ? wordType : word.word_type,
        synonyms !== undefined ? synonyms.trim() : word.synonyms,
        antonyms !== undefined ? antonyms.trim() : word.antonyms,
        parseDifficulty(difficulty, word.difficulty || 2),
        isFavorite !== undefined ? (isFavorite ? 1 : 0) : word.is_favorite,
        word.id,
      ]
    )
    res.json({ word: updated[0] })
  } catch (err) {
    console.error('Kelime güncelleme hatası:', err)
    res.status(500).json({ error: 'Kelime güncellenemedi' })
  }
})

router.delete('/:id', async (req, res) => {
  const wordId = parsePositiveId(req.params.id)
  if (!wordId) return res.status(400).json({ error: 'Geçersiz kelime kimliği.' })

  try {
    const result = await db.query('DELETE FROM words WHERE id = $1 AND user_id = $2', [wordId, req.userId])
    if (result.rowCount === 0) return res.status(404).json({ error: 'Kelime bulunamadı' })
    res.json({ ok: true })
  } catch (err) {
    console.error('Kelime silme hatası:', err)
    res.status(500).json({ error: 'Kelime silinemedi' })
  }
})

export async function getOrCreateLearnedSection(userId) {
  const { rows: check } = await db.query(
    `SELECT id FROM sections WHERE user_id = $1 AND (name = $2 OR name = $3 OR name = $4) LIMIT 1`,
    [userId, 'Öğrenilen Kelimeler', '🎓 Öğrenilen Kelimeler', '🎓 Öğrenilenler']
  )
  if (check.length > 0) return check[0].id

  const { rows: ins } = await db.query(
    `INSERT INTO sections (user_id, name, description, icon, color)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [userId, 'Öğrenilen Kelimeler', 'Tamamen öğrenilen ve ustalığa ulaşılan kelimelerin arşivi.', 'graduation', '#10b981']
  )
  return ins[0].id
}

async function getOrCreateDefaultStudySection(userId, excludeSectionId) {
  const { rows: altSecs } = await db.query(
    'SELECT id FROM sections WHERE user_id = $1 AND id != $2 ORDER BY created_at ASC LIMIT 1',
    [userId, excludeSectionId]
  )
  if (altSecs.length > 0) return altSecs[0].id

  const { rows: ins } = await db.query(
    `INSERT INTO sections (user_id, name, description, icon, color)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [userId, 'Genel Çalışma', 'Aktif çalışma ve tekrar kelimeleri.', 'book', '#6366f1']
  )
  return ins[0].id
}

router.post('/:id/learn', async (req, res) => {
  const wordId = parsePositiveId(req.params.id)
  if (!wordId) return res.status(400).json({ error: 'Geçersiz kelime kimliği.' })

  try {
    const { rows: wRows } = await db.query('SELECT * FROM words WHERE id = $1 AND user_id = $2', [wordId, req.userId])
    const word = wRows[0]
    if (!word) return res.status(404).json({ error: 'Kelime bulunamadı' })

    const learnedSecId = await getOrCreateLearnedSection(req.userId)
    const { rows: updated } = await db.query(
      `UPDATE words
       SET section_id = $1, mastery_level = 5, correct_count = GREATEST(correct_count, 5), last_quizzed = $2
       WHERE id = $3 RETURNING *`,
      [learnedSecId, new Date().toISOString(), word.id]
    )
    res.json({ success: true, word: updated[0], learnedSectionId: learnedSecId })
  } catch (err) {
    console.error('Öğrenildi işaretleme hatası:', err)
    res.status(500).json({ error: 'Öğrenildi olarak işaretlenemedi' })
  }
})

router.post('/:id/unlearn', async (req, res) => {
  const wordId = parsePositiveId(req.params.id)
  if (!wordId) return res.status(400).json({ error: 'Geçersiz kelime kimliği.' })

  try {
    const { targetSectionId } = req.body || {}
    const { rows: wRows } = await db.query('SELECT * FROM words WHERE id = $1 AND user_id = $2', [wordId, req.userId])
    const word = wRows[0]
    if (!word) return res.status(404).json({ error: 'Kelime bulunamadı' })

    const learnedSecId = await getOrCreateLearnedSection(req.userId)
    let newSectionId = null

    if (targetSectionId && Number(targetSectionId) !== Number(learnedSecId)) {
      const validTarget = await verifySection(req.userId, targetSectionId)
      if (validTarget) newSectionId = validTarget.id
    }

    if (!newSectionId || Number(newSectionId) === Number(learnedSecId)) {
      newSectionId = await getOrCreateDefaultStudySection(req.userId, learnedSecId)
    }

    const { rows: updated } = await db.query(
      `UPDATE words
       SET section_id = $1, mastery_level = 1, correct_count = 0, last_quizzed = $2, next_review_at = $2
       WHERE id = $3 RETURNING *`,
      [newSectionId, new Date().toISOString(), word.id]
    )
    res.json({ success: true, word: updated[0], newSectionId })
  } catch (err) {
    console.error('Öğrenilenlerden çıkarma hatası:', err)
    res.status(500).json({ error: 'Öğrenilenlerden çıkarılamadı' })
  }
})

router.patch('/:id/move', async (req, res) => {
  const wordId = parsePositiveId(req.params.id)
  if (!wordId) return res.status(400).json({ error: 'Geçersiz kelime kimliği.' })

  try {
    const targetSecId = parsePositiveId(req.body?.targetSectionId)
    if (!targetSecId) return res.status(400).json({ error: 'Hedef bölüm seçilmedi.' })

    const targetSec = await verifySection(req.userId, targetSecId)
    if (!targetSec) {
      return res.status(404).json({ error: 'Hedef bölüm bulunamadı.' })
    }

    const { rows: wRows } = await db.query('SELECT * FROM words WHERE id = $1 AND user_id = $2', [wordId, req.userId])
    const word = wRows[0]
    if (!word) return res.status(404).json({ error: 'Kelime bulunamadı' })

    if (Number(word.section_id) === Number(targetSecId)) {
      return res.json({ success: true, word, oldSectionId: word.section_id, newSectionId: targetSecId })
    }

    const learnedSecId = await getOrCreateLearnedSection(req.userId)
    const isTargetLearned = targetSec.name.includes('Öğrenilen') || Number(targetSecId) === Number(learnedSecId)

    let newMasteryLevel = Number(word.mastery_level) || 0
    let newCorrectCount = Number(word.correct_count) || 0

    if (isTargetLearned) {
      newMasteryLevel = 5
      newCorrectCount = Math.max(newCorrectCount, 5)
    } else if (Number(word.section_id) === Number(learnedSecId) || newMasteryLevel >= 5) {
      newMasteryLevel = 1
      newCorrectCount = 0
    }

    const { rows: updated } = await db.query(
      `UPDATE words
       SET section_id = $1, mastery_level = $2, correct_count = $3, last_quizzed = $4
       WHERE id = $5 RETURNING *`,
      [targetSecId, newMasteryLevel, newCorrectCount, new Date().toISOString(), word.id]
    )
    res.json({ success: true, word: updated[0], oldSectionId: word.section_id, newSectionId: targetSecId })
  } catch (err) {
    console.error('Kelime taşıma hatası (/api/words/:id/move):', err)
    res.status(500).json({ error: 'Kelime taşınamadı.' })
  }
})

export default router
