export const SECTION_ICON_OPTIONS = [
  { id: 'book', label: 'Defter' },
  { id: 'link', label: 'Bağlaçlar' },
  { id: 'file-text', label: 'Metin' },
  { id: 'flask', label: 'Fen Bilimleri' },
  { id: 'activity', label: 'Sağlık Bilimleri' },
  { id: 'landmark', label: 'Sosyal Bilimler' },
  { id: 'layers', label: 'Kategoriler' },
  { id: 'bookmark', label: 'Önemli' },
  { id: 'target', label: 'Hedef' },
  { id: 'graduation', label: 'Akademik' },
  { id: 'tag', label: 'Etiket' },
  { id: 'folder', label: 'Arşiv' },
]

const LEGACY_EMOJI_TO_ICON = {
  '📚': 'book',
  '📖': 'book-open',
  '🔗': 'link',
  '📝': 'file-text',
  '✏️': 'file-text',
  '🔬': 'flask',
  '🩺': 'activity',
  '🏛️': 'landmark',
  '⚡': 'layers',
  '💎': 'bookmark',
  '💡': 'bookmark',
  '🎯': 'target',
  '🧠': 'layers',
  '🏷️': 'tag',
  '🎓': 'graduation',
  '📁': 'folder',
}

const VALID_ICON_IDS = new Set([
  'book',
  'book-open',
  'link',
  'file-text',
  'flask',
  'activity',
  'landmark',
  'layers',
  'bookmark',
  'target',
  'graduation',
  'tag',
  'folder',
  'award',
  'package',
])

export function resolveSectionIcon(rawIcon) {
  if (!rawIcon || typeof rawIcon !== 'string') return 'book'
  const trimmed = rawIcon.trim()
  if (VALID_ICON_IDS.has(trimmed)) return trimmed
  return LEGACY_EMOJI_TO_ICON[trimmed] || 'book'
}

const LEGACY_COLOR_MAP = {
  '#f59e0b': '#6b5b47',
  '#3b82f6': '#3d5467',
  '#10b981': '#2c4a3e',
  '#ec4899': '#734945',
  '#8b5cf6': '#5d4d66',
  '#06b6d4': '#3d5467',
  '#6366f1': '#475569',
  '#ef4444': '#734945',
}

export function resolveSectionColor(rawColor) {
  if (!rawColor || typeof rawColor !== 'string') return '#2c4a3e'
  const norm = rawColor.trim().toLowerCase()
  if (LEGACY_COLOR_MAP[norm]) return LEGACY_COLOR_MAP[norm]
  if (/^#[0-9a-f]{6}$/i.test(norm)) return norm
  return '#2c4a3e'
}

export function cleanSectionName(name) {
  if (!name || typeof name !== 'string') return ''
  // Remove leading decorative emojis from legacy records (e.g. "🎓 Öğrenilen Kelimeler")
  return name.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '').trim() || name.trim()
}
