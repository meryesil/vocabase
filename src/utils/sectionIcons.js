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

export function cleanSectionName(name) {
  if (!name || typeof name !== 'string') return ''
  // Remove leading decorative emojis from legacy records (e.g. "🎓 Öğrenilen Kelimeler")
  return name.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '').trim() || name.trim()
}
