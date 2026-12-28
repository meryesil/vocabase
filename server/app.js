import express from 'express'
import cors from 'cors'
import db, { ensureDbInitialized } from './db.js'
import authRoutes from './routes/auth.js'
import sectionRoutes from './routes/sections.js'
import wordRoutes from './routes/words.js'
import quizRoutes from './routes/quiz.js'
import studyRoutes from './routes/study.js'

const app = express()

app.use(cors())
app.use(express.json({ limit: '4.5mb' }))

app.get('/api/health', async (_req, res) => {
  try {
    await ensureDbInitialized()
    await db.query('SELECT 1')
    res.json({
      status: 'ok',
      name: 'VocaBase API (PostgreSQL)',
      database: 'connected',
    })
  } catch (err) {
    console.error('Health check DB hatası:', err.message)
    res.status(500).json({
      status: 'error',
      name: 'VocaBase API (PostgreSQL)',
      database: 'disconnected',
      error: 'Veritabanı bağlantısı kurulamadı. DATABASE_URL ayarını kontrol edin.',
    })
  }
})

app.use('/api', async (_req, res, next) => {
  try {
    await ensureDbInitialized()
    next()
  } catch (err) {
    console.error('Veritabanı başlatma hatası:', err.message)
    res.status(500).json({
      error: 'Veritabanına bağlanılamadı. Lütfen biraz sonra tekrar deneyin.',
    })
  }
})

app.use('/api/auth', authRoutes)
app.use('/api/sections', sectionRoutes)
app.use('/api/words', wordRoutes)
app.use('/api/quiz', quizRoutes)
app.use('/api/study', studyRoutes)

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API uç noktası bulunamadı' })
})

export default app
