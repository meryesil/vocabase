<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useStudyTimerStore, TIMER_MODES, SOUNDS } from '@/stores/studyTimer.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'

const router = useRouter()
const studyTimer = useStudyTimerStore()

const zenMode = ref(false)
const toast = ref({ text: '', type: 'success' })
let toastTimer = null

function showToast(text, type = 'success') {
  toast.value = { text, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = { text: '', type: 'success' }
  }, 4200)
}

watch(
  () => studyTimer.lastEventMessage.id,
  (id) => {
    if (!id || !studyTimer.lastEventMessage.text) return
    showToast(studyTimer.lastEventMessage.text, studyTimer.lastEventMessage.type)
  }
)

const ringCircumference = 2 * Math.PI * 86

const ringDashOffset = computed(() => {
  if (studyTimer.activeTimerMode === 'stopwatch') {
    const cycle = (studyTimer.elapsedSeconds % 3600) / 3600
    return ringCircumference * (1 - cycle)
  }
  const total = studyTimer.activeTargetMinutes * 60 || 1
  const progress = Math.min(1, Math.max(0, (total - studyTimer.remainingSeconds) / total))
  return ringCircumference * (1 - progress)
})

const last7DaysBars = computed(() => {
  const map = new Map()
  for (const row of studyTimer.summary.dailyMinutes || []) {
    map.set(row.day, Number(row.minutes) || 0)
  }

  const days = []
  const today = new Date()
  const dayNames = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct']
  let maxMins = 30

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const mins = map.get(iso) || 0
    if (mins > maxMins) maxMins = mins
    days.push({
      iso,
      label: dayNames[d.getDay()],
      minutes: mins,
      isToday: i === 0,
    })
  }

  return days.map((item) => ({
    ...item,
    heightPct: item.minutes > 0 ? Math.max(16, Math.round((item.minutes / maxMins) * 100)) : 8,
  }))
})

function formatDuration(mins) {
  const m = Number(mins) || 0
  if (m < 60) return `${m} dk`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r > 0 ? `${h} sa ${r} dk` : `${h} saat`
}

onMounted(() => {
  studyTimer.fetchSummary()
})

onUnmounted(() => {
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <div class="page study-room-page" :class="{ 'zen-active': zenMode }">
    <AppNavbar v-if="!zenMode" />

    <Transition name="fade">
      <div v-if="toast.text" class="toast-banner" :class="toast.type" role="status">
        <AppIcon :name="toast.type === 'error' ? 'alert' : 'check-circle'" :size="16" />
        <span>{{ toast.text }}</span>
        <button type="button" class="toast-close" aria-label="Kapat" @click="toast.text = ''">
          <AppIcon name="x" :size="14" />
        </button>
      </div>
    </Transition>

    <div class="container study-content">
      <!-- Editorial Header -->
      <header class="study-header">
        <div>
          <p class="study-kicker">ETÜT &amp; ODAK STÜDYOSU</p>
          <h1>Çalışma Odası</h1>
        </div>

        <div class="study-head-actions">
          <div class="today-pill">
            <AppIcon name="clock" :size="14" class="tp-ic" />
            <span>Bugün <strong>{{ formatDuration(studyTimer.summary.todayMinutes) }}</strong></span>
            <span class="tp-sep">·</span>
            <span>Bu hafta <strong>{{ formatDuration(studyTimer.summary.weekMinutes) }}</strong></span>
          </div>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            @click="zenMode = !zenMode"
            :title="zenMode ? 'Normal Görünüme Dön' : 'Dikkat Dağıtmayan Odak Modu'"
          >
            <AppIcon :name="zenMode ? 'minimize' : 'maximize'" :size="14" />
            <span>{{ zenMode ? 'Odaktan Çık' : 'Odak Modu' }}</span>
          </button>
        </div>
      </header>

      <!-- FIXED TWO-COLUMN STUDIO DECK (Never Stretches Vertically) -->
      <section class="top-deck">
        <!-- Left: Serene Botanical Sage-Mist Focus Cockpit -->
        <div class="cockpit-frame">
          <div class="cockpit-card">
            <!-- Visual Ring Column -->
            <div class="cockpit-ring-col">
              <div class="clock-stage">
                <svg class="clock-ring" viewBox="0 0 200 200" aria-hidden="true">
                  <circle class="ring-track" cx="100" cy="100" r="86" />
                  <circle
                    class="ring-progress"
                    cx="100"
                    cy="100"
                    r="86"
                    :stroke-dasharray="ringCircumference"
                    :stroke-dashoffset="ringDashOffset"
                  />
                </svg>
                <div class="clock-center">
                  <span class="clock-status">
                    <span v-if="studyTimer.isRunning" class="status-dot"></span>
                    <span>{{ studyTimer.isRunning ? 'ODAKTA' : studyTimer.currentModeMeta.label.toUpperCase() }}</span>
                  </span>
                  <div class="clock-digits" :class="{ 'has-hours': studyTimer.hasHours }" aria-live="off">
                    {{ studyTimer.timerDisplay }}
                  </div>
                  <span v-if="studyTimer.elapsedWholeMinutes > 0" class="clock-elapsed">
                    {{ studyTimer.elapsedWholeMinutes }} dk geçti
                  </span>
                  <span v-else class="clock-elapsed muted">
                    {{
                      studyTimer.activeTimerMode === 'stopwatch'
                        ? 'Serbest akış'
                        : `${studyTimer.activeTargetMinutes} dk hedef`
                    }}
                  </span>
                </div>
              </div>
            </div>

            <!-- Controls Column -->
            <div class="cockpit-ctrl-col">
              <div class="timer-mode-tabs" role="tablist" aria-label="Etüt Modları">
                <button
                  v-for="m in TIMER_MODES"
                  :key="m.id"
                  type="button"
                  role="tab"
                  class="tm-btn"
                  :class="{ active: studyTimer.activeTimerMode === m.id }"
                  :aria-selected="studyTimer.activeTimerMode === m.id"
                  @click="studyTimer.selectTimerMode(m.id)"
                >
                  {{ m.label }}
                </button>
              </div>

              <!-- Minimal Single-Row Duration Slider & Editable Minutes -->
              <div
                v-if="studyTimer.activeTimerMode !== 'stopwatch'"
                class="duration-bar"
                :class="{ locked: studyTimer.isRunning }"
              >
                <div class="db-head">
                  <span class="db-label">Etüt Süresi</span>
                  <div class="db-controls">
                    <button
                      type="button"
                      class="db-step"
                      :disabled="studyTimer.isRunning || studyTimer.activeTargetMinutes <= 1"
                      aria-label="5 dakika azalt"
                      @click="studyTimer.stepDuration(-5)"
                    >
                      −
                    </button>
                    <label class="db-value-wrap">
                      <input
                        type="number"
                        :value="studyTimer.activeTargetMinutes"
                        min="1"
                        :max="studyTimer.activeTimerMode === 'short_break' ? 60 : 180"
                        :disabled="studyTimer.isRunning"
                        class="dur-num-input"
                        aria-label="Etüt süresi (dakika)"
                        @change="studyTimer.setCustomDuration($event.target.value)"
                      />
                      <span class="dur-unit">dk</span>
                    </label>
                    <button
                      type="button"
                      class="db-step"
                      :disabled="
                        studyTimer.isRunning ||
                        studyTimer.activeTargetMinutes >= (studyTimer.activeTimerMode === 'short_break' ? 60 : 180)
                      "
                      aria-label="5 dakika artır"
                      @click="studyTimer.stepDuration(5)"
                    >
                      +
                    </button>
                  </div>
                </div>

                <input
                  type="range"
                  :min="studyTimer.sliderMinMinutes"
                  :max="studyTimer.sliderMaxMinutes"
                  :step="studyTimer.activeTimerMode === 'short_break' ? 1 : 5"
                  :value="
                    Math.min(
                      studyTimer.sliderMaxMinutes,
                      Math.max(studyTimer.sliderMinMinutes, studyTimer.activeTargetMinutes)
                    )
                  "
                  :disabled="studyTimer.isRunning"
                  class="dur-slider"
                  aria-label="Süre kaydırıcısı"
                  @input="studyTimer.setCustomDuration($event.target.value)"
                />
              </div>

              <div v-else class="stopwatch-note">
                Uzun ders kayıtları ve serbest okumalar için süreyi ileri sayar; bitirdiğinizde tek tıkla kaydedebilirsiniz.
              </div>

              <input
                v-model="studyTimer.focusTopic"
                type="text"
                class="topic-input"
                maxlength="160"
                placeholder="Şu an ne çalışıyorsun? (Örn: YÖKDİL Ders Kaydı #4)"
                aria-label="Çalışma konusu"
              />

              <div class="timer-controls">
                <button
                  type="button"
                  class="tc-icon-btn"
                  title="Sıfırla"
                  aria-label="Sayacı Sıfırla"
                  @click="studyTimer.resetTimer()"
                >
                  <AppIcon name="refresh" :size="15" />
                </button>

                <button type="button" class="tc-main-btn" @click="studyTimer.toggleTimer()">
                  <AppIcon :name="studyTimer.isRunning ? 'pause' : 'play'" :size="14" />
                  <span>
                    {{
                      studyTimer.isRunning
                        ? 'Duraklat'
                        : studyTimer.elapsedSeconds > 0
                          ? 'Devam Et'
                          : 'Etüde Başla'
                    }}
                  </span>
                </button>

                <button
                  type="button"
                  class="tc-save-btn"
                  :disabled="studyTimer.savingSession || studyTimer.elapsedSeconds < 30"
                  title="Geçen etüt süresini kaydet"
                  @click="studyTimer.logStudySession(null)"
                >
                  <AppIcon name="check" :size="14" />
                  <span>Kaydet</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Right: Ambient Soundscape Mixer + Compact 7-Day Rhythm -->
        <div class="ambient-card glass-card">
          <div class="panel-head">
            <div>
              <span class="panel-kicker">ORTAM SESLERİ</span>
              <h3>Atmosfer Mikseri</h3>
            </div>
            <button
              v-if="studyTimer.anySoundPlaying"
              type="button"
              class="mute-all-btn"
              @click="studyTimer.muteAllSounds()"
            >
              <AppIcon name="volume-x" :size="13" />
              <span>Sustur</span>
            </button>
          </div>

          <div class="sound-grid">
            <div
              v-for="s in SOUNDS"
              :key="s.id"
              class="sound-tile"
              :class="{ active: studyTimer.activeSounds[s.id] }"
            >
              <button type="button" class="sound-toggle-area" @click="studyTimer.toggleSound(s.id)">
                <div class="st-top">
                  <span class="st-icon">
                    <AppIcon :name="s.icon" :size="16" />
                  </span>
                  <div v-if="studyTimer.activeSounds[s.id]" class="sound-bars" aria-hidden="true">
                    <span></span><span></span><span></span>
                  </div>
                </div>
                <strong>{{ s.label }}</strong>
                <span class="st-desc">{{ s.desc }}</span>
              </button>

              <div v-if="studyTimer.activeSounds[s.id]" class="sound-vol-row">
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.05"
                  :value="studyTimer.soundVolumes[s.id]"
                  class="clean-range"
                  :aria-label="`${s.label} ses seviyesi`"
                  @input="studyTimer.updateSoundVolume(s.id, $event.target.value)"
                />
              </div>
            </div>
          </div>

          <div class="master-vol-bar">
            <AppIcon :name="studyTimer.masterVolume > 0 ? 'volume' : 'volume-x'" :size="14" class="mv-ic" />
            <span class="mv-lbl">Ana Ses</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              :value="studyTimer.masterVolume"
              class="clean-range mv-range"
              aria-label="Ana ses seviyesi"
              @input="studyTimer.updateMasterVolume($event.target.value)"
            />
            <span class="mv-pct">%{{ Math.round(studyTimer.masterVolume * 100) }}</span>
          </div>

          <!-- Integrated Compact 7-Day Study Strip -->
          <div class="rhythm-strip">
            <div class="rs-meta">
              <span class="rs-title">Son 7 Gün</span>
              <span class="rs-stat">{{ studyTimer.summary.totalSessions }} tamamlanan oturum</span>
            </div>
            <div class="week-bars" aria-label="Son 7 günlük etüt grafiği">
              <div
                v-for="bar in last7DaysBars"
                :key="bar.iso"
                class="wb-col"
                :title="`${bar.iso}: ${bar.minutes} dk`"
              >
                <div class="wb-track">
                  <div
                    class="wb-fill"
                    :class="{ today: bar.isToday, empty: bar.minutes === 0 }"
                    :style="{ height: `${bar.heightPct}%` }"
                  ></div>
                </div>
                <span class="wb-lbl" :class="{ today: bar.isToday }">{{ bar.label }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- SLIM LINK BAR TO DEDICATED NOTES WORKSPACE -->
      <section class="notes-bridge glass-card">
        <div class="nb-left">
          <div class="nb-icon">
            <AppIcon name="file-text" :size="19" />
          </div>
          <div>
            <h3>Ders Notlarım ve PDF Arşivi</h3>
            <p>
              Kurs kayıtlarınızı, günlük ders notlarınızı ve PDF dosyalarınızı ayrı defterinizde tutun; not alırken etüt sayacınız ve ortam sesleriniz arka planda kesintisiz devam eder.
            </p>
          </div>
        </div>
        <button type="button" class="btn btn-primary" @click="router.push('/notes')">
          <span>Not Defterine Geç</span>
          <AppIcon name="arrow-right" :size="15" />
        </button>
      </section>
    </div>
  </div>
</template>

<style scoped>
.study-content {
  padding: 2rem 1.5rem 4.5rem;
  max-width: 1160px;
}

.zen-active .study-content {
  padding-top: 2.25rem;
}

.toast-banner {
  position: fixed;
  top: 72px;
  right: 20px;
  z-index: 10050;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.8rem 1.1rem;
  border-radius: 10px;
  font-size: 0.875rem;
  font-weight: 600;
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  border-left: 3px solid var(--success);
  color: var(--text-primary);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
  max-width: min(440px, calc(100vw - 32px));
}

.toast-banner.error {
  border-left-color: var(--error);
}

.toast-close {
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  margin-left: auto;
}

/* Header */
.study-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.45rem;
  flex-wrap: wrap;
}

.study-kicker,
.panel-kicker {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.09em;
  color: var(--text-muted);
  margin-bottom: 0.22rem;
}

.study-header h1 {
  font-size: clamp(1.55rem, 3vw, 1.95rem);
  font-weight: 800;
  line-height: 1.15;
}

.study-head-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.today-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.48rem;
  padding: 0.45rem 0.85rem;
  border-radius: 9px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  font-size: 0.82rem;
  color: var(--text-secondary);
}

.today-pill strong {
  font-family: var(--font-mono);
  color: var(--text-primary);
}

.tp-sep {
  color: var(--border-strong);
}

.tp-ic {
  color: var(--text-muted);
}

/* FIXED EQUAL-HEIGHT TWO-COLUMN STUDIO DECK */
.top-deck {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(320px, 0.95fr);
  gap: 1.25rem;
  align-items: stretch;
  margin-bottom: 1.35rem;
}

/* Left: Serene Botanical Sage-Mist Focus Cockpit */
.cockpit-frame {
  padding: 5px;
  border-radius: 20px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  box-shadow: var(--card-shadow);
  display: flex;
}

.cockpit-card {
  width: 100%;
  border-radius: 15px;
  background: linear-gradient(155deg, #f4f0e8 0%, #eae3d6 100%);
  border: 1px solid #dcd3c3;
  color: #17221d;
  padding: 1.5rem 1.6rem;
  display: grid;
  grid-template-columns: 204px minmax(0, 1fr);
  gap: 1.55rem;
  align-items: center;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.88);
}

[data-theme="dark"] .cockpit-card {
  background: linear-gradient(155deg, #1b1a17 0%, #141311 100%);
  border-color: rgba(214, 200, 174, 0.2);
  color: #f4f1ea;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.cockpit-ring-col {
  display: flex;
  align-items: center;
  justify-content: center;
}

.clock-stage {
  position: relative;
  width: 198px;
  height: 198px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #fcfbf8;
  box-shadow:
    inset 0 1px 3px rgba(28, 24, 18, 0.05),
    0 2px 10px rgba(28, 24, 18, 0.06);
}

[data-theme="dark"] .clock-stage {
  background: rgba(255, 255, 255, 0.04);
  box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.35);
}

.clock-ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.ring-track {
  fill: none;
  stroke: rgba(28, 24, 18, 0.1);
  stroke-width: 4.5;
}

[data-theme="dark"] .ring-track {
  stroke: rgba(214, 200, 174, 0.14);
}

.ring-progress {
  fill: none;
  stroke: #162922;
  stroke-width: 4.5;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.55s ease;
}

[data-theme="dark"] .ring-progress {
  stroke: #d6c8ae;
}

.clock-center {
  position: relative;
  z-index: 1;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.28rem;
  padding: 0 0.75rem;
}

.clock-status {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-family: var(--font-mono);
  font-size: 0.61rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #635b4e;
}

[data-theme="dark"] .clock-status {
  color: #c6b9a1;
}

.status-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #162922;
}

[data-theme="dark"] .status-dot {
  background: #d6c8ae;
}

.clock-digits {
  font-family: var(--font-mono);
  font-size: 2.05rem;
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.02em;
  color: #16241e;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

[data-theme="dark"] .clock-digits {
  color: #f6f3ec;
}

.clock-digits.has-hours {
  font-size: 1.5rem;
  letter-spacing: -0.03em;
}

.clock-elapsed {
  font-family: var(--font-mono);
  font-size: 0.69rem;
  color: #6b6356;
}

[data-theme="dark"] .clock-elapsed {
  color: #b7ae9c;
}

.clock-elapsed.muted {
  color: #82796a;
}

[data-theme="dark"] .clock-elapsed.muted {
  color: #8f8676;
}

.cockpit-ctrl-col {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  min-width: 0;
}

.timer-mode-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background: rgba(28, 24, 18, 0.065);
  border: 1px solid rgba(28, 24, 18, 0.08);
}

[data-theme="dark"] .timer-mode-tabs {
  background: rgba(255, 255, 255, 0.045);
  border-color: rgba(214, 200, 174, 0.14);
}

.tm-btn {
  padding: 0.42rem 0.25rem;
  border-radius: 6px;
  background: transparent;
  color: #635b4e;
  font-size: 0.76rem;
  font-weight: 600;
  transition: all 0.16s ease;
  white-space: nowrap;
}

[data-theme="dark"] .tm-btn {
  color: #a69d8c;
}

.tm-btn:hover {
  color: #16241e;
}

[data-theme="dark"] .tm-btn:hover {
  color: #f6f3ec;
}

.tm-btn.active {
  background: #fcfbf8;
  color: #16241e;
  box-shadow: 0 1px 3px rgba(28, 24, 18, 0.12);
}

[data-theme="dark"] .tm-btn.active {
  background: rgba(214, 200, 174, 0.16);
  color: #f6f3ec;
  box-shadow: none;
}

.duration-bar {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 0.72rem 0.9rem;
  border-radius: 10px;
  background: #fcfbf8;
  border: 1px solid #e2dacb;
  transition: opacity 0.2s ease;
}

[data-theme="dark"] .duration-bar {
  background: rgba(255, 255, 255, 0.045);
  border-color: rgba(214, 200, 174, 0.14);
}

.duration-bar.locked {
  opacity: 0.48;
}

.db-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.db-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: #5b5448;
}

[data-theme="dark"] .db-label {
  color: #b7ae9c;
}

.db-controls {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.db-step {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background: #f2ede3;
  border: 1px solid #dbd1bf;
  color: #17221d;
  font-family: var(--font-mono);
  font-size: 0.85rem;
  font-weight: 600;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

[data-theme="dark"] .db-step {
  background: rgba(214, 200, 174, 0.09);
  border-color: rgba(214, 200, 174, 0.18);
  color: #f4f1ea;
}

.db-step:hover:not(:disabled) {
  border-color: #162922;
}

.db-step:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.db-value-wrap {
  display: inline-flex;
  align-items: baseline;
  gap: 0.18rem;
  padding: 0.12rem 0.45rem;
  border-radius: 6px;
  background: #f2ede3;
  border: 1px solid #dbd1bf;
}

[data-theme="dark"] .db-value-wrap {
  background: rgba(214, 200, 174, 0.09);
  border-color: rgba(214, 200, 174, 0.18);
}

.dur-num-input {
  width: 36px;
  background: transparent;
  border: none;
  color: #16241e;
  font-family: var(--font-mono);
  font-size: 0.88rem;
  font-weight: 700;
  text-align: right;
  appearance: textfield;
}

[data-theme="dark"] .dur-num-input {
  color: #f6f3ec;
}

.dur-num-input::-webkit-inner-spin-button,
.dur-num-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.dur-unit {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  color: #756d5f;
}

[data-theme="dark"] .dur-unit {
  color: #a69d8c;
}

.dur-slider {
  width: 100%;
  height: 4px;
  accent-color: #162922;
  cursor: pointer;
}

[data-theme="dark"] .dur-slider {
  accent-color: #d6c8ae;
}

.dur-slider:disabled {
  cursor: not-allowed;
}

.stopwatch-note {
  font-size: 0.8rem;
  line-height: 1.5;
  color: #5b5448;
  padding: 0.65rem 0.85rem;
  border-radius: 8px;
  background: #fcfbf8;
  border: 1px solid #e2dacb;
}

[data-theme="dark"] .stopwatch-note {
  color: #b7ae9c;
  background: rgba(255, 255, 255, 0.045);
  border-color: rgba(214, 200, 174, 0.14);
}

.topic-input {
  width: 100%;
  padding: 0.6rem 0.85rem;
  border-radius: 9px;
  background: #fcfbf8;
  border: 1px solid #dfd6c6;
  color: #16241e;
  font-size: 0.84rem;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

[data-theme="dark"] .topic-input {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(214, 200, 174, 0.16);
  color: #f6f3ec;
}

.topic-input::placeholder {
  color: #8c8373;
}

.topic-input:focus {
  border-color: #162922;
  background: #ffffff;
}

[data-theme="dark"] .topic-input:focus {
  border-color: rgba(214, 200, 174, 0.45);
  background: rgba(255, 255, 255, 0.08);
}

.timer-controls {
  display: grid;
  grid-template-columns: 42px 1fr auto;
  gap: 0.5rem;
  align-items: center;
}

.tc-icon-btn,
.tc-save-btn {
  height: 40px;
  padding: 0 0.82rem;
  border-radius: 9px;
  background: #fcfbf8;
  border: 1px solid #dbd1bf;
  color: #3d382f;
  font-size: 0.8rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  transition: all 0.15s ease;
}

[data-theme="dark"] .tc-icon-btn,
[data-theme="dark"] .tc-save-btn {
  background: rgba(214, 200, 174, 0.09);
  border-color: rgba(214, 200, 174, 0.18);
  color: #dfd6c6;
}

.tc-icon-btn {
  padding: 0;
}

.tc-icon-btn:hover,
.tc-save-btn:hover:not(:disabled) {
  border-color: #162922;
  background: #ffffff;
  color: #16241e;
}

[data-theme="dark"] .tc-icon-btn:hover,
[data-theme="dark"] .tc-save-btn:hover:not(:disabled) {
  background: rgba(214, 200, 174, 0.18);
  color: #ffffff;
}

.tc-save-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.tc-main-btn {
  height: 40px;
  padding: 0 1rem;
  border-radius: 9px;
  background: linear-gradient(180deg, #1b342a 0%, #13241d 100%);
  color: #f6f4ee;
  border: 1px solid #13241d;
  font-family: var(--font-display);
  font-size: 0.86rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 6px 16px -6px rgba(19, 36, 29, 0.45);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

[data-theme="dark"] .tc-main-btn {
  background: linear-gradient(180deg, #f4efe4 0%, #e1d6c1 100%);
  color: #14241e;
  border-color: rgba(244, 239, 228, 0.85);
}

.tc-main-btn:hover {
  transform: translateY(-1px);
}

/* Right: Ambient Soundscape & Weekly Strip */
.ambient-card {
  padding: 1.25rem 1.35rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.85rem;
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.panel-head h3 {
  font-size: 1rem;
  font-weight: 700;
}

.mute-all-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.28rem 0.6rem;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  color: var(--text-secondary);
  font-size: 0.75rem;
  font-weight: 600;
}

.mute-all-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.sound-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.55rem;
}

.sound-tile {
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  overflow: hidden;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.sound-tile.active {
  border-color: var(--text-primary);
  background: var(--bg-elevated);
  box-shadow: 0 0 0 1px var(--text-primary);
}

.sound-toggle-area {
  width: 100%;
  padding: 0.72rem 0.8rem;
  background: transparent;
  text-align: left;
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  gap: 0.14rem;
}

.st-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.25rem;
}

.st-icon {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
}

.sound-tile.active .st-icon {
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  border-color: var(--btn-primary-border);
}

.sound-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 11px;
}

.sound-bars span {
  width: 2.5px;
  background: var(--text-primary);
  border-radius: 2px;
  animation: eqBar 1s ease-in-out infinite alternate;
}

.sound-bars span:nth-child(2) {
  animation-delay: 0.25s;
}

.sound-bars span:nth-child(3) {
  animation-delay: 0.5s;
}

@keyframes eqBar {
  from {
    height: 3px;
  }
  to {
    height: 11px;
  }
}

.sound-toggle-area strong {
  font-size: 0.83rem;
  font-weight: 700;
}

.st-desc {
  font-size: 0.71rem;
  color: var(--text-muted);
}

.sound-vol-row {
  padding: 0 0.8rem 0.65rem;
}

.master-vol-bar {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.mv-ic {
  color: var(--text-muted);
}

.mv-lbl {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--text-secondary);
  white-space: nowrap;
}

.mv-range {
  flex: 1;
}

.mv-pct {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--text-muted);
  min-width: 32px;
  text-align: right;
}

.clean-range {
  width: 100%;
  height: 4px;
  accent-color: var(--text-primary);
  cursor: pointer;
}

.rhythm-strip {
  padding-top: 0.8rem;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.rs-meta {
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
}

.rs-title {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.rs-stat {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
}

.week-bars {
  display: grid;
  grid-template-columns: repeat(7, 18px);
  gap: 0.35rem;
  align-items: end;
  height: 44px;
}

.wb-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  height: 100%;
}

.wb-track {
  flex: 1;
  width: 100%;
  border-radius: 4px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  display: flex;
  align-items: flex-end;
  overflow: hidden;
  padding: 1px;
}

.wb-fill {
  width: 100%;
  border-radius: 3px;
  background: var(--text-secondary);
  transition: height 0.35s ease;
}

.wb-fill.today {
  background: var(--text-primary);
}

.wb-fill.empty {
  background: var(--border);
}

.wb-lbl {
  font-family: var(--font-mono);
  font-size: 0.58rem;
  color: var(--text-muted);
}

.wb-lbl.today {
  color: var(--text-primary);
  font-weight: 700;
}

/* Slim Bridge Card to Dedicated Notes Page */
.notes-bridge {
  padding: 1.25rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.25rem;
  flex-wrap: wrap;
}

.nb-left {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex: 1;
  min-width: 260px;
}

.nb-icon {
  width: 42px;
  height: 42px;
  border-radius: 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.notes-bridge h3 {
  font-size: 0.98rem;
  font-weight: 700;
  margin-bottom: 0.18rem;
}

.notes-bridge p {
  font-size: 0.855rem;
  color: var(--text-secondary);
  line-height: 1.5;
}

@media (max-width: 1024px) {
  .top-deck {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 680px) {
  .study-content {
    padding: 1.35rem 1rem 5.5rem;
  }

  .cockpit-card {
    grid-template-columns: 1fr;
    gap: 1.1rem;
    padding: 1.25rem;
  }

  .rhythm-strip {
    flex-direction: column;
    align-items: flex-start;
  }

  .notes-bridge .btn {
    width: 100%;
  }
}

@media (max-width: 420px) {
  .sound-grid {
    grid-template-columns: 1fr;
  }
}
</style>
