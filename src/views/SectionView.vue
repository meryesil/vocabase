<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'
import { resolveSectionIcon, cleanSectionName } from '@/utils/sectionIcons.js'

const route = useRoute()
const router = useRouter()
const vocab = useVocabularyStore()

const showWordModal = ref(false)
const editingWordId = ref(null)
const savingWord = ref(false)
const modalError = ref('')
const search = ref('')
const feedbackMsg = ref({ text: '', type: 'error' })

const wordForm = ref({
  english: '',
  turkish: '',
  example: '',
  notes: '',
  wordType: 'Genel',
  synonyms: '',
  difficulty: 2,
})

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

const sectionId = computed(() => Number(route.params.id))
const section = computed(() => vocab.sections.find((s) => Number(s.id) === sectionId.value))
const isLearnedSection = computed(() => !!section.value?.name?.includes('Öğrenilen'))

const movableSections = computed(() => {
  if (!movingWord.value) return []
  return vocab.sections.filter((s) => Number(s.id) !== Number(movingWord.value.section_id))
})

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
  if (!confirm(`"${word.english}" kelimesini Öğrenilen Kelimeler arşivine taşımak istiyor musunuz?`)) return
  try {
    await vocab.markAsLearned(word.id)
    await vocab.fetchWords(sectionId.value)
    showFeedback(`"${word.english}" öğrenildi olarak işaretlendi.`, 'success')
  } catch (err) {
    showFeedback(err.message || 'İşlem tamamlanamadı.')
  }
}

async function unlearnWord(word) {
  if (!confirm(`"${word.english}" kelimesini Öğrenilenler arşivinden çıkarıp aktif çalışmaya almak istiyor musunuz?`)) {
    return
  }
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

async function saveWordForm() {
  modalError.value = ''
  if (!wordForm.value.english.trim() || !wordForm.value.turkish.trim()) {
    modalError.value = 'İngilizce kelime ve Türkçe anlam alanları zorunludur.'
    return
  }

  if (vocab.allWords && vocab.allWords.length > 0) {
    const dup = checkFrontendDuplicate(vocab.allWords, wordForm.value.english, editingWordId.value)
    if (dup && dup.sectionName) {
      modalError.value =
        dup.existingEnglish.toLowerCase() !== wordForm.value.english.trim().toLowerCase()
          ? `"${wordForm.value.english.trim()}" (veya "${dup.matchedToken}") zaten "${dup.sectionName}" bölümünde "${dup.existingEnglish}" olarak kayıtlı.`
          : `"${wordForm.value.english.trim()}" kelimesi zaten "${dup.sectionName}" bölümünde kayıtlı.`
      return
    }
  }

  savingWord.value = true
  try {
    if (editingWordId.value) {
      await vocab.updateWord(editingWordId.value, { ...wordForm.value })
      showWordModal.value = false
      showFeedback('Kelime bilgileri güncellendi.', 'success')
    } else {
      await vocab.addWord({ sectionId: sectionId.value, ...wordForm.value })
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
  if (!confirm('Bu kelimeyi silmek istediğinize emin misiniz?')) return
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
          <div
            class="section-icon"
            :style="{ background: section.color + '1c', borderColor: section.color + '44', color: section.color }"
          >
            <AppIcon :name="resolveSectionIcon(section.icon)" :size="24" />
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

      <div class="search-bar">
        <AppIcon name="search" :size="16" class="search-icon" />
        <input
          v-model="search"
          class="form-input search-input"
          placeholder="Bu bölümde İngilizce, Türkçe veya eş anlam ara..."
          type="search"
        />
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
        <div v-for="word in filteredWords" :key="word.id" class="word-card glass-card">
          <div class="word-main">
            <div class="word-header">
              <span class="word-en">{{ word.english }}</span>
              <span class="type-badge">{{ word.word_type || 'Genel' }}</span>
              <span v-if="(word.wrong_count || 0) >= 2 && !isWordLearned(word)" class="weak-badge">
                {{ word.wrong_count }} yanlış
              </span>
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

    <!-- Add / Edit Word Card Modal -->
    <Teleport to="body">
      <div v-if="showWordModal" class="modal-overlay" @click.self="showWordModal = false">
        <div class="modal editor-modal glass-card">
          <div class="modal-header-row">
            <div>
              <span class="modal-eyebrow">{{ editingWordId ? 'Kelime Güncelleme' : 'Yeni Kelime Kaydı' }}</span>
              <h2>{{ editingWordId ? 'Kelime Kartını Düzenle' : 'Yeni Kelime / Bağlaç Ekle' }}</h2>
            </div>
            <button type="button" class="modal-close-btn" aria-label="Kapat" @click="showWordModal = false">
              <AppIcon name="x" :size="18" />
            </button>
          </div>

          <form @submit.prevent="saveWordForm" class="modal-form">
            <div class="editor-section">
              <span class="editor-section-title">Temel Bilgiler</span>
              <div class="form-row">
                <div class="form-group flex-1">
                  <label for="wf-en">İngilizce İfade *</label>
                  <input
                    id="wf-en"
                    v-model="wordForm.english"
                    class="form-input"
                    placeholder="Örn: nevertheless"
                    required
                  />
                </div>
                <div class="form-group flex-1">
                  <label for="wf-tr">Türkçe Karşılık *</label>
                  <input
                    id="wf-tr"
                    v-model="wordForm.turkish"
                    class="form-input"
                    placeholder="Örn: buna rağmen, yine de"
                    required
                  />
                </div>
              </div>

              <div class="form-row">
                <div class="form-group flex-1">
                  <label for="wf-type">Tür / Kategori</label>
                  <select id="wf-type" v-model="wordForm.wordType" class="form-input">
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
                      :class="{ active: wordForm.difficulty === opt.value }"
                      @click="wordForm.difficulty = opt.value"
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
                <label for="wf-syn">Eş Anlamlılar (Opsiyonel)</label>
                <input
                  id="wf-syn"
                  v-model="wordForm.synonyms"
                  class="form-input"
                  placeholder="Örn: however, yet, even so"
                />
              </div>

              <div class="form-group">
                <label for="wf-ex">Örnek Cümle (Yazım ve cloze testinde kullanılır)</label>
                <textarea
                  id="wf-ex"
                  v-model="wordForm.example"
                  class="form-input"
                  rows="2"
                  placeholder="Örn: Nevertheless, the study yielded significant results."
                ></textarea>
              </div>

              <div class="form-group">
                <label for="wf-notes">Kullanım Notu (Opsiyonel)</label>
                <input
                  id="wf-notes"
                  v-model="wordForm.notes"
                  class="form-input"
                  placeholder="Örn: Noktalı virgül sonrası cümle geçişinde sık sorulur."
                />
              </div>
            </div>

            <p v-if="modalError" class="error-msg" role="alert">{{ modalError }}</p>

            <div class="modal-actions">
              <button type="button" class="btn btn-ghost" @click="showWordModal = false">İptal</button>
              <button type="submit" class="btn btn-primary" :disabled="savingWord">
                {{ savingWord ? 'Kaydediliyor...' : editingWordId ? 'Değişiklikleri Kaydet' : 'Kelimeyi Kaydet' }}
              </button>
            </div>
          </form>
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
          <p class="modal-desc">"<strong>{{ movingWord.english }}</strong>" kelimesini taşımak istediğiniz hedef bölümü seçin.</p>

          <div v-if="movableSections.length > 0" class="form-group" style="margin-top: 1rem;">
            <label>Hedef Bölüm</label>
            <select v-model="targetMoveSectionId" class="form-input">
              <option v-for="sec in movableSections" :key="sec.id" :value="sec.id">
                {{ cleanSectionName(sec.name) }}
              </option>
            </select>
          </div>
          <p v-else class="modal-desc" style="margin-top: 0.75rem;">
            Taşınabilecek başka bir bölüm bulunmuyor. Önce yeni bir bölüm oluşturabilirsiniz.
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
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(239, 68, 68, 0.3);
  color: var(--error);
}

.feedback-bar.success {
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.3);
  color: var(--success);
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
  width: 52px;
  height: 52px;
  border-radius: 13px;
  border: 1px solid transparent;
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
  font-size: 0.8rem;
  color: var(--accent);
  font-weight: 600;
}

.section-actions {
  display: flex;
  gap: 0.65rem;
  flex-wrap: wrap;
}

.search-bar {
  position: relative;
  display: flex;
  align-items: center;
  margin-bottom: 1.5rem;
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
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--accent);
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

.weak-badge {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--warning);
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.35);
  padding: 0.14rem 0.5rem;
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
  transition: color 0.2s ease, transform 0.15s ease;
}

.star-btn:hover,
.star-btn.starred {
  color: var(--warning);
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
  background: rgba(16, 185, 129, 0.14);
  border-color: rgba(16, 185, 129, 0.35);
  color: var(--success);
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
  color: var(--text-secondary);
  padding: 3rem;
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
  max-width: 540px;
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

.modal-desc {
  color: var(--text-secondary);
  font-size: 0.9rem;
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

.modal-actions {
  display: flex;
  gap: 0.65rem;
  justify-content: flex-end;
  margin-top: 0.35rem;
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
