<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppSelect from '@/components/AppSelect.vue'
import WordEditorModal from '@/components/WordEditorModal.vue'
import { confirmDialog } from '@/composables/useConfirm.js'
import { resolveSectionIcon, resolveSectionColor, cleanSectionName } from '@/utils/sectionIcons.js'

const route = useRoute()
const router = useRouter()
const vocab = useVocabularyStore()

const showWordModal = ref(false)
const editingWordId = ref(null)
const savingWord = ref(false)
const modalError = ref('')
const search = ref('')
const sortBy = ref('newest')
const feedbackMsg = ref({ text: '', type: 'error' })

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

const wordForm = ref({
  english: '',
  turkish: '',
  example: '',
  notes: '',
  wordType: 'Genel',
  synonyms: '',
  difficulty: 2,
})

const sectionId = computed(() => Number(route.params.id))
const section = computed(() => vocab.sections.find((s) => Number(s.id) === sectionId.value))
const isLearnedSection = computed(() => !!section.value?.name?.includes('Öğrenilen'))

const movableSections = computed(() => {
  if (!movingWord.value) return []
  return vocab.sections.filter((s) => Number(s.id) !== Number(movingWord.value.section_id))
})

const movableSectionOptions = computed(() =>
  movableSections.value.map((sec) => ({
    value: sec.id,
    label: cleanSectionName(sec.name),
    color: sec.color,
  }))
)

const filteredWords = computed(() => {
  let list = vocab.words || []
  if (search.value.trim()) {
    const q = search.value.toLowerCase()
    list = list.filter(
      (w) =>
        w.english.toLowerCase().includes(q) ||
        w.turkish.toLowerCase().includes(q) ||
        (w.synonyms && w.synonyms.toLowerCase().includes(q))
    )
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

const movingWord = ref(null)
const targetMoveSectionId = ref('')
const movingBusy = ref(false)

function showFeedback(text, type = 'error') {
  feedbackMsg.value = { text, type }
  setTimeout(() => {
    if (feedbackMsg.value.text === text) {
      feedbackMsg.value = { text: '', type: 'error' }
    }
  }, 4500)
}

function openCreateModal() {
  editingWordId.value = null
  modalError.value = ''
  wordForm.value = {
    english: '',
    turkish: '',
    example: '',
    notes: '',
    wordType: 'Genel',
    synonyms: '',
    difficulty: 2,
  }
  showWordModal.value = true
}

function openEditModal(word) {
  editingWordId.value = word.id
  modalError.value = ''
  wordForm.value = {
    english: word.english || '',
    turkish: word.turkish || '',
    example: word.example || '',
    notes: word.notes || '',
    wordType: word.word_type || 'Genel',
    synonyms: word.synonyms || '',
    difficulty: Number(word.difficulty) || 2,
  }
  showWordModal.value = true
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
    await vocab.fetchWords(sectionId.value)
    movingWord.value = null
    showFeedback('Kelime seçilen bölüme taşındı.', 'success')
  } catch (err) {
    showFeedback(err.message || 'Taşınırken bir hata oluştu.')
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
    await vocab.fetchWords(sectionId.value)
    showFeedback(`"${word.english}" öğrenildi olarak işaretlendi.`, 'success')
  } catch (err) {
    showFeedback(err.message || 'İşlem tamamlanamadı.')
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
    await vocab.fetchWords(sectionId.value)
    showFeedback(`"${word.english}" aktif çalışmaya geri alındı.`, 'success')
  } catch (err) {
    showFeedback(err.message || 'İşlem tamamlanamadı.')
  }
}

function isWordLearned(word) {
  return (word?.mastery_level || 0) >= 5 || isLearnedSection.value
}

function formatMasteryBadge(word) {
  if (!word) return ''
  const level = word.mastery_level || 0
  if (isWordLearned(word)) return 'Öğrenildi'
  return `Seviye ${level}/5`
}

async function loadSectionData() {
  await Promise.all([
    vocab.fetchSections(),
    vocab.fetchWords(sectionId.value),
    vocab.fetchAllWords(),
  ])
}

onMounted(loadSectionData)
watch(sectionId, () => {
  loadSectionData()
})

function normalizeTokens(str) {
  if (!str || typeof str !== 'string') return []
  return str
    .split(/[/;,|\n\t]|(?:\s+or\s+)|(?:\s+veya\s+)|(?:\s+-\s+)/i)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 0)
}

function checkFrontendDuplicate(allWords, newEng, excludeId = null) {
  const newTokens = normalizeTokens(newEng)
  if (!allWords || allWords.length === 0 || newTokens.length === 0) return null

  for (const w of allWords) {
    if (excludeId !== null && Number(w.id) === Number(excludeId)) continue
    if (w.english.trim().toLowerCase() === newEng.trim().toLowerCase()) {
      return { matchedToken: newEng.trim(), existingEnglish: w.english, sectionName: cleanSectionName(w.section_name) }
    }
    const existingTokens = normalizeTokens(w.english)
    for (const t of newTokens) {
      if (existingTokens.includes(t)) {
        return { matchedToken: t, existingEnglish: w.english, sectionName: cleanSectionName(w.section_name) }
      }
    }
  }
  return null
}

async function saveWordForm(submittedData) {
  modalError.value = ''
  const payload = submittedData || wordForm.value
  const english = (payload.english || '').trim()
  const turkish = (payload.turkish || '').trim()

  if (!english || !turkish) {
    modalError.value = 'İngilizce kelime ve Türkçe anlam alanları zorunludur.'
    return
  }

  if (vocab.allWords && vocab.allWords.length > 0) {
    const dup = checkFrontendDuplicate(vocab.allWords, english, editingWordId.value)
    if (dup && dup.sectionName) {
      modalError.value =
        dup.existingEnglish.toLowerCase() !== english.toLowerCase()
          ? `"${english}" (veya "${dup.matchedToken}") zaten "${dup.sectionName}" bölümünde "${dup.existingEnglish}" olarak kayıtlı.`
          : `"${english}" kelimesi zaten "${dup.sectionName}" bölümünde kayıtlı.`
      return
    }
  }

  savingWord.value = true
  try {
    const cleanData = {
      english,
      turkish,
      example: (payload.example || '').trim(),
      notes: (payload.notes || '').trim(),
      wordType: payload.wordType || 'Genel',
      synonyms: (payload.synonyms || '').trim(),
      difficulty: Number(payload.difficulty) || 2,
    }
    if (editingWordId.value) {
      await vocab.updateWord(editingWordId.value, cleanData)
      showWordModal.value = false
      showFeedback('Kelime bilgileri güncellendi.', 'success')
    } else {
      await vocab.addWord({ sectionId: sectionId.value, ...cleanData })
      showWordModal.value = false
      showFeedback('Kelime bölüme eklendi.', 'success')
    }
  } catch (err) {
    modalError.value = err.message || 'Kelime kaydedilemedi.'
  } finally {
    savingWord.value = false
  }
}

async function toggleFav(word) {
  try {
    const status = await vocab.toggleFavorite(word.id)
    word.is_favorite = status
  } catch (err) {
    showFeedback(err.message || 'Favori durumu güncellenemedi.')
  }
}

async function removeWord(id) {
  const target = (vocab.words || []).find((w) => Number(w.id) === Number(id))
  const ok = await confirmDialog({
    title: 'Kelimeyi Sil',
    message: target
      ? `"${target.english}" kelimesini bu bölümden kalıcı olarak silmek istediğinize emin misiniz?`
      : 'Bu kelimeyi silmek istediğinize emin misiniz?',
    confirmText: 'Evet, Sil',
    danger: true,
  })
  if (!ok) return
  try {
    await vocab.deleteWord(id)
    showFeedback('Kelime silindi.', 'success')
  } catch (err) {
    showFeedback(err.message || 'Kelime silinemedi.')
  }
}
</script>

<template>
  <div class="page section-page">
    <AppNavbar />

    <div class="container section-content">
      <button type="button" class="back-btn" @click="router.push('/dashboard')">
        <AppIcon name="arrow-left" :size="15" />
        <span>Genel Bakış</span>
      </button>

      <div v-if="feedbackMsg.text" class="feedback-bar" :class="feedbackMsg.type" role="status">
        <AppIcon :name="feedbackMsg.type === 'success' ? 'check-circle' : 'alert'" :size="16" />
        <span>{{ feedbackMsg.text }}</span>
      </div>

      <header v-if="section" class="section-header">
        <div class="section-info">
          <div class="section-icon" :style="{ backgroundColor: resolveSectionColor(section.color) }">
            <AppIcon :name="resolveSectionIcon(section.icon)" :size="21" />
          </div>
          <div>
            <h1>{{ cleanSectionName(section.name) }}</h1>
            <p v-if="section.description">{{ section.description }}</p>
            <span class="word-counter">{{ vocab.words.length }} kayıtlı kelime</span>
          </div>
        </div>
        <div class="section-actions">
          <button type="button" class="btn btn-primary" @click="openCreateModal">
            <AppIcon name="plus" :size="16" />
            <span>Yeni Kelime</span>
          </button>
          <button
            type="button"
            class="btn btn-ghost"
            :disabled="vocab.words.length === 0"
            @click="router.push(`/quiz?section=${sectionId}`)"
          >
            <AppIcon name="target" :size="16" />
            <span>Bölüm Testi</span>
          </button>
        </div>
      </header>

      <div class="section-toolbar">
        <div class="search-bar">
          <AppIcon name="search" :size="16" class="search-icon" />
          <input
            v-model="search"
            class="form-input search-input"
            placeholder="Bu bölümde İngilizce, Türkçe veya eş anlam ara..."
            type="search"
          />
        </div>
        <div class="section-sort-slot">
          <AppSelect
            v-model="sortBy"
            :options="sortOptions"
            size="sm"
            aria-label="Sıralama"
          />
        </div>
      </div>

      <div v-if="vocab.loading" class="loading">Yükleniyor...</div>

      <div v-else-if="filteredWords.length === 0" class="empty-state glass-card">
        <div class="empty-icon-wrap">
          <AppIcon name="book-open" :size="26" />
        </div>
        <h3>{{ search ? 'Aramanızla eşleşen kayıt bulunamadı' : 'Bu bölümde henüz kelime yok' }}</h3>
        <p v-if="!search">İlk akademik kelimenizi ekleyerek çalışmaya başlayın.</p>
        <button v-if="!search" type="button" class="btn btn-primary" @click="openCreateModal">
          <AppIcon name="plus" :size="15" />
          <span>Kelime Ekle</span>
        </button>
      </div>

      <div v-else class="words-list">
        <div
          v-for="word in filteredWords"
          :key="word.id"
          class="word-card glass-card"
          :style="{ borderTopColor: resolveSectionColor(section?.color) }"
        >
          <div class="word-main">
            <div class="word-header">
              <span class="word-en">{{ word.english }}</span>
              <span class="type-badge">{{ formatWordType(word.word_type) }}</span>
              <button
                type="button"
                class="star-btn"
                :class="{ starred: word.is_favorite === 1 }"
                :title="word.is_favorite === 1 ? 'Favorilerden çıkar' : 'Favorilere ekle'"
                :aria-label="word.is_favorite === 1 ? 'Favorilerden çıkar' : 'Favorilere ekle'"
                @click="toggleFav(word)"
              >
                <AppIcon :name="word.is_favorite === 1 ? 'star-filled' : 'star'" :size="16" />
              </button>
            </div>

            <div class="word-tr">{{ word.turkish }}</div>

            <div v-if="word.synonyms" class="word-synonyms">
              <strong>Eş Anlam:</strong> {{ word.synonyms }}
            </div>

            <p v-if="word.example" class="word-example">"{{ word.example }}"</p>
            <p v-if="word.notes" class="word-notes"><strong>Not:</strong> {{ word.notes }}</p>
          </div>

          <div class="word-meta">
            <span class="mastery-badge" :class="{ mastered: isWordLearned(word) }">
              {{ formatMasteryBadge(word) }}
            </span>
            <div class="mini-actions-row">
              <button
                v-if="!isWordLearned(word)"
                type="button"
                class="mini-icon-btn learn-btn"
                title="Öğrenildi olarak işaretle"
                aria-label="Öğrenildi olarak işaretle"
                @click="markLearned(word)"
              >
                <AppIcon name="check" :size="14" />
              </button>
              <button
                v-else
                type="button"
                class="mini-icon-btn unlearn-btn"
                title="Aktif çalışmaya geri al"
                aria-label="Aktif çalışmaya geri al"
                @click="unlearnWord(word)"
              >
                <AppIcon name="undo" :size="14" />
              </button>
              <button
                type="button"
                class="mini-icon-btn move-btn"
                title="Başka bölüme taşı"
                aria-label="Başka bölüme taşı"
                @click="openMoveModal(word)"
              >
                <AppIcon name="move" :size="14" />
              </button>
              <button
                type="button"
                class="mini-icon-btn edit-btn"
                title="Kelimeyi düzenle"
                aria-label="Kelimeyi düzenle"
                @click="openEditModal(word)"
              >
                <AppIcon name="edit" :size="14" />
              </button>
              <button
                type="button"
                class="mini-icon-btn del-btn"
                title="Kelimeyi sil"
                aria-label="Kelimeyi sil"
                @click="removeWord(word.id)"
              >
                <AppIcon name="trash" :size="14" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Add / Edit Word Studio Modal -->
    <WordEditorModal
      :open="showWordModal"
      :mode="editingWordId ? 'edit' : 'create'"
      :initial-data="wordForm"
      :saving="savingWord"
      :error-message="modalError"
      @close="showWordModal = false"
      @submit="saveWordForm"
    />

    <!-- Move Word Modal -->
    <Teleport to="body">
      <div v-if="movingWord" class="modal-overlay" @click.self="movingWord = null">
        <div class="modal-frame" role="dialog" aria-modal="true">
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
            <p class="modal-desc">"<strong>{{ movingWord.english }}</strong>" kelimesini taşımak istediğiniz hedef bölümü seçin.</p>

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
              Taşınabilecek başka bir bölüm bulunmuyor. Önce yeni bir bölüm oluşturabilirsiniz.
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
.section-content {
  padding: 2rem 1.5rem 4.5rem;
}

.back-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  background: none;
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 600;
  margin-bottom: 1.25rem;
  padding: 0.25rem 0;
  transition: color 0.2s;
}

.back-btn:hover {
  color: var(--text-primary);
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

.section-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.75rem;
  flex-wrap: wrap;
}

.section-info {
  display: flex;
  align-items: center;
  gap: 1.1rem;
}

.section-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: #2c4a3e;
  color: #f8faf9;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 6px 14px rgba(15, 23, 42, 0.14);
  flex-shrink: 0;
}

.section-header h1 {
  font-size: 1.55rem;
  font-weight: 800;
}

.section-header p {
  color: var(--text-secondary);
  font-size: 0.9rem;
  margin-top: 0.2rem;
}

.word-counter {
  display: inline-block;
  margin-top: 0.35rem;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  color: var(--text-muted);
  font-weight: 600;
}

.section-actions {
  display: flex;
  gap: 0.65rem;
  flex-wrap: wrap;
}

.section-toolbar {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  margin-bottom: 1.5rem;
  flex-wrap: wrap;
}

.search-bar {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 240px;
}

.section-sort-slot {
  width: 215px;
  flex-shrink: 0;
}

@media (max-width: 640px) {
  .section-sort-slot {
    width: 100%;
  }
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

.words-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.word-card {
  padding: 1.25rem 1.4rem;
  border-top: 2.5px solid #2c4a3e;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1.25rem;
}

.word-main {
  flex: 1;
  min-width: 0;
}

.word-header {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  flex-wrap: wrap;
  margin-bottom: 0.25rem;
}

.word-en {
  font-family: var(--font-serif);
  font-size: 1.32rem;
  font-weight: 600;
  color: var(--text-primary);
  letter-spacing: -0.01em;
}

.type-badge {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--text-secondary);
  background: rgba(148, 163, 184, 0.1);
  border: 1px solid var(--border);
  padding: 0.15rem 0.55rem;
  border-radius: 6px;
}

.star-btn {
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.2rem;
  border-radius: 6px;
  transition: color 0.16s ease;
}

.star-btn:hover,
.star-btn.starred {
  color: var(--text-primary);
}

.word-tr {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.word-synonyms {
  font-size: 0.84rem;
  color: var(--text-secondary);
  margin-top: 0.3rem;
}

.word-example {
  font-size: 0.875rem;
  color: var(--text-secondary);
  font-style: italic;
  margin-top: 0.4rem;
}

.word-notes {
  font-size: 0.825rem;
  color: var(--text-muted);
  margin-top: 0.3rem;
}

.word-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.65rem;
  flex-shrink: 0;
}

.mastery-badge {
  font-size: 0.74rem;
  font-weight: 700;
  padding: 0.22rem 0.6rem;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.1);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  white-space: nowrap;
}

.mastery-badge.mastered {
  background: #162922;
  border-color: #162922;
  color: #f6f4ee;
}

[data-theme="dark"] .mastery-badge.mastered {
  background: #233830;
  border-color: rgba(214, 200, 174, 0.24);
  color: #f4f1ea;
}

.mini-actions-row {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.mini-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  transition: all 0.2s ease;
}

.mini-icon-btn:hover {
  color: var(--text-primary);
  background: var(--accent-soft);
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

.empty-state {
  text-align: center;
  padding: 3.25rem 2rem;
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
  color: var(--text-secondary);
  padding: 3rem;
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
  max-width: 500px;
  padding: 6px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-strong);
  box-shadow:
    0 28px 70px -16px rgba(0, 0, 0, 0.6),
    0 4px 12px rgba(0, 0, 0, 0.25);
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

.modal-desc {
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.modal-actions {
  display: flex;
  gap: 0.65rem;
  justify-content: flex-end;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
}

@media (max-width: 768px) {
  .section-content {
    padding: 1.5rem 1rem 4.5rem;
  }

  .section-actions {
    width: 100%;
  }

  .section-actions .btn {
    flex: 1;
  }

  .word-card {
    flex-direction: column;
    gap: 0.85rem;
  }

  .word-meta {
    width: 100%;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    border-top: 1px solid var(--border);
    padding-top: 0.7rem;
  }
}
</style>
