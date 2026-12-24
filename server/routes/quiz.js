import { Router } from 'express'
import db from '../db.js'
import { authMiddleware } from '../middleware/auth.js'
import { getOrCreateLearnedSection } from './words.js'

const router = Router()
router.use(authMiddleware)

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function extractVariants(englishText) {
  return String(englishText || '')
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}

function computeAdaptiveWeight(word, nowMs) {
  const wrong = Number(word.wrong_count) || 0
  const correct = Number(word.correct_count) || 0
  const mastery = Number(word.mastery_level) || 0
  const total = wrong + correct
  const errorRate = total > 0 ? wrong / total : 0

  let weight = 1.0

  // Error-driven prioritization: frequently missed words surface significantly more often
  weight += wrong * 3.0
  weight += errorRate * 5.0
  if (wrong > correct) {
    weight += 3.5
  }

  // Spaced-repetition due schedule
  if (word.next_review_at) {
    const dueMs = new Date(word.next_review_at).getTime()
    if (Number.isFinite(dueMs)) {
      if (dueMs <= nowMs) {
        const overdueHours = Math.min(72, (nowMs - dueMs) / (1000 * 60 * 60))
        weight += 3.5 + overdueHours * 0.08
      } else {
        weight *= wrong >= 2 ? 0.65 : 0.35
      }
    }
  } else if (total === 0) {
    // New words get a fair introduction boost
    weight += 1.6
  }

  // Mastery decay: weaker mastery gets much higher priority
  const masteryMultiplier = [1.55, 1.35, 1.15, 0.85, 0.55, 0.18][Math.min(5, Math.max(0, mastery))]
  weight *= masteryMultiplier

  // Slight boost for higher difficulty academic words
  const diff = Number(word.difficulty) || 2
  weight *= 0.9 + diff * 0.1

  return Math.max(0.15, weight)
}

function selectWeightedWords(candidates, count, nowMs) {
  const pool = candidates.map((word) => ({
    word,
    weight: computeAdaptiveWeight(word, nowMs),
  }))

  const selected = []
  const target = Math.min(count, pool.length)

  while (selected.length < target && pool.length > 0) {
    let totalWeight = 0
    for (const item of pool) totalWeight += item.weight

    let threshold = Math.random() * totalWeight
    let pickedIdx = pool.length - 1
    for (let i = 0; i < pool.length; i++) {
      threshold -= pool[i].weight
      if (threshold <= 0) {
        pickedIdx = i
        break
      }
    }

    selected.push(pool[pickedIdx].word)
    pool.splice(pickedIdx, 1)
  }

  return selected
}

function computeNextReviewIso(correct, newLevel, wrongCount) {
  const now = Date.now()
  if (!correct) {
    // Repeated mistakes come back immediately; single mistake in 10 minutes
    const delayMs = wrongCount >= 2 ? 0 : 10 * 60 * 1000
    return new Date(now + delayMs).toISOString()
  }

  // Leitner spaced-repetition intervals in hours
  const intervalHours = [0, 4, 24, 72, 168, 720][Math.min(5, Math.max(0, newLevel))]
  return new Date(now + intervalHours * 60 * 60 * 1000).toISOString()
}

function formatPriorityMeta(word) {
  const wrongCount = Number(word.wrong_count) || 0
  const correctCount = Number(word.correct_count) || 0
  const isPriority = wrongCount >= 2 || (wrongCount > 0 && wrongCount >= correctCount)
  return {
    wrongCount,
    correctCount,
    difficulty: Number(word.difficulty) || 2,
    masteryLevel: Number(word.mastery_level) || 0,
    isPriority,
  }
}

async function updateUserGamification(userId, earnedXp = 10) {
  const { rows } = await db.query('SELECT xp, streak_days, last_active_date FROM users WHERE id = $1', [userId])
  const user = rows[0]
  if (!user) return null

  const today = new Date().toISOString().split('T')[0]
  let newStreak = user.streak_days || 0

  if (user.last_active_date !== today) {
    if (!user.last_active_date) {
      newStreak = 1
    } else {
      const lastDate = new Date(user.last_active_date)
      const now = new Date(today)
      const diffDays = Math.round((now - lastDate) / (1000 * 60 * 60 * 24))

      if (diffDays === 1) {
        newStreak += 1
      } else if (diffDays > 1) {
        newStreak = 1
      }
    }
  }

  const newXp = (user.xp || 0) + earnedXp

  await db.query('UPDATE users SET xp = $1, streak_days = $2, last_active_date = $3 WHERE id = $4', [
    newXp,
    newStreak,
    today,
    userId,
  ])

  return { xp: newXp, streakDays: newStreak, earnedXp }
}

router.get('/stats', async (req, res) => {
  try {
    const { rows: statsRows } = await db.query(
      `SELECT
        COUNT(*)::int as total_words,
        COALESCE(SUM(CASE WHEN mastery_level >= 5 THEN 1 ELSE 0 END), 0)::int as learned,
        COALESCE(SUM(CASE WHEN mastery_level BETWEEN 1 AND 4 THEN 1 ELSE 0 END), 0)::int as learning,
        COALESCE(SUM(CASE WHEN mastery_level = 0 THEN 1 ELSE 0 END), 0)::int as new_words,
        COALESCE(SUM(CASE WHEN wrong_count > 0 AND mastery_level < 5 THEN 1 ELSE 0 END), 0)::int as weak_words
       FROM words WHERE user_id = $1`,
      [req.userId]
    )
    const stats = statsRows[0] || {}

    const { rows: secRows } = await db.query('SELECT COUNT(*)::int as count FROM sections WHERE user_id = $1', [
      req.userId,
    ])
    const sectionCount = secRows[0]?.count || 0

    const { rows: userRows } = await db.query(
      'SELECT xp, streak_days, last_active_date, daily_goal FROM users WHERE id = $1',
      [req.userId]
    )
    const user = userRows[0] || {}

    res.json({
      stats: {
        totalWords: stats.total_words || 0,
        learned: stats.learned || 0,
        learning: stats.learning || 0,
        newWords: stats.new_words || 0,
        weakWords: stats.weak_words || 0,
        sectionCount,
        xp: user?.xp || 0,
        streakDays: user?.streak_days || 0,
        lastActiveDate: user?.last_active_date || null,
        dailyGoal: user?.daily_goal || 15,
      },
    })
  } catch (err) {
    console.error('İstatistik alma hatası:', err)
    res.status(500).json({ error: 'İstatistikler alınamadı' })
  }
})

router.get('/session', async (req, res) => {
  const { sectionId, limit = 10, mode = 'multiple_choice', focus = 'adaptive', wordIds = '' } = req.query
  const count = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 50)
  const nowMs = Date.now()

  try {
    let candidates = []

    const parsedIds = String(wordIds)
      .split(',')
      .map((x) => parseInt(x.trim(), 10))
      .filter((n) => Number.isInteger(n) && n > 0)

    if (parsedIds.length > 0) {
      const { rows } = await db.query(
        `SELECT * FROM words WHERE user_id = $1 AND id = ANY($2::int[])`,
        [req.userId, parsedIds]
      )
      candidates = rows
    } else if (sectionId) {
      const secIdNum = parseInt(sectionId, 10)
      if (!Number.isInteger(secIdNum) || secIdNum <= 0) {
        return res.status(400).json({ error: 'Geçersiz bölüm seçimi.' })
      }
      const { rows } = await db.query(
        `SELECT * FROM words WHERE user_id = $1 AND section_id = $2`,
        [req.userId, secIdNum]
      )
      candidates = rows
    } else {
      const { rows } = await db.query(`SELECT * FROM words WHERE user_id = $1`, [req.userId])
      candidates = rows
    }

    if (candidates.length === 0) {
      return res.status(404).json({ error: 'Çalışma oturumu için kelime bulunamadı. Lütfen önce kelime ekleyin.' })
    }

    let words = []

    if (parsedIds.length > 0) {
      words = selectWeightedWords(candidates, Math.min(count, candidates.length), nowMs)
    } else if (focus === 'mistakes') {
      const weakOnly = candidates.filter((w) => (Number(w.wrong_count) || 0) > 0 && (Number(w.mastery_level) || 0) < 5)
      if (weakOnly.length === 0) {
        return res.status(404).json({
          error: 'Hata yapılmış kelime bulunamadı. Önce normal çalışma modlarıyla birkaç soru çözebilirsiniz.',
        })
      }
      words = selectWeightedWords(weakOnly, count, nowMs)
    } else {
      // Adaptive mode: strongly prefer active (unlearned) words; top up from learned only if needed
      const activePool = candidates.filter((w) => (Number(w.mastery_level) || 0) < 5)
      const learnedPool = candidates.filter((w) => (Number(w.mastery_level) || 0) >= 5)

      if (activePool.length >= count) {
        words = selectWeightedWords(activePool, count, nowMs)
      } else if (activePool.length > 0) {
        const activeSelected = selectWeightedWords(activePool, activePool.length, nowMs)
        const remaining = count - activeSelected.length
        const extraLearned = selectWeightedWords(learnedPool, remaining, nowMs)
        words = [...activeSelected, ...extraLearned]
      } else {
        words = selectWeightedWords(learnedPool, count, nowMs)
      }
    }

    // MODE 1: Multiple Choice
    if (mode === 'multiple_choice') {
      const questions = []
      for (const word of words) {
        const { rows: distRows } = await db.query(
          `SELECT turkish FROM words
           WHERE user_id = $1 AND id != $2 AND LOWER(TRIM(turkish)) != LOWER(TRIM($3))
           ORDER BY CASE WHEN word_type = $4 THEN 0 ELSE 1 END, RANDOM()
           LIMIT 10`,
          [req.userId, word.id, word.turkish, word.word_type || 'Genel']
        )

        const seen = new Set([word.turkish.trim().toLowerCase()])
        const distractors = []
        for (const row of distRows) {
          const norm = row.turkish.trim().toLowerCase()
          if (!seen.has(norm)) {
            seen.add(norm)
            distractors.push(row.turkish)
            if (distractors.length === 3) break
          }
        }

        const options = [word.turkish, ...distractors]
        for (let i = options.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[options[i], options[j]] = [options[j], options[i]]
        }

        questions.push({
          id: word.id,
          english: word.english,
          example: word.example,
          wordType: word.word_type || 'Genel',
          synonyms: word.synonyms || '',
          options,
          correctAnswer: word.turkish,
          ...formatPriorityMeta(word),
        })
      }
      return res.json({ mode, focus, questions })
    }

    // MODE 2: Flashcards
    if (mode === 'flashcard') {
      const questions = words.map((word) => ({
        id: word.id,
        english: word.english,
        turkish: word.turkish,
        example: word.example,
        notes: word.notes,
        wordType: word.word_type || 'Genel',
        synonyms: word.synonyms || '',
        ...formatPriorityMeta(word),
      }))
      return res.json({ mode, focus, questions })
    }

    // MODE 3: Match Game
    if (mode === 'match') {
      const matchWords = words.slice(0, Math.min(6, words.length))
      const englishOptions = matchWords.map((w) => ({
        id: w.id,
        text: w.english,
        type: 'en',
        isPriority: formatPriorityMeta(w).isPriority,
      }))
      const turkishOptions = matchWords.map((w) => ({ id: w.id, text: w.turkish, type: 'tr' }))

      for (let i = englishOptions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[englishOptions[i], englishOptions[j]] = [englishOptions[j], englishOptions[i]]
      }
      for (let i = turkishOptions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[turkishOptions[i], turkishOptions[j]] = [turkishOptions[j], turkishOptions[i]]
      }

      return res.json({
        mode,
        focus,
        pairs: matchWords.map((w) => ({
          id: w.id,
          english: w.english,
          turkish: w.turkish,
          ...formatPriorityMeta(w),
        })),
        englishOptions,
        turkishOptions,
      })
    }

    // MODE 4: Spelling / Cloze-Test Writing
    if (mode === 'spelling') {
      const questions = words.map((word) => {
        const variants = extractVariants(word.english)
        const primaryAnswer = variants[0] || word.english.trim()
        let maskedExample = word.example || ''
        let matchedInSentence = primaryAnswer

        if (maskedExample && variants.length > 0) {
          for (const variant of variants) {
            const regex = new RegExp(escapeRegExp(variant), 'gi')
            if (regex.test(maskedExample)) {
              matchedInSentence = variant
              maskedExample = maskedExample.replace(regex, '______')
              break
            }
          }
        }

        return {
          id: word.id,
          turkish: word.turkish,
          synonyms: word.synonyms || '',
          notes: word.notes || '',
          exampleMasked: maskedExample,
          exampleFull: word.example || '',
          wordType: word.word_type || 'Genel',
          correctAnswer: matchedInSentence,
          acceptedAnswers: variants.map((v) => v.toLowerCase()),
          fullEnglish: word.english,
          ...formatPriorityMeta(word),
        }
      })
      return res.json({ mode, focus, questions })
    }

    res.status(400).json({ error: 'Bilinmeyen çalışma modu.' })
  } catch (err) {
    console.error('Quiz oturum hatası:', err)
    res.status(500).json({ error: 'Çalışma oturumu hazırlanamadı' })
  }
})

router.post('/answer', async (req, res) => {
  const { wordId, correct, earnedXp = 10 } = req.body
  const idNum = parseInt(wordId, 10)
  if (!Number.isInteger(idNum) || idNum <= 0) {
    return res.status(400).json({ error: 'Geçersiz kelime kimliği.' })
  }

  try {
    const { rows: wRows } = await db.query('SELECT * FROM words WHERE id = $1 AND user_id = $2', [idNum, req.userId])
    const word = wRows[0]
    if (!word) return res.status(404).json({ error: 'Kelime bulunamadı' })

    const isCorrect = Boolean(correct)
    let newLevel = Number(word.mastery_level) || 0
    let newCorrect = Number(word.correct_count) || 0
    let newWrong = Number(word.wrong_count) || 0

    if (isCorrect) {
      newCorrect += 1
      newLevel = Math.min(newLevel + 1, 5)
    } else {
      newWrong += 1
      const drop = newWrong >= 2 ? 2 : 1
      newLevel = Math.max(newLevel - drop, 0)
    }

    const nowIso = new Date().toISOString()
    const nextReviewIso = computeNextReviewIso(isCorrect, newLevel, newWrong)

    // Only graduate a word to Learned when answered correctly and reaching mastery level 5
    if (isCorrect && newLevel >= 5) {
      const learnedSecId = await getOrCreateLearnedSection(req.userId)
      await db.query(
        `UPDATE words
         SET mastery_level = 5,
             correct_count = $1,
             wrong_count = $2,
             section_id = $3,
             last_quizzed = $4,
             next_review_at = $5
         WHERE id = $6`,
        [newCorrect, newWrong, learnedSecId, nowIso, nextReviewIso, idNum]
      )
      newLevel = 5
    } else {
      await db.query(
        `UPDATE words
         SET mastery_level = $1,
             correct_count = $2,
             wrong_count = $3,
             last_quizzed = $4,
             next_review_at = $5
         WHERE id = $6`,
        [newLevel, newCorrect, newWrong, nowIso, nextReviewIso, idNum]
      )
    }

    const actualEarned = isCorrect ? earnedXp : 2
    res.json({
      masteryLevel: newLevel,
      correctCount: newCorrect,
      wrongCount: newWrong,
      nextReviewAt: nextReviewIso,
      earnedXp: actualEarned,
    })
  } catch (err) {
    console.error('Quiz cevap kaydetme hatası:', err)
    res.status(500).json({ error: 'Cevap kaydedilemedi' })
  }
})

router.post('/finish', async (req, res) => {
  const { totalXp = 0 } = req.body
  try {
    const gamification = await updateUserGamification(req.userId, Math.max(parseInt(totalXp, 10) || 0, 0))
    res.json({ success: true, gamification })
  } catch (err) {
    console.error('Quiz bitiş XP kaydetme hatası:', err)
    res.status(500).json({ error: 'Oturum kaydedilemedi' })
  }
})

export default router
