<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import { useTheme } from '@/composables/useTheme.js'
import AppIcon from '@/components/AppIcon.vue'
import {
  EXAM_OPTIONS,
  YOKDIL_FIELDS,
  TARGET_SCORE_PRESETS,
  getNextExam,
  normalizeExamGoal,
  normalizeYokdilField,
  scoreToRequiredCorrect,
  formatScore,
} from '@/utils/examSchedule.js'

const router = useRouter()
const auth = useAuthStore()
const { theme, toggleTheme } = useTheme()

const step = ref(1)

// Step 1: Exam & Target
const selectedGoal = ref('')
const selectedField = ref('')
const targetScore = ref(70)

// Step 2: Prior Exam History
const hasTakenExam = ref(false)
const prevExamType = ref('yokdil')
const prevExamScore = ref('')
const prevExamCorrect = ref('')
const prevExamWrong = ref('')
const scoreManuallyEdited = ref(false)

// Step 3: Optional Profile Setup
const avatarUrl = ref(null)
const avatarInputRef = ref(null)
const studyNote = ref('')
const bio = ref('')
const dailyGoal = ref(15)
const dailyGoalPresets = [10, 15, 25, 40]

const loading = ref(false)
const errorMsg = ref('')

const hasExistingGoal = computed(() => !!normalizeExamGoal(auth.user?.exam_goal))

const userInitials = computed(() => {
  const name = (auth.user?.display_name || 'VB').trim()
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
})

const exams = computed(() =>
  EXAM_OPTIONS.map((exam) => ({
    ...exam,
    nextExam: getNextExam(exam.id),
  }))
)

const requiredCorrectForTarget = computed(() => scoreToRequiredCorrect(targetScore.value))

const blankCount = computed(() => {
  const c = prevExamCorrect.value === '' ? null : Number(prevExamCorrect.value)
  const w = prevExamWrong.value === '' ? null : Number(prevExamWrong.value)
  if (c === null && w === null) return null
  const sum = (c || 0) + (w || 0)
  return 80 - sum
})

const canProceedStep1 = computed(() => {
  if (!selectedGoal.value) return false
  if (selectedGoal.value === 'yokdil' && !selectedField.value) return false
  const ts = Number(targetScore.value)
  if (!Number.isFinite(ts) || ts < 40 || ts > 100) return false
  return true
})

const canProceedStep2 = computed(() => {
  if (!canProceedStep1.value) return false
  if (hasTakenExam.value && blankCount.value !== null && blankCount.value < 0) return false
  return true
})

watch(selectedGoal, (val) => {
  if (val === 'yds') {
    selectedField.value = ''
  }
  if (!hasTakenExam.value && val) {
    prevExamType.value = val
  }
})

watch(prevExamCorrect, (val) => {
  if (scoreManuallyEdited.value) return
  if (val === '' || val === null) {
    prevExamScore.value = ''
    return
  }
  const num = Number(val)
  if (Number.isInteger(num) && num >= 0 && num <= 80) {
    prevExamScore.value = formatScore(num * 1.25)
  }
})

onMounted(() => {
  const u = auth.user
  if (!u) return
  const currentGoal = normalizeExamGoal(u.exam_goal)
  if (currentGoal) {
    selectedGoal.value = currentGoal
    prevExamType.value = currentGoal
  }
  const currentField = normalizeYokdilField(u.exam_field)
  if (currentField) {
    selectedField.value = currentField
  }
  if (u.target_score !== null && u.target_score !== undefined) {
    targetScore.value = Number(u.target_score)
  }
  if (u.has_taken_exam) {
    hasTakenExam.value = true
    if (u.prev_exam_type) prevExamType.value = normalizeExamGoal(u.prev_exam_type) || currentGoal || 'yokdil'
    if (u.prev_exam_score !== null && u.prev_exam_score !== undefined) {
      prevExamScore.value = formatScore(u.prev_exam_score)
      scoreManuallyEdited.value = true
    }
    if (u.prev_exam_correct !== null && u.prev_exam_correct !== undefined) {
      prevExamCorrect.value = String(u.prev_exam_correct)
    }
    if (u.prev_exam_wrong !== null && u.prev_exam_wrong !== undefined) {
      prevExamWrong.value = String(u.prev_exam_wrong)
    }
  }
  avatarUrl.value = u.avatar_url || null
  studyNote.value = u.study_note || ''
  bio.value = u.bio || ''
  dailyGoal.value = Number(u.daily_goal) || 15
})

function goToStep2() {
  errorMsg.value = ''
  if (!selectedGoal.value) {
    errorMsg.value = 'Lütfen hazırlandığınız sınavı seçin.'
    return
  }
  if (selectedGoal.value === 'yokdil' && !selectedField.value) {
    errorMsg.value = 'Lütfen YÖKDİL alanınızı (Fen, Sağlık veya Sosyal Bilimler) seçin.'
    return
  }
  const ts = Number(targetScore.value)
  if (!Number.isFinite(ts) || ts < 40 || ts > 100) {
    errorMsg.value = 'Hedef puan 40 ile 100 arasında olmalıdır.'
    return
  }
  step.value = 2
}

function validateStep2() {
  if (!hasTakenExam.value) return { ok: true, scoreVal: null, correctVal: null, wrongVal: null }

  let scoreVal = null
  let correctVal = null
  let wrongVal = null

  if (prevExamScore.value !== '' && prevExamScore.value !== null) {
    const parsed = Number(String(prevExamScore.value).replace(',', '.'))
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      return { ok: false, error: 'Aldığınız puan 0 ile 100 arasında olmalıdır.' }
    }
    scoreVal = parsed
  }

  if (prevExamCorrect.value !== '' && prevExamCorrect.value !== null) {
    const c = Number(prevExamCorrect.value)
    if (!Number.isInteger(c) || c < 0 || c > 80) {
      return { ok: false, error: 'Doğru sayısı 0 ile 80 arasında tam sayı olmalıdır.' }
    }
    correctVal = c
  }

  if (prevExamWrong.value !== '' && prevExamWrong.value !== null) {
    const w = Number(prevExamWrong.value)
    if (!Number.isInteger(w) || w < 0 || w > 80) {
      return { ok: false, error: 'Yanlış sayısı 0 ile 80 arasında tam sayı olmalıdır.' }
    }
    wrongVal = w
  }

  if (correctVal !== null && wrongVal !== null && correctVal + wrongVal > 80) {
    return { ok: false, error: 'Doğru ve yanlış sayılarının toplamı 80 soruyu geçemez.' }
  }

  return { ok: true, scoreVal, correctVal, wrongVal }
}

function goToStep3() {
  errorMsg.value = ''
  const check = validateStep2()
  if (!check.ok) {
    errorMsg.value = check.error
    return
  }
  step.value = 3
}

function cropImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Görsel okunamadı.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Geçersiz görsel dosyası.'))
      img.onload = () => {
        const size = 256
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        resolve(canvas.toDataURL('image/webp', 0.86))
      }
      img.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  })
}

async function handleAvatarChange(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
    errorMsg.value = 'Lütfen JPG, PNG veya WebP formatında bir görsel seçin.'
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    errorMsg.value = 'Görsel boyutu en fazla 5 MB olabilir.'
    return
  }
  errorMsg.value = ''
  try {
    avatarUrl.value = await cropImageToDataUrl(file)
  } catch (err) {
    errorMsg.value = err.message || 'Fotoğraf işlenemedi.'
  }
}

async function finishOnboarding(includeProfileDetails = true) {
  errorMsg.value = ''
  const check = validateStep2()
  if (!check.ok) {
    errorMsg.value = check.error
    step.value = 2
    return
  }

  const payload = {
    examGoal: selectedGoal.value,
    examField: selectedGoal.value === 'yokdil' ? selectedField.value : null,
    targetScore: Number(targetScore.value),
    hasTakenExam: hasTakenExam.value,
    prevExamType: hasTakenExam.value ? prevExamType.value : null,
    prevExamScore: hasTakenExam.value ? check.scoreVal : null,
    prevExamCorrect: hasTakenExam.value ? check.correctVal : null,
    prevExamWrong: hasTakenExam.value ? check.wrongVal : null,
  }

  if (includeProfileDetails) {
    const safeDaily = Math.min(200, Math.max(5, Math.round(Number(dailyGoal.value) || 15)))
    payload.dailyGoal = safeDaily
    if (avatarUrl.value !== undefined) payload.avatarUrl = avatarUrl.value
    payload.studyNote = studyNote.value.trim()
    payload.bio = bio.value.trim()
  }

  loading.value = true
  try {
    await auth.updateProfile(payload)
    router.push('/dashboard')
  } catch (err) {
    errorMsg.value = err.message || 'Profil kaydedilirken bir hata oluştu. Lütfen tekrar deneyin.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="page onboarding-page">
    <!-- Branded Deep-Pine Top Strip -->
    <header class="ob-topbar">
      <div class="container ob-topbar-inner">
        <div class="ob-brand">
          <div class="ob-logo">
            <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="36" height="36" rx="8" fill="#14241E" />
              <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="7.25" stroke="#D6C8AE" stroke-opacity="0.32" stroke-width="1.5" />
              <path d="M10 11.5 L18 26 L26 11.5" stroke="#D6C8AE" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M14.5 11.5 L18 18 L21.5 11.5" stroke="#F6F4EE" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </div>
          <span class="ob-brand-name">VocaBase</span>
        </div>

        <div class="ob-topbar-right">
          <span class="ob-user-chip">{{ auth.user?.display_name }}</span>
          <button
            type="button"
            class="ob-theme-btn"
            :title="theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'"
            :aria-label="theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'"
            @click="toggleTheme"
          >
            <AppIcon :name="theme === 'dark' ? 'sun' : 'moon'" :size="15" />
          </button>
        </div>
      </div>
    </header>

    <div class="container onboarding-container">
      <!-- Precision 3-Step Navigation Rail -->
      <nav class="stepper-rail glass-card" aria-label="Kurulum Adımları">
        <button
          type="button"
          class="step-item"
          :class="{ active: step === 1, done: step > 1 }"
          @click="step = 1"
        >
          <span class="step-num">
            <AppIcon v-if="step > 1" name="check" :size="12" :stroke-width="2.6" />
            <span v-else>1</span>
          </span>
          <span class="step-label">Sınav ve Hedef</span>
        </button>

        <span class="step-sep" :class="{ filled: step > 1 }"></span>

        <button
          type="button"
          class="step-item"
          :class="{ active: step === 2, done: step > 2 }"
          :disabled="!canProceedStep1"
          @click="canProceedStep1 && (step = 2)"
        >
          <span class="step-num">
            <AppIcon v-if="step > 2" name="check" :size="12" :stroke-width="2.6" />
            <span v-else>2</span>
          </span>
          <span class="step-label">Sınav Geçmişi</span>
        </button>

        <span class="step-sep" :class="{ filled: step > 2 }"></span>

        <button
          type="button"
          class="step-item"
          :class="{ active: step === 3 }"
          :disabled="!canProceedStep2"
          @click="canProceedStep2 && goToStep3()"
        >
          <span class="step-num">3</span>
          <span class="step-label">Profilim</span>
        </button>
      </nav>

      <!-- Main Framed Studio Card -->
      <div class="ob-studio-frame">
        <div class="ob-studio-card">
          <!-- Warm Editorial Linen Header Band -->
          <header class="ob-head-band">
            <p class="ob-kicker">
              {{
                step === 1
                  ? 'ADIM 1 / 3 · AKADEMİK HEDEF'
                  : step === 2
                    ? 'ADIM 2 / 3 · BAŞLANGIÇ DÜZEYİ'
                    : 'ADIM 3 / 3 · KİŞİSEL PROFİL'
              }}
            </p>
            <h1>
              {{
                step === 1
                  ? hasExistingGoal
                    ? 'Sınav Profilinizi Güncelleyin'
                    : 'Çalışma Hedefinizi Belirleyin'
                  : step === 2
                    ? 'Önceki Sınav Deneyiminiz'
                    : 'Profilinizi Kişiselleştirin'
              }}
            </h1>
            <p class="ob-head-sub">
              {{
                step === 1
                  ? 'Hazırlandığınız sınavı, varsa YÖKDİL alanınızı ve hedef puanınızı seçerek çalışma panelinizi hazırlayın.'
                  : step === 2
                    ? 'Daha önce sınava girdiyseniz mevcut puan ve netlerinize göre hedef fark analizi oluşturuyoruz.'
                    : 'Profil fotoğrafı, günlük kelime hedefi veya kısa bir çalışma notu ekleyebilir; dilerseniz bu adımı atlayabilirsiniz.'
              }}
            </p>
          </header>

          <!-- STEP 1: EXAM, FIELD & TARGET SCORE -->
          <div v-if="step === 1" class="step-body">
            <div class="section-block">
              <label class="block-label">Sınav Türü</label>
              <div class="exam-grid">
                <button
                  v-for="exam in exams"
                  :key="exam.id"
                  type="button"
                  class="exam-card"
                  :class="{ selected: selectedGoal === exam.id }"
                  @click="selectedGoal = exam.id"
                >
                  <div class="exam-card-top">
                    <div class="exam-icon-wrap" :class="{ active: selectedGoal === exam.id }">
                      <AppIcon :name="exam.icon" :size="19" />
                    </div>
                    <span class="check-indicator" :class="{ active: selectedGoal === exam.id }">
                      <AppIcon v-if="selectedGoal === exam.id" name="check" :size="12" :stroke-width="2.6" />
                    </span>
                  </div>
                  <h3>{{ exam.name }}</h3>
                  <p>{{ exam.desc }}</p>
                  <div v-if="exam.nextExam" class="next-exam-chip">
                    <AppIcon name="calendar" :size="13" />
                    <span>Sıradaki: <strong>{{ exam.nextExam.label }}</strong> · {{ exam.nextExam.formattedDate }}</span>
                  </div>
                </button>
              </div>
            </div>

            <!-- YÖKDİL Field Selector -->
            <Transition name="fade">
              <div v-if="selectedGoal === 'yokdil'" class="section-block">
                <label class="block-label">YÖKDİL Alanı</label>
                <div class="field-grid">
                  <button
                    v-for="field in YOKDIL_FIELDS"
                    :key="field.id"
                    type="button"
                    class="field-card"
                    :class="{ selected: selectedField === field.id }"
                    @click="selectedField = field.id"
                  >
                    <div class="field-top">
                      <div class="field-icon-wrap" :class="{ active: selectedField === field.id }">
                        <AppIcon :name="field.icon" :size="17" />
                      </div>
                      <span class="check-indicator small" :class="{ active: selectedField === field.id }">
                        <AppIcon v-if="selectedField === field.id" name="check" :size="11" :stroke-width="2.6" />
                      </span>
                    </div>
                    <h4>{{ field.name }}</h4>
                    <p>{{ field.desc }}</p>
                  </button>
                </div>
              </div>
            </Transition>

            <!-- Target Score -->
            <div class="section-block target-panel">
              <div class="target-header">
                <div>
                  <label class="block-label" style="margin-bottom: 0.2rem;">Hedef Puanınız</label>
                  <span class="target-sub">
                    <strong>{{ targetScore }} puan</strong> için 80 soruda en az
                    <strong>{{ requiredCorrectForTarget }} doğru</strong> gerekir.
                  </span>
                </div>
                <div class="target-input-wrap">
                  <input
                    v-model.number="targetScore"
                    type="number"
                    min="40"
                    max="100"
                    step="1.25"
                    class="form-input target-num-input"
                    aria-label="Hedef puan"
                  />
                  <span class="target-unit">/ 100</span>
                </div>
              </div>

              <div class="preset-row">
                <button
                  v-for="preset in TARGET_SCORE_PRESETS"
                  :key="preset.score"
                  type="button"
                  class="preset-chip"
                  :class="{ active: Number(targetScore) === preset.score }"
                  @click="targetScore = preset.score"
                >
                  <strong>{{ preset.score }}</strong>
                  <span>{{ preset.note }}</span>
                </button>
              </div>
            </div>

            <p v-if="errorMsg" class="error-msg" role="alert">{{ errorMsg }}</p>

            <div class="ob-footer">
              <button
                v-if="hasExistingGoal"
                type="button"
                class="btn btn-ghost"
                @click="router.push('/dashboard')"
              >
                <AppIcon name="arrow-left" :size="15" />
                <span>Vazgeç</span>
              </button>
              <span v-else></span>
              <button
                type="button"
                class="btn btn-primary continue-btn"
                :disabled="!canProceedStep1"
                @click="goToStep2"
              >
                <span>Devam Et</span>
                <AppIcon name="arrow-right" :size="15" />
              </button>
            </div>
          </div>

          <!-- STEP 2: PRIOR EXAM HISTORY -->
          <div v-else-if="step === 2" class="step-body">
            <div class="section-block">
              <label class="block-label">Daha önce YÖKDİL veya YDS sınavına girdiniz mi?</label>
              <div class="binary-grid">
                <button
                  type="button"
                  class="binary-card"
                  :class="{ selected: !hasTakenExam }"
                  @click="hasTakenExam = false"
                >
                  <div class="binary-top">
                    <span class="binary-title">Hayır, ilk kez hazırlanıyorum</span>
                    <span class="check-indicator small" :class="{ active: !hasTakenExam }">
                      <AppIcon v-if="!hasTakenExam" name="check" :size="11" :stroke-width="2.6" />
                    </span>
                  </div>
                  <span class="binary-desc">Temelden hedef puana göre çalışma planı başlatılır.</span>
                </button>

                <button
                  type="button"
                  class="binary-card"
                  :class="{ selected: hasTakenExam }"
                  @click="hasTakenExam = true"
                >
                  <div class="binary-top">
                    <span class="binary-title">Evet, daha önce sınava girdim</span>
                    <span class="check-indicator small" :class="{ active: hasTakenExam }">
                      <AppIcon v-if="hasTakenExam" name="check" :size="11" :stroke-width="2.6" />
                    </span>
                  </div>
                  <span class="binary-desc">Önceki sonucunuza göre hedef fark analizi hesaplanır.</span>
                </button>
              </div>
            </div>

            <Transition name="fade">
              <div v-if="hasTakenExam" class="history-details">
                <div class="form-group">
                  <label>En Son Girdiğiniz Sınav</label>
                  <div class="mini-seg">
                    <button
                      type="button"
                      class="seg-btn"
                      :class="{ active: prevExamType === 'yokdil' }"
                      @click="prevExamType = 'yokdil'"
                    >
                      YÖKDİL
                    </button>
                    <button
                      type="button"
                      class="seg-btn"
                      :class="{ active: prevExamType === 'yds' }"
                      @click="prevExamType = 'yds'"
                    >
                      YDS
                    </button>
                  </div>
                </div>

                <div class="metrics-row">
                  <div class="form-group">
                    <label for="prev-correct">Doğru Sayısı</label>
                    <input
                      id="prev-correct"
                      v-model="prevExamCorrect"
                      type="number"
                      min="0"
                      max="80"
                      step="1"
                      class="form-input"
                      placeholder="Örn: 46"
                    />
                  </div>
                  <div class="form-group">
                    <label for="prev-wrong">Yanlış Sayısı</label>
                    <input
                      id="prev-wrong"
                      v-model="prevExamWrong"
                      type="number"
                      min="0"
                      max="80"
                      step="1"
                      class="form-input"
                      placeholder="Örn: 28"
                    />
                  </div>
                  <div class="form-group">
                    <label for="prev-score">Aldığınız Puan</label>
                    <input
                      id="prev-score"
                      v-model="prevExamScore"
                      type="number"
                      min="0"
                      max="100"
                      step="0.25"
                      class="form-input"
                      placeholder="Örn: 57.5"
                      @input="scoreManuallyEdited = true"
                    />
                  </div>
                </div>

                <div v-if="blankCount !== null" class="summary-hint" :class="{ invalid: blankCount < 0 }">
                  <template v-if="blankCount >= 0">
                    80 soruluk sınav özeti: <strong>{{ prevExamCorrect || 0 }} Doğru</strong> ·
                    <strong>{{ prevExamWrong || 0 }} Yanlış</strong> ·
                    <strong>{{ blankCount }} Boş</strong>
                    <span v-if="prevExamScore !== ''"> — Puan: <strong>{{ prevExamScore }}</strong></span>
                  </template>
                  <template v-else>
                    Doğru ve yanlış sayılarının toplamı 80 soruyu geçemez.
                  </template>
                </div>
              </div>
            </Transition>

            <p v-if="errorMsg" class="error-msg" role="alert">{{ errorMsg }}</p>

            <div class="ob-footer">
              <button type="button" class="btn btn-ghost" @click="step = 1">
                <AppIcon name="arrow-left" :size="15" />
                <span>Geri</span>
              </button>
              <button
                type="button"
                class="btn btn-primary continue-btn"
                :disabled="hasTakenExam && blankCount !== null && blankCount < 0"
                @click="goToStep3"
              >
                <span>Devam Et</span>
                <AppIcon name="arrow-right" :size="15" />
              </button>
            </div>
          </div>

          <!-- STEP 3: OPTIONAL PROFILE CUSTOMIZATION -->
          <div v-else class="step-body">
            <div class="ob-profile-top">
              <div class="ob-avatar-block">
                <div class="ob-avatar-preview">
                  <img v-if="avatarUrl" :src="avatarUrl" alt="Profil fotoğrafı" class="ob-avatar-img" />
                  <span v-else class="ob-avatar-initials">{{ userInitials }}</span>
                </div>
                <div class="ob-avatar-meta">
                  <strong>Profil Fotoğrafı</strong>
                  <span>JPG, PNG veya WebP · İsteğe bağlı</span>
                  <div class="ob-avatar-btns">
                    <input
                      ref="avatarInputRef"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      class="hidden-file"
                      @change="handleAvatarChange"
                    />
                    <button type="button" class="btn btn-ghost btn-sm" @click="avatarInputRef?.click()">
                      <AppIcon name="camera" :size="13" />
                      <span>{{ avatarUrl ? 'Değiştir' : 'Fotoğraf Seç' }}</span>
                    </button>
                    <button
                      v-if="avatarUrl"
                      type="button"
                      class="btn btn-ghost btn-sm"
                      @click="avatarUrl = null"
                    >
                      Kaldır
                    </button>
                  </div>
                </div>
              </div>

              <div class="ob-daily-box">
                <label class="block-label" style="margin-bottom: 0.35rem;">Günlük Kelime Hedefi</label>
                <div class="daily-presets">
                  <button
                    v-for="g in dailyGoalPresets"
                    :key="g"
                    type="button"
                    class="daily-chip"
                    :class="{ active: Number(dailyGoal) === g }"
                    @click="dailyGoal = g"
                  >
                    {{ g }} kelime
                  </button>
                </div>
              </div>
            </div>

            <div class="ob-profile-fields">
              <div class="form-group">
                <label for="ob-study-note">Akademik Amaç / Hedef Kurum</label>
                <input
                  id="ob-study-note"
                  v-model="studyNote"
                  type="text"
                  maxlength="160"
                  class="form-input"
                  placeholder="Örn: Yüksek Lisans Başvurusu · Fen Bilimleri"
                />
              </div>

              <div class="form-group">
                <div class="label-inline">
                  <label for="ob-bio">Kısa Hakkımda / Motivasyon Notu</label>
                  <span class="char-counter">{{ bio.length }} / 400</span>
                </div>
                <textarea
                  id="ob-bio"
                  v-model="bio"
                  rows="3"
                  maxlength="400"
                  class="form-input ob-textarea"
                  placeholder="Hazırlık sürecinizde kendinize hatırlatmak istediğiniz kısa bir not..."
                ></textarea>
              </div>
            </div>

            <p v-if="errorMsg" class="error-msg" role="alert">{{ errorMsg }}</p>

            <div class="ob-footer ob-footer-step3">
              <button type="button" class="btn btn-ghost" :disabled="loading" @click="step = 2">
                <AppIcon name="arrow-left" :size="15" />
                <span>Geri</span>
              </button>

              <div class="ob-step3-actions">
                <button
                  type="button"
                  class="btn btn-ghost"
                  :disabled="loading"
                  @click="finishOnboarding(false)"
                >
                  <span>Şimdi Atla</span>
                </button>
                <button
                  type="button"
                  class="btn btn-primary continue-btn"
                  :disabled="loading"
                  @click="finishOnboarding(true)"
                >
                  <span>{{ loading ? 'Kaydediliyor...' : 'Kaydet ve Başla' }}</span>
                  <AppIcon v-if="!loading" name="check" :size="15" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.onboarding-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  padding-bottom: 4rem;
}

.ob-topbar {
  position: relative;
  z-index: 2;
  background: linear-gradient(180deg, rgba(22, 39, 32, 0.98) 0%, rgba(18, 32, 26, 0.97) 100%);
  border-bottom: 1px solid rgba(214, 200, 174, 0.22);
  box-shadow: 0 4px 18px rgba(16, 30, 24, 0.14);
}

.ob-topbar-inner {
  height: 58px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.ob-brand {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
}

.ob-logo {
  width: 29px;
  height: 29px;
}

.ob-logo svg {
  width: 100%;
  height: 100%;
}

.ob-brand-name {
  font-family: var(--font-display);
  font-size: 1.05rem;
  font-weight: 800;
  color: #f6f4ee;
}

.ob-topbar-right {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
}

.ob-user-chip {
  font-size: 0.8rem;
  font-weight: 600;
  color: rgba(246, 244, 238, 0.82);
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(214, 200, 174, 0.18);
}

.ob-theme-btn {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid rgba(214, 200, 174, 0.2);
  background: rgba(255, 255, 255, 0.07);
  color: #f6f4ee;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.15s ease;
}

.ob-theme-btn:hover {
  background: rgba(255, 255, 255, 0.14);
}

.onboarding-container {
  position: relative;
  z-index: 1;
  max-width: 820px;
  padding-top: 2.25rem;
  display: flex;
  flex-direction: column;
  gap: 1.35rem;
}

/* 3-Step Horizontal Rail */
.stepper-rail {
  padding: 0.65rem 1.15rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
}

.step-item {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  background: transparent;
  color: var(--text-muted);
  font-size: 0.82rem;
  font-weight: 600;
  padding: 0.3rem 0.45rem;
  border-radius: 8px;
  transition: color 0.15s ease;
  white-space: nowrap;
}

.step-item.active,
.step-item.done {
  color: var(--text-primary);
}

.step-item:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.step-label small {
  font-weight: 500;
  color: var(--text-muted);
  font-size: 0.74rem;
}

.step-num {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1.5px solid var(--border-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-mono);
  font-size: 0.73rem;
  font-weight: 700;
  flex-shrink: 0;
  transition: all 0.18s ease;
}

.step-item.active .step-num {
  background: #162922;
  border-color: #162922;
  color: #f6f4ee;
}

[data-theme="dark"] .step-item.active .step-num {
  background: #ece4d5;
  border-color: #ece4d5;
  color: #14241e;
}

.step-item.done .step-num {
  background: var(--bg-primary);
  border-color: #162922;
  color: #162922;
}

[data-theme="dark"] .step-item.done .step-num {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(214, 200, 174, 0.4);
  color: #f4f1ea;
}

.step-sep {
  flex: 1;
  height: 1px;
  background: var(--border);
  min-width: 18px;
}

.step-sep.filled {
  background: var(--border-strong);
}

/* Framed Studio Card */
.ob-studio-frame {
  padding: 6px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border);
  box-shadow: var(--card-shadow);
}

[data-theme="light"] .ob-studio-frame {
  background: rgba(255, 255, 255, 0.72);
  border-color: rgba(15, 23, 42, 0.09);
}

.ob-studio-card {
  border-radius: 15px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  overflow: hidden;
}

/* Signature Deep-Pine Header Band */
.ob-head-band {
  padding: 1.6rem 2rem;
  background: linear-gradient(155deg, #1a3128 0%, #13241d 100%);
  border-bottom: 1px solid rgba(214, 200, 174, 0.2);
  color: #f6f4ee;
}

.ob-kicker {
  font-family: var(--font-mono);
  font-size: 0.69rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  color: #d6c8ae;
  margin-bottom: 0.35rem;
}

.ob-head-band h1 {
  font-size: clamp(1.45rem, 3vw, 1.85rem);
  font-weight: 800;
  line-height: 1.2;
  margin-bottom: 0.35rem;
  color: #ffffff;
}

.ob-head-sub {
  font-size: 0.9rem;
  color: rgba(244, 241, 234, 0.78);
  line-height: 1.55;
  max-width: 620px;
}

.step-body {
  padding: 1.85rem 2rem 1.75rem;
  display: flex;
  flex-direction: column;
  gap: 1.45rem;
}

.section-block {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.block-label {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--text-secondary);
  letter-spacing: 0.01em;
}

.exam-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.95rem;
}

.exam-card,
.field-card {
  padding: 1.25rem 1.3rem;
  border-radius: 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  text-align: left;
  cursor: pointer;
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  transition: border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}

.exam-card:hover,
.field-card:hover {
  border-color: var(--border-strong);
}

.exam-card.selected,
.field-card.selected {
  border-color: #162922;
  background: var(--bg-elevated);
  box-shadow: 0 0 0 1px #162922;
}

[data-theme="dark"] .exam-card.selected,
[data-theme="dark"] .field-card.selected {
  border-color: #d6c8ae;
  box-shadow: 0 0 0 1px #d6c8ae;
}

.exam-card-top,
.field-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.3rem;
}

.exam-icon-wrap,
.field-icon-wrap {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

.field-icon-wrap {
  width: 34px;
  height: 34px;
}

.exam-icon-wrap.active,
.field-icon-wrap.active {
  background: #162922;
  border-color: #162922;
  color: #f6f4ee;
}

[data-theme="dark"] .exam-icon-wrap.active,
[data-theme="dark"] .field-icon-wrap.active {
  background: #ece4d5;
  border-color: #ece4d5;
  color: #14241e;
}

.check-indicator {
  width: 21px;
  height: 21px;
  border-radius: 50%;
  border: 1.5px solid var(--border-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #f6f4ee;
  flex-shrink: 0;
}

.check-indicator.small {
  width: 19px;
  height: 19px;
}

.check-indicator.active {
  background: #162922;
  border-color: #162922;
}

[data-theme="dark"] .check-indicator.active {
  background: #ece4d5;
  border-color: #ece4d5;
  color: #14241e;
}

.exam-card h3 {
  font-size: 1.12rem;
  font-weight: 800;
}

.exam-card p {
  font-size: 0.84rem;
  color: var(--text-secondary);
  line-height: 1.5;
  flex: 1;
}

.next-exam-chip {
  margin-top: 0.55rem;
  padding: 0.4rem 0.65rem;
  border-radius: 8px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  font-size: 0.75rem;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
}

.next-exam-chip strong {
  font-family: var(--font-mono);
  color: var(--text-primary);
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.8rem;
}

.field-card h4 {
  font-size: 0.94rem;
  font-weight: 700;
}

.field-card p {
  font-size: 0.78rem;
  color: var(--text-secondary);
  line-height: 1.45;
}

/* Target Panel */
.target-panel {
  padding: 1.25rem 1.35rem;
  border-radius: 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
}

.target-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.target-sub {
  display: block;
  font-size: 0.84rem;
  color: var(--text-secondary);
}

.target-sub strong {
  color: var(--text-primary);
}

.target-input-wrap {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.target-num-input {
  width: 84px;
  text-align: center;
  font-family: var(--font-mono);
  font-size: 1.05rem;
  font-weight: 700;
  padding: 0.45rem 0.55rem;
}

.target-unit {
  font-family: var(--font-mono);
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--text-muted);
}

.preset-row {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.45rem;
  margin-top: 0.45rem;
}

.preset-chip {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.14rem;
  padding: 0.55rem 0.35rem;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  transition: all 0.16s ease;
}

.preset-chip strong {
  font-family: var(--font-mono);
  font-size: 0.92rem;
  color: var(--text-primary);
}

.preset-chip span {
  font-size: 0.67rem;
  color: var(--text-muted);
  text-align: center;
  line-height: 1.2;
}

.preset-chip:hover {
  border-color: var(--border-strong);
}

.preset-chip.active {
  border-color: #162922;
  background: #162922;
}

.preset-chip.active strong,
.preset-chip.active span {
  color: #f6f4ee;
}

[data-theme="dark"] .preset-chip.active {
  border-color: #ece4d5;
  background: #ece4d5;
}

[data-theme="dark"] .preset-chip.active strong,
[data-theme="dark"] .preset-chip.active span {
  color: #14241e;
}

/* Step 2 Binary & History */
.binary-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;
}

.binary-card {
  padding: 1.2rem 1.25rem;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  color: var(--text-primary);
  transition: all 0.16s ease;
}

.binary-card:hover {
  border-color: var(--border-strong);
}

.binary-card.selected {
  border-color: #162922;
  background: var(--bg-elevated);
  box-shadow: 0 0 0 1px #162922;
}

[data-theme="dark"] .binary-card.selected {
  border-color: #d6c8ae;
  box-shadow: 0 0 0 1px #d6c8ae;
}

.binary-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
}

.binary-title {
  font-size: 0.94rem;
  font-weight: 700;
}

.binary-desc {
  font-size: 0.81rem;
  color: var(--text-secondary);
  line-height: 1.48;
}

.history-details {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  padding: 1.2rem 1.3rem;
  border-radius: 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
}

.mini-seg {
  display: inline-flex;
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  align-self: flex-start;
}

.seg-btn {
  padding: 0.4rem 1.05rem;
  border-radius: 7px;
  font-size: 0.83rem;
  font-weight: 700;
  color: var(--text-secondary);
  background: transparent;
}

.seg-btn.active {
  background: #162922;
  color: #f6f4ee;
}

[data-theme="dark"] .seg-btn.active {
  background: #ece4d5;
  color: #14241e;
}

.metrics-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.85rem;
}

.summary-hint {
  padding: 0.7rem 0.95rem;
  border-radius: 9px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  font-size: 0.83rem;
  color: var(--text-secondary);
}

.summary-hint strong {
  color: var(--text-primary);
}

.summary-hint.invalid {
  border-left: 3px solid var(--error);
  color: var(--text-primary);
}

/* Step 3 Optional Profile */
.ob-profile-top {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 1rem;
}

.ob-avatar-block,
.ob-daily-box {
  padding: 1.15rem 1.25rem;
  border-radius: 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
}

.ob-avatar-block {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.ob-avatar-preview {
  width: 64px;
  height: 64px;
  border-radius: 14px;
  overflow: hidden;
  background: linear-gradient(155deg, #1b3128 0%, #101d18 100%);
  color: #f6f4ee;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border: 1px solid var(--border-strong);
}

.ob-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ob-avatar-initials {
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 800;
}

.ob-avatar-meta {
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
}

.ob-avatar-meta strong {
  font-size: 0.9rem;
  color: var(--text-primary);
}

.ob-avatar-meta span {
  font-size: 0.76rem;
  color: var(--text-muted);
}

.ob-avatar-btns {
  display: flex;
  gap: 0.45rem;
  margin-top: 0.4rem;
  flex-wrap: wrap;
}

.hidden-file {
  display: none;
}

.daily-presets {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.45rem;
}

.daily-chip {
  padding: 0.5rem 0.65rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 0.78rem;
  font-weight: 600;
  transition: all 0.15s ease;
}

.daily-chip:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.daily-chip.active {
  background: #162922;
  border-color: #162922;
  color: #f6f4ee;
}

[data-theme="dark"] .daily-chip.active {
  background: #ece4d5;
  border-color: #ece4d5;
  color: #14241e;
}

.ob-profile-fields {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.label-inline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.char-counter {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--text-muted);
}

.ob-textarea {
  resize: vertical;
  min-height: 86px;
}

.error-msg {
  padding: 0.72rem 0.95rem;
  border-radius: 9px;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  border-left: 3px solid var(--error);
  color: var(--text-primary);
  font-size: 0.84rem;
}

.ob-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  padding-top: 1.15rem;
  border-top: 1px solid var(--border);
  flex-wrap: wrap;
}

.ob-step3-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
}

.continue-btn {
  min-width: 175px;
}

@media (max-width: 740px) {
  .onboarding-container {
    padding-top: 1.35rem;
  }

  .stepper-rail {
    padding: 0.55rem 0.75rem;
    gap: 0.35rem;
    overflow-x: auto;
  }

  .step-label small {
    display: none;
  }

  .ob-head-band,
  .step-body {
    padding: 1.35rem 1.2rem;
  }

  .exam-grid,
  .field-grid,
  .binary-grid,
  .metrics-row,
  .ob-profile-top {
    grid-template-columns: 1fr;
  }

  .preset-row {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .ob-footer {
    flex-direction: column-reverse;
    align-items: stretch;
  }

  .ob-step3-actions {
    width: 100%;
    flex-direction: column-reverse;
  }

  .ob-footer .btn {
    width: 100%;
  }
}
</style>
