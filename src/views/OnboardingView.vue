<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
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

const step = ref(1)
const selectedGoal = ref('')
const selectedField = ref('')
const targetScore = ref(70)

const hasTakenExam = ref(false)
const prevExamType = ref('yokdil')
const prevExamScore = ref('')
const prevExamCorrect = ref('')
const prevExamWrong = ref('')
const scoreManuallyEdited = ref(false)

const loading = ref(false)
const errorMsg = ref('')

const hasExistingGoal = computed(() => !!normalizeExamGoal(auth.user?.exam_goal))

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

async function saveProfile() {
  errorMsg.value = ''

  let scoreVal = null
  let correctVal = null
  let wrongVal = null

  if (hasTakenExam.value) {
    if (prevExamScore.value !== '' && prevExamScore.value !== null) {
      const parsed = Number(String(prevExamScore.value).replace(',', '.'))
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
        errorMsg.value = 'Aldığınız puan 0 ile 100 arasında olmalıdır.'
        return
      }
      scoreVal = parsed
    }

    if (prevExamCorrect.value !== '' && prevExamCorrect.value !== null) {
      const c = Number(prevExamCorrect.value)
      if (!Number.isInteger(c) || c < 0 || c > 80) {
        errorMsg.value = 'Doğru sayısı 0 ile 80 arasında tam sayı olmalıdır.'
        return
      }
      correctVal = c
    }

    if (prevExamWrong.value !== '' && prevExamWrong.value !== null) {
      const w = Number(prevExamWrong.value)
      if (!Number.isInteger(w) || w < 0 || w > 80) {
        errorMsg.value = 'Yanlış sayısı 0 ile 80 arasında tam sayı olmalıdır.'
        return
      }
      wrongVal = w
    }

    if (correctVal !== null && wrongVal !== null && correctVal + wrongVal > 80) {
      errorMsg.value = 'Doğru ve yanlış sayılarının toplamı 80 soruyu geçemez.'
      return
    }
  }

  loading.value = true
  try {
    await auth.updateProfile({
      examGoal: selectedGoal.value,
      examField: selectedGoal.value === 'yokdil' ? selectedField.value : null,
      targetScore: Number(targetScore.value),
      hasTakenExam: hasTakenExam.value,
      prevExamType: hasTakenExam.value ? prevExamType.value : null,
      prevExamScore: hasTakenExam.value ? scoreVal : null,
      prevExamCorrect: hasTakenExam.value ? correctVal : null,
      prevExamWrong: hasTakenExam.value ? wrongVal : null,
    })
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
    <div class="container onboarding-container">
      <div class="onboarding-header">
        <div class="stepper" role="tablist" aria-label="Kurulum Adımları">
          <button
            type="button"
            class="step-item"
            :class="{ active: step === 1, done: step > 1 }"
            @click="step = 1"
          >
            <span class="step-num">1</span>
            <span>Sınav ve Hedef</span>
          </button>
          <span class="step-line"></span>
          <button
            type="button"
            class="step-item"
            :class="{ active: step === 2 }"
            :disabled="!canProceedStep1"
            @click="canProceedStep1 && (step = 2)"
          >
            <span class="step-num">2</span>
            <span>Sınav Geçmişi</span>
          </button>
        </div>

        <h1>
          {{
            step === 1
              ? hasExistingGoal
                ? 'Sınav Profilinizi Güncelleyin'
                : 'Çalışma Hedefinizi Belirleyin'
              : 'Önceki Sınav Deneyiminiz'
          }}
        </h1>
        <p>
          {{
            step === 1
              ? 'Hazırlandığınız sınavı, varsa YÖKDİL alanınızı ve hedef puanınızı seçerek çalışma panelinizi kişiselleştirin.'
              : 'Daha önce sınava girdiyseniz mevcut puan ve doğru/yanlış bilgilerinize göre hedef fark analizi oluşturuyoruz.'
          }}
        </p>
      </div>

      <!-- STEP 1: EXAM, FIELD & TARGET SCORE -->
      <div v-if="step === 1" class="step-panel">
        <div class="section-block">
          <label class="block-label">1. Sınav Türü</label>
          <div class="exam-grid">
            <button
              v-for="exam in exams"
              :key="exam.id"
              type="button"
              class="exam-card glass-card"
              :class="{ selected: selectedGoal === exam.id }"
              @click="selectedGoal = exam.id"
            >
              <div class="exam-card-top">
                <div class="exam-icon-wrap" :class="{ active: selectedGoal === exam.id }">
                  <AppIcon :name="exam.icon" :size="20" />
                </div>
                <span class="check-indicator" :class="{ active: selectedGoal === exam.id }">
                  <AppIcon v-if="selectedGoal === exam.id" name="check" :size="13" :stroke-width="2.6" />
                </span>
              </div>
              <h3>{{ exam.name }}</h3>
              <p>{{ exam.desc }}</p>
              <div v-if="exam.nextExam" class="next-exam-chip">
                <AppIcon name="calendar" :size="13" />
                <span>Sıradaki: <strong>{{ exam.nextExam.label }}</strong> ({{ exam.nextExam.formattedDate }})</span>
              </div>
            </button>
          </div>
        </div>

        <!-- YÖKDİL Field Selector -->
        <Transition name="fade">
          <div v-if="selectedGoal === 'yokdil'" class="section-block">
            <label class="block-label">2. YÖKDİL Alanı</label>
            <div class="field-grid">
              <button
                v-for="field in YOKDIL_FIELDS"
                :key="field.id"
                type="button"
                class="field-card glass-card"
                :class="{ selected: selectedField === field.id }"
                @click="selectedField = field.id"
              >
                <div class="field-top">
                  <div class="field-icon-wrap" :class="{ active: selectedField === field.id }">
                    <AppIcon :name="field.icon" :size="18" />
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
        <div class="section-block glass-card target-card">
          <div class="target-header">
            <div>
              <label class="block-label" style="margin-bottom: 0.2rem;">
                {{ selectedGoal === 'yokdil' ? '3. Hedef Puanınız' : '2. Hedef Puanınız' }}
              </label>
              <span class="target-sub">
                ÖSYM puanlamasına göre <strong>{{ targetScore }} puan</strong> için en az
                <strong>{{ requiredCorrectForTarget }} / 80 doğru</strong> gerekir (yanlış doğruyu götürmez).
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

        <p v-if="errorMsg" class="error-msg onboarding-error" role="alert">{{ errorMsg }}</p>

        <div class="onboarding-actions">
          <button
            v-if="hasExistingGoal"
            type="button"
            class="btn btn-ghost btn-lg"
            @click="router.push('/dashboard')"
          >
            <AppIcon name="arrow-left" :size="16" />
            <span>Vazgeç</span>
          </button>
          <button
            type="button"
            class="btn btn-primary btn-lg continue-btn"
            :disabled="!canProceedStep1"
            @click="goToStep2"
          >
            <span>Devam Et</span>
            <AppIcon name="arrow-right" :size="16" />
          </button>
        </div>
      </div>

      <!-- STEP 2: PRIOR EXAM HISTORY -->
      <div v-else class="step-panel">
        <div class="section-block glass-card history-card">
          <label class="block-label">Daha önce YÖKDİL veya YDS sınavına girdiniz mi?</label>
          <div class="binary-grid">
            <button
              type="button"
              class="binary-card"
              :class="{ selected: !hasTakenExam }"
              @click="hasTakenExam = false"
            >
              <span class="binary-title">Hayır, ilk kez hazırlanıyorum</span>
              <span class="binary-desc">Temelden hedef puana göre çalışma planı başlatılır.</span>
            </button>
            <button
              type="button"
              class="binary-card"
              :class="{ selected: hasTakenExam }"
              @click="hasTakenExam = true"
            >
              <span class="binary-title">Evet, daha önce sınava girdim</span>
              <span class="binary-desc">Önceki sonucunuza göre hedef fark analizi hesaplanır.</span>
            </button>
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
                  <label for="prev-correct">Doğru Sayısı (0–80)</label>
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
                  <label for="prev-wrong">Yanlış Sayısı (0–80)</label>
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
                  <label for="prev-score">Aldığınız Puan (0–100)</label>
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
        </div>

        <p v-if="errorMsg" class="error-msg onboarding-error" role="alert">{{ errorMsg }}</p>

        <div class="onboarding-actions">
          <button type="button" class="btn btn-ghost btn-lg" @click="step = 1">
            <AppIcon name="arrow-left" :size="16" />
            <span>Geri</span>
          </button>
          <button
            type="button"
            class="btn btn-primary btn-lg continue-btn"
            :disabled="loading || (hasTakenExam && blankCount !== null && blankCount < 0)"
            @click="saveProfile"
          >
            <span>{{ loading ? 'Kaydediliyor...' : hasExistingGoal ? 'Profili Güncelle' : 'Kaydet ve Başla' }}</span>
            <AppIcon v-if="!loading" name="check" :size="16" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.onboarding-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 3.5rem 0 4rem;
}

.onboarding-container {
  max-width: 780px;
}

.onboarding-header {
  text-align: center;
  margin-bottom: 2rem;
}

.stepper {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
}

.step-item {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  background: transparent;
  color: var(--text-muted);
  font-size: 0.825rem;
  font-weight: 600;
  padding: 0.25rem 0.5rem;
  border-radius: 999px;
}

.step-item.active,
.step-item.done {
  color: var(--text-primary);
}

.step-item:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.step-num {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1.5px solid var(--border-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 700;
}

.step-item.active .step-num {
  background: var(--btn-primary-bg);
  border-color: var(--btn-primary-border);
  color: var(--btn-primary-text);
}

.step-item.done .step-num {
  background: rgba(16, 185, 129, 0.16);
  border-color: var(--success);
  color: var(--success);
}

.step-line {
  width: 36px;
  height: 1px;
  background: var(--border-strong);
}

.onboarding-header h1 {
  font-size: clamp(1.65rem, 4vw, 2.1rem);
  font-weight: 800;
  margin-bottom: 0.55rem;
}

.onboarding-header p {
  color: var(--text-secondary);
  font-size: 0.95rem;
  max-width: 580px;
  margin: 0 auto;
  line-height: 1.6;
}

.step-panel {
  display: flex;
  flex-direction: column;
  gap: 1.35rem;
}

.section-block {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.block-label {
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--text-secondary);
  letter-spacing: 0.01em;
}

.exam-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.exam-card {
  padding: 1.45rem;
  text-align: left;
  cursor: pointer;
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.exam-card.selected,
.field-card.selected {
  border-color: var(--text-primary);
  background: var(--bg-elevated);
  box-shadow: 0 0 0 1px var(--text-primary);
}

.exam-card-top,
.field-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.4rem;
}

.exam-icon-wrap,
.field-icon-wrap {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: rgba(148, 163, 184, 0.1);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
}

.field-icon-wrap {
  width: 36px;
  height: 36px;
}

.exam-icon-wrap.active,
.field-icon-wrap.active {
  background: var(--btn-primary-bg);
  border-color: var(--btn-primary-border);
  color: var(--btn-primary-text);
}

.check-indicator {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1.5px solid var(--border-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--btn-primary-text);
}

.check-indicator.small {
  width: 19px;
  height: 19px;
}

.check-indicator.active {
  background: var(--btn-primary-bg);
  border-color: var(--btn-primary-border);
}

.exam-card h3 {
  font-size: 1.2rem;
  font-weight: 800;
}

.exam-card p {
  font-size: 0.85rem;
  color: var(--text-secondary);
  line-height: 1.5;
  flex: 1;
}

.next-exam-chip {
  margin-top: 0.65rem;
  padding: 0.42rem 0.7rem;
  border-radius: 8px;
  background: rgba(148, 163, 184, 0.08);
  border: 1px solid var(--border);
  font-size: 0.76rem;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.next-exam-chip strong {
  color: var(--text-primary);
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.85rem;
}

.field-card {
  padding: 1.15rem;
  text-align: left;
  cursor: pointer;
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.field-card h4 {
  font-size: 0.975rem;
  font-weight: 700;
}

.field-card p {
  font-size: 0.79rem;
  color: var(--text-secondary);
  line-height: 1.45;
}

.target-card,
.history-card {
  padding: 1.45rem;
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
  width: 86px;
  text-align: center;
  font-size: 1.1rem;
  font-weight: 800;
  padding: 0.5rem 0.6rem;
}

.target-unit {
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--text-muted);
}

.preset-row {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.preset-chip {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.15rem;
  padding: 0.55rem 0.4rem;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  transition: all 0.2s ease;
}

.preset-chip strong {
  font-size: 0.95rem;
  color: var(--text-primary);
}

.preset-chip span {
  font-size: 0.68rem;
  color: var(--text-muted);
  text-align: center;
  line-height: 1.2;
}

.preset-chip:hover {
  border-color: var(--border-strong);
  background: rgba(148, 163, 184, 0.06);
}

.preset-chip.active {
  border-color: var(--btn-primary-border);
  background: var(--btn-primary-bg);
}

.preset-chip.active strong,
.preset-chip.active span {
  color: var(--btn-primary-text);
}

.binary-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.85rem;
}

.binary-card {
  padding: 1.15rem;
  border-radius: 11px;
  border: 1px solid var(--border);
  background: rgba(148, 163, 184, 0.04);
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  color: var(--text-primary);
  transition: all 0.2s ease;
}

.binary-card:hover {
  border-color: var(--border-strong);
}

.binary-card.selected {
  border-color: var(--text-primary);
  background: var(--bg-elevated);
  box-shadow: 0 0 0 1px var(--text-primary);
}

.binary-title {
  font-size: 0.95rem;
  font-weight: 700;
}

.binary-desc {
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.history-details {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
  padding-top: 1.15rem;
  margin-top: 0.5rem;
  border-top: 1px solid var(--border);
}

.mini-seg {
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: rgba(148, 163, 184, 0.06);
  align-self: flex-start;
}

.seg-btn {
  padding: 0.42rem 1.1rem;
  border-radius: 7px;
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--text-secondary);
  background: transparent;
}

.seg-btn.active {
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
}

.metrics-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.85rem;
}

.summary-hint {
  padding: 0.65rem 0.9rem;
  border-radius: 9px;
  background: rgba(148, 163, 184, 0.08);
  border: 1px solid var(--border);
  font-size: 0.83rem;
  color: var(--text-secondary);
}

.summary-hint strong {
  color: var(--text-primary);
}

.summary-hint.invalid {
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.35);
  color: var(--error);
}

.onboarding-error {
  text-align: center;
}

.onboarding-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.85rem;
  margin-top: 0.25rem;
  flex-wrap: wrap;
}

.continue-btn {
  min-width: 210px;
}

@media (max-width: 720px) {
  .exam-grid,
  .field-grid,
  .binary-grid,
  .metrics-row {
    grid-template-columns: 1fr;
  }

  .preset-row {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .onboarding-actions {
    flex-direction: column-reverse;
  }

  .onboarding-actions .btn {
    width: 100%;
  }
}
</style>
