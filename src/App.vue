<script setup>
import { ref, computed, onMounted } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import AnimatedBackground from '@/components/AnimatedBackground.vue'
import AppIcon from '@/components/AppIcon.vue'
import FloatingStudyTimer from '@/components/FloatingStudyTimer.vue'

const route = useRoute()
const theme = ref(localStorage.getItem('theme') || 'dark')

// Landing, Login ve Register sayfalarında tema butonu kendi üst alanında; sadece onboarding'de sağ üstte göster
const showCornerThemeToggle = computed(() => route.name === 'onboarding')

function toggleTheme() {
  const next = theme.value === 'dark' ? 'light' : 'dark'
  theme.value = next
  localStorage.setItem('theme', next)
  document.documentElement.setAttribute('data-theme', next)
}

onMounted(() => {
  document.documentElement.setAttribute('data-theme', theme.value)
})
</script>

<template>
  <AnimatedBackground />

  <button
    v-if="showCornerThemeToggle"
    type="button"
    class="corner-theme-btn"
    @click="toggleTheme"
    :title="theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'"
    :aria-label="theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'"
  >
    <AppIcon :name="theme === 'dark' ? 'sun' : 'moon'" :size="16" />
  </button>

  <RouterView v-slot="{ Component }">
    <Transition name="fade" mode="out-in">
      <component :is="Component" />
    </Transition>
  </RouterView>

  <FloatingStudyTimer />
</template>

<style>
.corner-theme-btn {
  position: fixed;
  top: 18px;
  right: 18px;
  z-index: 9999;
  width: 38px;
  height: 38px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-card);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.corner-theme-btn:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
  background: var(--bg-card-hover);
}
</style>
