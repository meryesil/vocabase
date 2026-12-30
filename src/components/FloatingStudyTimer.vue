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
  background: rgba(20, 36, 30, 0.95);
  border: 1px solid rgba(214, 200, 174, 0.28);
  color: #f6f4ee;
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow:
    0 14px 32px rgba(15, 28, 23, 0.28),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.floating-study-dock.collapsed {
  padding: 0;
}

.floating-study-dock:hover {
  transform: translateY(-2px);
  box-shadow:
    0 18px 38px rgba(15, 28, 23, 0.36),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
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
  background: rgba(214, 200, 174, 0.45);
  flex-shrink: 0;
}

.dock-dot.active {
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
  color: #ffffff;
}

.dock-topic {
  font-size: 0.68rem;
  font-weight: 600;
  color: rgba(244, 241, 234, 0.72);
  max-width: 145px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dock-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding-left: 0.35rem;
  border-left: 1px solid rgba(214, 200, 174, 0.18);
}

.dock-sound-badge {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #d6c8ae;
}

.dock-icon-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.09);
  color: #f6f4ee;
  transition: background-color 0.15s ease;
}

.dock-icon-btn:hover {
  background: rgba(255, 255, 255, 0.18);
}

.dock-play-btn {
  background: #f6f4ee;
  color: #14241e;
}

.dock-play-btn:hover {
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
