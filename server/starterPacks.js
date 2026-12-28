import { conjunctionsPack } from './starter_data/conjunctions.js'
import { fenWords } from './starter_data/yokdil_fen.js'
import { saglikWords } from './starter_data/yokdil_saglik.js'
import { saglikWords2 } from './starter_data/yokdil_saglik_part2.js'
import { sosyalWords } from './starter_data/yokdil_sosyal.js'
import { sosyalWords2 } from './starter_data/yokdil_sosyal_part2.js'
import { verbWords } from './starter_data/yds_verbs.js'
import { nounWords } from './starter_data/yds_nouns.js'
import { adjectiveWords } from './starter_data/yds_adjectives.js'
import { adjectiveWordsPart2 } from './starter_data/yds_adjectives_part2.js'
import { phrasalWords } from './starter_data/phrasal_verbs.js'
import { phrasalWordsPart2 } from './starter_data/phrasal_verbs_part2.js'
import { prepositionWords } from './starter_data/yds_prepositions.js'

function dedupeWords(list) {
  const seen = new Set()
  const result = []
  for (const w of list) {
    const key = String(w?.english || '')
      .trim()
      .toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    result.push(w)
  }
  return result
}

const cleanConjunctions = dedupeWords(conjunctionsPack.words)
const cleanVerbs = dedupeWords(verbWords)
const cleanNouns = dedupeWords(nounWords)
const cleanAdjectives = dedupeWords([...adjectiveWords, ...adjectiveWordsPart2])
const cleanPhrasal = dedupeWords([...phrasalWords, ...phrasalWordsPart2])
const cleanPrepositions = dedupeWords(prepositionWords)
const cleanFen = dedupeWords(fenWords)
const cleanSaglik = dedupeWords([...saglikWords, ...saglikWords2])
const cleanSosyal = dedupeWords([...sosyalWords, ...sosyalWords2])

export const starterPacks = [
  {
    id: 'conjunctions',
    category: 'core',
    badge: 'YDS & YÖKDİL · Bağlaçlar',
    name: 'YÖKDİL & YDS Akademik Bağlaçlar ve Geçiş İfadeleri',
    description: `Zıtlık, neden-sonuç, koşul, amaç, zaman ve ekleme bağlaçları ile kullanım notları (${cleanConjunctions.length} Kalıp)`,
    icon: 'link',
    color: '#5b4b6b',
    words: cleanConjunctions,
  },
  {
    id: 'yds_verbs',
    category: 'core',
    badge: 'YDS & YÖKDİL · Fiiller',
    name: 'YDS & YÖKDİL En Çok Çıkan Akademik Fiiller',
    description: `İlk 16 soru, Cloze Test, cümle tamamlama ve paragraf sorularının temelini oluşturan doğrulanmış akademik fiiller (${cleanVerbs.length} Kelime)`,
    icon: 'file-text',
    color: '#2d4a3e',
    words: cleanVerbs,
  },
  {
    id: 'yds_nouns',
    category: 'core',
    badge: 'YDS & YÖKDİL · İsimler',
    name: 'YDS & YÖKDİL En Çok Çıkan Akademik İsimler',
    description: `ÖSYM sınavlarının ilk kelime sorularında ve okuma metinlerinde sıkça tekrarlanan çekirdek akademik isimler (${cleanNouns.length} Kelime)`,
    icon: 'book',
    color: '#3b5568',
    words: cleanNouns,
  },
  {
    id: 'yds_adjectives',
    category: 'core',
    badge: 'YDS & YÖKDİL · Sıfat & Zarf',
    name: 'YDS & YÖKDİL Akademik Sıfatlar ve Zarflar',
    description: `Metinlerdeki tutumu, vurguyu ve mantıksal yönü yakalamayı sağlayan yüksek frekanslı sıfat ve zarflar (${cleanAdjectives.length} Kelime)`,
    icon: 'bookmark',
    color: '#6b5b47',
    words: cleanAdjectives,
  },
  {
    id: 'phrasal_verbs',
    category: 'core',
    badge: 'YDS & YÖKDİL · Phrasal Verbs',
    name: 'YÖKDİL & YDS Kritik Phrasal Verbs Arşivi',
    description: `Kelime ve dilbilgisi bölümünde doğrudan puan getiren, örnek cümleli akademik phrasal verb koleksiyonu (${cleanPhrasal.length} Kalıp)`,
    icon: 'layers',
    color: '#475569',
    words: cleanPhrasal,
  },
  {
    id: 'yds_prepositions',
    category: 'core',
    badge: 'YDS & YÖKDİL · Edatlar',
    name: 'YDS & YÖKDİL Edat (Preposition) & Kalıp Kullanımlar',
    description: `Sıfat-edat, fiil-edat ve kalıp edat öbekleriyle (attributed to, susceptible to, at the expense of vb.) garanti soru havuzu (${cleanPrepositions.length} Kalıp)`,
    icon: 'target',
    color: '#464952',
    words: cleanPrepositions,
  },
  {
    id: 'yokdil_fen',
    category: 'field',
    badge: 'YÖKDİL · Fen Bilimleri',
    name: 'YÖKDİL Fen Bilimleri Alan Kelimeleri',
    description: `Mühendislik, fizik, kimya, astronomi, çevre ve biyoloji metinlerinde geçen temel terminoloji (${cleanFen.length} Kelime)`,
    icon: 'flask',
    color: '#3b5568',
    words: cleanFen,
  },
  {
    id: 'yokdil_saglik',
    category: 'field',
    badge: 'YÖKDİL · Sağlık Bilimleri',
    name: 'YÖKDİL Sağlık Bilimleri Alan Kelimeleri',
    description: `Tıp, eczacılık, biyokimya, anatomi, epidemiyoloji ve klinik araştırmalarda sık geçen kelimeler (${cleanSaglik.length} Kelime)`,
    icon: 'activity',
    color: '#4a5d48',
    words: cleanSaglik,
  },
  {
    id: 'yokdil_sosyal',
    category: 'field',
    badge: 'YÖKDİL · Sosyal Bilimler',
    name: 'YÖKDİL Sosyal Bilimler Alan Kelimeleri',
    description: `Tarih, arkeoloji, sosyoloji, psikoloji, ekonomi ve hukuk metinlerinde geçen anahtar kavramlar (${cleanSosyal.length} Kelime)`,
    icon: 'landmark',
    color: '#6e4b45',
    words: cleanSosyal,
  },
]
