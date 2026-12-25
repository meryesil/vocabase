<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { api } from '@/api/client.js'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppSelect from '@/components/AppSelect.vue'
import { cleanSectionName } from '@/utils/sectionIcons.js'

const route = useRoute()
const router = useRouter()
const vocab = useVocabularyStore()

const activeMode = ref('menu') // 'menu', 'multiple_choice', 'flashcard', 'match', 'spelling', 'result'
const lastPlayedMode = ref('multiple_choice')
const selectedSectionId = ref(route.query.section || '')
const focusMode = ref('adaptive') // 'adaptive' | 'mistakes'
const questionLimit = ref(10)
const loading = ref(false)
const errorMsg = ref('')

const questions = ref([])
const currentIndex = ref(0)
const selectedAnswer = ref(null)
const isAnswered = ref(false)
const isCorrect = ref(false)
const score = ref(0)
const totalAnswered = ref(0)
const earnedXpTotal = ref(0)
const sessionMistakes = ref([])

const isCardFlipped = ref(false)

const matchPairs = ref([])
const enOptions = ref([])
const trOptions = ref([])
const selectedEn = ref(null)
const selectedTr = ref(null)
const matchedIds = ref(new Set())
const matchPenalizedIds = ref(new Set())
const matchError = ref(false)
const matchWrongAttempts = ref(0)

const spellingInput = ref('')
const showSpellingHint = ref(false)
const questionHistory = ref({})

const currentQuestion = computed(() => questions.value[currentIndex.value] || null)
const accuracyPercent = computed(() => Math.round((score.value / (totalAnswered.value || 1)) * 100))
const weakWordsCount = computed(() => vocab.stats?.weakWords || 0)

const sectionSelectOptions = computed(() => [
  { value: '', label: 'Tüm Defterim' },
  ...vocab.sections.map((sec) => ({
    value: String(sec.id),
    label: cleanSectionName(sec.name),
    color: sec.color,
    meta: `${sec.word_count || 0}`,
  })),
])

const focusSelectOptions = computed(() => [
  { value: 'adaptive', label: 'Akıllı Öncelik (Hata Ağırlıklı)' },
  { value: 'mistakes', label: 'Sadece Hata Yapılanlar', meta: String(weakWordsCount.value) },
])

const limitSelectOptions = [
  { value: 5, label: '5 Soru', meta: 'Kısa' },
  { value: 10, label: '10 Soru', meta: 'Standart' },
  { value: 20, label: '20 Soru', meta: 'Kapsamlı' },
  { value: 30, label: '30 Soru', meta: 'Simülasyon' },
]

const maskedSentenceParts = computed(() => {
  const masked = currentQuestion.value?.exampleMasked || ''
  if (!masked || !masked.includes('______')) return null
  const idx = masked.indexOf('______')
  return {
    before: masked.slice(0, idx),
    after: masked.slice(idx + 6),
  }
})

const spellingHintPattern = computed(() => {
  const target = (currentQuestion.value?.correctAnswer || '').trim()
  if (!target) return ''
  return target
    .split(' ')
    .map((token) => {
      if (token.length <= 2) return token[0] + '_'.repeat(Math.max(0, token.length - 1))
      return `${token[0]} ${'_ '.repeat(token.length - 2)}${token[token.length - 1]}`
    })
    .join('   ')
})

const spellingLetterCount = computed(() => {
  const target = (currentQuestion.value?.correctAnswer || '').trim()
  return target.replace(/\s+/g, '').length
})

const difficultyLabels = {
  1: 'Temel',
  2: 'Orta Akademik',
  3: 'İleri YÖKDİL / YDS',
}

function recordSessionMistake(item) {
  if (!item || !item.id) return
  if (sessionMistakes.value.some((m) => Number(m.id) === Number(item.id))) return
  sessionMistakes.value.push({
    id: item.id,
    english: item.fullEnglish || item.english || '',
    turkish: item.turkish || item.correctAnswer || '',
  })
}

onBeforeRouteLeave((to, from, next) => {
  if (activeMode.value !== 'menu' && activeMode.value !== 'result' && totalAnswered.value > 0) {
    const confirmLeave = window.confirm(
      'Çalışma oturumu henüz tamamlanmadı. Çıkarsanız mevcut oturum ilerlemeniz kaybolacaktır. Devam etmek istiyor musunuz?'
    )
    if (confirmLeave) {
      earnedXpTotal.value = 0
      next()
    } else {
      next(false)
    }
  } else {
    next()
  }
})

function handleBeforeUnload(e) {
  if (activeMode.value !== 'menu' && activeMode.value !== 'result' && totalAnswered.value > 0) {
    e.preventDefault()
    e.returnValue = ''
    return ''
  }
}

onMounted(async () => {
  window.addEventListener('beforeunload', handleBeforeUnload)
  await Promise.all([vocab.fetchSections(), vocab.fetchStats()])
  if (route.query.mode) {
    await startQuiz(route.query.mode)
  }
})

onUnmounted(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
})

async function startQuiz(mode, overrideWordIds = null) {
  loading.value = true
  errorMsg.value = ''
  activeMode.value = mode
  lastPlayedMode.value = mode
  currentIndex.value = 0
  score.value = 0
  totalAnswered.value = 0
  earnedXpTotal.value = 0
  sessionMistakes.value = []
  isAnswered.value = false
  selectedAnswer.value = null
  isCorrect.value = false
  isCardFlipped.value = false
  spellingInput.value = ''
  showSpellingHint.value = false
  matchedIds.value = new Set()
  matchPenalizedIds.value = new Set()
  matchWrongAttempts.value = 0
  questionHistory.value = {}

  try {
    const params = new URLSearchParams()
    if (Array.isArray(overrideWordIds) && overrideWordIds.length > 0) {
      params.append('wordIds', overrideWordIds.join(','))
      params.append('limit', String(overrideWordIds.length))
    } else {
      if (selectedSectionId.value) params.append('sectionId', selectedSectionId.value)
      params.append('limit', String(questionLimit.value))
      params.append('focus', focusMode.value)
    }
    params.append('mode', mode)

    const data = await api(`/quiz/session?${params.toString()}`)
    if (mode === 'match') {
      matchPairs.value = data.pairs || []
      enOptions.value = data.englishOptions || []
      trOptions.value = data.turkishOptions || []
    } else {
      questions.value = data.questions || []
    }
  } catch (e) {
    errorMsg.value = e.message || 'Oturum verileri yüklenirken bir sorun oluştu.'
    activeMode.value = 'menu'
  } finally {
    loading.value = false
  }
}

function retrySessionMistakes() {
  const ids = sessionMistakes.value.map((m) => m.id)
  if (ids.length === 0) return
  const targetMode = lastPlayedMode.value === 'match' && ids.length < 2 ? 'multiple_choice' : lastPlayedMode.value
  startQuiz(targetMode, ids)
}

function saveCurrentQuestionState() {
  if (currentIndex.value < 0) return
  questionHistory.value[currentIndex.value] = {
    isAnswered: isAnswered.value,
    selectedAnswer: selectedAnswer.value,
    isCorrect: isCorrect.value,
    isCardFlipped: isCardFlipped.value,
    spellingInput: spellingInput.value,
    showSpellingHint: showSpellingHint.value,
  }
}

function restoreQuestionState(index) {
  const saved = questionHistory.value[index]
  if (saved) {
    isAnswered.value = saved.isAnswered
    selectedAnswer.value = saved.selectedAnswer
    isCorrect.value = saved.isCorrect
    isCardFlipped.value = saved.isCardFlipped
    spellingInput.value = saved.spellingInput || ''
    showSpellingHint.value = !!saved.showSpellingHint
  } else {
    isAnswered.value = false
    selectedAnswer.value = null
    isCorrect.value = false
    isCardFlipped.value = false
    spellingInput.value = ''
    showSpellingHint.value = false
  }
}

async function handleMcAnswer(option) {
  if (isAnswered.value || !currentQuestion.value) return
  selectedAnswer.value = option
  isAnswered.value = true
  isCorrect.value = option === currentQuestion.value.correctAnswer

  if (isCorrect.value) {
    score.value++
  } else {
    recordSessionMistake(currentQuestion.value)
  }
  totalAnswered.value++
  saveCurrentQuestionState()

  try {
    const res = await api('/quiz/answer', {
      method: 'POST',
      body: JSON.stringify({
        wordId: currentQuestion.value.id,
        correct: isCorrect.value,
        earnedXp: isCorrect.value ? 10 : 2,
      }),
    })
    earnedXpTotal.value += res.earnedXp || (isCorrect.value ? 10 : 2)
  } catch (e) {
    console.error('Cevap kaydedilemedi:', e)
  }
}

function nextMcQuestion() {
  if (currentIndex.value + 1 < questions.value.length) {
    saveCurrentQuestionState()
    currentIndex.value++
    restoreQuestionState(currentIndex.value)
  } else {
    finishSession()
  }
}

async function rateFlashcard(remembered) {
  if (!currentQuestion.value || isAnswered.value) return
  isAnswered.value = true
  selectedAnswer.value = remembered ? 'yes' : 'no'

  if (remembered) {
    score.value++
  } else {
    recordSessionMistake(currentQuestion.value)
  }
  totalAnswered.value++
  saveCurrentQuestionState()

  try {
    const res = await api('/quiz/answer', {
      method: 'POST',
      body: JSON.stringify({
        wordId: currentQuestion.value.id,
        correct: remembered,
        earnedXp: remembered ? 5 : 2,
      }),
    })
    earnedXpTotal.value += res.earnedXp || (remembered ? 5 : 2)
  } catch (e) {
    console.error('Kart değerlendirmesi kaydedilemedi:', e)
  }

  isCardFlipped.value = false
  if (currentIndex.value + 1 < questions.value.length) {
    currentIndex.value++
    restoreQuestionState(currentIndex.value)
  } else {
    finishSession()
  }
}

function selectMatchOption(item, type) {
  if (matchedIds.value.has(item.id)) return
  matchError.value = false
  if (type === 'en') {
    selectedEn.value = item
  } else {
    selectedTr.value = item
  }

  if (selectedEn.value && selectedTr.value) {
    if (selectedEn.value.id === selectedTr.value.id) {
      const matchedId = selectedEn.value.id
      matchedIds.value.add(matchedId)
      if (!matchPenalizedIds.value.has(matchedId)) {
        score.value++
      }

      api('/quiz/answer', {
        method: 'POST',
        body: JSON.stringify({ wordId: matchedId, correct: true, earnedXp: 8 }),
      })
        .then((res) => {
          earnedXpTotal.value += res.earnedXp || 8
        })
        .catch(() => {})

      selectedEn.value = null
      selectedTr.value = null

      if (matchedIds.value.size === matchPairs.value.length) {
        totalAnswered.value = matchPairs.value.length
        setTimeout(() => finishSession(), 450)
      }
    } else {
      matchError.value = true
      matchWrongAttempts.value++
      const wrongEnId = selectedEn.value.id
      const pairObj = matchPairs.value.find((p) => Number(p.id) === Number(wrongEnId))
      if (pairObj) recordSessionMistake(pairObj)

      // Feed match error into the adaptive priority algorithm once per word per round
      if (!matchPenalizedIds.value.has(wrongEnId)) {
        matchPenalizedIds.value.add(wrongEnId)
        api('/quiz/answer', {
          method: 'POST',
          body: JSON.stringify({ wordId: wrongEnId, correct: false, earnedXp: 2 }),
        }).catch(() => {})
      }

      setTimeout(() => {
        selectedEn.value = null
        selectedTr.value = null
        matchError.value = false
      }, 650)
    }
  }
}

async function handleSpellingSubmit() {
  if (!currentQuestion.value) return
  if (isAnswered.value) {
    nextSpellingQuestion()
    return
  }
  if (!spellingInput.value.trim()) return

  isAnswered.value = true
  const userText = spellingInput.value.trim().toLowerCase().replace(/\s+/g, ' ')
  const accepted = Array.isArray(currentQuestion.value.acceptedAnswers) && currentQuestion.value.acceptedAnswers.length
    ? currentQuestion.value.acceptedAnswers
    : [String(currentQuestion.value.correctAnswer || '').toLowerCase()]

  isCorrect.value = accepted.includes(userText)
  if (isCorrect.value) {
    score.value++
  } else {
    recordSessionMistake(currentQuestion.value)
  }
  totalAnswered.value++
  saveCurrentQuestionState()

  try {
    const res = await api('/quiz/answer', {
      method: 'POST',
      body: JSON.stringify({
        wordId: currentQuestion.value.id,
        correct: isCorrect.value,
        earnedXp: isCorrect.value ? 12 : 3,
      }),
    })
    earnedXpTotal.value += res.earnedXp || (isCorrect.value ? 12 : 3)
  } catch (e) {
    console.error('Yazım cevabı kaydedilemedi:', e)
  }
}

function nextSpellingQuestion() {
  if (currentIndex.value + 1 < questions.value.length) {
    saveCurrentQuestionState()
    currentIndex.value++
    restoreQuestionState(currentIndex.value)
  } else {
    finishSession()
  }
}

async function finishSession() {
  activeMode.value = 'result'
  if (earnedXpTotal.value > 0) {
    try {
      const res = await api('/quiz/finish', {
        method: 'POST',
        body: JSON.stringify({ totalXp: earnedXpTotal.value }),
      })
      if (res.gamification && vocab.stats) {
        vocab.stats.xp = res.gamification.xp
        vocab.stats.streakDays = res.gamification.streakDays
      }
    } catch (e) {
      console.error('Oturum kaydetme hatası:', e)
    }
  }
  await vocab.fetchStats()
}

function confirmExitMenu() {
  if (
    totalAnswered.value === 0 ||
    confirm('Oturum devam ediyor. Menüye dönerseniz mevcut oturum ilerlemeniz kaybolacaktır. Çıkmak istiyor musunuz?')
  ) {
    earnedXpTotal.value = 0
    activeMode.value = 'menu'
  }
}

function previousQuestion() {
  if (currentIndex.value > 0) {
    saveCurrentQuestionState()
    currentIndex.value--
    restoreQuestionState(currentIndex.value)
  }
}
</script>

<template>
  <div class="page quiz-page">
    <AppNavbar />

    <div class="container quiz-content">
      <!-- 1. MODE SELECTION MENU -->
      <div v-if="activeMode === 'menu'" class="mode-menu">
        <header class="menu-header">
          <h1>Çalışma ve Ölçme Merkezi</h1>
          <p class="subtitle">
            Hata yaptığınız kelimeler adaptif tekrar algoritmasıyla otomatik olarak önceliklendirilir ve daha sık karşınıza getirilir.
          </p>

          <div v-if="errorMsg" class="guidance-callout glass-card" role="status">
            <div class="gc-body">
              <div class="gc-icon">
                <AppIcon name="book-open" :size="18" />
              </div>
              <div class="gc-text">
                <strong>Çalışmaya başlamak için kelime ekleyin</strong>
                <p>{{ errorMsg }}</p>
              </div>
            </div>
            <div class="gc-actions">
              <button type="button" class="btn btn-primary btn-sm" @click="router.push('/dashboard')">
                <AppIcon name="plus" :size="14" />
                <span>Defterlere Git</span>
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="errorMsg = ''">Kapat</button>
            </div>
          </div>

          <div class="filter-bar glass-card">
            <div class="filter-item">
              <label for="quiz-section">Çalışılacak Bölüm</label>
              <AppSelect
                id="quiz-section"
                v-model="selectedSectionId"
                :options="sectionSelectOptions"
                size="sm"
                aria-label="Çalışılacak Bölüm"
              />
            </div>

            <div class="filter-item">
              <label for="quiz-focus">Tekrar Stratejisi</label>
              <AppSelect
                id="quiz-focus"
                v-model="focusMode"
                :options="focusSelectOptions"
                size="sm"
                aria-label="Tekrar Stratejisi"
              />
            </div>

            <div class="filter-item">
              <label for="quiz-limit">Soru Sayısı</label>
              <AppSelect
                id="quiz-limit"
                v-model="questionLimit"
                :options="limitSelectOptions"
                size="sm"
                aria-label="Soru Sayısı"
              />
            </div>
          </div>
        </header>

        <div class="modes-grid">
          <button type="button" class="mode-card glass-card" @click="startQuiz('multiple_choice')">
            <div class="mode-icon">
              <AppIcon name="target" :size="22" />
            </div>
            <div class="mode-info">
              <h3>Çoktan Seçmeli Test</h3>
              <p>Aynı türdeki akıllı çeldiricilerle kelime anlamı ve bağlam testi çözün; hata yapılanlar öncelik kazanır.</p>
            </div>
          </button>

          <button type="button" class="mode-card glass-card" @click="startQuiz('flashcard')">
            <div class="mode-icon">
              <AppIcon name="layers" :size="22" />
            </div>
            <div class="mode-info">
              <h3>Bilgi Kartları (Flashcard)</h3>
              <p>Anlamı zihninizden çağırın, kartı çevirip eş anlam ve örnek cümle ile kendinizi değerlendirin.</p>
            </div>
          </button>

          <button type="button" class="mode-card glass-card" @click="startQuiz('match')">
            <div class="mode-icon">
              <AppIcon name="shuffle" :size="22" />
            </div>
            <div class="mode-info">
              <h3>Hızlı Eşleştirme</h3>
              <p>İngilizce ve Türkçe karşılıkları hızla eşleştirin; hatalı eşleşmeler otomatik tekrar listesine eklenir.</p>
            </div>
          </button>

          <button type="button" class="mode-card glass-card" @click="startQuiz('spelling')">
            <div class="mode-icon">
              <AppIcon name="type" :size="22" />
            </div>
            <div class="mode-info">
              <h3>Kelime Yazma &amp; Cloze Test</h3>
              <p>Bağlam cümlesindeki boşluğu harf ipucu desteğiyle doğru yazarak doldurun; YÖKDİL &amp; YDS yazım hakimiyeti kazanın.</p>
            </div>
          </button>
        </div>
      </div>

      <!-- LOADING STATE -->
      <div v-else-if="loading" class="loading-state glass-card">
        <h3>Çalışma oturumu hazırlanıyor...</h3>
        <p>Hata geçmişinize göre en öncelikli kelimeler seçiliyor.</p>
      </div>

      <!-- 2. MULTIPLE CHOICE -->
      <div v-else-if="activeMode === 'multiple_choice' && currentQuestion" class="game-area">
        <div class="game-header">
          <div class="header-btns">
            <button type="button" class="btn btn-ghost btn-sm" @click="confirmExitMenu">
              <AppIcon name="arrow-left" :size="14" />
              <span>Menü</span>
            </button>
            <button v-if="currentIndex > 0" type="button" class="btn btn-ghost btn-sm" @click="previousQuestion">
              Önceki Soru
            </button>
          </div>
          <div class="progress-info">
            <span>Soru {{ currentIndex + 1 }} / {{ questions.length }}</span>
            <div class="progress-bar">
              <div class="progress-fill" :style="{ width: `${((currentIndex + 1) / questions.length) * 100}%` }"></div>
            </div>
          </div>
        </div>

        <div class="question-card glass-card">
          <div class="card-meta-row">
            <span class="q-type">{{ currentQuestion.wordType || 'Genel' }}</span>
            <span v-if="currentQuestion.wrongCount > 0" class="priority-pill">
              <AppIcon name="alert" :size="12" />
              <span>Öncelikli Tekrar · {{ currentQuestion.wrongCount }} yanlış</span>
            </span>
          </div>
          <h2 class="q-word">{{ currentQuestion.english }}</h2>
          <p v-if="currentQuestion.example" class="q-example">"{{ currentQuestion.example }}"</p>
          <div v-if="currentQuestion.synonyms" class="q-syn">
            <strong>Eş Anlam:</strong> {{ currentQuestion.synonyms }}
          </div>
        </div>

        <div class="options-grid">
          <button
            v-for="opt in currentQuestion.options"
            :key="opt"
            type="button"
            class="option-btn glass-card"
            :class="{
              selected: selectedAnswer === opt,
              correct: isAnswered && opt === currentQuestion.correctAnswer,
              wrong: isAnswered && selectedAnswer === opt && opt !== currentQuestion.correctAnswer,
            }"
            :disabled="isAnswered"
            @click="handleMcAnswer(opt)"
          >
            <span>{{ opt }}</span>
            <AppIcon
              v-if="isAnswered && opt === currentQuestion.correctAnswer"
              name="check"
              :size="18"
              class="correct-ic"
            />
            <AppIcon
              v-else-if="isAnswered && selectedAnswer === opt && opt !== currentQuestion.correctAnswer"
              name="x"
              :size="18"
              class="wrong-ic"
            />
          </button>
        </div>

        <div v-if="isAnswered" class="next-action">
          <button type="button" class="btn btn-primary btn-lg" @click="nextMcQuestion">
            <span>{{ currentIndex + 1 < questions.length ? 'Sonraki Soru' : 'Sonuçları Görüntüle' }}</span>
            <AppIcon name="arrow-right" :size="16" />
          </button>
        </div>
      </div>

      <!-- 3. FLASHCARD REVIEW -->
      <div v-else-if="activeMode === 'flashcard' && currentQuestion" class="game-area">
        <div class="game-header">
          <div class="header-btns">
            <button type="button" class="btn btn-ghost btn-sm" @click="confirmExitMenu">
              <AppIcon name="arrow-left" :size="14" />
              <span>Menü</span>
            </button>
            <button v-if="currentIndex > 0" type="button" class="btn btn-ghost btn-sm" @click="previousQuestion">
              Önceki Kart
            </button>
          </div>
          <div class="progress-info">
            <span>Kart {{ currentIndex + 1 }} / {{ questions.length }}</span>
            <div class="progress-bar">
              <div class="progress-fill" :style="{ width: `${((currentIndex + 1) / questions.length) * 100}%` }"></div>
            </div>
          </div>
        </div>

        <div class="flashcard-scene" @click="isCardFlipped = !isCardFlipped">
          <div class="flashcard-inner" :class="{ flipped: isCardFlipped }">
            <div class="fc-face fc-front glass-card">
              <div class="card-meta-row">
                <span class="q-type">{{ currentQuestion.wordType || 'Genel' }}</span>
                <span v-if="currentQuestion.wrongCount > 0" class="priority-pill">
                  <AppIcon name="alert" :size="12" />
                  <span>{{ currentQuestion.wrongCount }} yanlış</span>
                </span>
              </div>
              <h2 class="fc-word">{{ currentQuestion.english }}</h2>
              <p class="fc-prompt">Anlamı ve örnek cümleyi görmek için karta tıklayın</p>
            </div>

            <div class="fc-face fc-back glass-card">
              <span class="q-type">Türkçe Karşılık</span>
              <h2 class="fc-word-tr">{{ currentQuestion.turkish }}</h2>
              <div v-if="currentQuestion.synonyms" class="fc-syn">
                <strong>Eş Anlam:</strong> {{ currentQuestion.synonyms }}
              </div>
              <p v-if="currentQuestion.example" class="fc-ex">"{{ currentQuestion.example }}"</p>
              <p v-if="currentQuestion.notes" class="fc-not"><strong>Not:</strong> {{ currentQuestion.notes }}</p>
            </div>
          </div>
        </div>

        <div v-if="!isAnswered" class="flashcard-actions">
          <button type="button" class="btn btn-ghost fc-rate-btn" @click="rateFlashcard(false)">
            <AppIcon name="refresh" :size="16" />
            <span>Tekrar Etmeliyim</span>
          </button>
          <button type="button" class="btn btn-primary fc-rate-btn" @click="rateFlashcard(true)">
            <AppIcon name="check" :size="16" />
            <span>Biliyorum</span>
          </button>
        </div>

        <div v-else class="next-action-card glass-card">
          <div class="fc-answered-badge">
            {{
              selectedAnswer === 'yes'
                ? 'Bu kart biliyorum olarak kaydedildi.'
                : 'Bu kart tekrar listesine işaretlendi.'
            }}
          </div>
          <button type="button" class="btn btn-primary btn-lg" @click="nextMcQuestion">
            <span>{{ currentIndex + 1 < questions.length ? 'Sonraki Kart' : 'Sonuçları Görüntüle' }}</span>
            <AppIcon name="arrow-right" :size="16" />
          </button>
        </div>
      </div>

      <!-- 4. MATCH GAME -->
      <div v-else-if="activeMode === 'match'" class="game-area">
        <div class="game-header">
          <button type="button" class="btn btn-ghost btn-sm" @click="confirmExitMenu">
            <AppIcon name="arrow-left" :size="14" />
            <span>Menü</span>
          </button>
          <div class="progress-info">
            <span>Eşleşen: {{ matchedIds.size }} / {{ matchPairs.length }} · Hata: {{ matchWrongAttempts }}</span>
          </div>
        </div>

        <div class="match-instructions glass-card">
          Sol sütundan bir İngilizce ifade seçip sağ sütundaki doğru Türkçe karşılığıyla eşleştirin.
        </div>

        <div class="match-board">
          <div class="match-column">
            <h4 class="col-title">İngilizce</h4>
            <button
              v-for="item in enOptions"
              :key="item.id"
              type="button"
              class="match-card glass-card"
              :class="{
                selected: selectedEn && selectedEn.id === item.id,
                matched: matchedIds.has(item.id),
                'shake-error': matchError && selectedEn && selectedEn.id === item.id,
              }"
              :disabled="matchedIds.has(item.id)"
              @click="selectMatchOption(item, 'en')"
            >
              <span>{{ item.text }}</span>
              <AppIcon v-if="matchedIds.has(item.id)" name="check" :size="16" class="match-check" />
            </button>
          </div>

          <div class="match-column">
            <h4 class="col-title">Türkçe Karşılık</h4>
            <button
              v-for="item in trOptions"
              :key="item.id"
              type="button"
              class="match-card glass-card"
              :class="{
                selected: selectedTr && selectedTr.id === item.id,
                matched: matchedIds.has(item.id),
                'shake-error': matchError && selectedTr && selectedTr.id === item.id,
              }"
              :disabled="matchedIds.has(item.id)"
              @click="selectMatchOption(item, 'tr')"
            >
              <span>{{ item.text }}</span>
              <AppIcon v-if="matchedIds.has(item.id)" name="check" :size="16" class="match-check" />
            </button>
          </div>
        </div>
      </div>

      <!-- 5. SPELLING / PROFESSIONAL WRITING CARD -->
      <div v-else-if="activeMode === 'spelling' && currentQuestion" class="game-area">
        <div class="game-header">
          <div class="header-btns">
            <button type="button" class="btn btn-ghost btn-sm" @click="confirmExitMenu">
              <AppIcon name="arrow-left" :size="14" />
              <span>Menü</span>
            </button>
            <button v-if="currentIndex > 0" type="button" class="btn btn-ghost btn-sm" @click="previousQuestion">
              Önceki Soru
            </button>
          </div>
          <div class="progress-info">
            <span>Soru {{ currentIndex + 1 }} / {{ questions.length }}</span>
            <div class="progress-bar">
              <div class="progress-fill" :style="{ width: `${((currentIndex + 1) / questions.length) * 100}%` }"></div>
            </div>
          </div>
        </div>

        <div class="writing-card glass-card">
          <div class="writing-card-top">
            <div class="wc-badges">
              <span class="q-type">{{ currentQuestion.wordType || 'Genel' }}</span>
              <span class="diff-pill">{{ difficultyLabels[currentQuestion.difficulty || 2] }}</span>
              <span v-if="currentQuestion.wrongCount > 0" class="priority-pill">
                <AppIcon name="alert" :size="12" />
                <span>Öncelikli · {{ currentQuestion.wrongCount }} yanlış</span>
              </span>
            </div>
            <span class="length-tag">{{ spellingLetterCount }} harf</span>
          </div>

          <div class="wc-meaning-block">
            <span class="wc-label">Türkçe Karşılık</span>
            <h2 class="wc-turkish">{{ currentQuestion.turkish }}</h2>
            <p v-if="currentQuestion.synonyms" class="wc-syn">
              <strong>Eş Anlam İpucu:</strong> {{ currentQuestion.synonyms }}
            </p>
          </div>

          <div class="wc-context-box">
            <span class="wc-label">Bağlam Cümlesi</span>
            <p v-if="maskedSentenceParts" class="wc-sentence">
              <span>{{ maskedSentenceParts.before }}</span>
              <span
                class="inline-blank"
                :class="{
                  filled: !!spellingInput.trim(),
                  correct: isAnswered && isCorrect,
                  wrong: isAnswered && !isCorrect,
                }"
              >
                {{
                  isAnswered
                    ? currentQuestion.correctAnswer
                    : spellingInput.trim() || '········'
                }}
              </span>
              <span>{{ maskedSentenceParts.after }}</span>
            </p>
            <p v-else class="wc-sentence muted-sentence">
              Bu kelime için kayıtlı örnek cümle bulunmuyor; İngilizce karşılığını doğrudan aşağıya yazın.
            </p>
          </div>

          <div v-if="!isAnswered" class="wc-hint-row">
            <button
              type="button"
              class="hint-toggle-btn"
              @click="showSpellingHint = !showSpellingHint"
            >
              <AppIcon :name="showSpellingHint ? 'eye-off' : 'eye'" :size="14" />
              <span>{{ showSpellingHint ? 'İpucunu Gizle' : 'Harf İpucu Göster' }}</span>
            </button>
            <code v-if="showSpellingHint" class="hint-pattern">{{ spellingHintPattern }}</code>
          </div>

          <form @submit.prevent="handleSpellingSubmit" class="wc-input-form">
            <div class="input-row">
              <input
                v-model="spellingInput"
                class="form-input spelling-input"
                placeholder="İngilizce kelimeyi yazın ve Enter'a basın..."
                autocomplete="off"
                autocapitalize="none"
                spellcheck="false"
                :disabled="isAnswered"
                autofocus
              />
              <button
                v-if="!isAnswered"
                type="submit"
                class="btn btn-primary spell-submit"
                :disabled="!spellingInput.trim()"
              >
                <span>Kontrol Et</span>
                <AppIcon name="check" :size="15" />
              </button>
            </div>
          </form>

          <div v-if="isAnswered" class="wc-result-bar" :class="{ correct: isCorrect, wrong: !isCorrect }">
            <div class="wc-result-header">
              <div class="fb-title">
                <AppIcon :name="isCorrect ? 'check-circle' : 'alert'" :size="18" />
                <span>{{ isCorrect ? 'Doğru Yazım' : 'Hatalı veya Eksik Yazım' }}</span>
              </div>
              <button type="button" class="btn btn-primary btn-sm" @click="nextSpellingQuestion">
                <span>{{ currentIndex + 1 < questions.length ? 'Sonraki Soru' : 'Sonuçları Gör' }}</span>
                <AppIcon name="arrow-right" :size="14" />
              </button>
            </div>

            <div class="wc-compare-grid">
              <div class="compare-cell">
                <span class="compare-label">Sizin Yanıtınız</span>
                <span class="compare-val" :class="isCorrect ? 'val-ok' : 'val-bad'">{{ spellingInput }}</span>
              </div>
              <div class="compare-cell">
                <span class="compare-label">Doğru Yazım</span>
                <span class="compare-val val-ok">{{ currentQuestion.fullEnglish }}</span>
              </div>
            </div>

            <p v-if="currentQuestion.notes" class="wc-note">
              <strong>Not:</strong> {{ currentQuestion.notes }}
            </p>
          </div>
        </div>
      </div>

      <!-- 6. RESULT SUMMARY -->
      <div v-else-if="activeMode === 'result'" class="result-area glass-card">
        <div class="res-icon-wrap" :class="{ strong: accuracyPercent >= 70 }">
          <AppIcon :name="accuracyPercent >= 70 ? 'award' : 'check-circle'" :size="30" />
        </div>
        <h2>Oturum Tamamlandı</h2>
        <p class="res-sub">
          Performansınız kaydedildi; hata yapılan kelimeler bir sonraki oturumda otomatik olarak önceliklendirilecektir.
        </p>

        <div class="res-stats">
          <div class="res-stat-box">
            <span class="rs-val">{{ score }} / {{ totalAnswered }}</span>
            <span class="rs-lbl">Doğru Yanıt</span>
          </div>
          <div class="res-stat-box">
            <span class="rs-val success-val">%{{ accuracyPercent }}</span>
            <span class="rs-lbl">Başarı Oranı</span>
          </div>
        </div>

        <div v-if="sessionMistakes.length > 0" class="mistakes-review-box">
          <h4>Tekrar Gerektiren Kelimeler ({{ sessionMistakes.length }})</h4>
          <div class="mistakes-list">
            <div v-for="m in sessionMistakes" :key="m.id" class="mistake-row">
              <span class="m-en">{{ m.english }}</span>
              <span class="m-tr">{{ m.turkish }}</span>
            </div>
          </div>
        </div>

        <div class="res-actions">
          <button
            v-if="sessionMistakes.length > 0"
            type="button"
            class="btn btn-primary"
            @click="retrySessionMistakes"
          >
            <AppIcon name="refresh" :size="15" />
            <span>Hatalı Kelimeleri Hemen Tekrar Et ({{ sessionMistakes.length }})</span>
          </button>
          <button type="button" class="btn btn-ghost" @click="activeMode = 'menu'">
            <AppIcon name="target" :size="15" />
            <span>Yeni Oturum</span>
          </button>
          <button type="button" class="btn btn-ghost" @click="router.push('/dashboard')">
            <AppIcon name="home" :size="15" />
            <span>Genel Bakış</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.quiz-content {
  padding: 2.25rem 1.5rem 5rem;
  max-width: 920px;
  margin: 0 auto;
}

.menu-header {
  text-align: center;
  margin-bottom: 2rem;
}

.menu-header h1 {
  font-size: clamp(1.6rem, 4vw, 2.1rem);
  font-weight: 800;
  margin-bottom: 0.5rem;
}

.subtitle {
  color: var(--text-secondary);
  font-size: 0.96rem;
  max-width: 620px;
  margin: 0 auto 1.65rem;
}

.guidance-callout {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.25rem;
  padding: 1.1rem 1.35rem;
  margin-bottom: 1.4rem;
  text-align: left;
  border-left: 3px solid var(--text-primary);
  flex-wrap: wrap;
}

.gc-body {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  flex: 1;
  min-width: 240px;
}

.gc-icon {
  width: 38px;
  height: 38px;
  border-radius: 9px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.gc-text strong {
  display: block;
  font-size: 0.925rem;
  color: var(--text-primary);
  margin-bottom: 0.15rem;
}

.gc-text p {
  font-size: 0.84rem;
  color: var(--text-secondary);
}

.gc-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.filter-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1rem;
  padding: 1.15rem 1.35rem;
  text-align: left;
}

.filter-item {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.filter-item label {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--text-muted);
}

.select-sm {
  padding: 0.5rem 0.85rem;
  font-size: 0.85rem;
  width: 100%;
}

.modes-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.15rem;
}

.mode-card {
  padding: 1.5rem;
  display: flex;
  align-items: flex-start;
  gap: 1.1rem;
  cursor: pointer;
  text-align: left;
  color: var(--text-primary);
}

.mode-card:hover {
  transform: translateY(-2px);
  border-color: var(--border-strong);
}

.mode-icon {
  width: 46px;
  height: 46px;
  border-radius: 11px;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.mode-info h3 {
  font-size: 1.075rem;
  font-weight: 700;
  margin-bottom: 0.35rem;
}

.mode-info p {
  font-size: 0.86rem;
  color: var(--text-secondary);
  line-height: 1.55;
}

.loading-state {
  text-align: center;
  padding: 3.5rem 2rem;
}

.loading-state h3 {
  margin-bottom: 0.4rem;
}

.loading-state p {
  color: var(--text-secondary);
}

.game-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.5rem;
  gap: 1rem;
  flex-wrap: wrap;
}

.header-btns {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.progress-info {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.35rem;
  min-width: 190px;
  font-size: 0.825rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.progress-bar {
  width: 100%;
  height: 6px;
  background: var(--border);
  border-radius: 999px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--text-primary);
  transition: width 0.25s ease;
}

.card-meta-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 0.9rem;
}

.question-card {
  padding: 2.25rem 1.75rem;
  text-align: center;
  margin-bottom: 1.5rem;
}

.q-type {
  display: inline-block;
  font-family: var(--font-mono);
  font-size: 0.71rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-secondary);
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  padding: 0.22rem 0.65rem;
  border-radius: 6px;
}

.diff-pill {
  display: inline-block;
  font-size: 0.73rem;
  font-weight: 600;
  color: var(--text-secondary);
  background: rgba(148, 163, 184, 0.1);
  border: 1px solid var(--border);
  padding: 0.22rem 0.65rem;
  border-radius: 999px;
}

.priority-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.73rem;
  font-weight: 700;
  color: var(--warning);
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.35);
  padding: 0.22rem 0.65rem;
  border-radius: 999px;
}

.q-word {
  font-family: var(--font-serif);
  font-size: clamp(1.85rem, 4.8vw, 2.55rem);
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.65rem;
  letter-spacing: -0.015em;
}

.q-example {
  font-size: 1rem;
  color: var(--text-secondary);
  font-style: italic;
}

.q-syn {
  font-size: 0.85rem;
  color: var(--text-secondary);
  margin-top: 0.55rem;
}

.options-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.85rem;
}

.option-btn {
  padding: 1.15rem 1.25rem;
  font-size: 0.975rem;
  font-weight: 600;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  text-align: left;
}

.option-btn:hover:not(:disabled) {
  border-color: var(--text-primary);
}

.option-btn.correct {
  border-color: var(--success);
  background: rgba(16, 185, 129, 0.14);
}

.option-btn.wrong {
  border-color: var(--error);
  background: rgba(239, 68, 68, 0.14);
}

.correct-ic {
  color: var(--success);
}

.wrong-ic {
  color: var(--error);
}

.next-action {
  display: flex;
  justify-content: center;
  margin-top: 1.5rem;
}

/* Flashcard */
.flashcard-scene {
  perspective: 1200px;
  cursor: pointer;
  margin-bottom: 1.5rem;
}

.flashcard-inner {
  position: relative;
  min-height: 270px;
  transition: transform 0.5s ease;
  transform-style: preserve-3d;
}

.flashcard-inner.flipped {
  transform: rotateY(180deg);
}

.fc-face {
  position: absolute;
  inset: 0;
  backface-visibility: hidden;
  padding: 2.25rem 1.75rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.fc-back {
  transform: rotateY(180deg);
}

.fc-word {
  font-family: var(--font-serif);
  font-size: clamp(1.9rem, 4.8vw, 2.6rem);
  font-weight: 600;
  margin-bottom: 0.75rem;
  letter-spacing: -0.015em;
}

.fc-prompt {
  font-size: 0.85rem;
  color: var(--text-muted);
}

.fc-word-tr {
  font-size: clamp(1.4rem, 4vw, 1.9rem);
  font-weight: 800;
  color: var(--success);
  margin: 0.75rem 0 0.5rem;
}

.fc-syn,
.fc-ex,
.fc-not {
  font-size: 0.9rem;
  color: var(--text-secondary);
  margin-top: 0.35rem;
}

.fc-ex {
  font-style: italic;
}

.flashcard-actions {
  display: flex;
  justify-content: center;
  gap: 0.85rem;
  flex-wrap: wrap;
}

.fc-rate-btn {
  min-width: 190px;
}

.next-action-card {
  padding: 1.25rem;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
}

.fc-answered-badge {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--text-secondary);
}

/* Match Mode */
.match-instructions {
  padding: 0.9rem 1.15rem;
  text-align: center;
  font-size: 0.875rem;
  color: var(--text-secondary);
  margin-bottom: 1.25rem;
}

.match-board {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.25rem;
}

.match-column {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.col-title {
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  margin-bottom: 0.2rem;
}

.match-card {
  padding: 0.95rem 1.1rem;
  font-size: 0.94rem;
  font-weight: 600;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-align: left;
}

.match-card.selected {
  border-color: var(--text-primary);
  background: var(--bg-primary);
  box-shadow: 0 0 0 1px var(--text-primary);
}

.match-card.matched {
  border-color: var(--success);
  background: rgba(16, 185, 129, 0.12);
  opacity: 0.72;
  cursor: default;
}

.match-card.shake-error {
  border-color: var(--error);
  background: rgba(239, 68, 68, 0.14);
}

.match-check {
  color: var(--success);
}

/* Professional Writing Card */
.writing-card {
  padding: 1.85rem;
  display: flex;
  flex-direction: column;
  gap: 1.35rem;
}

.writing-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border);
}

.wc-badges {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.length-tag {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.wc-label {
  display: block;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  margin-bottom: 0.35rem;
}

.wc-turkish {
  font-size: clamp(1.35rem, 3.5vw, 1.75rem);
  font-weight: 800;
  color: var(--text-primary);
  line-height: 1.3;
}

.wc-syn {
  margin-top: 0.45rem;
  font-size: 0.86rem;
  color: var(--text-secondary);
}

.wc-context-box {
  padding: 1.15rem 1.3rem;
  border-radius: 11px;
  background: rgba(148, 163, 184, 0.06);
  border: 1px solid var(--border);
}

.wc-sentence {
  font-size: 1.03rem;
  line-height: 1.75;
  color: var(--text-primary);
}

.muted-sentence {
  font-size: 0.9rem;
  color: var(--text-secondary);
}

.inline-blank {
  display: inline-block;
  padding: 0.08rem 0.6rem;
  margin: 0 0.15rem;
  border-radius: 6px;
  border-bottom: 2px solid var(--text-primary);
  background: var(--bg-elevated);
  color: var(--text-primary);
  font-weight: 700;
  min-width: 78px;
  text-align: center;
  transition: all 0.2s ease;
}

.inline-blank.correct {
  border-bottom-color: var(--success);
  background: rgba(16, 185, 129, 0.16);
  color: var(--success);
}

.inline-blank.wrong {
  border-bottom-color: var(--error);
  background: rgba(239, 68, 68, 0.15);
  color: var(--error);
}

.wc-hint-row {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  flex-wrap: wrap;
}

.hint-toggle-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 0.8rem;
  font-weight: 600;
  padding: 0.35rem 0.75rem;
  border-radius: 8px;
  transition: all 0.2s ease;
}

.hint-toggle-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.hint-pattern {
  font-family: var(--font-mono);
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--text-primary);
  letter-spacing: 0.04em;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  padding: 0.3rem 0.7rem;
  border-radius: 7px;
}

.input-row {
  display: flex;
  gap: 0.7rem;
}

.spelling-input {
  flex: 1;
  font-size: 1rem;
  font-weight: 600;
}

.wc-result-bar {
  padding: 1.15rem 1.25rem;
  border-radius: 11px;
  border: 1px solid var(--border);
  background: rgba(148, 163, 184, 0.05);
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}

.wc-result-bar.correct {
  border-color: rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.08);
}

.wc-result-bar.wrong {
  border-color: rgba(239, 68, 68, 0.45);
  background: rgba(239, 68, 68, 0.08);
}

.wc-result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.fb-title {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 1rem;
  font-weight: 700;
}

.wc-result-bar.correct .fb-title {
  color: var(--success);
}

.wc-result-bar.wrong .fb-title {
  color: var(--error);
}

.wc-compare-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

.compare-cell {
  padding: 0.7rem 0.9rem;
  border-radius: 8px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.compare-label {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--text-muted);
}

.compare-val {
  font-size: 1rem;
  font-weight: 700;
}

.val-ok {
  color: var(--success);
}

.val-bad {
  color: var(--error);
  text-decoration: line-through;
}

.wc-note {
  font-size: 0.85rem;
  color: var(--text-secondary);
}

/* Result Summary */
.result-area {
  padding: 2.5rem 2rem;
  text-align: center;
}

.res-icon-wrap {
  width: 60px;
  height: 60px;
  border-radius: 15px;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 1rem;
}

.res-icon-wrap.strong {
  background: rgba(16, 185, 129, 0.14);
  color: var(--success);
}

.result-area h2 {
  font-size: 1.6rem;
  font-weight: 800;
  margin-bottom: 0.45rem;
}

.res-sub {
  color: var(--text-secondary);
  max-width: 520px;
  margin: 0 auto 1.75rem;
  font-size: 0.925rem;
}

.res-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  max-width: 440px;
  margin: 0 auto 1.75rem;
}

.res-stat-box {
  padding: 1.15rem;
  border-radius: 12px;
  background: rgba(148, 163, 184, 0.08);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.rs-val {
  font-family: var(--font-mono);
  font-size: 1.6rem;
  font-weight: 700;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.rs-val.success-val {
  color: var(--success);
}

.rs-lbl {
  font-size: 0.8rem;
  color: var(--text-secondary);
  font-weight: 600;
}

.mistakes-review-box {
  max-width: 560px;
  margin: 0 auto 1.75rem;
  text-align: left;
  padding: 1.15rem 1.25rem;
  border-radius: 11px;
  background: rgba(245, 158, 11, 0.06);
  border: 1px solid rgba(245, 158, 11, 0.28);
}

.mistakes-review-box h4 {
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--warning);
  margin-bottom: 0.7rem;
}

.mistakes-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.mistake-row {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.88rem;
  padding-bottom: 0.4rem;
  border-bottom: 1px solid var(--border);
}

.mistake-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.m-en {
  font-weight: 700;
  color: var(--text-primary);
}

.m-tr {
  color: var(--text-secondary);
  text-align: right;
}

.res-actions {
  display: flex;
  justify-content: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

@media (max-width: 768px) {
  .quiz-content {
    padding: 1.5rem 1rem 5rem;
  }

  .filter-bar,
  .modes-grid,
  .options-grid,
  .wc-compare-grid {
    grid-template-columns: 1fr;
  }

  .writing-card {
    padding: 1.35rem;
  }

  .input-row {
    flex-direction: column;
  }

  .flashcard-actions {
    flex-direction: column;
  }

  .fc-rate-btn {
    width: 100%;
  }

  .progress-info {
    align-items: flex-start;
    width: 100%;
  }
}
</style>
