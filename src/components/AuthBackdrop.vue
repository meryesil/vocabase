<script setup>
defineProps({
  subtle: {
    type: Boolean,
    default: false,
  },
})

const wordRows = [
  {
    speed: 'slow',
    direction: 'left',
    blur: 'far',
    items: [
      { word: 'nevertheless', pos: 'conj.', gloss: 'buna rağmen' },
      { word: 'corroborate', pos: 'v.', gloss: 'doğrulamak' },
      { word: 'ubiquitous', pos: 'adj.', gloss: 'her yerde bulunan' },
      { word: 'alleviate', pos: 'v.', gloss: 'hafifletmek' },
      { word: 'discrepancy', pos: 'n.', gloss: 'tutarsızlık' },
      { word: 'unprecedented', pos: 'adj.', gloss: 'eşi görülmemiş' },
    ],
  },
  {
    speed: 'medium',
    direction: 'right',
    blur: 'mid',
    items: [
      { word: 'substantiate', pos: 'v.', gloss: 'kanıtlamak' },
      { word: 'ameliorate', pos: 'v.', gloss: 'iyileştirmek' },
      { word: 'predominant', pos: 'adj.', gloss: 'baskın, egemen' },
      { word: 'consequently', pos: 'adv.', gloss: 'sonuç olarak' },
      { word: 'mitigate', pos: 'v.', gloss: 'azaltmak' },
      { word: 'empirical', pos: 'adj.', gloss: 'deneysel' },
    ],
  },
  {
    speed: 'slower',
    direction: 'left',
    blur: 'near',
    items: [
      { word: 'deteriorate', pos: 'v.', gloss: 'kötüleşmek' },
      { word: 'exacerbate', pos: 'v.', gloss: 'şiddetlendirmek' },
      { word: 'proliferation', pos: 'n.', gloss: 'hızlı artış' },
      { word: 'scrutinize', pos: 'v.', gloss: 'titizlikle incelemek' },
      { word: 'coherent', pos: 'adj.', gloss: 'tutarlı' },
      { word: 'feasible', pos: 'adj.', gloss: 'uygulanabilir' },
    ],
  },
  {
    speed: 'medium',
    direction: 'right',
    blur: 'mid',
    items: [
      { word: 'hypothesis', pos: 'n.', gloss: 'varsayım' },
      { word: 'inevitable', pos: 'adj.', gloss: 'kaçınılmaz' },
      { word: 'ambiguous', pos: 'adj.', gloss: 'belirsiz' },
      { word: 'fluctuate', pos: 'v.', gloss: 'dalgalanmak' },
      { word: 'comprehensive', pos: 'adj.', gloss: 'kapsamlı' },
      { word: 'notwithstanding', pos: 'prep.', gloss: 'karşın' },
    ],
  },
  {
    speed: 'slow',
    direction: 'left',
    blur: 'far',
    items: [
      { word: 'repercussion', pos: 'n.', gloss: 'yankı, sonuç' },
      { word: 'sustainable', pos: 'adj.', gloss: 'sürdürülebilir' },
      { word: 'contemplate', pos: 'v.', gloss: 'derinlemesine düşünmek' },
      { word: 'indispensable', pos: 'adj.', gloss: 'vazgeçilmez' },
      { word: 'prevalent', pos: 'adj.', gloss: 'yaygın' },
      { word: 'trajectory', pos: 'n.', gloss: 'yörünge, gidişat' },
    ],
  },
]
</script>

<template>
  <div class="lexicon-backdrop" :class="{ subtle }" aria-hidden="true">
    <div class="lexicon-field">
      <div
        v-for="(row, idx) in wordRows"
        :key="idx"
        class="lexicon-row"
        :class="[`blur-${row.blur}`, `dir-${row.direction}`, `spd-${row.speed}`]"
      >
        <div class="lexicon-track">
          <div v-for="copy in 2" :key="copy" class="lexicon-group">
            <div v-for="item in row.items" :key="`${copy}-${item.word}`" class="lex-chip">
              <span class="lex-word">{{ item.word }}</span>
              <span class="lex-meta">{{ item.pos }} · {{ item.gloss }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="lexicon-vignette"></div>
  </div>
</template>

<style scoped>
.lexicon-backdrop {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  user-select: none;
}

.lexicon-field {
  position: absolute;
  inset: -6% -8%;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 2.25rem;
  transform: rotate(-4deg);
}

.lexicon-row {
  display: flex;
  overflow: hidden;
  width: 100%;
}

.lexicon-track {
  display: flex;
  width: max-content;
  will-change: transform;
}

.lexicon-group {
  display: flex;
  align-items: center;
  gap: 2.25rem;
  padding-right: 2.25rem;
}

.lex-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 0.65rem;
  padding: 0.7rem 1.35rem;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: rgba(18, 23, 34, 0.55);
  white-space: nowrap;
}

[data-theme="light"] .lex-chip {
  background: rgba(255, 255, 255, 0.78);
  border-color: rgba(15, 23, 42, 0.08);
}

.lex-word {
  font-family: var(--font-serif);
  font-size: 1.65rem;
  font-weight: 500;
  color: var(--text-primary);
  letter-spacing: -0.015em;
}

.lex-meta {
  font-family: var(--font-mono);
  font-size: 0.74rem;
  color: var(--text-muted);
}

/* Depth-of-field blur layers */
.blur-far {
  opacity: 0.22;
  filter: blur(2.8px);
}

.blur-mid {
  opacity: 0.34;
  filter: blur(1.4px);
}

.blur-near {
  opacity: 0.42;
  filter: blur(0.6px);
}

[data-theme="light"] .blur-far {
  opacity: 0.42;
  filter: blur(2.6px);
}

[data-theme="light"] .blur-mid {
  opacity: 0.58;
  filter: blur(1.3px);
}

[data-theme="light"] .blur-near {
  opacity: 0.68;
  filter: blur(0.5px);
}

/* Smooth ambient drift */
.dir-left.spd-slow .lexicon-track {
  animation: drift-left 92s linear infinite;
}

.dir-left.spd-slower .lexicon-track {
  animation: drift-left 115s linear infinite;
}

.dir-right.spd-medium .lexicon-track {
  animation: drift-right 84s linear infinite;
}

@keyframes drift-left {
  0% {
    transform: translateX(0);
  }
  100% {
    transform: translateX(-50%);
  }
}

@keyframes drift-right {
  0% {
    transform: translateX(-50%);
  }
  100% {
    transform: translateX(0);
  }
}

/* Center focus vignette so the auth card stands out crisply */
.lexicon-vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse 58% 68% at 50% 50%,
    rgba(9, 11, 16, 0.88) 0%,
    rgba(9, 11, 16, 0.58) 54%,
    rgba(9, 11, 16, 0.86) 100%
  );
}

[data-theme="light"] .lexicon-vignette {
  background: radial-gradient(
    ellipse 58% 68% at 50% 50%,
    rgba(247, 248, 250, 0.92) 0%,
    rgba(247, 248, 250, 0.52) 56%,
    rgba(247, 248, 250, 0.84) 100%
  );
}

/* Subtle mode for Landing & Onboarding pages */
.lexicon-backdrop.subtle .blur-far {
  opacity: 0.14;
  filter: blur(3.2px);
}

.lexicon-backdrop.subtle .blur-mid {
  opacity: 0.22;
  filter: blur(1.8px);
}

.lexicon-backdrop.subtle .blur-near {
  opacity: 0.28;
  filter: blur(1px);
}

[data-theme="light"] .lexicon-backdrop.subtle .blur-far {
  opacity: 0.28;
  filter: blur(3px);
}

[data-theme="light"] .lexicon-backdrop.subtle .blur-mid {
  opacity: 0.38;
  filter: blur(1.7px);
}

[data-theme="light"] .lexicon-backdrop.subtle .blur-near {
  opacity: 0.45;
  filter: blur(0.9px);
}

[data-theme="light"] .lexicon-backdrop.subtle .lexicon-vignette {
  background: radial-gradient(
    ellipse 72% 76% at 50% 44%,
    rgba(246, 246, 247, 0.86) 0%,
    rgba(246, 246, 247, 0.56) 62%,
    rgba(246, 246, 247, 0.82) 100%
  );
}

.lexicon-backdrop.subtle .lexicon-vignette {
  background: radial-gradient(
    ellipse 72% 76% at 50% 44%,
    rgba(12, 12, 14, 0.84) 0%,
    rgba(12, 12, 14, 0.58) 62%,
    rgba(12, 12, 14, 0.84) 100%
  );
}

@media (prefers-reduced-motion: reduce) {
  .lexicon-track {
    animation: none !important;
  }
}
</style>
