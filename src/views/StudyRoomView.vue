<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { api } from '@/api/client.js'
import { ambientAudio } from '@/utils/ambientAudio.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppSelect from '@/components/AppSelect.vue'

function getLocalTodayIso() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const TIMER_MODES = [
  { id: 'focus', label: 'Etüt Sayacı' },
  { id: 'short_break', label: 'Mola' },
  { id: 'stopwatch', label: 'Kronometre' },
]

function loadSavedMinutes(key, fallback, min, max) {
  try {
    const raw = Number(localStorage.getItem(key))
    if (Number.isInteger(raw) && raw >= min && raw <= max) return raw
  } catch {
    // ignore
  }
  return fallback
}

const NOTE_CATEGORIES = [
  'Ders Kaydı',
  'Gramer Notu',
  'Okuma / Paragraf',
  'Kelime Tekrarı',
  'Deneme Analizi',
  'Genel Etüt',
]

const categoryFilterOptions = [
  { value: '', label: 'Tüm Kategoriler' },
  ...NOTE_CATEGORIES.map((c) => ({ value: c, label: c })),
]

const categorySelectOptions = NOTE_CATEGORIES.map((c) => ({ value: c, label: c }))

const SOUNDS = [
  { id: 'rain', label: 'Yağmur Sesi', desc: 'Cam yağmuru', icon: 'cloud-rain' },
  { id: 'focus', label: 'Derin Odak', desc: 'Kütüphane akustiği', icon: 'headphones' },
  { id: 'wind', label: 'Gece Rüzgarı', desc: 'Yumuşak esinti', icon: 'wind' },
  { id: 'fire', label: 'Şömine', desc: 'Sıcak çıtırtı', icon: 'flame' },
]

// Toast
const toast = ref({ text: '', type: 'success' })
let toastTimer = null

function showToast(text, type = 'success') {
  toast.value = { text, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = { text: '', type: 'success' }
  }, 4200)
}

// Zen mode
const zenMode = ref(false)

// Timer state
const activeTimerMode = ref('focus')
const customFocusMinutes = ref(loadSavedMinutes('vocabase_focus_mins', 25, 1, 180))
const customBreakMinutes = ref(loadSavedMinutes('vocabase_break_mins', 5, 1, 60))
const focusTopic = ref('')
const isRunning = ref(false)
const remainingSeconds = ref(customFocusMinutes.value * 60)
const elapsedSeconds = ref(0)
const savingSession = ref(false)
let timerInterval = null

const currentModeMeta = computed(
  () => TIMER_MODES.find((m) => m.id === activeTimerMode.value) || TIMER_MODES[0]
)

const activeTargetMinutes = computed(() => {
  if (activeTimerMode.value === 'focus') return customFocusMinutes.value
  if (activeTimerMode.value === 'short_break') return customBreakMinutes.value
  return 0
})

const sliderMaxMinutes = computed(() => (activeTimerMode.value === 'short_break' ? 30 : 120))
const sliderMinMinutes = computed(() => (activeTimerMode.value === 'short_break' ? 1 : 5))

const timerDisplay = computed(() => {
  const secs = activeTimerMode.value === 'stopwatch' ? elapsedSeconds.value : remainingSeconds.value
  const hrs = Math.floor(secs / 3600)
  const mins = Math.floor((secs % 3600) / 60)
  const rem = secs % 60
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
})

const hasHours = computed(() => timerDisplay.value.length > 5)

const ringCircumference = 2 * Math.PI * 86

const ringDashOffset = computed(() => {
  if (activeTimerMode.value === 'stopwatch') {
    const cycle = (elapsedSeconds.value % 3600) / 3600
    return ringCircumference * (1 - cycle)
  }
  const total = activeTargetMinutes.value * 60 || 1
  const progress = Math.min(1, Math.max(0, (total - remainingSeconds.value) / total))
  return ringCircumference * (1 - progress)
})

const elapsedWholeMinutes = computed(() => Math.floor(elapsedSeconds.value / 60))

function setCustomDuration(val) {
  if (isRunning.value) return
  const max = activeTimerMode.value === 'short_break' ? 60 : 180
  const parsed = Math.min(max, Math.max(1, Math.round(Number(val) || 1)))
  if (activeTimerMode.value === 'short_break') {
    customBreakMinutes.value = parsed
    try {
      localStorage.setItem('vocabase_break_mins', String(parsed))
    } catch {
      // ignore
    }
  } else {
    customFocusMinutes.value = parsed
    try {
      localStorage.setItem('vocabase_focus_mins', String(parsed))
    } catch {
      // ignore
    }
  }
  remainingSeconds.value = parsed * 60
  elapsedSeconds.value = 0
}

function stepDuration(delta) {
  setCustomDuration(activeTargetMinutes.value + delta)
}

function selectTimerMode(modeId) {
  pauseTimer()
  activeTimerMode.value = modeId
  remainingSeconds.value =
    modeId === 'focus'
      ? customFocusMinutes.value * 60
      : modeId === 'short_break'
        ? customBreakMinutes.value * 60
        : 0
  elapsedSeconds.value = 0
}

function startTimer() {
  if (isRunning.value) return
  if (activeTimerMode.value !== 'stopwatch' && remainingSeconds.value <= 0) {
    remainingSeconds.value = activeTargetMinutes.value * 60
    elapsedSeconds.value = 0
  }
  isRunning.value = true
  timerInterval = setInterval(() => {
    elapsedSeconds.value += 1
    if (activeTimerMode.value !== 'stopwatch') {
      if (remainingSeconds.value > 1) {
        remainingSeconds.value -= 1
      } else {
        remainingSeconds.value = 0
        handleTimerComplete()
      }
    }
  }, 1000)
}

function pauseTimer() {
  isRunning.value = false
  if (timerInterval) {
    clearInterval(timerInterval)
    timerInterval = null
  }
}

function toggleTimer() {
  if (isRunning.value) {
    pauseTimer()
  } else {
    startTimer()
  }
}

function resetTimer() {
  pauseTimer()
  remainingSeconds.value = activeTargetMinutes.value * 60
  elapsedSeconds.value = 0
}

async function handleTimerComplete() {
  pauseTimer()
  ambientAudio.playCompletionChime()

  if (activeTimerMode.value === 'short_break') {
    showToast('Mola süresi tamamlandı. Yeni etüde başlayabilirsiniz.')
    return
  }

  const mins = activeTargetMinutes.value
  await logStudySession(mins)
}

async function logStudySession(explicitMins = null) {
  const mins = explicitMins ?? Math.max(1, Math.round(elapsedSeconds.value / 60))
  if (savingSession.value) return
  if (explicitMins === null && elapsedSeconds.value < 30) {
    showToast('Oturumu kaydetmek için en az 30 saniye çalışmış olmalısınız.', 'error')
    return
  }

  savingSession.value = true
  try {
    await api('/study/sessions', {
      method: 'POST',
      body: JSON.stringify({
        mode: activeTimerMode.value,
        durationMinutes: mins,
        label: focusTopic.value.trim() || `${currentModeMeta.value.label} Oturumu`,
        sessionDate: getLocalTodayIso(),
      }),
    })
    showToast(`${mins} dakikalık etüt oturumunuz kaydedildi.`)
    if (explicitMins === null) {
      resetTimer()
    }
    await fetchSummary()
  } catch (err) {
    showToast(err.message || 'Oturum kaydedilemedi.', 'error')
  } finally {
    savingSession.value = false
  }
}

// Ambient Soundscape State
const masterVolume = ref(0.65)
const activeSounds = ref({})
const soundVolumes = ref({
  rain: 0.7,
  focus: 0.6,
  wind: 0.55,
  fire: 0.65,
})

const anySoundPlaying = computed(() => Object.values(activeSounds.value).some(Boolean))

function toggleSound(id) {
  if (activeSounds.value[id]) {
    activeSounds.value[id] = false
    ambientAudio.stop(id)
  } else {
    activeSounds.value[id] = true
    ambientAudio.setMasterVolume(masterVolume.value)
    ambientAudio.start(id, soundVolumes.value[id] ?? 0.6)
  }
}

function updateSoundVolume(id, val) {
  const num = Number(val)
  soundVolumes.value[id] = num
  if (activeSounds.value[id]) {
    ambientAudio.setChannelVolume(id, num)
  }
}

function updateMasterVolume(val) {
  masterVolume.value = Number(val)
  ambientAudio.setMasterVolume(masterVolume.value)
}

function muteAllSounds() {
  for (const s of SOUNDS) {
    activeSounds.value[s.id] = false
  }
  ambientAudio.stopAll()
}

// Study Summary & 7-Day Activity
const summary = ref({
  todayMinutes: 0,
  weekMinutes: 0,
  totalMinutes: 0,
  totalSessions: 0,
  todaySessions: 0,
  dailyMinutes: [],
  recentSessions: [],
})

const last7DaysBars = computed(() => {
  const map = new Map()
  for (const row of summary.value.dailyMinutes || []) {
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

// Chronological Study Notes (Always-Ready Split Workspace)
const notes = ref([])
const loadingNotes = ref(false)
const filterSearch = ref('')
const filterCategory = ref('')
const filterDate = ref('')

const editingNoteId = ref(null)
const savingNote = ref(false)
const noteError = ref('')
const expandedNoteIds = ref(new Set())

const noteForm = ref({
  noteDate: getLocalTodayIso(),
  title: '',
  category: 'Ders Kaydı',
  content: '',
  durationMinutes: '',
})

const filteredNotes = computed(() => {
  let list = notes.value || []
  if (filterDate.value) {
    list = list.filter((n) => n.note_date === filterDate.value)
  }
  if (filterCategory.value) {
    list = list.filter((n) => n.category === filterCategory.value)
  }
  if (filterSearch.value.trim()) {
    const q = filterSearch.value.trim().toLowerCase()
    list = list.filter(
      (n) =>
        (n.title || '').toLowerCase().includes(q) ||
        (n.content || '').toLowerCase().includes(q) ||
        (n.category || '').toLowerCase().includes(q)
    )
  }
  return list
})

const groupedNotes = computed(() => {
  const groups = new Map()
  for (const n of filteredNotes.value) {
    const key = n.note_date || getLocalTodayIso()
    if (!groups.has(key)) {
      groups.set(key, [])
    }
    groups.get(key).push(n)
  }
  return Array.from(groups.entries()).map(([dateKey, items]) => {
    const totalMins = items.reduce((acc, it) => acc + (Number(it.duration_minutes) || 0), 0)
    return {
      dateKey,
      formattedDate: formatTurkishDateHeading(dateKey),
      items,
      totalMins,
    }
  })
})

function formatTurkishDateHeading(isoDate) {
  const today = getLocalTodayIso()
  const parts = String(isoDate || '').split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate
  const d = new Date(parts[0], parts[1] - 1, parts[2])
  const formatted = new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).format(d)
  if (isoDate === today) return `Bugün · ${formatted}`
  return formatted
}

function resetNoteForm() {
  editingNoteId.value = null
  noteError.value = ''
  noteForm.value = {
    noteDate: getLocalTodayIso(),
    title: '',
    category: 'Ders Kaydı',
    content: '',
    durationMinutes: '',
  }
}

function openEditNote(note) {
  editingNoteId.value = note.id
  noteError.value = ''
  noteForm.value = {
    noteDate: note.note_date || getLocalTodayIso(),
    title: note.title || '',
    category: note.category || 'Ders Kaydı',
    content: note.content || '',
    durationMinutes: note.duration_minutes ? String(note.duration_minutes) : '',
  }
}

function applyCurrentStudyToNote() {
  if (focusTopic.value.trim() && !noteForm.value.title.trim()) {
    noteForm.value.title = focusTopic.value.trim()
  }
  const mins = elapsedWholeMinutes.value > 0 ? elapsedWholeMinutes.value : summary.value.todayMinutes
  if (mins > 0) {
    noteForm.value.durationMinutes = String(mins)
  }
}

async function saveNote() {
  noteError.value = ''
  const title = noteForm.value.title.trim()
  if (!title) {
    noteError.value = 'Lütfen çalışma notunuz için bir başlık girin.'
    return
  }

  savingNote.value = true
  try {
    const payload = {
      noteDate: noteForm.value.noteDate || getLocalTodayIso(),
      title,
      category: noteForm.value.category || 'Ders Kaydı',
      content: noteForm.value.content,
      durationMinutes: noteForm.value.durationMinutes === '' ? 0 : Number(noteForm.value.durationMinutes),
    }

    if (editingNoteId.value) {
      const { note } = await api(`/study/notes/${editingNoteId.value}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
      const idx = notes.value.findIndex((n) => Number(n.id) === Number(editingNoteId.value))
      if (idx !== -1) notes.value[idx] = note
      notes.value.sort((a, b) => b.note_date.localeCompare(a.note_date) || b.id - a.id)
      showToast('Çalışma notunuz güncellendi.')
    } else {
      const { note } = await api('/study/notes', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      notes.value.unshift(note)
      notes.value.sort((a, b) => b.note_date.localeCompare(a.note_date) || b.id - a.id)
      showToast('Günün notu defterinize kaydedildi.')
    }
    resetNoteForm()
  } catch (err) {
    noteError.value = err.message || 'Not kaydedilemedi.'
  } finally {
    savingNote.value = false
  }
}

async function deleteNote(id) {
  if (!confirm('Bu çalışma notunu silmek istediğinize emin misiniz?')) return
  try {
    await api(`/study/notes/${id}`, { method: 'DELETE' })
    notes.value = notes.value.filter((n) => Number(n.id) !== Number(id))
    if (Number(editingNoteId.value) === Number(id)) {
      resetNoteForm()
    }
    showToast('Not silindi.')
  } catch (err) {
    showToast(err.message || 'Not silinemedi.', 'error')
  }
}

function toggleExpandNote(id) {
  const next = new Set(expandedNoteIds.value)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  expandedNoteIds.value = next
}

async function fetchSummary() {
  try {
    const data = await api(`/study/summary?today=${getLocalTodayIso()}`)
    if (data.summary) summary.value = data.summary
  } catch {
    // Sessizce geç
  }
}

async function fetchNotes() {
  loadingNotes.value = true
  try {
    const data = await api('/study/notes')
    notes.value = data.notes || []
  } catch (err) {
    showToast(err.message || 'Notlar yüklenemedi.', 'error')
  } finally {
    loadingNotes.value = false
  }
}

onMounted(async () => {
  await Promise.all([fetchSummary(), fetchNotes()])
})

onUnmounted(() => {
  pauseTimer()
  ambientAudio.stopAll()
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
          <p class="study-kicker">ETÜT &amp; DERS GÜNLÜĞÜ</p>
          <h1>Çalışma Odası</h1>
        </div>

        <div class="study-head-actions">
          <div class="today-pill">
            <AppIcon name="clock" :size="14" class="tp-ic" />
            <span>Bugün <strong>{{ formatDuration(summary.todayMinutes) }}</strong></span>
            <span class="tp-sep">·</span>
            <span>Bu hafta <strong>{{ formatDuration(summary.weekMinutes) }}</strong></span>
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

      <!-- ROW 1: BALANCED EQUAL-HEIGHT ETÜT & ATMOSFER DECK -->
      <section class="top-deck">
        <!-- Left: Horizontal Obsidian Focus Cockpit -->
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
                    <span v-if="isRunning" class="status-dot"></span>
                    <span>{{ isRunning ? 'ODAKTA' : currentModeMeta.label.toUpperCase() }}</span>
                  </span>
                  <div class="clock-digits" :class="{ 'has-hours': hasHours }" aria-live="off">
                    {{ timerDisplay }}
                  </div>
                  <span v-if="elapsedWholeMinutes > 0" class="clock-elapsed">
                    {{ elapsedWholeMinutes }} dk geçti
                  </span>
                  <span v-else class="clock-elapsed muted">
                    {{ activeTimerMode === 'stopwatch' ? 'Serbest akış' : `${activeTargetMinutes} dk hedef` }}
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
                  :class="{ active: activeTimerMode === m.id }"
                  :aria-selected="activeTimerMode === m.id"
                  @click="selectTimerMode(m.id)"
                >
                  {{ m.label }}
                </button>
              </div>

              <!-- Minimal Single-Row Duration Slider & Editable Minutes -->
              <div
                v-if="activeTimerMode !== 'stopwatch'"
                class="duration-bar"
                :class="{ locked: isRunning }"
              >
                <div class="db-head">
                  <span class="db-label">Etüt Süresi</span>
                  <div class="db-controls">
                    <button
                      type="button"
                      class="db-step"
                      :disabled="isRunning || activeTargetMinutes <= 1"
                      aria-label="5 dakika azalt"
                      @click="stepDuration(-5)"
                    >
                      −
                    </button>
                    <label class="db-value-wrap">
                      <input
                        type="number"
                        :value="activeTargetMinutes"
                        min="1"
                        :max="activeTimerMode === 'short_break' ? 60 : 180"
                        :disabled="isRunning"
                        class="dur-num-input"
                        aria-label="Etüt süresi (dakika)"
                        @change="setCustomDuration($event.target.value)"
                      />
                      <span class="dur-unit">dk</span>
                    </label>
                    <button
                      type="button"
                      class="db-step"
                      :disabled="isRunning || activeTargetMinutes >= (activeTimerMode === 'short_break' ? 60 : 180)"
                      aria-label="5 dakika artır"
                      @click="stepDuration(5)"
                    >
                      +
                    </button>
                  </div>
                </div>

                <input
                  type="range"
                  :min="sliderMinMinutes"
                  :max="sliderMaxMinutes"
                  :step="activeTimerMode === 'short_break' ? 1 : 5"
                  :value="Math.min(sliderMaxMinutes, Math.max(sliderMinMinutes, activeTargetMinutes))"
                  :disabled="isRunning"
                  class="dur-slider"
                  aria-label="Süre kaydırıcısı"
                  @input="setCustomDuration($event.target.value)"
                />
              </div>

              <div v-else class="stopwatch-note">
                Uzun ders kayıtları ve serbest okumalar için süreyi ileri sayar; bitirdiğinizde tek tıkla kaydedebilirsiniz.
              </div>

              <input
                v-model="focusTopic"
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
                  @click="resetTimer"
                >
                  <AppIcon name="refresh" :size="15" />
                </button>

                <button type="button" class="tc-main-btn" @click="toggleTimer">
                  <AppIcon :name="isRunning ? 'pause' : 'play'" :size="14" />
                  <span>{{ isRunning ? 'Duraklat' : elapsedSeconds > 0 ? 'Devam Et' : 'Etüde Başla' }}</span>
                </button>

                <button
                  type="button"
                  class="tc-save-btn"
                  :disabled="savingSession || elapsedSeconds < 30"
                  title="Geçen etüt süresini günlüğe kaydet"
                  @click="logStudySession(null)"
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
              v-if="anySoundPlaying"
              type="button"
              class="mute-all-btn"
              @click="muteAllSounds"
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
              :class="{ active: activeSounds[s.id] }"
            >
              <button type="button" class="sound-toggle-area" @click="toggleSound(s.id)">
                <div class="st-top">
                  <span class="st-icon">
                    <AppIcon :name="s.icon" :size="16" />
                  </span>
                  <div v-if="activeSounds[s.id]" class="sound-bars" aria-hidden="true">
                    <span></span><span></span><span></span>
                  </div>
                </div>
                <strong>{{ s.label }}</strong>
                <span class="st-desc">{{ s.desc }}</span>
              </button>

              <div v-if="activeSounds[s.id]" class="sound-vol-row">
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.05"
                  :value="soundVolumes[s.id]"
                  class="clean-range"
                  :aria-label="`${s.label} ses seviyesi`"
                  @input="updateSoundVolume(s.id, $event.target.value)"
                />
              </div>
            </div>
          </div>

          <div class="master-vol-bar">
            <AppIcon :name="masterVolume > 0 ? 'volume' : 'volume-x'" :size="14" class="mv-ic" />
            <span class="mv-lbl">Ana Ses</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              :value="masterVolume"
              class="clean-range mv-range"
              aria-label="Ana ses seviyesi"
              @input="updateMasterVolume($event.target.value)"
            />
            <span class="mv-pct">%{{ Math.round(masterVolume * 100) }}</span>
          </div>

          <!-- Integrated Compact 7-Day Study Strip -->
          <div class="rhythm-strip">
            <div class="rs-meta">
              <span class="rs-title">Son 7 Gün</span>
              <span class="rs-stat">{{ summary.totalSessions }} oturum · {{ notes.length }} not</span>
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

      <!-- ROW 2: BALANCED SPLIT STUDY JOURNAL (LIVE NOTEBOOK + DATED ARCHIVE) -->
      <section class="journal-workspace">
        <!-- Left: Always-Ready Calm Paper Notebook -->
        <div class="notebook-card glass-card">
          <div class="nb-head">
            <div>
              <span class="panel-kicker">{{ editingNoteId ? 'NOT DÜZENLEME' : 'GÜNÜN NOT DEFTERİ' }}</span>
              <h2>{{ editingNoteId ? 'Kayıtlı Notu Güncelle' : 'Ders & Etüt Notu Al' }}</h2>
            </div>
            <button
              v-if="editingNoteId"
              type="button"
              class="btn btn-ghost btn-sm"
              @click="resetNoteForm"
            >
              Yeni Nota Geç
            </button>
          </div>

          <form @submit.prevent="saveNote" class="composer-form">
            <div class="composer-meta-grid">
              <div class="form-group">
                <label for="note-date">Tarih</label>
                <input id="note-date" v-model="noteForm.noteDate" type="date" class="form-input compact-f" required />
              </div>

              <div class="form-group">
                <label for="note-cat">Kategori</label>
                <AppSelect
                  id="note-cat"
                  v-model="noteForm.category"
                  :options="categorySelectOptions"
                  size="sm"
                  aria-label="Not Kategorisi"
                />
              </div>

              <div class="form-group">
                <div class="label-inline">
                  <label for="note-dur">Süre (dk)</label>
                  <button
                    v-if="elapsedWholeMinutes > 0 || summary.todayMinutes > 0"
                    type="button"
                    class="quick-fill-btn"
                    @click="applyCurrentStudyToNote"
                  >
                    Sayaçtan al
                  </button>
                </div>
                <input
                  id="note-dur"
                  v-model="noteForm.durationMinutes"
                  type="number"
                  min="0"
                  max="600"
                  class="form-input compact-f"
                  placeholder="45"
                />
              </div>
            </div>

            <div class="form-group">
              <label for="note-title">Başlık / İzlenen Ders Kaydı *</label>
              <input
                id="note-title"
                v-model="noteForm.title"
                class="form-input title-input"
                maxlength="200"
                placeholder="Örn: YÖKDİL Bağlaçlar 4. Ders Kaydı — Zıtlık Yapıları"
                required
              />
            </div>

            <div class="form-group">
              <div class="label-inline">
                <label for="note-body">Ders Notları</label>
                <span class="mono-counter">{{ noteForm.content.length }} karakter</span>
              </div>
              <textarea
                id="note-body"
                v-model="noteForm.content"
                class="form-input paper-textarea"
                rows="8"
                placeholder="İzlediğiniz dersin özetini, dikkat çeken gramer yapılarını, kaldığınız dakikayı veya tekrar notlarınızı buraya yazın..."
              ></textarea>
            </div>

            <p v-if="noteError" class="error-msg" role="alert">{{ noteError }}</p>

            <div class="composer-footer">
              <button
                v-if="editingNoteId || noteForm.title || noteForm.content"
                type="button"
                class="btn btn-ghost"
                :disabled="savingNote"
                @click="resetNoteForm"
              >
                Temizle
              </button>
              <button type="submit" class="btn btn-primary" :disabled="savingNote">
                <AppIcon v-if="!savingNote" name="check" :size="15" />
                <span>{{ savingNote ? 'Kaydediliyor...' : editingNoteId ? 'Değişiklikleri Kaydet' : 'Notu Arşive Kaydet' }}</span>
              </button>
            </div>
          </form>
        </div>

        <!-- Right: Chronological Dated Notes Archive -->
        <div class="archive-col">
          <div class="archive-head">
            <div>
              <span class="panel-kicker">TARİHSEL ARŞİV</span>
              <h2>Kayıtlı Çalışma Geçmişi</h2>
            </div>
            <span class="archive-count">{{ filteredNotes.length }} kayıt</span>
          </div>

          <div class="journal-filters glass-card">
            <div class="jf-search">
              <AppIcon name="search" :size="15" class="jf-search-ic" />
              <input
                v-model="filterSearch"
                type="search"
                class="form-input jf-search-input"
                placeholder="Ders adı, konu veya notlarda ara..."
              />
            </div>

            <div class="jf-row">
              <div class="jf-cat-slot">
                <AppSelect
                  v-model="filterCategory"
                  :options="categoryFilterOptions"
                  size="sm"
                  aria-label="Kategori Filtresi"
                />
              </div>

              <div class="jf-date-slot">
                <input
                  v-model="filterDate"
                  type="date"
                  class="form-input jf-date-input"
                  aria-label="Tarihe göre filtrele"
                />
                <button
                  v-if="filterDate || filterCategory || filterSearch"
                  type="button"
                  class="clear-filter-btn"
                  @click="filterDate = ''; filterCategory = ''; filterSearch = ''"
                >
                  Temizle
                </button>
              </div>
            </div>
          </div>

          <div v-if="loadingNotes" class="journal-loading">Notlar yükleniyor...</div>

          <div v-else-if="groupedNotes.length === 0" class="journal-empty glass-card">
            <div class="je-icon">
              <AppIcon name="file-text" :size="22" />
            </div>
            <h3>
              {{
                notes.length === 0
                  ? 'Tarihsel arşiviniz henüz boş'
                  : 'Seçilen filtrelere uygun kayıt bulunamadı'
              }}
            </h3>
            <p>
              {{
                notes.length === 0
                  ? 'Sol taraftaki not defterinden ilk ders kaydınızı eklediğinizde notlarınız burada tarih başlıklarıyla kronolojik olarak listelenir.'
                  : 'Tarih, kategori veya arama metnini temizleyerek diğer kayıtlarınıza dönebilirsiniz.'
              }}
            </p>
          </div>

          <div v-else class="timeline-groups">
            <div v-for="group in groupedNotes" :key="group.dateKey" class="date-group">
              <div class="date-group-head">
                <div class="dgh-left">
                  <span class="dgh-dot"></span>
                  <h4>{{ group.formattedDate }}</h4>
                </div>
                <span class="dgh-meta">
                  {{ group.items.length }} not<template v-if="group.totalMins > 0"> · {{ formatDuration(group.totalMins) }}</template>
                </span>
              </div>

              <div class="notes-stack">
                <article
                  v-for="note in group.items"
                  :key="note.id"
                  class="note-card glass-card"
                  :class="{ editing: Number(editingNoteId) === Number(note.id) }"
                >
                  <div class="note-card-top">
                    <div class="note-tags">
                      <span class="note-cat-tag">{{ note.category }}</span>
                      <span v-if="note.duration_minutes > 0" class="note-dur-tag">
                        <AppIcon name="clock" :size="12" />
                        <span>{{ formatDuration(note.duration_minutes) }}</span>
                      </span>
                    </div>

                    <div class="note-actions">
                      <button
                        type="button"
                        class="note-tool-btn"
                        title="Notu düzenle"
                        aria-label="Notu düzenle"
                        @click="openEditNote(note)"
                      >
                        <AppIcon name="edit" :size="14" />
                      </button>
                      <button
                        type="button"
                        class="note-tool-btn del"
                        title="Notu sil"
                        aria-label="Notu sil"
                        @click="deleteNote(note.id)"
                      >
                        <AppIcon name="trash" :size="14" />
                      </button>
                    </div>
                  </div>

                  <h3 class="note-title">{{ note.title }}</h3>

                  <div v-if="note.content" class="note-body-wrap">
                    <p
                      class="note-body"
                      :class="{ clamped: note.content.length > 320 && !expandedNoteIds.has(note.id) }"
                    >
                      {{ note.content }}
                    </p>
                    <button
                      v-if="note.content.length > 320"
                      type="button"
                      class="expand-note-btn"
                      @click="toggleExpandNote(note.id)"
                    >
                      {{ expandedNoteIds.has(note.id) ? 'Daha az göster' : 'Tüm notu oku' }}
                    </button>
                  </div>
                </article>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.study-content {
  padding: 2rem 1.5rem 5rem;
  max-width: 1180px;
}

.zen-active .study-content {
  padding-top: 1.5rem;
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
  margin-bottom: 1.4rem;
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

/* ROW 1: BALANCED EQUAL-HEIGHT TOP DECK */
.top-deck {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(320px, 0.95fr);
  gap: 1.2rem;
  align-items: stretch;
  margin-bottom: 1.75rem;
}

/* Left: Deep Botanical Pine-Slate Focus Cockpit */
.cockpit-frame {
  padding: 6px;
  border-radius: 20px;
  background: rgba(21, 35, 30, 0.07);
  border: 1px solid var(--border-strong);
  box-shadow: 0 24px 52px -20px rgba(14, 24, 20, 0.34);
  display: flex;
}

[data-theme="dark"] .cockpit-frame {
  background: rgba(217, 204, 180, 0.04);
  border-color: rgba(217, 204, 180, 0.16);
  box-shadow: 0 28px 64px -18px rgba(0, 0, 0, 0.72);
}

.cockpit-card {
  width: 100%;
  border-radius: 15px;
  background: linear-gradient(155deg, #182823 0%, #0f1a16 100%);
  border: 1px solid rgba(217, 204, 180, 0.16);
  color: #f6f4ee;
  padding: 1.45rem 1.55rem;
  display: grid;
  grid-template-columns: 204px minmax(0, 1fr);
  gap: 1.5rem;
  align-items: center;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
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
  background: rgba(0, 0, 0, 0.16);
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
  stroke: rgba(217, 204, 180, 0.14);
  stroke-width: 4.5;
}

.ring-progress {
  fill: none;
  stroke: #d6c8ae;
  stroke-width: 4.5;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.55s ease;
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
  font-weight: 600;
  letter-spacing: 0.1em;
  color: #d6c8ae;
}

.status-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #d6c8ae;
}

.clock-digits {
  font-family: var(--font-mono);
  font-size: 2.05rem;
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.02em;
  color: #f6f4ee;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.clock-digits.has-hours {
  font-size: 1.52rem;
  letter-spacing: -0.03em;
}

.clock-elapsed {
  font-family: var(--font-mono);
  font-size: 0.69rem;
  color: #c5d1cb;
}

.clock-elapsed.muted {
  color: #8fa39a;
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
  background: rgba(0, 0, 0, 0.22);
  border: 1px solid rgba(217, 204, 180, 0.12);
}

.tm-btn {
  padding: 0.42rem 0.25rem;
  border-radius: 6px;
  background: transparent;
  color: #a3b5ad;
  font-size: 0.76rem;
  font-weight: 600;
  transition: all 0.16s ease;
  white-space: nowrap;
}

.tm-btn:hover {
  color: #f6f4ee;
}

.tm-btn.active {
  background: rgba(217, 204, 180, 0.16);
  color: #f6f4ee;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.duration-bar {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 0.72rem 0.9rem;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.18);
  border: 1px solid rgba(217, 204, 180, 0.12);
  transition: opacity 0.2s ease;
}

.duration-bar.locked {
  opacity: 0.45;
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
  color: #a3b5ad;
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
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(217, 204, 180, 0.14);
  color: #d6c8ae;
  font-family: var(--font-mono);
  font-size: 0.85rem;
  font-weight: 600;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

.db-step:hover:not(:disabled) {
  background: rgba(217, 204, 180, 0.16);
  color: #f6f4ee;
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
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(217, 204, 180, 0.14);
}

.dur-num-input {
  width: 36px;
  background: transparent;
  border: none;
  color: #f6f4ee;
  font-family: var(--font-mono);
  font-size: 0.88rem;
  font-weight: 700;
  text-align: right;
  appearance: textfield;
}

.dur-num-input::-webkit-inner-spin-button,
.dur-num-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.dur-unit {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  color: #a3b5ad;
}

.dur-slider {
  width: 100%;
  height: 4px;
  accent-color: #d6c8ae;
  cursor: pointer;
}

.dur-slider:disabled {
  cursor: not-allowed;
}

.stopwatch-note {
  font-size: 0.8rem;
  line-height: 1.5;
  color: #a3b5ad;
  padding: 0.65rem 0.85rem;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.18);
  border: 1px solid rgba(217, 204, 180, 0.12);
}

.topic-input {
  width: 100%;
  padding: 0.6rem 0.85rem;
  border-radius: 9px;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(217, 204, 180, 0.14);
  color: #f6f4ee;
  font-size: 0.84rem;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.topic-input::placeholder {
  color: #7c9188;
}

.topic-input:focus {
  border-color: rgba(217, 204, 180, 0.42);
  background: rgba(0, 0, 0, 0.28);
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
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(217, 204, 180, 0.16);
  color: #d6c8ae;
  font-size: 0.8rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  transition: all 0.15s ease;
}

.tc-icon-btn {
  padding: 0;
}

.tc-icon-btn:hover,
.tc-save-btn:hover:not(:disabled) {
  background: rgba(217, 204, 180, 0.14);
  color: #f6f4ee;
}

.tc-save-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.tc-main-btn {
  height: 40px;
  padding: 0 1rem;
  border-radius: 9px;
  background: linear-gradient(180deg, #f6f2e8 0%, #e4dccb 100%);
  color: #111c18;
  border: 1px solid rgba(246, 242, 232, 0.85);
  font-family: var(--font-display);
  font-size: 0.86rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  box-shadow: 0 6px 18px -6px rgba(0, 0, 0, 0.4);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.tc-main-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 22px -6px rgba(0, 0, 0, 0.5);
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

/* Integrated Compact 7-Day Study Strip */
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

/* ROW 2: BALANCED SPLIT STUDY JOURNAL */
.journal-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  gap: 1.25rem;
  align-items: start;
}

.notebook-card {
  padding: 1.5rem 1.6rem;
}

.nb-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.15rem;
  padding-bottom: 0.9rem;
  border-bottom: 1px solid var(--border);
}

.nb-head h2,
.archive-head h2 {
  font-size: 1.2rem;
  font-weight: 800;
}

.composer-form {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
}

.composer-meta-grid {
  display: grid;
  grid-template-columns: minmax(135px, 1fr) minmax(150px, 1.15fr) minmax(105px, 0.85fr);
  gap: 0.7rem;
}

.compact-f {
  padding: 0.5rem 0.78rem;
  font-size: 0.86rem;
}

.label-inline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
}

.quick-fill-btn {
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.71rem;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.quick-fill-btn:hover {
  color: var(--text-primary);
}

.mono-counter {
  font-family: var(--font-mono);
  font-size: 0.71rem;
  color: var(--text-muted);
}

.title-input {
  font-weight: 600;
}

.paper-textarea {
  resize: vertical;
  min-height: 180px;
  line-height: 1.72;
  font-size: 0.93rem;
}

.composer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border);
}

/* Archive Column */
.archive-col {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}

.archive-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
}

.archive-count {
  font-family: var(--font-mono);
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--text-muted);
  background: var(--bg-card);
  border: 1px solid var(--border);
  padding: 0.24rem 0.62rem;
  border-radius: 7px;
}

.journal-filters {
  padding: 0.95rem 1.05rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.jf-search {
  position: relative;
  display: flex;
  align-items: center;
}

.jf-search-ic {
  position: absolute;
  left: 0.85rem;
  color: var(--text-muted);
  pointer-events: none;
}

.jf-search-input {
  width: 100%;
  padding: 0.56rem 0.85rem 0.56rem 2.4rem !important;
  font-size: 0.88rem;
}

.jf-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.55rem;
}

.jf-date-slot {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.jf-date-input {
  padding: 0.46rem 0.72rem;
  font-size: 0.84rem;
  flex: 1;
  min-width: 0;
}

.clear-filter-btn {
  padding: 0.46rem 0.68rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  color: var(--text-secondary);
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
}

.clear-filter-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.journal-loading {
  text-align: center;
  padding: 2.5rem;
  color: var(--text-secondary);
}

.journal-empty {
  padding: 2.85rem 1.75rem;
  text-align: center;
}

.je-icon {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 0.9rem;
}

.journal-empty h3 {
  font-size: 1.06rem;
  margin-bottom: 0.4rem;
}

.journal-empty p {
  font-size: 0.88rem;
  color: var(--text-secondary);
  max-width: 420px;
  margin: 0 auto;
  line-height: 1.6;
}

.timeline-groups {
  display: flex;
  flex-direction: column;
  gap: 1.35rem;
}

.date-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.65rem;
  padding-bottom: 0.42rem;
  border-bottom: 1px solid var(--border);
}

.dgh-left {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.dgh-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--text-primary);
}

.date-group-head h4 {
  font-size: 0.84rem;
  font-weight: 700;
  text-transform: capitalize;
  color: var(--text-primary);
}

.dgh-meta {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--text-muted);
}

.notes-stack {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.note-card {
  padding: 1.2rem 1.35rem;
}

.note-card.editing {
  border-color: var(--text-primary);
  box-shadow: 0 0 0 1px var(--text-primary);
}

.note-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.note-tags {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.note-cat-tag {
  font-family: var(--font-mono);
  font-size: 0.69rem;
  font-weight: 600;
  color: var(--text-secondary);
  background: var(--bg-primary);
  border: 1px solid var(--border);
  padding: 0.16rem 0.52rem;
  border-radius: 6px;
}

.note-dur-tag {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  font-family: var(--font-mono);
  font-size: 0.69rem;
  font-weight: 600;
  color: var(--text-muted);
}

.note-actions {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}

.note-tool-btn {
  width: 29px;
  height: 29px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

.note-tool-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
  background: var(--bg-primary);
}

.note-tool-btn.del:hover {
  color: var(--error);
  border-color: rgba(220, 38, 38, 0.35);
}

.note-title {
  font-size: 1.02rem;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.35;
  margin-bottom: 0.45rem;
}

.note-body {
  font-size: 0.89rem;
  color: var(--text-secondary);
  line-height: 1.68;
  white-space: pre-wrap;
  word-break: break-word;
}

.note-body.clamped {
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.expand-note-btn {
  margin-top: 0.5rem;
  background: transparent;
  color: var(--text-primary);
  font-size: 0.79rem;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  text-decoration-color: var(--border-strong);
}

.expand-note-btn:hover {
  text-decoration-color: var(--text-primary);
}

@media (max-width: 1024px) {
  .top-deck,
  .journal-workspace {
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

  .composer-meta-grid,
  .jf-row {
    grid-template-columns: 1fr;
  }

  .notebook-card {
    padding: 1.25rem;
  }

  .rhythm-strip {
    flex-direction: column;
    align-items: flex-start;
  }
}

@media (max-width: 420px) {
  .sound-grid {
    grid-template-columns: 1fr;
  }
}
</style>
