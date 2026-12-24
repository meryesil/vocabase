<script setup>
defineProps({
  mode: {
    type: String,
    default: 'login',
  },
})
</script>

<template>
  <aside class="auth-showcase" aria-hidden="true">
    <img src="/auth-editorial.jpg" alt="" class="showcase-photo" />
    <div class="showcase-scrim"></div>
    <div class="showcase-caption">
      <span class="caption-eyebrow">VOCABASE · YÖKDİL &amp; YDS</span>
      <p v-if="mode === 'login'" class="caption-text">
        Kendi kelime defteriniz, kendi çalışma düzeniniz.
      </p>
      <p v-else class="caption-text">
        Sınav kelimelerini tek yerde toplayın, düzenli tekrarla kalıcı öğrenin.
      </p>
    </div>
  </aside>
</template>

<style scoped>
.auth-showcase {
  position: relative;
  min-height: 100vh;
  background: #0f172a;
  overflow: hidden;
  border-left: 1px solid var(--border);
}

.showcase-photo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  display: block;
}

.showcase-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(11, 15, 25, 0.84) 0%,
    rgba(11, 15, 25, 0.28) 38%,
    rgba(11, 15, 25, 0.06) 100%
  );
  pointer-events: none;
}

.showcase-caption {
  position: absolute;
  left: 2.75rem;
  right: 2.75rem;
  bottom: 2.75rem;
  z-index: 1;
  max-width: 440px;
}

.caption-eyebrow {
  display: block;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: rgba(226, 232, 240, 0.75);
  margin-bottom: 0.5rem;
}

.caption-text {
  font-size: 1.35rem;
  font-weight: 600;
  line-height: 1.38;
  letter-spacing: -0.015em;
  color: #f8fafc;
}

@media (max-width: 960px) {
  .auth-showcase {
    display: none;
  }
}
</style>
