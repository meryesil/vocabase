import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import app from './app.js'
import { ensureDbInitialized } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 5055)

const distPath = path.join(__dirname, '..', 'dist')
app.use(express.static(distPath))
app.get('/{*path}', (req, res, next) => {
  if (req.path.startsWith('/api')) return next()
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) next()
  })
})

ensureDbInitialized()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`VocaBase API sunucusu hazır: http://127.0.0.1:${PORT}`)
    })
  })
  .catch((err) => {
    console.error('Veritabanı başlatılamadı:', err)
    process.exit(1)
  })
