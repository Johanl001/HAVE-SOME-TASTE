/**
 * @contract
 * @id adapter-vue
 * @version 1.0.0
 * @input {Object} { combo, concept, llmFiles }
 * @output {Object} { files: [{ path, content }] }
 * @failure none (pure)
 * @deterministic true
 */
export const id = 'adapter-vue';
export const version = '1.0.0';
export function generate({ combo, concept, llmFiles = [] }) {
  // If LLM produced parseable files, use them (with token injection).
  if (llmFiles.length > 0) {
    return { files: llmFiles };
  }

  // Fallback: static template with design tokens (current behavior).
  const typo = combo.typography || {};
  const color = combo['color-logic'] || {};
  const motion = combo.motion || {};

  const component = `<template>
  <main class="taste-page">
    <h1>${escapeHtml(concept)}</h1>
    <p>A distinct, opinionated design built with Taste.</p>
  </main>
</template>

<script setup>
import { ref } from 'vue';
const msg = ref('Taste');
</script>

<style scoped>
.taste-page {
  font-family: ${typo.tokens?.fontBody ?? 'sans-serif'};
  line-height: ${typo.tokens?.lineHeight ?? 1.5};
  background: ${color.tokens?.background ?? '#ffffff'};
  color: ${color.tokens?.foreground ?? '#1a1a1a'};
  max-width: ${typo.tokens?.maxWidth ?? '70ch'};
  margin: 0 auto;
  padding: 2rem;
  transition: ${motion.tokens?.transition ?? 'none'};
}
.taste-page h1 {
  font-family: ${typo.tokens?.fontHeading ?? 'sans-serif'};
  color: ${color.tokens?.accent ?? '#000000'};
}
.taste-page p { margin-top: 1rem; }
</style>`;

  return {
    files: [{ path: 'src/TastePage.vue', content: component }],
  };
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
