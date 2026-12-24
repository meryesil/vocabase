<template>
  <div class="surface-bg" aria-hidden="true"></div>
</template>

<style scoped>
.surface-bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  background: var(--bg-primary);
  pointer-events: none;
  transition: background-color 0.2s ease;
}
</style>
