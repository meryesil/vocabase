<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { api } from '@/api/client.js'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppSelect from '@/components/AppSelect.vue'
import { confirmDialog } from '@/composables/useConfirm.js'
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
const flashcardBusy = ref(false)

const matchPairs = ref([])
const enOptions = ref([])
const trOptions = ref([])
const selectedEn = ref(null)
const selectedTr = ref(null)
const matchedIds = ref(new Set())
const matchedOrderMap = ref({})
const matchPenalizedIds = ref(new Set())
const matchError = ref(false)
const matchWrongAttempts = ref(0)
let matchErrorTimer = null

const MATCH_PAIR_COLORS = ['#162922', '#3b5568', '#6b5b47', '#5b4b6b', '#4a5d48', '#6e4b45']

function getMatchPairNumber(id) {
  return matchedOrderMap.value[id] || null
}

function getMatchPairColor(id) {
  const num = getMatchPairNumber(id)
  if (!num) return null
  return MATCH_PAIR_COLORS[(num - 1) % MATCH_PAIR_COLORS.length]
}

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

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E']

const modeDisplayLabels = {
  multiple_choice: 'Çoktan Seçmeli Test',
  flashcard: 'Bilgi Kartları',
  match: 'Hızlı Eşleştirme',
  spelling: 'Kelime Yazma & Cloze Test',
}

const lastPlayedModeLabel = computed(
  () => modeDisplayLabels[lastPlayedMode.value] || 'Çalışma Oturumu'
)

const incorrectCount = computed(() => Math.max(0, (totalAnswered.value || 0) - (score.value || 0)))

const RESULT_RING_CIRCUMFERENCE = 2 * Math.PI * 36
const resultRingOffset = computed(() => {
  const pct = Math.min(100, Math.max(0, accuracyPercent.value))
  return RESULT_RING_CIRCUMFERENCE * (1 - pct / 100)
})

function recordSessionMistake(item) {
  if (!item || !item.id) return
  if (sessionMistakes.value.some((m) => Number(m.id) === Number(item.id))) return
  sessionMistakes.value.push({
    id: item.id,
    english: item.fullEnglish || item.english || '',
    turkish: item.turkish || item.correctAnswer || '',
  })
}

onBeforeRouteLeave(async (to, from, next) => {
  if (activeMode.value !== 'menu' && activeMode.value !== 'result' && totalAnswered.value > 0) {
    const confirmLeave = await confirmDialog({
      title: 'Oturumdan Ayrıl',
      message:
        'Çalışma oturumu henüz tamamlanmadı. Çıkarsanız mevcut oturum ilerlemeniz kaybolacaktır. Devam etmek istiyor musunuz?',
      confirmText: 'Oturumdan Çık',
      danger: true,
    })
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
  if (matchErrorTimer) clearTimeout(matchErrorTimer)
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
  flashcardBusy.value = false
  spellingInput.value = ''
  showSpellingHint.value = false
  matchedIds.value = new Set()
  matchedOrderMap.value = {}
  matchPenalizedIds.value = new Set()
  matchWrongAttempts.value = 0
  matchError.value = false
  if (matchErrorTimer) clearTimeout(matchErrorTimer)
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
  if (!currentQuestion.value || isAnswered.value || flashcardBusy.value) return
  flashcardBusy.value = true

  const wordId = currentQuestion.value.id
  const ratedIndex = currentIndex.value
  const isLastCard = ratedIndex + 1 >= questions.value.length

  if (remembered) {
    score.value++
  } else {
    recordSessionMistake(currentQuestion.value)
  }
  totalAnswered.value++

  // Persist rated state into history (visible only if user navigates back with "Önceki Kart")
  questionHistory.value[ratedIndex] = {
    isAnswered: true,
    selectedAnswer: remembered ? 'yes' : 'no',
    isCorrect: remembered,
    isCardFlipped: false,
    spellingInput: '',
    showSpellingHint: false,
  }

  const answerReq = api('/quiz/answer', {
    method: 'POST',
    body: JSON.stringify({
      wordId,
      correct: remembered,
      earnedXp: remembered ? 5 : 2,
    }),
  })
    .then((res) => {
      earnedXpTotal.value += res.earnedXp || (remembered ? 5 : 2)
    })
    .catch((e) => {
      console.error('Kart değerlendirmesi kaydedilemedi:', e)
    })

  isCardFlipped.value = false

  if (!isLastCard) {
    currentIndex.value++
    restoreQuestionState(currentIndex.value)
    flashcardBusy.value = false
  } else {
    await answerReq
    flashcardBusy.value = false
    finishSession()
  }
}

function selectMatchOption(item, type) {
  if (matchedIds.value.has(item.id) || matchError.value) return
  if (type === 'en') {
    selectedEn.value = selectedEn.value?.id === item.id ? null : item
  } else {
    selectedTr.value = selectedTr.value?.id === item.id ? null : item
  }

  if (selectedEn.value && selectedTr.value) {
    if (selectedEn.value.id === selectedTr.value.id) {
      const matchedId = selectedEn.value.id
      const pairNum = Object.keys(matchedOrderMap.value).length + 1

      matchedIds.value = new Set([...matchedIds.value, matchedId])
      matchedOrderMap.value = { ...matchedOrderMap.value, [matchedId]: pairNum }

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
        setTimeout(() => finishSession(), 550)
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

      if (matchErrorTimer) clearTimeout(matchErrorTimer)
      matchErrorTimer = setTimeout(() => {
        selectedEn.value = null
        selectedTr.value = null
        matchError.value = false
      }, 720)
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

async function confirmExitMenu() {
  if (totalAnswered.value === 0) {
    earnedXpTotal.value = 0
    activeMode.value = 'menu'
    return
  }
  const ok = await confirmDialog({
    title: 'Menüye Dön',
    message: 'Oturum devam ediyor. Menüye dönerseniz mevcut oturum ilerlemeniz kaybolacaktır. Çıkmak istiyor musunuz?',
    confirmText: 'Menüye Dön',
    danger: true,
  })
  if (ok) {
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
          <h1>Test ve Ölçme Merkezi</h1>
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
              <h3>Bilgi Kartları</h3>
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
            v-for="(opt, idx) in currentQuestion.options"
            :key="opt"
            type="button"
            class="option-btn glass-card"
            :class="{
              selected: selectedAnswer === opt,
              correct: isAnswered && opt === currentQuestion.correctAnswer,
              wrong: isAnswered && selectedAnswer === opt && opt !== currentQuestion.correctAnswer,
              dimmed:
                isAnswered &&
                opt !== currentQuestion.correctAnswer &&
                selectedAnswer !== opt,
            }"
            :disabled="isAnswered"
            @click="handleMcAnswer(opt)"
          >
            <span class="opt-left">
              <span class="opt-letter">{{ OPTION_LETTERS[idx] || idx + 1 }}</span>
              <span class="opt-text">{{ opt }}</span>
            </span>
            <span
              v-if="isAnswered && opt === currentQuestion.correctAnswer"
              class="opt-status correct-tag"
            >
              <AppIcon name="check" :size="13" :stroke-width="2.5" />
              <span>Doğru</span>
            </span>
            <span
              v-else-if="isAnswered && selectedAnswer === opt && opt !== currentQuestion.correctAnswer"
              class="opt-status wrong-tag"
            >
              <AppIcon name="x" :size="13" :stroke-width="2.5" />
              <span>Yanlış</span>
            </span>
          </button>
        </div>

        <div class="next-action" :class="{ visible: isAnswered }" :aria-hidden="!isAnswered">
          <button type="button" class="btn btn-primary btn-lg" :tabindex="isAnswered ? 0 : -1" @click="nextMcQuestion">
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

        <div class="fc-footer-slot">
          <div v-if="!isAnswered" class="flashcard-actions">
            <button
              type="button"
              class="btn btn-ghost fc-rate-btn"
              :disabled="flashcardBusy"
              @click="rateFlashcard(false)"
            >
              <AppIcon name="refresh" :size="16" />
              <span>Tekrar Etmeliyim</span>
            </button>
            <button
              type="button"
              class="btn btn-primary fc-rate-btn"
              :disabled="flashcardBusy"
              @click="rateFlashcard(true)"
            >
              <AppIcon name="check" :size="16" />
              <span>Biliyorum</span>
            </button>
          </div>

          <div v-else class="fc-reviewed-bar glass-card">
            <span class="fc-answered-badge">
              <AppIcon :name="selectedAnswer === 'yes' ? 'check-circle' : 'refresh'" :size="15" />
              <span>
                {{
                  selectedAnswer === 'yes'
                    ? 'Biliyorum olarak işaretlendi'
                    : 'Tekrar listesine eklendi'
                }}
              </span>
            </span>
            <button type="button" class="btn btn-primary btn-sm" @click="nextMcQuestion">
              <span>{{ currentIndex + 1 < questions.length ? 'Sonraki Kart' : 'Sonuçları Gör' }}</span>
              <AppIcon name="arrow-right" :size="14" />
            </button>
          </div>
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
              :style="
                matchedIds.has(item.id)
                  ? { boxShadow: `inset 4px 0 0 ${getMatchPairColor(item.id)}` }
                  : {}
              "
              :disabled="matchedIds.has(item.id)"
              @click="selectMatchOption(item, 'en')"
            >
              <span class="mc-text">{{ item.text }}</span>
              <span
                v-if="matchedIds.has(item.id)"
                class="pair-badge"
                :style="{ backgroundColor: getMatchPairColor(item.id) }"
              >
                #{{ getMatchPairNumber(item.id) }}
              </span>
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
              :style="
                matchedIds.has(item.id)
                  ? { boxShadow: `inset 4px 0 0 ${getMatchPairColor(item.id)}` }
                  : {}
              "
              :disabled="matchedIds.has(item.id)"
              @click="selectMatchOption(item, 'tr')"
            >
              <span class="mc-text">{{ item.text }}</span>
              <span
                v-if="matchedIds.has(item.id)"
                class="pair-badge"
                :style="{ backgroundColor: getMatchPairColor(item.id) }"
              >
                #{{ getMatchPairNumber(item.id) }}
              </span>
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

      <!-- 6. EXECUTIVE ACADEMIC SESSION REPORT -->
      <div v-else-if="activeMode === 'result'" class="result-frame">
        <div class="result-area">
          <div class="res-hero-band">
            <div class="res-hero-copy">
              <span class="res-kicker">OTURUM RAPORU · {{ lastPlayedModeLabel.toUpperCase() }}</span>
              <h2>Oturum Tamamlandı</h2>
              <p class="res-sub">
                Sonuçlarınız kaydedildi. Hata yapılan kelimeler bir sonraki oturumda otomatik olarak önceliklendirilecektir.
              </p>
            </div>

            <div class="res-ring-box" :aria-label="`Başarı oranı yüzde ${accuracyPercent}`">
              <svg class="res-ring-svg" viewBox="0 0 88 88">
                <circle class="res-ring-track" cx="44" cy="44" r="36" />
                <circle
                  class="res-ring-fill"
                  cx="44"
                  cy="44"
                  r="36"
                  :stroke-dasharray="RESULT_RING_CIRCUMFERENCE"
                  :stroke-dashoffset="resultRingOffset"
                />
              </svg>
              <div class="res-ring-center">
                <span class="res-ring-pct">%{{ accuracyPercent }}</span>
                <span class="res-ring-lbl">BAŞARI</span>
              </div>
            </div>
          </div>

          <div class="res-body">
            <div class="res-stats">
              <div class="res-stat-box">
                <span class="rs-lbl">Doğru Yanıt</span>
                <span class="rs-val">{{ score }} <small>/ {{ totalAnswered }}</small></span>
              </div>
              <div class="res-stat-box">
                <span class="rs-lbl">Hatalı / Tekrar</span>
                <span class="rs-val" :class="{ 'muted-zero': incorrectCount === 0 }">
                  {{ incorrectCount }}
                </span>
              </div>
              <div class="res-stat-box">
                <span class="rs-lbl">Doğruluk Oranı</span>
                <span class="rs-val">%{{ accuracyPercent }}</span>
              </div>
            </div>

            <div v-if="sessionMistakes.length > 0" class="mistakes-review-box">
              <div class="mr-head">
                <div class="mr-title-group">
                  <AppIcon name="bookmark" :size="14" />
                  <h4>Tekrar Listesine Alınan Kelimeler</h4>
                </div>
                <span class="mr-count">{{ sessionMistakes.length }} kelime</span>
              </div>
              <div class="mistakes-list">
                <div v-for="m in sessionMistakes" :key="m.id" class="mistake-row">
                  <span class="m-en">{{ m.english }}</span>
                  <span class="m-tr">{{ m.turkish }}</span>
                </div>
              </div>
            </div>

            <div v-else class="perfect-note">
              <AppIcon name="check-circle" :size="16" />
              <span>Bu oturumdaki tüm kelimeleri hatasız tamamladınız.</span>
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
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--text-secondary);
  background: var(--bg-primary);
  border: 1px solid var(--border);
  padding: 0.22rem 0.6rem;
  border-radius: 6px;
}

.priority-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--text-primary);
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  border-left: 2.5px solid #162922;
  padding: 0.22rem 0.6rem;
  border-radius: 6px;
}

[data-theme="dark"] .priority-pill {
  border-left-color: #d6c8ae;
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
  min-height: 64px;
  padding: 0.95rem 1.15rem;
  font-size: 0.94rem;
  font-weight: 600;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  text-align: left;
  transition: border-color 0.15s ease, opacity 0.16s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.option-btn:hover:not(:disabled) {
  border-color: #162922;
}

[data-theme="dark"] .option-btn:hover:not(:disabled) {
  border-color: #d6c8ae;
}

.opt-left {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.opt-letter {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 0.76rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.opt-text {
  line-height: 1.4;
}

.option-btn.dimmed {
  opacity: 0.5;
}

.option-btn.correct {
  border-color: #255240;
  background: rgba(22, 58, 44, 0.06);
  box-shadow: inset 4px 0 0 #163a2c;
}

[data-theme="dark"] .option-btn.correct {
  border-color: rgba(155, 196, 175, 0.45);
  background: rgba(142, 184, 163, 0.09);
  box-shadow: inset 4px 0 0 #8eb8a3;
}

.option-btn.correct .opt-letter {
  background: #162922;
  border-color: #162922;
  color: #f6f4ee;
}

[data-theme="dark"] .option-btn.correct .opt-letter {
  background: #dce8e1;
  border-color: #dce8e1;
  color: #14241e;
}

.option-btn.wrong {
  border-color: rgba(142, 53, 53, 0.5);
  background: rgba(142, 53, 53, 0.065);
  box-shadow: inset 4px 0 0 #8e3535;
}

[data-theme="dark"] .option-btn.wrong {
  border-color: rgba(212, 138, 138, 0.45);
  background: rgba(201, 123, 123, 0.1);
  box-shadow: inset 4px 0 0 #c97b7b;
}

.option-btn.wrong .opt-letter {
  background: #8e3535;
  border-color: #8e3535;
  color: #ffffff;
}

[data-theme="dark"] .option-btn.wrong .opt-letter {
  background: #b86c6c;
  border-color: #b86c6c;
  color: #141212;
}

.opt-status {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  font-family: var(--font-mono);
  font-size: 0.71rem;
  font-weight: 700;
  padding: 0.2rem 0.52rem;
  border-radius: 6px;
  white-space: nowrap;
  flex-shrink: 0;
}

.opt-status.correct-tag {
  color: #163a2c;
  background: rgba(22, 58, 44, 0.1);
  border: 1px solid rgba(22, 58, 44, 0.22);
}

[data-theme="dark"] .opt-status.correct-tag {
  color: #a9cebc;
  background: rgba(142, 184, 163, 0.14);
  border-color: rgba(142, 184, 163, 0.28);
}

.opt-status.wrong-tag {
  color: #843131;
  background: rgba(142, 53, 53, 0.1);
  border: 1px solid rgba(142, 53, 53, 0.24);
}

[data-theme="dark"] .opt-status.wrong-tag {
  color: #dca0a0;
  background: rgba(201, 123, 123, 0.14);
  border-color: rgba(201, 123, 123, 0.28);
}

.next-action {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 54px;
  margin-top: 1.4rem;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.16s ease;
}

.next-action.visible {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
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
  color: #162922;
  margin: 0.75rem 0 0.5rem;
}

[data-theme="dark"] .fc-word-tr {
  color: #f4f1ea;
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

.fc-footer-slot {
  min-height: 62px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.flashcard-actions {
  display: flex;
  justify-content: center;
  gap: 0.85rem;
  flex-wrap: wrap;
  width: 100%;
}

.fc-rate-btn {
  min-width: 190px;
}

.fc-reviewed-bar {
  width: 100%;
  max-width: 520px;
  padding: 0.75rem 1.05rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.fc-answered-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--text-secondary);
}

/* Match Mode */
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
  font-family: var(--font-mono);
  font-size: 0.74rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  margin-bottom: 0.2rem;
}

.match-card {
  min-height: 54px;
  padding: 0.85rem 1.05rem;
  font-size: 0.93rem;
  font-weight: 600;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  text-align: left;
  transition: border-color 0.15s ease, background-color 0.15s ease, opacity 0.15s ease, box-shadow 0.15s ease;
}

.match-card:hover:not(:disabled) {
  border-color: var(--border-strong);
}

.mc-text {
  line-height: 1.38;
}

.match-card.selected {
  border-color: #162922;
  background: var(--bg-elevated);
  box-shadow: 0 0 0 1.5px #162922;
}

[data-theme="dark"] .match-card.selected {
  border-color: #d6c8ae;
  box-shadow: 0 0 0 1.5px #d6c8ae;
}

.match-card.matched {
  border-color: var(--border);
  background: var(--bg-primary);
  color: var(--text-secondary);
  cursor: default;
}

.pair-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  height: 22px;
  padding: 0 0.45rem;
  border-radius: 6px;
  color: #f6f4ee;
  font-family: var(--font-mono);
  font-size: 0.71rem;
  font-weight: 700;
  flex-shrink: 0;
}

.match-card.shake-error {
  border-color: #8e3535;
  background: rgba(142, 53, 53, 0.08);
  box-shadow: inset 4px 0 0 #8e3535;
  animation: gentle-shake 0.36s ease;
}

[data-theme="dark"] .match-card.shake-error {
  border-color: #c97b7b;
  background: rgba(201, 123, 123, 0.14);
  box-shadow: inset 4px 0 0 #c97b7b;
}

@keyframes gentle-shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  50% { transform: translateX(4px); }
  75% { transform: translateX(-2px); }
}

/* Academic Writing & Cloze Card */
.writing-card {
  padding: 1.9rem;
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
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.wc-label {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.69rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  margin-bottom: 0.35rem;
}

.wc-turkish {
  font-size: clamp(1.32rem, 3.3vw, 1.7rem);
  font-weight: 800;
  color: var(--text-primary);
  line-height: 1.32;
}

.wc-syn {
  margin-top: 0.45rem;
  font-size: 0.86rem;
  color: var(--text-secondary);
}

.wc-context-box {
  padding: 1.2rem 1.35rem;
  border-radius: 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
}

.wc-sentence {
  font-family: var(--font-serif);
  font-size: 1.12rem;
  line-height: 1.75;
  color: var(--text-primary);
}

.muted-sentence {
  font-family: var(--font-sans);
  font-size: 0.88rem;
  color: var(--text-secondary);
}

.inline-blank {
  display: inline-block;
  font-family: var(--font-mono);
  font-size: 0.94rem;
  padding: 0.08rem 0.62rem;
  margin: 0 0.2rem;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  border-bottom: 2px solid #162922;
  background: var(--bg-elevated);
  color: var(--text-primary);
  font-weight: 700;
  min-width: 82px;
  text-align: center;
  transition: all 0.2s ease;
}

[data-theme="dark"] .inline-blank {
  border-bottom-color: #d6c8ae;
}

.inline-blank.correct {
  border-color: #255240;
  border-bottom-color: #163a2c;
  background: rgba(22, 58, 44, 0.08);
  color: #143326;
}

[data-theme="dark"] .inline-blank.correct {
  border-color: rgba(155, 196, 175, 0.45);
  border-bottom-color: #8eb8a3;
  background: rgba(142, 184, 163, 0.14);
  color: #c7e2d4;
}

.inline-blank.wrong {
  border-color: rgba(142, 53, 53, 0.46);
  border-bottom-color: #8e3535;
  background: rgba(142, 53, 53, 0.08);
  color: #7c2d2d;
}

[data-theme="dark"] .inline-blank.wrong {
  border-color: rgba(201, 123, 123, 0.4);
  border-bottom-color: #c97b7b;
  background: rgba(201, 123, 123, 0.12);
  color: #e4b1b1;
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
  font-size: 0.98rem;
  font-weight: 600;
}

/* Calm Architectural Result Panel (Zero Neon Red/Green Wash) */
.wc-result-bar {
  padding: 1.2rem 1.35rem;
  border-radius: 12px;
  border: 1px solid var(--border-strong);
  background: var(--bg-primary);
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}

.wc-result-bar.correct {
  background: rgba(22, 58, 44, 0.045);
  border-color: rgba(22, 58, 44, 0.28);
  box-shadow: inset 4px 0 0 #163a2c;
}

[data-theme="dark"] .wc-result-bar.correct {
  background: rgba(142, 184, 163, 0.08);
  border-color: rgba(142, 184, 163, 0.28);
  box-shadow: inset 4px 0 0 #8eb8a3;
}

.wc-result-bar.wrong {
  background: rgba(142, 53, 53, 0.05);
  border-color: rgba(142, 53, 53, 0.3);
  box-shadow: inset 4px 0 0 #8e3535;
}

[data-theme="dark"] .wc-result-bar.wrong {
  background: rgba(201, 123, 123, 0.09);
  border-color: rgba(201, 123, 123, 0.3);
  box-shadow: inset 4px 0 0 #c97b7b;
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
  gap: 0.48rem;
  font-size: 0.96rem;
  font-weight: 700;
}

.wc-result-bar.correct .fb-title {
  color: #163a2c;
}

[data-theme="dark"] .wc-result-bar.correct .fb-title {
  color: #a9cebc;
}

.wc-result-bar.wrong .fb-title {
  color: #7e2e2e;
}

[data-theme="dark"] .wc-result-bar.wrong .fb-title {
  color: #dca0a0;
}

.wc-compare-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

.compare-cell {
  padding: 0.75rem 0.95rem;
  border-radius: 9px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
}

.compare-label {
  font-family: var(--font-mono);
  font-size: 0.67rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.compare-val {
  font-family: var(--font-mono);
  font-size: 0.98rem;
  font-weight: 700;
}

.val-ok {
  color: #163a2c;
}

[data-theme="dark"] .val-ok {
  color: #b7d7c7;
}

.val-bad {
  color: #7e2e2e;
  text-decoration: line-through;
  text-decoration-thickness: 1.5px;
}

[data-theme="dark"] .val-bad {
  color: #d69898;
}

.wc-note {
  font-size: 0.85rem;
  color: var(--text-secondary);
}

/* Executive Academic Session Report */
.result-frame {
  max-width: 780px;
  margin: 0 auto;
  padding: 6px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border);
  box-shadow: var(--card-shadow);
}

[data-theme="light"] .result-frame {
  background: rgba(255, 255, 255, 0.74);
  border-color: rgba(15, 23, 42, 0.09);
}

.result-area {
  border-radius: 15px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  overflow: hidden;
}

.res-hero-band {
  padding: 1.8rem 2.1rem;
  background: linear-gradient(155deg, #1a3128 0%, #13241d 100%);
  border-bottom: 1px solid rgba(214, 200, 174, 0.2);
  color: #f6f4ee;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
  flex-wrap: wrap;
}

.res-hero-copy {
  flex: 1;
  min-width: 240px;
}

.res-kicker {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  color: #d6c8ae;
  margin-bottom: 0.35rem;
}

.res-hero-band h2 {
  font-size: clamp(1.45rem, 3vw, 1.8rem);
  font-weight: 800;
  margin-bottom: 0.35rem;
  color: #ffffff;
}

.res-sub {
  color: rgba(244, 241, 234, 0.78);
  font-size: 0.88rem;
  line-height: 1.55;
  max-width: 470px;
}

.res-ring-box {
  position: relative;
  width: 92px;
  height: 92px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(214, 200, 174, 0.24);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.res-ring-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.res-ring-track {
  fill: none;
  stroke: rgba(255, 255, 255, 0.14);
  stroke-width: 5;
}

.res-ring-fill {
  fill: none;
  stroke: #d6c8ae;
  stroke-width: 5;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.55s ease;
}

.res-ring-center {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.1;
}

.res-ring-pct {
  font-family: var(--font-mono);
  font-size: 1.18rem;
  font-weight: 800;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
}

.res-ring-lbl {
  font-family: var(--font-mono);
  font-size: 0.55rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  color: #d6c8ae;
  margin-top: 0.12rem;
}

.res-body {
  padding: 1.75rem 2.1rem 1.85rem;
  display: flex;
  flex-direction: column;
  gap: 1.4rem;
}

.res-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.85rem;
}

.res-stat-box {
  padding: 1rem 1.15rem;
  border-radius: 11px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.rs-lbl {
  font-family: var(--font-mono);
  font-size: 0.69rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.rs-val {
  font-family: var(--font-mono);
  font-size: 1.45rem;
  font-weight: 700;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.rs-val small {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--text-muted);
}

.rs-val.muted-zero {
  color: var(--text-muted);
}

.mistakes-review-box {
  border-radius: 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-left: 3px solid #6b5b47;
  overflow: hidden;
}

.mr-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.78rem 1.15rem;
  border-bottom: 1px solid var(--border);
  background: var(--bg-elevated);
}

.mr-title-group {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  color: var(--text-primary);
}

.mr-title-group h4 {
  font-size: 0.84rem;
  font-weight: 700;
}

.mr-count {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--text-muted);
}

.mistakes-list {
  display: flex;
  flex-direction: column;
}

.mistake-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.88rem;
  padding: 0.7rem 1.15rem;
  border-bottom: 1px solid var(--border);
}

.mistake-row:last-child {
  border-bottom: none;
}

.m-en {
  font-family: var(--font-display);
  font-weight: 700;
  color: var(--text-primary);
}

.m-tr {
  color: var(--text-secondary);
  text-align: right;
}

.perfect-note {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.9rem 1.1rem;
  border-radius: 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  border-left: 3px solid #163a2c;
  color: var(--text-primary);
  font-size: 0.88rem;
  font-weight: 600;
}

[data-theme="dark"] .perfect-note {
  border-left-color: #8eb8a3;
}

.res-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.65rem;
  padding-top: 0.95rem;
  border-top: 1px solid var(--border);
  flex-wrap: wrap;
}

@media (max-width: 768px) {
  .quiz-content {
    padding: 1.5rem 1rem 5rem;
  }

  .filter-bar,
  .modes-grid,
  .options-grid,
  .wc-compare-grid,
  .res-stats {
    grid-template-columns: 1fr;
  }

  .res-hero-band,
  .res-body {
    padding: 1.35rem 1.25rem;
  }

  .res-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .res-actions .btn {
    width: 100%;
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
