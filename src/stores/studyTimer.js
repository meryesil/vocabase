import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api/client.js'
import { ambientAudio } from '@/utils/ambientAudio.js'

export function getLocalTodayIso() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export const TIMER_MODES = [
  { id: 'focus', label: 'Etüt Sayacı' },
  { id: 'short_break', label: 'Mola' },
  { id: 'stopwatch', label: 'Kronometre' },
]

export const SOUNDS = [
  { id: 'rain', label: 'Yağmur Sesi', desc: 'Cam yağmuru', icon: 'cloud-rain' },
  { id: 'focus', label: 'Derin Odak', desc: 'Kütüphane akustiği', icon: 'headphones' },
  { id: 'wind', label: 'Gece Rüzgarı', desc: 'Yumuşak esinti', icon: 'wind' },
  { id: 'fire', label: 'Şömine', desc: 'Sıcak çıtırtı', icon: 'flame' },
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

export const useStudyTimerStore = defineStore('studyTimer', () => {
  const activeTimerMode = ref('focus')
  const customFocusMinutes = ref(loadSavedMinutes('vocabase_focus_mins', 25, 1, 180))
  const customBreakMinutes = ref(loadSavedMinutes('vocabase_break_mins', 5, 1, 60))
  const focusTopic = ref('')
  const isRunning = ref(false)
  const remainingSeconds = ref(customFocusMinutes.value * 60)
  const elapsedSeconds = ref(0)
  const savingSession = ref(false)
  const lastEventMessage = ref({ text: '', type: 'success', id: 0 })

  let timerInterval = null

  // Ambient Soundscape State
  const masterVolume = ref(0.65)
  const activeSounds = ref({})
  const soundVolumes = ref({
    rain: 0.7,
    focus: 0.6,
    wind: 0.55,
    fire: 0.65,
  })

  // Summary State
  const summary = ref({
    todayMinutes: 0,
    weekMinutes: 0,
    totalMinutes: 0,
    totalSessions: 0,
    todaySessions: 0,
    dailyMinutes: [],
    recentSessions: [],
  })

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
  const elapsedWholeMinutes = computed(() => Math.floor(elapsedSeconds.value / 60))
  const anySoundPlaying = computed(() => Object.values(activeSounds.value).some(Boolean))

  function notify(text, type = 'success') {
    lastEventMessage.value = { text, type, id: Date.now() }
  }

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
      notify('Mola süresi tamamlandı. Yeni etüde başlayabilirsiniz.')
      return
    }

    const mins = activeTargetMinutes.value
    await logStudySession(mins)
  }

  async function logStudySession(explicitMins = null) {
    const mins = explicitMins ?? Math.max(1, Math.round(elapsedSeconds.value / 60))
    if (savingSession.value) return false
    if (explicitMins === null && elapsedSeconds.value < 30) {
      notify('Oturumu kaydetmek için en az 30 saniye çalışmış olmalısınız.', 'error')
      return false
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
      notify(`${mins} dakikalık etüt oturumunuz kaydedildi.`)
      if (explicitMins === null) {
        resetTimer()
      }
      await fetchSummary()
      return true
    } catch (err) {
      notify(err.message || 'Oturum kaydedilemedi.', 'error')
      return false
    } finally {
      savingSession.value = false
    }
  }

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

  async function fetchSummary() {
    try {
      const data = await api(`/study/summary?today=${getLocalTodayIso()}`)
      if (data.summary) summary.value = data.summary
    } catch {
      // ignore
    }
  }

  function resetAll() {
    resetTimer()
    muteAllSounds()
    focusTopic.value = ''
    summary.value = {
      todayMinutes: 0,
      weekMinutes: 0,
      totalMinutes: 0,
      totalSessions: 0,
      todaySessions: 0,
      dailyMinutes: [],
      recentSessions: [],
    }
  }

  return {
    activeTimerMode,
    customFocusMinutes,
    customBreakMinutes,
    focusTopic,
    isRunning,
    remainingSeconds,
    elapsedSeconds,
    savingSession,
    lastEventMessage,
    masterVolume,
    activeSounds,
    soundVolumes,
    summary,
    currentModeMeta,
    activeTargetMinutes,
    sliderMaxMinutes,
    sliderMinMinutes,
    timerDisplay,
    hasHours,
    elapsedWholeMinutes,
    anySoundPlaying,
    setCustomDuration,
    stepDuration,
    selectTimerMode,
    startTimer,
    pauseTimer,
    toggleTimer,
    resetTimer,
    logStudySession,
    toggleSound,
    updateSoundVolume,
    updateMasterVolume,
    muteAllSounds,
    fetchSummary,
    resetAll,
  }
})
