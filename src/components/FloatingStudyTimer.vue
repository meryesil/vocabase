<script setup>
import { ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import { useStudyTimerStore } from '@/stores/studyTimer.js'
import AppIcon from '@/components/AppIcon.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const studyTimer = useStudyTimerStore()

const collapsed = ref(false)

const isVisible = computed(() => {
  if (!auth.isLoggedIn) return false
  if (route.name === 'study-room') return false
  return studyTimer.isRunning || studyTimer.elapsedSeconds > 0 || studyTimer.anySoundPlaying
})

const modeShortLabel = computed(() => {
  if (studyTimer.focusTopic.trim()) return studyTimer.focusTopic.trim()
  if (studyTimer.activeMode === 'short_break') return 'Mola'
  if (studyTimer.activeMode === 'stopwatch') return 'Kronometre'
  return 'Etüt Devam Ediyor'
})

function goToStudyRoom() {
  router.push('/study-room')
}
</script>

<template>
  <Transition name="dock-pop">
    <aside
      v-if="isVisible"
      class="floating-study-dock"
      :class="{ collapsed, running: studyTimer.isRunning }"
      aria-label="Aktif Etüt Sayacı"
    >
      <template v-if="collapsed">
        <button
          type="button"
          class="dock-mini-chip"
          title="Etüt panelini genişlet"
          @click="collapsed = false"
        >
          <span class="dock-dot" :class="{ active: studyTimer.isRunning }"></span>
          <span class="dock-time-mini">{{ studyTimer.timerDisplay }}</span>
        </button>
      </template>

      <template v-else>
        <button
          type="button"
          class="dock-main-btn"
          title="Çalışma Odası'na dön"
          @click="goToStudyRoom"
        >
          <span class="dock-dot" :class="{ active: studyTimer.isRunning }"></span>
          <span class="dock-text-col">
            <span class="dock-time">{{ studyTimer.timerDisplay }}</span>
            <span class="dock-topic">{{ modeShortLabel }}</span>
          </span>
        </button>

        <div class="dock-actions">
          <span
            v-if="studyTimer.anySoundPlaying"
            class="dock-sound-badge"
            title="Ortam sesi çalıyor"
          >
            <AppIcon name="volume" :size="13" />
          </span>

          <button
            type="button"
            class="dock-icon-btn dock-play-btn"
            :title="studyTimer.isRunning ? 'Duraklat' : 'Devam Et'"
            :aria-label="studyTimer.isRunning ? 'Duraklat' : 'Devam Et'"
            @click="studyTimer.toggleTimer()"
          >
            <AppIcon :name="studyTimer.isRunning ? 'pause' : 'play'" :size="12" />
          </button>

          <button
            type="button"
            class="dock-icon-btn"
            title="Küçült"
            aria-label="Sayacı küçült"
            @click="collapsed = true"
          >
            <AppIcon name="chevron-down" :size="13" />
          </button>
        </div>
      </template>
    </aside>
  </Transition>
</template>

<style scoped>
.floating-study-dock {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 1200;
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.48rem 0.55rem 0.48rem 0.85rem;
  border-radius: 999px;
  background: rgba(244, 240, 232, 0.95);
  border: 1px solid #d9cfbe;
  color: #17221d;
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow:
    0 12px 28px rgba(24, 20, 14, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.8);
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.floating-study-dock.collapsed {
  padding: 0;
}

[data-theme="dark"] .floating-study-dock {
  background: rgba(27, 26, 23, 0.95);
  border-color: rgba(214, 200, 174, 0.24);
  color: #f4f1ea;
  box-shadow:
    0 16px 36px rgba(0, 0, 0, 0.5),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.floating-study-dock:hover {
  transform: translateY(-2px);
  box-shadow:
    0 16px 34px rgba(18, 34, 28, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.75);
}

[data-theme="dark"] .floating-study-dock:hover {
  box-shadow: 0 20px 42px rgba(0, 0, 0, 0.58);
}

.dock-mini-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.5rem 0.85rem;
  border-radius: 999px;
  background: transparent;
  color: inherit;
}

.dock-time-mini {
  font-family: var(--font-mono);
  font-size: 0.82rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.dock-main-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.62rem;
  background: transparent;
  color: inherit;
  text-align: left;
  padding: 0;
}

.dock-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #a59b8a;
  flex-shrink: 0;
}

.dock-dot.active {
  background: #162922;
  box-shadow: 0 0 0 3px rgba(22, 41, 34, 0.16);
}

[data-theme="dark"] .dock-dot.active {
  background: #d6c8ae;
  box-shadow: 0 0 0 3px rgba(214, 200, 174, 0.22);
}

.dock-text-col {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.dock-time {
  font-family: var(--font-mono);
  font-size: 0.9rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}

.dock-topic {
  font-size: 0.68rem;
  font-weight: 600;
  color: #6b6356;
  max-width: 145px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

[data-theme="dark"] .dock-topic {
  color: #b7ae9c;
}

.dock-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding-left: 0.35rem;
  border-left: 1px solid rgba(28, 24, 18, 0.12);
}

[data-theme="dark"] .dock-actions {
  border-left-color: rgba(214, 200, 174, 0.16);
}

.dock-sound-badge {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #5b5448;
}

[data-theme="dark"] .dock-sound-badge {
  color: #d6c8ae;
}

.dock-icon-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(28, 24, 18, 0.08);
  color: inherit;
  transition: background-color 0.15s ease;
}

.dock-icon-btn:hover {
  background: rgba(28, 24, 18, 0.16);
}

[data-theme="dark"] .dock-icon-btn {
  background: rgba(255, 255, 255, 0.08);
}

[data-theme="dark"] .dock-icon-btn:hover {
  background: rgba(255, 255, 255, 0.16);
}

.dock-play-btn {
  background: #162922;
  color: #f6f4ee;
}

.dock-play-btn:hover {
  background: #203c32;
}

[data-theme="dark"] .dock-play-btn {
  background: #ece4d5;
  color: #14241e;
}

[data-theme="dark"] .dock-play-btn:hover {
  background: #ffffff;
}

.dock-pop-enter-active,
.dock-pop-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.dock-pop-enter-from,
.dock-pop-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.96);
}

@media (max-width: 880px) {
  .floating-study-dock {
    right: 14px;
    bottom: 76px;
  }

  .dock-topic {
    max-width: 110px;
  }
}
</style>
