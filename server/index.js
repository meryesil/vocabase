import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import app from './app.js'
import { ensureDbInitialized } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = process.env.PORT || 5000

const distPath = path.join(__dirname, '..', 'dist')
app.use(express.static(distPath))
app.get('/{*path}', (req, res, next) => {
  if (req.path.startsWith('/api')) return next()
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) next()
  })
})

function getNetworkIps() {
  const nets = os.networkInterfaces()
  const results = []
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        results.push(net.address)
      }
    }
  }
  return results
}

ensureDbInitialized()
  .then(() => {
    app.listen(PORT, () => {
      const ips = getNetworkIps()
      console.log('\n  ┌─────────────────────────────────────────────────────────────┐')
      console.log('  │ 🚀 VocaBase Akademik (PostgreSQL) - Sunucu Çalışıyor!      │')
      console.log('  ├─────────────────────────────────────────────────────────────┤')
      console.log(`  │ 🌐 Yerel (Localhost):   http://localhost:${PORT}             │`)
      console.log(`  │ 🌐 Yerel (127.0.0.1):   http://127.0.0.1:${PORT}             │`)
      if (ips.length > 0) {
        ips.forEach((ip) => {
          console.log(`  │ 📱 Ağ / Wi-Fi (LAN):    http://${ip}:${PORT}            │`)
        })
      }
      console.log('  └─────────────────────────────────────────────────────────────┘\n')
    })
  })
  .catch((err) => {
    console.error('Veritabanı başlatılamadı:', err)
    process.exit(1)
  })
