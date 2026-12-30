<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppSelect from '@/components/AppSelect.vue'
import WordEditorModal from '@/components/WordEditorModal.vue'
import { confirmDialog } from '@/composables/useConfirm.js'
import { cleanSectionName, resolveSectionColor } from '@/utils/sectionIcons.js'

const router = useRouter()
const route = useRoute()
const vocab = useVocabularyStore()

const search = ref('')
const selectedSection = ref('')
const selectedType = ref('')
const selectedDifficulty = ref('')
const sortBy = ref('newest')
const onlyFavorites = ref(false)
const onlyLearned = ref(route.query.learned === '1')
const viewMode = ref('cards')

const feedbackMsg = ref({ text: '', type: 'success' })
const editingWord = ref(null)
const showEditModal = ref(false)
const savingEdit = ref(false)
const editError = ref('')

const showImportModal = ref(false)
const importJsonText = ref('')
const importTargetSection = ref('')
const importStatus = ref('')

const movingWord = ref(null)
const targetMoveSectionId = ref('')
const movingBusy = ref(false)

const wordTypes = [
  'Genel',
  'Edat (Preposition)',
  'Edat (Zaman / Yer / Yön)',
  'Bağlaç (Conjunction)',
  'Bağlaç (Zıtlık)',
  'Bağlaç (Neden-Sonuç)',
  'Bağlaç (Ekleme)',
  'Bağlaç (Koşul)',
  'Fiil (Verb)',
  'Phrasal Verb / Fiil',
  'İsim (Noun)',
  'Sıfat (Adjective)',
  'Zarf (Adverb)',
  'Deyim / Kalıp (Idiom)',
]

function showFeedback(text, type = 'success') {
  feedbackMsg.value = { text, type }
  setTimeout(() => {
    if (feedbackMsg.value.text === text) {
      feedbackMsg.value = { text: '', type: 'success' }
    }
  }, 4500)
}

onMounted(async () => {
  await Promise.all([vocab.fetchSections(), vocab.fetchAllWords()])
  if (vocab.sections.length > 0 && !importTargetSection.value) {
    importTargetSection.value = vocab.sections[0].id
  }
})

const movableSections = computed(() => {
  if (!movingWord.value) return []
  return vocab.sections.filter((s) => Number(s.id) !== Number(movingWord.value.section_id))
})

const sectionFilterOptions = computed(() => [
  { value: '', label: 'Tüm Bölümler' },
  ...vocab.sections.map((sec) => ({
    value: sec.id,
    label: cleanSectionName(sec.name),
    color: sec.color,
    meta: sec.word_count ? String(sec.word_count) : '',
  })),
])

const sortOptions = [
  { value: 'newest', label: 'En Yeni Eklenen' },
  { value: 'most_wrong', label: 'En Çok Yanlış Yapılan' },
  { value: 'alphabetical', label: 'Alfabetik A–Z' },
  { value: 'difficulty_desc', label: 'Zorluk: İleri → Temel' },
]

function formatWordType(type) {
  if (!type) return 'Genel'
  const strippedEnglish = type.replace(/\s*\((Preposition|Conjunction|Verb|Noun|Adjective|Adverb|Idiom)\)\s*/gi, '')
  return strippedEnglish.replace(/\s*\(([^)]+)\)/g, ' · $1').trim()
}

const typeFilterOptions = computed(() => [
  { value: '', label: 'Tüm Türler' },
  ...wordTypes.map((wt) => ({ value: wt, label: formatWordType(wt) })),
])

const difficultyFilterOptions = [
  { value: '', label: 'Tüm Seviyeler' },
  { value: '1', label: 'Seviye 1 · Temel', meta: 'A2–B1' },
  { value: '2', label: 'Seviye 2 · Orta Akademik', meta: 'B2' },
  { value: '3', label: 'Seviye 3 · İleri YÖKDİL / YDS', meta: 'C1' },
]

const importSectionOptions = computed(() =>
  vocab.sections.map((sec) => ({
    value: sec.id,
    label: cleanSectionName(sec.name),
    color: sec.color,
  }))
)

const movableSectionOptions = computed(() =>
  movableSections.value.map((sec) => ({
    value: sec.id,
    label: cleanSectionName(sec.name),
    color: sec.color,
  }))
)

const filteredWords = computed(() => {
  let list = vocab.allWords || []

  if (search.value.trim()) {
    const q = search.value.toLowerCase()
    list = list.filter(
      (w) =>
        w.english.toLowerCase().includes(q) ||
        w.turkish.toLowerCase().includes(q) ||
        (w.example && w.example.toLowerCase().includes(q)) ||
        (w.synonyms && w.synonyms.toLowerCase().includes(q))
    )
  }

  if (selectedSection.value) {
    list = list.filter((w) => Number(w.section_id) === Number(selectedSection.value))
  }

  if (selectedType.value) {
    list = list.filter((w) => w.word_type === selectedType.value)
  }

  if (selectedDifficulty.value) {
    list = list.filter((w) => Number(w.difficulty) === Number(selectedDifficulty.value))
  }

  if (onlyFavorites.value) {
    list = list.filter((w) => w.is_favorite === 1)
  }

  if (onlyLearned.value) {
    list = list.filter((w) => w.mastery_level >= 5 || (w.section_name && w.section_name.includes('Öğrenilen')))
  }

  return list.slice().sort((a, b) => {
    if (sortBy.value === 'most_wrong') {
      return (
        (b.wrong_count || 0) - (a.wrong_count || 0) ||
        (b.is_favorite || 0) - (a.is_favorite || 0) ||
        new Date(b.created_at || 0) - new Date(a.created_at || 0)
      )
    }
    if (sortBy.value === 'alphabetical') {
      return (a.english || '').localeCompare(b.english || '', 'en', { sensitivity: 'base' })
    }
    if (sortBy.value === 'difficulty_desc') {
      return (
        (Number(b.difficulty) || 2) - (Number(a.difficulty) || 2) ||
        (a.english || '').localeCompare(b.english || '', 'en', { sensitivity: 'base' })
      )
    }
    return (b.is_favorite || 0) - (a.is_favorite || 0) || new Date(b.created_at || 0) - new Date(a.created_at || 0)
  })
})

function isWordLearned(word) {
  return (word?.mastery_level || 0) >= 5 || !!word?.section_name?.includes('Öğrenilen')
}

function openMoveModal(word) {
  movingWord.value = word
  const available = vocab.sections.filter(
    (s) => Number(s.id) !== Number(word.section_id) && !s.name.includes('Öğrenilen')
  )
  targetMoveSectionId.value =
    available.length > 0
      ? available[0].id
      : vocab.sections.find((s) => Number(s.id) !== Number(word.section_id))?.id || ''
}

async function executeMove() {
  if (!movingWord.value || !targetMoveSectionId.value || movingBusy.value) return
  movingBusy.value = true
  try {
    await vocab.moveWord(movingWord.value.id, targetMoveSectionId.value)
    movingWord.value = null
    showFeedback('Kelime seçilen bölüme taşındı.')
  } catch (err) {
    showFeedback(err.message || 'Taşınırken bir hata oluştu.', 'error')
  } finally {
    movingBusy.value = false
  }
}

async function markLearned(word) {
  const ok = await confirmDialog({
    title: 'Öğrenildi Olarak İşaretle',
    message: `"${word.english}" kelimesini Öğrenilen Kelimeler arşivine taşımak istiyor musunuz?`,
    confirmText: 'Öğrenildi İşaretle',
  })
  if (!ok) return
  try {
    await vocab.markAsLearned(word.id)
    showFeedback(`"${word.english}" öğrenildi olarak işaretlendi.`)
  } catch (err) {
    showFeedback(err.message || 'İşlem başarısız.', 'error')
  }
}

async function unlearnWord(word) {
  const ok = await confirmDialog({
    title: 'Aktif Çalışmaya Geri Al',
    message: `"${word.english}" kelimesini Öğrenilenler arşivinden çıkarıp aktif çalışmaya almak istiyor musunuz?`,
    confirmText: 'Geri Al',
  })
  if (!ok) return
  try {
    await vocab.markAsUnlearned(word.id)
    showFeedback(`"${word.english}" aktif çalışmaya geri alındı.`)
  } catch (err) {
    showFeedback(err.message || 'İşlem başarısız.', 'error')
  }
}

async function toggleFav(word) {
  try {
    const newStatus = await vocab.toggleFavorite(word.id)
    word.is_favorite = newStatus
  } catch (err) {
    showFeedback(err.message || 'Favori güncellenemedi.', 'error')
  }
}

function openEdit(word) {
  editError.value = ''
  editingWord.value = {
    ...word,
    difficulty: Number(word.difficulty) || 2,
    word_type: word.word_type || 'Genel',
  }
  showEditModal.value = true
}

async function saveEdit(submittedData) {
  if (!editingWord.value || savingEdit.value) return
  editError.value = ''
  const payload = submittedData || {}
  const english = (payload.english || '').trim()
  const turkish = (payload.turkish || '').trim()

  if (!english || !turkish) {
    editError.value = 'İngilizce kelime ve Türkçe anlam boş bırakılamaz.'
    return
  }
  savingEdit.value = true
  try {
    await vocab.updateWord(editingWord.value.id, {
      english,
      turkish,
      example: (payload.example || '').trim(),
      notes: (payload.notes || '').trim(),
      wordType: payload.wordType || 'Genel',
      synonyms: (payload.synonyms || '').trim(),
      difficulty: Number(payload.difficulty) || 2,
    })
    showEditModal.value = false
    showFeedback('Kelime bilgileri güncellendi.')
  } catch (err) {
    editError.value = err.message || 'Kelime güncellenemedi.'
  } finally {
    savingEdit.value = false
  }
}

async function removeWord(id) {
  const target = (vocab.allWords || []).find((w) => Number(w.id) === Number(id))
  const ok = await confirmDialog({
    title: 'Kelimeyi Sil',
    message: target
      ? `"${target.english}" kelimesini defterinizden kalıcı olarak silmek istediğinize emin misiniz?`
      : 'Bu kelimeyi defterinizden kalıcı olarak silmek istediğinize emin misiniz?',
    confirmText: 'Evet, Sil',
    danger: true,
  })
  if (!ok) return
  try {
    await vocab.deleteWord(id)
    showFeedback('Kelime silindi.')
  } catch (err) {
    showFeedback(err.message || 'Kelime silinemedi.', 'error')
  }
}

function exportToJson() {
  const dataStr = JSON.stringify(vocab.allWords, null, 2)
  const blob = new Blob([dataStr], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `vocabase_yedek_${new Date().toISOString().split('T')[0]}.json`
  a.click()
  URL.revokeObjectURL(url)
}

function exportToCsv() {
  const headers = ['English', 'Turkish', 'Word Type', 'Synonyms', 'Example', 'Notes', 'Difficulty']
  const rows = vocab.allWords.map((w) => [
    `"${w.english.replace(/"/g, '""')}"`,
    `"${w.turkish.replace(/"/g, '""')}"`,
    `"${(w.word_type || 'Genel').replace(/"/g, '""')}"`,
    `"${(w.synonyms || '').replace(/"/g, '""')}"`,
    `"${(w.example || '').replace(/"/g, '""')}"`,
    `"${(w.notes || '').replace(/"/g, '""')}"`,
    w.difficulty || 2,
  ])
  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `vocabase_kelimeler_${new Date().toISOString().split('T')[0]}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

async function handleJsonImport() {
  if (!importJsonText.value.trim()) return
  try {
    const parsed = JSON.parse(importJsonText.value)
    if (!Array.isArray(parsed)) {
      importStatus.value = 'Hata: JSON verisi bir kelime listesi (array) olmalıdır.'
      return
    }
    const res = await vocab.batchImport(Number(importTargetSection.value), parsed)
    const addedCount = res?.added ?? 0
    const skippedCount = res?.skipped ?? 0
    importStatus.value =
      skippedCount > 0
        ? `${addedCount} kelime eklendi (${skippedCount} mevcut veya eksik kayıt atlandı).`
        : `${addedCount} kelime başarıyla bölüme eklendi.`
    setTimeout(() => {
      showImportModal.value = false
      importStatus.value = ''
      importJsonText.value = ''
    }, 1800)
  } catch (e) {
    importStatus.value = 'Hata: Geçersiz JSON formatı. ' + e.message
  }
}
</script>

<template>
  <div class="page words-page">
    <AppNavbar />

    <div class="container words-content">
      <div v-if="feedbackMsg.text" class="feedback-bar" :class="feedbackMsg.type" role="status">
        <AppIcon :name="feedbackMsg.type === 'success' ? 'check-circle' : 'alert'" :size="16" />
        <span>{{ feedbackMsg.text }}</span>
      </div>

      <header class="page-header">
        <div>
          <h1>Kelime Defterim</h1>
          <p class="subtitle">
            Toplam <strong>{{ vocab.allWords.length }}</strong> kayıtlı kelimeyi filtreleyin, düzenleyin veya dışa aktarın.
          </p>
        </div>
        <div class="header-actions">
          <button type="button" class="btn btn-ghost btn-sm" @click="showImportModal = true">
            <AppIcon name="upload" :size="15" />
            <span>JSON İçe Aktar</span>
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exportToJson">
            <AppIcon name="download" :size="15" />
            <span>JSON</span>
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exportToCsv">
            <AppIcon name="download" :size="15" />
            <span>CSV</span>
          </button>
          <button type="button" class="btn btn-primary btn-sm" @click="router.push('/quiz')">
            <AppIcon name="target" :size="15" />
            <span>Test Başlat</span>
          </button>
        </div>
      </header>

      <!-- Filter Bar -->
      <div class="filter-panel glass-card">
        <div class="search-box">
          <AppIcon name="search" :size="16" class="search-icon" />
          <input
            v-model="search"
            class="form-input search-input"
            placeholder="İngilizce, Türkçe, örnek cümle veya eş anlam ara..."
            type="search"
          />
        </div>

        <div class="filter-controls">
          <div class="filter-select-slot">
            <AppSelect
              v-model="selectedSection"
              :options="sectionFilterOptions"
              size="sm"
              aria-label="Bölüm Filtresi"
            />
          </div>

          <div class="filter-select-slot wide">
            <AppSelect
              v-model="selectedType"
              :options="typeFilterOptions"
              size="sm"
              aria-label="Kelime Türü Filtresi"
            />
          </div>

          <div class="filter-select-slot">
            <AppSelect
              v-model="selectedDifficulty"
              :options="difficultyFilterOptions"
              size="sm"
              aria-label="Zorluk Seviyesi Filtresi"
            />
          </div>

          <div class="filter-select-slot">
            <AppSelect
              v-model="sortBy"
              :options="sortOptions"
              size="sm"
              aria-label="Sıralama"
            />
          </div>

          <button
            type="button"
            class="filter-chip-btn"
            :class="{ active: onlyFavorites }"
            @click="onlyFavorites = !onlyFavorites"
          >
            <AppIcon :name="onlyFavorites ? 'star-filled' : 'star'" :size="13" class="chip-ic-fav" />
            <span>Favoriler</span>
          </button>

          <button
            type="button"
            class="filter-chip-btn"
            :class="{ active: onlyLearned }"
            @click="onlyLearned = !onlyLearned"
          >
            <AppIcon name="check-circle" :size="13" class="chip-ic-ok" />
            <span>Öğrenilenler</span>
          </button>

          <div class="view-toggle" role="group" aria-label="Görünüm Modu">
            <button
              type="button"
              class="toggle-item"
              :class="{ active: viewMode === 'cards' }"
              title="Kart Görünümü"
              aria-label="Kart Görünümü"
              @click="viewMode = 'cards'"
            >
              <AppIcon name="grid" :size="16" />
            </button>
            <button
              type="button"
              class="toggle-item"
              :class="{ active: viewMode === 'table' }"
              title="Tablo Görünümü"
              aria-label="Tablo Görünümü"
              @click="viewMode = 'table'"
            >
              <AppIcon name="list" :size="16" />
            </button>
          </div>
        </div>
      </div>

      <div v-if="vocab.loading" class="loading">Kelimeler yükleniyor...</div>

      <div v-else-if="filteredWords.length === 0" class="empty-state glass-card">
        <div class="empty-icon-wrap">
          <AppIcon name="book-open" :size="26" />
        </div>
        <h3>Eşleşen kayıt bulunamadı</h3>
        <p>Filtre kriterlerini değiştirin veya yeni kelimeler ekleyin.</p>
        <button type="button" class="btn btn-primary" @click="router.push('/dashboard')">
          Bölümlere Git
        </button>
      </div>

      <!-- Card Grid Mode -->
      <div v-else-if="viewMode === 'cards'" class="words-grid">
        <div
          v-for="word in filteredWords"
          :key="word.id"
          class="word-card glass-card"
          :style="{ borderTopColor: resolveSectionColor(word.section_color) }"
        >
          <div class="card-header">
            <span class="section-line" :title="cleanSectionName(word.section_name)">
              <span class="sec-bar" :style="{ backgroundColor: resolveSectionColor(word.section_color) }"></span>
              <span class="sec-label">{{ cleanSectionName(word.section_name) }}</span>
            </span>
            <button
              type="button"
              class="star-btn"
              :class="{ starred: word.is_favorite === 1 }"
              :title="word.is_favorite === 1 ? 'Favorilerden çıkar' : 'Favorilere ekle'"
              @click="toggleFav(word)"
            >
              <AppIcon :name="word.is_favorite === 1 ? 'star-filled' : 'star'" :size="15" />
            </button>
          </div>

          <div class="card-body">
            <h3 class="word-en">{{ word.english }}</h3>
            <p class="word-tr">{{ word.turkish }}</p>

            <div class="card-tags">
              <span class="type-badge">{{ formatWordType(word.word_type) }}</span>
            </div>

            <div v-if="word.synonyms" class="word-synonyms">
              <span>Eş anlam:</span> {{ word.synonyms }}
            </div>

            <p v-if="word.example" class="word-example">"{{ word.example }}"</p>
            <p v-if="word.notes" class="word-notes">{{ word.notes }}</p>
          </div>

          <div class="card-footer">
            <div class="diff-level" :title="`Zorluk Düzeyi: ${word.difficulty || 2}/3`">
              <span v-for="n in 3" :key="n" class="dot" :class="{ filled: n <= (word.difficulty || 2) }"></span>
            </div>
            <div class="mini-actions-row">
              <button
                v-if="!isWordLearned(word)"
                type="button"
                class="mini-icon-btn learn-btn"
                title="Öğrenildi olarak işaretle"
                @click="markLearned(word)"
              >
                <AppIcon name="check" :size="14" />
              </button>
              <button
                v-else
                type="button"
                class="mini-icon-btn unlearn-btn"
                title="Aktif çalışmaya geri al"
                @click="unlearnWord(word)"
              >
                <AppIcon name="undo" :size="14" />
              </button>
              <button type="button" class="mini-icon-btn move-btn" title="Taşı" @click="openMoveModal(word)">
                <AppIcon name="move" :size="14" />
              </button>
              <button type="button" class="mini-icon-btn edit-btn" title="Düzenle" @click="openEdit(word)">
                <AppIcon name="edit" :size="14" />
              </button>
              <button type="button" class="mini-icon-btn del-btn" title="Sil" @click="removeWord(word.id)">
                <AppIcon name="trash" :size="14" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Table Mode -->
      <div v-else class="table-wrapper glass-card">
        <table class="words-table">
          <thead>
            <tr>
              <th>Favori</th>
              <th>İngilizce</th>
              <th>Türkçe</th>
              <th>Tür</th>
              <th>Eş Anlam</th>
              <th>Örnek Cümle</th>
              <th>Bölüm</th>
              <th>İşlemler</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="word in filteredWords" :key="word.id">
              <td>
                <button
                  type="button"
                  class="star-btn"
                  :class="{ starred: word.is_favorite === 1 }"
                  @click="toggleFav(word)"
                >
                  <AppIcon :name="word.is_favorite === 1 ? 'star-filled' : 'star'" :size="15" />
                </button>
              </td>
              <td class="table-en-cell">{{ word.english }}</td>
              <td>{{ word.turkish }}</td>
              <td><span class="type-badge mini">{{ formatWordType(word.word_type) }}</span></td>
              <td class="text-secondary">{{ word.synonyms || '—' }}</td>
              <td class="example-cell">{{ word.example ? `"${word.example}"` : '—' }}</td>
              <td>
                <span class="section-badge mini">
                  <span class="sec-dot" :style="{ background: word.section_color || '#64748b' }"></span>
                  <span>{{ cleanSectionName(word.section_name) }}</span>
                </span>
              </td>
              <td>
                <div class="mini-actions-row" style="justify-content: flex-start;">
                  <button
                    v-if="!isWordLearned(word)"
                    type="button"
                    class="mini-icon-btn learn-btn"
                    title="Öğrenildi olarak işaretle"
                    @click="markLearned(word)"
                  >
                    <AppIcon name="check" :size="14" />
                  </button>
                  <button
                    v-else
                    type="button"
                    class="mini-icon-btn unlearn-btn"
                    title="Aktif çalışmaya geri al"
                    @click="unlearnWord(word)"
                  >
                    <AppIcon name="undo" :size="14" />
                  </button>
                  <button type="button" class="mini-icon-btn move-btn" title="Taşı" @click="openMoveModal(word)">
                    <AppIcon name="move" :size="14" />
                  </button>
                  <button type="button" class="mini-icon-btn edit-btn" title="Düzenle" @click="openEdit(word)">
                    <AppIcon name="edit" :size="14" />
                  </button>
                  <button type="button" class="mini-icon-btn del-btn" title="Sil" @click="removeWord(word.id)">
                    <AppIcon name="trash" :size="14" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Edit Word Studio Modal -->
    <WordEditorModal
      :open="showEditModal && !!editingWord"
      mode="edit"
      :initial-data="editingWord || {}"
      :saving="savingEdit"
      :error-message="editError"
      @close="showEditModal = false"
      @submit="saveEdit"
    />

    <!-- JSON Import Modal -->
    <Teleport to="body">
      <div v-if="showImportModal" class="modal-overlay" @click.self="showImportModal = false">
        <div class="modal-frame" role="dialog" aria-modal="true">
          <div class="modal">
            <div class="modal-header-row">
              <div>
                <span class="modal-eyebrow">TOPLU VERİ AKTARIMI</span>
                <h2>Toplu Kelime İçe Aktar</h2>
              </div>
              <button type="button" class="modal-close-btn" aria-label="Kapat" @click="showImportModal = false">
                <AppIcon name="x" :size="17" />
              </button>
            </div>
            <p class="modal-desc">
              Daha önce dışa aktardığınız veya hazırladığınız JSON kelime listesini aşağıdaki alana yapıştırın. Mevcut kelimeler otomatik atlanır.
            </p>

            <div class="form-group" style="margin-bottom: 1rem;">
              <label>Hedef Bölüm</label>
              <AppSelect
                v-model="importTargetSection"
                :options="importSectionOptions"
                placeholder="Bölüm seçin"
                aria-label="Hedef Bölüm"
              />
            </div>

            <div class="form-group">
              <label>JSON Verisi</label>
              <textarea
                v-model="importJsonText"
                class="form-input code-area"
                rows="6"
                placeholder='[{"english":"nevertheless","turkish":"buna rağmen","word_type":"Bağlaç (Zıtlık)","synonyms":"however"}]'
              ></textarea>
            </div>

            <div v-if="importStatus" class="import-status" :class="{ error: importStatus.includes('Hata') }">
              {{ importStatus }}
            </div>

            <div class="modal-actions">
              <button type="button" class="btn btn-ghost" @click="showImportModal = false">Vazgeç</button>
              <button
                type="button"
                class="btn btn-primary"
                :disabled="!importJsonText || !importTargetSection"
                @click="handleJsonImport"
              >
                Toplu Ekle
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Move Word Modal -->
    <Teleport to="body">
      <div v-if="movingWord" class="modal-overlay" @click.self="movingWord = null">
        <div class="modal-frame modal-frame-sm" role="dialog" aria-modal="true">
          <div class="modal">
            <div class="modal-header-row">
              <div>
                <span class="modal-eyebrow">BÖLÜM AKTARIMI</span>
                <h2>Kelimeyi Başka Bölüme Taşı</h2>
              </div>
              <button type="button" class="modal-close-btn" aria-label="Kapat" @click="movingWord = null">
                <AppIcon name="x" :size="17" />
              </button>
            </div>
            <p class="modal-desc">"<strong>{{ movingWord.english }}</strong>" kelimesini taşımak istediğiniz bölümü seçin.</p>

            <div v-if="movableSections.length > 0" class="form-group" style="margin-top: 1rem;">
              <label>Hedef Bölüm</label>
              <AppSelect
                v-model="targetMoveSectionId"
                :options="movableSectionOptions"
                placeholder="Bölüm seçin"
                aria-label="Hedef Bölüm"
              />
            </div>
            <p v-else class="modal-desc" style="margin-top: 0.75rem;">
              Taşınabilecek başka bir bölüm bulunmuyor.
            </p>

            <div class="modal-actions" style="margin-top: 1.4rem;">
              <button type="button" class="btn btn-ghost" @click="movingWord = null">Vazgeç</button>
              <button
                type="button"
                class="btn btn-primary"
                :disabled="!targetMoveSectionId || movableSections.length === 0 || movingBusy"
                @click="executeMove"
              >
                {{ movingBusy ? 'Taşınıyor...' : 'Taşı' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.words-content {
  padding: 2rem 1.5rem 5rem;
}

.feedback-bar {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.75rem 1rem;
  border-radius: 10px;
  margin-bottom: 1.25rem;
  font-size: 0.875rem;
  font-weight: 600;
}

.feedback-bar.error {
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  border-left: 3px solid var(--error);
  color: var(--text-primary);
}

.feedback-bar.success {
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  border-left: 3px solid var(--success);
  color: var(--text-primary);
}

.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.75rem;
  flex-wrap: wrap;
}

.page-header h1 {
  font-size: 1.75rem;
  font-weight: 800;
  margin-bottom: 0.3rem;
}

.subtitle {
  color: var(--text-secondary);
  font-size: 0.925rem;
}

.header-actions {
  display: flex;
  gap: 0.55rem;
  flex-wrap: wrap;
}

.filter-panel {
  padding: 1.15rem;
  margin-bottom: 1.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.search-box {
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 0.95rem;
  color: var(--text-muted);
  pointer-events: none;
}

.search-input {
  width: 100%;
  padding-left: 2.6rem !important;
}

.filter-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  align-items: center;
}

.filter-select-slot {
  min-width: 170px;
  flex: 0 1 195px;
}

.filter-select-slot.wide {
  min-width: 195px;
  flex: 0 1 225px;
}

.filter-chip-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.5rem 0.85rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--input-bg);
  color: var(--text-secondary);
  font-size: 0.84rem;
  font-weight: 600;
  transition: all 0.15s ease;
}

.filter-chip-btn:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
  background: var(--bg-elevated);
}

.filter-chip-btn.active {
  background: var(--btn-primary-bg);
  border-color: var(--btn-primary-border);
  color: var(--btn-primary-text);
  box-shadow: 0 2px 8px -2px rgba(15, 23, 42, 0.25);
}

.filter-chip-btn:not(.active) .chip-ic-fav {
  color: var(--text-muted);
}

.filter-chip-btn.active .chip-ic-fav {
  color: #fbbf24;
}

.filter-chip-btn:not(.active) .chip-ic-ok {
  color: var(--text-muted);
}

.filter-chip-btn.active .chip-ic-ok {
  color: #34d399;
}

.view-toggle {
  margin-left: auto;
  display: flex;
  gap: 2px;
  background: var(--bg-primary);
  padding: 3px;
  border-radius: 9px;
  border: 1px solid var(--border);
}

.toggle-item {
  background: transparent;
  padding: 0.35rem 0.55rem;
  border-radius: 6px;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.toggle-item.active {
  background: var(--bg-elevated);
  color: var(--text-primary);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.14);
}

.words-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1.15rem;
}

.word-card {
  padding: 1.35rem 1.45rem 1.15rem;
  border-top: 2.5px solid #2c4a3e;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.95rem;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  padding-bottom: 0.7rem;
  border-bottom: 1px solid var(--border);
}

.section-line {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  flex: 1;
}

.sec-bar {
  width: 3px;
  height: 13px;
  border-radius: 99px;
  flex-shrink: 0;
}

.sec-label {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.section-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  font-size: 0.74rem;
  font-weight: 600;
  padding: 0.2rem 0.58rem;
  border-radius: 6px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  color: var(--text-secondary);
}

.sec-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.section-badge.mini {
  font-size: 0.72rem;
  padding: 0.16rem 0.5rem;
}

.card-tags {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
  margin-top: 0.25rem;
}

.type-badge {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--text-secondary);
  background: var(--bg-primary);
  border: 1px solid var(--border);
  padding: 0.16rem 0.52rem;
  border-radius: 6px;
}

.type-badge.mini {
  font-size: 0.68rem;
}

.star-btn {
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.2rem;
  flex-shrink: 0;
  transition: color 0.16s ease;
}

.star-btn:hover,
.star-btn.starred {
  color: var(--text-primary);
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
  flex: 1;
}

.word-en {
  font-family: var(--font-serif);
  font-size: 1.42rem;
  font-weight: 600;
  color: var(--text-primary);
  letter-spacing: -0.01em;
  line-height: 1.25;
}

.word-tr {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--text-secondary);
  line-height: 1.45;
}

.word-synonyms {
  font-size: 0.815rem;
  color: var(--text-secondary);
  margin-top: 0.35rem;
}

.word-synonyms span {
  color: var(--text-muted);
  font-weight: 600;
}

.word-example {
  font-size: 0.84rem;
  color: var(--text-secondary);
  font-style: italic;
  line-height: 1.55;
  margin-top: 0.35rem;
}

.word-notes {
  font-size: 0.79rem;
  color: var(--text-muted);
  line-height: 1.5;
  padding-left: 0.6rem;
  border-left: 2px solid var(--border);
  margin-top: 0.25rem;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid var(--border);
  padding-top: 0.75rem;
}

.diff-level {
  display: flex;
  gap: 0.28rem;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--border-strong);
}

.dot.filled {
  background: #162922;
}

[data-theme="dark"] .dot.filled {
  background: #d6c8ae;
}

.mini-actions-row {
  display: flex;
  align-items: center;
  gap: 0.28rem;
  justify-content: flex-end;
}

.mini-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-muted);
  transition: all 0.15s ease;
}

.mini-icon-btn:hover {
  background: var(--bg-primary);
  color: var(--text-primary);
  border-color: var(--border);
}

.learn-btn:hover {
  color: #163a2c;
}

[data-theme="dark"] .learn-btn:hover {
  color: #a9cebc;
}

.del-btn:hover {
  color: #8e3535;
  border-color: rgba(142, 53, 53, 0.28);
}

[data-theme="dark"] .del-btn:hover {
  color: #dca0a0;
}

.table-wrapper {
  overflow-x: auto;
  padding: 1.25rem;
}

.words-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
  min-width: 700px;
}

.words-table th {
  padding: 0.8rem 0.9rem;
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border);
}

.words-table td {
  padding: 0.9rem;
  border-bottom: 1px solid var(--border);
  font-size: 0.9rem;
}

.words-table tr:hover {
  background: var(--accent-soft);
}

.example-cell {
  max-width: 240px;
  font-style: italic;
  color: var(--text-secondary);
}

.table-en-cell {
  font-family: var(--font-serif);
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--text-primary);
}

.text-secondary {
  color: var(--text-secondary);
}

.empty-state {
  text-align: center;
  padding: 3.5rem 2rem;
}

.empty-icon-wrap {
  width: 52px;
  height: 52px;
  border-radius: 13px;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 1rem;
}

.empty-state h3 {
  font-size: 1.15rem;
  margin-bottom: 0.4rem;
}

.empty-state p {
  color: var(--text-secondary);
  margin-bottom: 1.4rem;
}

.loading {
  text-align: center;
  padding: 3rem;
  color: var(--text-secondary);
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(6, 9, 15, 0.68);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
}

.modal-frame {
  width: 100%;
  max-width: 580px;
  padding: 6px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-strong);
  box-shadow:
    0 28px 70px -16px rgba(0, 0, 0, 0.6),
    0 4px 12px rgba(0, 0, 0, 0.25);
}

.modal-frame-sm {
  max-width: 500px;
}

[data-theme="light"] .modal-frame {
  background: rgba(255, 255, 255, 0.78);
  border-color: rgba(15, 23, 42, 0.12);
  box-shadow:
    0 28px 64px -16px rgba(15, 23, 42, 0.24),
    0 4px 12px rgba(15, 23, 42, 0.08);
}

.modal {
  width: 100%;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 15px;
  padding: 1.65rem 1.75rem;
  max-height: 90vh;
  overflow-y: auto;
}

.modal-eyebrow {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-bottom: 0.2rem;
}

.modal-header-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.05rem;
}

.modal h2 {
  font-size: 1.25rem;
  font-weight: 800;
}

.modal-close-btn {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

.modal-close-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
  background: var(--bg-primary);
}

.code-area {
  font-family: var(--font-mono);
  font-size: 0.84rem;
}

.modal-desc {
  color: var(--text-secondary);
  font-size: 0.8875rem;
  margin-bottom: 1rem;
}

.import-status {
  margin-top: 0.85rem;
  padding: 0.72rem 0.95rem;
  border-radius: var(--radius-sm);
  background: var(--bg-primary);
  color: var(--text-primary);
  border: 1px solid var(--border-strong);
  border-left: 3px solid var(--success);
  font-size: 0.86rem;
  font-weight: 500;
}

.import-status.error {
  border-left-color: var(--error);
}

.modal-actions {
  display: flex;
  gap: 0.65rem;
  justify-content: flex-end;
  padding-top: 1rem;
  margin-top: 1.15rem;
  border-top: 1px solid var(--border);
}

@media (max-width: 768px) {
  .words-content {
    padding: 1.5rem 1rem 5rem;
  }

  .header-actions {
    width: 100%;
  }

  .header-actions .btn {
    flex: 1;
    min-width: 120px;
  }

  .words-grid {
    grid-template-columns: 1fr;
  }

  .filter-controls {
    flex-direction: column;
    align-items: stretch;
  }

  .filter-select-slot,
  .filter-select-slot.wide {
    min-width: 0;
    flex: 1 1 auto;
  }

  .view-toggle {
    margin-left: 0;
    align-self: flex-start;
  }
}
</style>
