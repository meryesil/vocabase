import jwt from 'jsonwebtoken'

const DEV_FALLBACK_SECRET = 'vocabase-dev-secret-change-in-production'
let warnedMissingSecret = false

function getJwtSecret() {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET
  }
  if ((process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') && !warnedMissingSecret) {
    warnedMissingSecret = true
    console.warn('⚠️ JWT_SECRET ortam değişkeni tanımlı değil! Üretim ortamında mutlaka güvenli bir JWT_SECRET tanımlayın.')
  }
  return DEV_FALLBACK_SECRET
}

export function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email }, getJwtSecret(), { expiresIn: '30d' })
}

export function authMiddleware(req, res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Giriş yapmanız gerekiyor' })
  }

  try {
    const payload = jwt.verify(header.slice(7), getJwtSecret())
    req.userId = payload.id
    next()
  } catch {
    return res.status(401).json({ error: 'Oturum süresi doldu, tekrar giriş yapın' })
  }
}
