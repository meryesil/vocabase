<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'
import { cleanSectionName } from '@/utils/sectionIcons.js'

const router = useRouter()
const route = useRoute()
const vocab = useVocabularyStore()

const search = ref('')
const selectedSection = ref('')
const selectedType = ref('')
const selectedDifficulty = ref('')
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

const difficultyOptions = [
  { value: 1, label: 'Temel' },
  { value: 2, label: 'Orta Akademik' },
  { value: 3, label: 'İleri YÖKDİL / YDS' },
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
  if (!confirm(`"${word.english}" kelimesini Öğrenilen Kelimeler arşivine taşımak istiyor musunuz?`)) return
  try {
    await vocab.markAsLearned(word.id)
    showFeedback(`"${word.english}" öğrenildi olarak işaretlendi.`)
  } catch (err) {
    showFeedback(err.message || 'İşlem başarısız.', 'error')
  }
}

async function unlearnWord(word) {
  if (!confirm(`"${word.english}" kelimesini Öğrenilenler arşivinden çıkarıp aktif çalışmaya almak istiyor musunuz?`)) {
    return
  }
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

async function saveEdit() {
  if (!editingWord.value || savingEdit.value) return
  editError.value = ''
  if (!editingWord.value.english?.trim() || !editingWord.value.turkish?.trim()) {
    editError.value = 'İngilizce kelime ve Türkçe anlam boş bırakılamaz.'
    return
  }
  savingEdit.value = true
  try {
    await vocab.updateWord(editingWord.value.id, {
      english: editingWord.value.english,
      turkish: editingWord.value.turkish,
      example: editingWord.value.example,
      notes: editingWord.value.notes,
      wordType: editingWord.value.word_type,
      synonyms: editingWord.value.synonyms,
      difficulty: editingWord.value.difficulty,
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
  if (!confirm('Bu kelimeyi silmek istediğinize emin misiniz?')) return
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
          <select v-model="selectedSection" class="form-input filter-select">
            <option value="">Tüm Bölümler</option>
            <option v-for="sec in vocab.sections" :key="sec.id" :value="sec.id">
              {{ cleanSectionName(sec.name) }}
            </option>
          </select>

          <select v-model="selectedType" class="form-input filter-select">
            <option value="">Tüm Türler</option>
            <option v-for="wt in wordTypes" :key="wt" :value="wt">{{ wt }}</option>
          </select>

          <select v-model="selectedDifficulty" class="form-input filter-select">
            <option value="">Tüm Seviyeler</option>
            <option value="1">Seviye 1 - Temel</option>
            <option value="2">Seviye 2 - Orta Akademik</option>
            <option value="3">Seviye 3 - İleri YÖKDİL / YDS</option>
          </select>

          <button
            type="button"
            class="btn fav-toggle-btn"
            :class="{ active: onlyFavorites }"
            @click="onlyFavorites = !onlyFavorites"
          >
            <AppIcon :name="onlyFavorites ? 'star-filled' : 'star'" :size="14" />
            <span>Favoriler</span>
          </button>

          <button
            type="button"
            class="btn fav-toggle-btn learned-toggle-btn"
            :class="{ active: onlyLearned }"
            @click="onlyLearned = !onlyLearned"
          >
            <AppIcon name="check-circle" :size="14" />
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
        <div v-for="word in filteredWords" :key="word.id" class="word-card glass-card">
          <div class="card-header">
            <span
              class="section-badge"
              :style="{ background: word.section_color + '1c', borderColor: word.section_color + '44' }"
            >
              {{ cleanSectionName(word.section_name) }}
            </span>
            <div class="card-top-right">
              <span v-if="(word.wrong_count || 0) >= 2 && !isWordLearned(word)" class="weak-badge">
                {{ word.wrong_count }} yanlış
              </span>
              <span class="type-badge">{{ word.word_type || 'Genel' }}</span>
              <button
                type="button"
                class="star-btn"
                :class="{ starred: word.is_favorite === 1 }"
                :title="word.is_favorite === 1 ? 'Favorilerden çıkar' : 'Favorilere ekle'"
                @click="toggleFav(word)"
              >
                <AppIcon :name="word.is_favorite === 1 ? 'star-filled' : 'star'" :size="16" />
              </button>
            </div>
          </div>

          <div class="card-body">
            <h3 class="word-en">{{ word.english }}</h3>
            <p class="word-tr">{{ word.turkish }}</p>

            <div v-if="word.synonyms" class="word-synonyms">
              <strong>Eş Anlam:</strong> {{ word.synonyms }}
            </div>

            <p v-if="word.example" class="word-example">"{{ word.example }}"</p>
            <p v-if="word.notes" class="word-notes"><strong>Not:</strong> {{ word.notes }}</p>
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
              <td class="font-bold text-accent">{{ word.english }}</td>
              <td>{{ word.turkish }}</td>
              <td><span class="type-badge mini">{{ word.word_type || 'Genel' }}</span></td>
              <td class="text-secondary">{{ word.synonyms || '—' }}</td>
              <td class="example-cell">{{ word.example ? `"${word.example}"` : '—' }}</td>
              <td>
                <span class="section-badge mini" :style="{ background: word.section_color + '1c' }">
                  {{ cleanSectionName(word.section_name) }}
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

    <!-- Edit Modal -->
    <Teleport to="body">
      <div v-if="showEditModal && editingWord" class="modal-overlay" @click.self="showEditModal = false">
        <div class="modal editor-modal glass-card">
          <div class="modal-header-row">
            <div>
              <span class="modal-eyebrow">Kelime Güncelleme</span>
              <h2>Kelime Kartını Düzenle</h2>
            </div>
            <button type="button" class="modal-close-btn" aria-label="Kapat" @click="showEditModal = false">
              <AppIcon name="x" :size="18" />
            </button>
          </div>
          <form @submit.prevent="saveEdit" class="modal-form">
            <div class="editor-section">
              <span class="editor-section-title">Temel Bilgiler</span>
              <div class="form-row">
                <div class="form-group flex-1">
                  <label>İngilizce İfade *</label>
                  <input v-model="editingWord.english" class="form-input" required />
                </div>
                <div class="form-group flex-1">
                  <label>Türkçe Karşılık *</label>
                  <input v-model="editingWord.turkish" class="form-input" required />
                </div>
              </div>

              <div class="form-row">
                <div class="form-group flex-1">
                  <label>Kelime / Bağlaç Türü</label>
                  <select v-model="editingWord.word_type" class="form-input">
                    <option v-for="wt in wordTypes" :key="wt" :value="wt">{{ wt }}</option>
                  </select>
                </div>
                <div class="form-group flex-1">
                  <label>Zorluk Düzeyi</label>
                  <div class="diff-seg">
                    <button
                      v-for="opt in difficultyOptions"
                      :key="opt.value"
                      type="button"
                      class="diff-seg-btn"
                      :class="{ active: editingWord.difficulty === opt.value }"
                      @click="editingWord.difficulty = opt.value"
                    >
                      {{ opt.label }}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div class="editor-section">
              <span class="editor-section-title">Sınav Bağlamı ve Notlar</span>
              <div class="form-group">
                <label>Eş Anlamlılar</label>
                <input v-model="editingWord.synonyms" class="form-input" placeholder="Örn: however, yet, even so" />
              </div>

              <div class="form-group">
                <label>Örnek Cümle</label>
                <textarea v-model="editingWord.example" class="form-input" rows="2"></textarea>
              </div>

              <div class="form-group">
                <label>Notlar</label>
                <input v-model="editingWord.notes" class="form-input" placeholder="Ek hatırlatıcı not..." />
              </div>
            </div>

            <p v-if="editError" class="error-msg" role="alert">{{ editError }}</p>

            <div class="modal-actions">
              <button type="button" class="btn btn-ghost" @click="showEditModal = false">İptal</button>
              <button type="submit" class="btn btn-primary" :disabled="savingEdit">
                {{ savingEdit ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>

    <!-- JSON Import Modal -->
    <Teleport to="body">
      <div v-if="showImportModal" class="modal-overlay" @click.self="showImportModal = false">
        <div class="modal glass-card">
          <div class="modal-header-row">
            <h2>Toplu Kelime İçe Aktar (JSON)</h2>
            <button type="button" class="modal-close-btn" aria-label="Kapat" @click="showImportModal = false">
              <AppIcon name="x" :size="18" />
            </button>
          </div>
          <p class="modal-desc">
            Daha önce dışa aktardığınız veya hazırladığınız JSON kelime listesini aşağıdaki alana yapıştırın. Mevcut kelimeler otomatik atlanır.
          </p>

          <div class="form-group" style="margin-bottom: 1rem;">
            <label>Hedef Bölüm</label>
            <select v-model="importTargetSection" class="form-input">
              <option v-for="sec in vocab.sections" :key="sec.id" :value="sec.id">
                {{ cleanSectionName(sec.name) }}
              </option>
            </select>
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
            <button type="button" class="btn btn-ghost" @click="showImportModal = false">İptal</button>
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
    </Teleport>

    <!-- Move Word Modal -->
    <Teleport to="body">
      <div v-if="movingWord" class="modal-overlay" @click.self="movingWord = null">
        <div class="modal glass-card">
          <div class="modal-header-row">
            <h2>Kelimeyi Başka Bölüme Taşı</h2>
            <button type="button" class="modal-close-btn" aria-label="Kapat" @click="movingWord = null">
              <AppIcon name="x" :size="18" />
            </button>
          </div>
          <p class="modal-desc">"<strong>{{ movingWord.english }}</strong>" kelimesini taşımak istediğiniz bölümü seçin.</p>

          <div v-if="movableSections.length > 0" class="form-group" style="margin-top: 1rem;">
            <label>Hedef Bölüm</label>
            <select v-model="targetMoveSectionId" class="form-input">
              <option v-for="sec in movableSections" :key="sec.id" :value="sec.id">
                {{ cleanSectionName(sec.name) }}
              </option>
            </select>
          </div>
          <p v-else class="modal-desc" style="margin-top: 0.75rem;">
            Taşınabilecek başka bir bölüm bulunmuyor.
          </p>

          <div class="modal-actions" style="margin-top: 1.4rem;">
            <button type="button" class="btn btn-ghost" @click="movingWord = null">İptal</button>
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
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(239, 68, 68, 0.3);
  color: var(--error);
}

.feedback-bar.success {
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.3);
  color: var(--success);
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
  gap: 0.6rem;
  align-items: center;
}

.filter-select {
  padding: 0.48rem 0.85rem;
  font-size: 0.85rem;
}

.fav-toggle-btn {
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 0.84rem;
  padding: 0.48rem 0.9rem;
}

.fav-toggle-btn.active {
  background: rgba(245, 158, 11, 0.14);
  border-color: rgba(245, 158, 11, 0.45);
  color: var(--warning);
}

.learned-toggle-btn.active {
  background: rgba(16, 185, 129, 0.14);
  border-color: rgba(16, 185, 129, 0.45);
  color: var(--success);
}

.view-toggle {
  margin-left: auto;
  display: flex;
  gap: 2px;
  background: rgba(148, 163, 184, 0.08);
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
  background: var(--accent);
  color: #ffffff;
}

.words-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1.15rem;
}

.word-card {
  padding: 1.3rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.9rem;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.section-badge {
  font-size: 0.74rem;
  font-weight: 600;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  border: 1px solid transparent;
  color: var(--text-primary);
}

.section-badge.mini {
  font-size: 0.72rem;
  padding: 0.15rem 0.5rem;
}

.card-top-right {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.type-badge {
  font-size: 0.73rem;
  font-weight: 600;
  color: var(--text-secondary);
  background: rgba(148, 163, 184, 0.1);
  border: 1px solid var(--border);
  padding: 0.16rem 0.5rem;
  border-radius: 6px;
}

.type-badge.mini {
  font-size: 0.7rem;
}

.weak-badge {
  font-size: 0.71rem;
  font-weight: 700;
  color: var(--warning);
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.35);
  padding: 0.14rem 0.48rem;
  border-radius: 6px;
}

.star-btn {
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.2rem;
  transition: color 0.2s ease;
}

.star-btn:hover,
.star-btn.starred {
  color: var(--warning);
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.word-en {
  font-size: 1.18rem;
  font-weight: 800;
  color: var(--accent);
}

.word-tr {
  font-size: 0.98rem;
  font-weight: 600;
  color: var(--text-primary);
}

.word-synonyms {
  font-size: 0.825rem;
  color: var(--text-secondary);
  margin-top: 0.2rem;
}

.word-example {
  font-size: 0.85rem;
  color: var(--text-secondary);
  font-style: italic;
  margin-top: 0.35rem;
}

.word-notes {
  font-size: 0.8rem;
  color: var(--text-muted);
  margin-top: 0.2rem;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid var(--border);
  padding-top: 0.8rem;
}

.diff-level {
  display: flex;
  gap: 0.3rem;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--border-strong);
}

.dot.filled {
  background: var(--success);
}

.mini-actions-row {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  justify-content: flex-end;
}

.mini-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 29px;
  height: 29px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  transition: all 0.2s ease;
}

.mini-icon-btn:hover {
  background: var(--accent-soft);
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.learn-btn:hover {
  background: rgba(16, 185, 129, 0.14);
  color: var(--success);
  border-color: rgba(16, 185, 129, 0.35);
}

.unlearn-btn:hover,
.edit-btn:hover {
  background: rgba(245, 158, 11, 0.14);
  color: var(--warning);
  border-color: rgba(245, 158, 11, 0.35);
}

.del-btn:hover {
  background: rgba(239, 68, 68, 0.14);
  color: var(--error);
  border-color: rgba(239, 68, 68, 0.35);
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

.font-bold {
  font-weight: 700;
}

.text-accent {
  color: var(--accent);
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
  background: var(--accent-soft);
  color: var(--accent);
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
  background: rgba(2, 6, 23, 0.72);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.modal {
  width: 100%;
  max-width: 560px;
  padding: 1.85rem;
  max-height: 90vh;
  overflow-y: auto;
}

.editor-modal {
  max-width: 620px;
}

.modal-eyebrow {
  display: block;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--accent);
  margin-bottom: 0.2rem;
}

.modal-header-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.15rem;
}

.modal h2 {
  font-size: 1.25rem;
  font-weight: 800;
}

.modal-close-btn {
  background: transparent;
  color: var(--text-muted);
  padding: 0.3rem;
  border-radius: 8px;
  display: inline-flex;
}

.modal-close-btn:hover {
  color: var(--text-primary);
  background: var(--accent-soft);
}

.modal-form {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
}

.editor-section {
  padding: 1.1rem;
  border-radius: 11px;
  background: rgba(148, 163, 184, 0.05);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}

.editor-section-title {
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.diff-seg {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: rgba(148, 163, 184, 0.06);
}

.diff-seg-btn {
  padding: 0.45rem 0.35rem;
  border-radius: 6px;
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--text-secondary);
  background: transparent;
  transition: all 0.2s ease;
}

.diff-seg-btn.active {
  background: var(--accent);
  color: #ffffff;
}

.form-row {
  display: flex;
  gap: 0.85rem;
  flex-wrap: wrap;
}

.flex-1 {
  flex: 1;
  min-width: 210px;
}

.code-area {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.84rem;
}

.modal-desc {
  color: var(--text-secondary);
  font-size: 0.8875rem;
  margin-bottom: 1rem;
}

.import-status {
  margin-top: 0.85rem;
  padding: 0.7rem 0.95rem;
  border-radius: 8px;
  background: rgba(16, 185, 129, 0.14);
  color: var(--success);
  border: 1px solid rgba(16, 185, 129, 0.3);
  font-size: 0.875rem;
  font-weight: 600;
}

.import-status.error {
  background: rgba(239, 68, 68, 0.14);
  color: var(--error);
  border-color: rgba(239, 68, 68, 0.3);
}

.modal-actions {
  display: flex;
  gap: 0.65rem;
  justify-content: flex-end;
  margin-top: 0.5rem;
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

  .view-toggle {
    margin-left: 0;
    align-self: flex-start;
  }
}
</style>
