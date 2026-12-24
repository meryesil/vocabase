function getApiBase() {
  const envUrl = import.meta.env.VITE_API_URL

  if (typeof window !== 'undefined') {
    if (
      window.location.port === '5173' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    ) {
      return envUrl || '/api'
    }
    return '/api'
  }

  return envUrl || '/api'
}

const API_BASE = getApiBase()

export async function api(endpoint, options = {}) {
  const token = localStorage.getItem('vocabase_token')

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let res
  try {
    res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    })
  } catch (err) {
    throw new Error(
      'Sunucuya bağlantı kurulamadı. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.',
      { cause: err }
    )
  }

  const data = await res.json().catch(() => ({}))

  if (!res.ok) {
    if (res.status === 401 && !endpoint.startsWith('/auth/login') && !endpoint.startsWith('/auth/register')) {
      localStorage.removeItem('vocabase_token')
    }
    if (res.status === 504 || res.status === 502 || res.status === 500) {
      throw new Error(
        data.error ||
          `Sunucuda geçici bir problem oluştu (Hata kodu: ${res.status}). Lütfen kısa bir süre sonra tekrar deneyin.`
      )
    }
    throw new Error(data.error || `İşlem gerçekleştirilemedi (Hata kodu: ${res.status}). Lütfen tekrar deneyin.`)
  }

  return data
}
