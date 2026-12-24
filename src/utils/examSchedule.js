export const EXAM_OPTIONS = [
  {
    id: 'yokdil',
    name: 'YÖKDİL',
    icon: 'graduation',
    desc: 'Yükseköğretim Kurumları Yabancı Dil Sınavı (Fen, Sağlık, Sosyal)',
  },
  {
    id: 'yds',
    name: 'YDS',
    icon: 'file-text',
    desc: 'Yabancı Dil Bilgisi Seviye Tespit Sınavı',
  },
]

export const YOKDIL_FIELDS = [
  {
    id: 'fen',
    name: 'Fen Bilimleri',
    icon: 'flask',
    desc: 'Mühendislik, fizik, kimya, biyoloji ve doğa bilimleri',
    packId: 'yokdil_fen',
  },
  {
    id: 'saglik',
    name: 'Sağlık Bilimleri',
    icon: 'activity',
    desc: 'Tıp, diş hekimliği, eczacılık, klinik ve sağlık bilimleri',
    packId: 'yokdil_saglik',
  },
  {
    id: 'sosyal',
    name: 'Sosyal Bilimler',
    icon: 'landmark',
    desc: 'Tarih, sosyoloji, psikoloji, iktisat ve hukuk',
    packId: 'yokdil_sosyal',
  },
]

export const TARGET_SCORE_PRESETS = [
  { score: 55, note: 'Yüksek Lisans' },
  { score: 65, note: 'Doktora / Doçentlik' },
  { score: 70, note: 'Akademik Hedef' },
  { score: 80, note: 'B Düzeyi' },
  { score: 85, note: 'İleri Düzey' },
  { score: 90, note: 'A Düzeyi' },
]

export const EXAM_LABELS = {
  yokdil: 'YÖKDİL',
  yds: 'YDS',
}

export const YOKDIL_FIELD_LABELS = {
  fen: 'Fen Bilimleri',
  saglik: 'Sağlık Bilimleri',
  sosyal: 'Sosyal Bilimler',
}

// ÖSYM 2026 ve 2027 resmi YÖKDİL & YDS sınav takvimi (TSİ +03:00, 10:15)
const OFFICIAL_EXAMS = {
  yokdil: [
    { label: '2026-YÖKDİL/1', date: '2026-03-08T10:15:00+03:00' },
    { label: '2026-YÖKDİL/2', date: '2026-08-09T10:15:00+03:00' },
    { label: '2027-YÖKDİL/1', date: '2027-02-28T10:15:00+03:00' },
    { label: '2027-YÖKDİL/2', date: '2027-07-25T10:15:00+03:00' },
  ],
  yds: [
    { label: '2026-YDS/1', date: '2026-04-05T10:15:00+03:00' },
    { label: '2026-YDS/2', date: '2026-11-22T10:15:00+03:00' },
    { label: '2027-YDS/1', date: '2027-03-28T10:15:00+03:00' },
    { label: '2027-YDS/2', date: '2027-11-21T10:15:00+03:00' },
  ],
}

const TR_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
]

export function normalizeExamGoal(goal) {
  const g = (goal || '').toString().toLowerCase().trim()
  if (g === 'yds' || g.includes('yds')) return 'yds'
  if (g === 'yokdil' || g.includes('yokdil') || g.includes('yökdil')) return 'yokdil'
  return ''
}

export function normalizeYokdilField(field) {
  const f = (field || '').toString().toLowerCase().trim()
  if (f === 'fen' || f === 'saglik' || f === 'sosyal') return f
  return ''
}

export function getExamLabel(goal) {
  const key = normalizeExamGoal(goal)
  return EXAM_LABELS[key] || 'YÖKDİL / YDS'
}

export function getYokdilFieldLabel(field) {
  const key = normalizeYokdilField(field)
  return YOKDIL_FIELD_LABELS[key] || ''
}

export function getRecommendedPackId(examGoal, examField) {
  if (normalizeExamGoal(examGoal) !== 'yokdil') return null
  const found = YOKDIL_FIELDS.find((f) => f.id === normalizeYokdilField(examField))
  return found ? found.packId : null
}

export function scoreToRequiredCorrect(score) {
  const num = Number(score)
  if (!Number.isFinite(num) || num <= 0) return 0
  return Math.min(80, Math.ceil(num / 1.25))
}

export function formatScore(score) {
  if (score === null || score === undefined || score === '') return ''
  const num = Number(score)
  if (!Number.isFinite(num)) return ''
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/0$/, '')
}

function getLastSundayOfMonth(year, monthIndex) {
  const d = new Date(Date.UTC(year, monthIndex + 1, 0))
  const dayOfWeek = d.getUTCDay()
  const day = d.getUTCDate() - dayOfWeek
  return { year, month: monthIndex + 1, day }
}

function getNthSundayOfMonth(year, monthIndex, nth) {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay()
  const firstSunday = firstDay === 0 ? 1 : 8 - firstDay
  return { year, month: monthIndex + 1, day: firstSunday + (nth - 1) * 7 }
}

function toIsoExamDate({ year, month, day }) {
  const mm = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${year}-${mm}-${dd}T10:15:00+03:00`
}

function buildFallbackExamsForYear(type, year) {
  if (type === 'yokdil') {
    return [
      { label: `${year}-YÖKDİL/1`, date: toIsoExamDate(getLastSundayOfMonth(year, 1)), estimated: true },
      { label: `${year}-YÖKDİL/2`, date: toIsoExamDate(getLastSundayOfMonth(year, 6)), estimated: true },
    ]
  }
  return [
    { label: `${year}-YDS/1`, date: toIsoExamDate(getLastSundayOfMonth(year, 2)), estimated: true },
    { label: `${year}-YDS/2`, date: toIsoExamDate(getNthSundayOfMonth(year, 10, 3)), estimated: true },
  ]
}

export function formatExamDateTr(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate)
  if (!match) return ''
  const year = Number(match[1])
  const monthIdx = Number(match[2]) - 1
  const day = Number(match[3])
  return `${day} ${TR_MONTHS[monthIdx]} ${year}`
}

export function getNextExam(examGoal, nowMs = Date.now()) {
  const normalized = normalizeExamGoal(examGoal)
  const types = normalized ? [normalized] : ['yokdil', 'yds']

  const candidates = []
  const currentYear = new Date(nowMs).getFullYear()

  for (const type of types) {
    for (const item of OFFICIAL_EXAMS[type]) {
      candidates.push({ ...item, type, estimated: false })
    }
    const maxOfficialYear = 2027
    const startYear = Math.max(maxOfficialYear + 1, currentYear)
    for (let y = startYear; y <= startYear + 1; y++) {
      for (const item of buildFallbackExamsForYear(type, y)) {
        candidates.push({ ...item, type })
      }
    }
  }

  let closest = null
  for (const item of candidates) {
    const targetMs = new Date(item.date).getTime()
    if (targetMs > nowMs && (!closest || targetMs < closest.targetMs)) {
      closest = {
        label: item.label,
        type: item.type,
        date: item.date,
        formattedDate: formatExamDateTr(item.date),
        targetMs,
        estimated: !!item.estimated,
      }
    }
  }

  return closest
}
