/**
 * @contract
 * @id adapter-react
 * @version 1.0.0
 * @input {Object} { combo, concept, llmFiles }
 * @output {Object} { files: [{ path, content }] }
 * @failure none (pure)
 * @deterministic true
 */
import { layoutBlock, motionBlock, wildcardBlock } from './design-tokens.js';

export const id = 'adapter-react';
export const version = '1.0.0';
export function generate({ combo, concept, llmFiles = [] }) {
  // If LLM produced parseable files, use them (with token injection).
  if (llmFiles.length > 0) {
    return { files: llmFiles };
  }

  // Fallback: static template that maps the chosen layout, motion and
  // wildcard tokens to concrete CSS instead of always centering the column.
  const typo = combo.typography || {};
  const color = combo['color-logic'] || {};
  const layout = combo.layout || {};
  const motion = combo.motion || {};
  const wildcard = combo.wildcard || {};

  const component = `import React from 'react';

export default function TastePage() {
  return (
    <main className="taste-page">
      <h1>${escapeJsx(concept)}</h1>
      <p>A distinct, opinionated design built with Taste.</p>
    </main>
  );
}`;

  const styles = `.taste-page {
  font-family: ${typo.tokens?.fontBody ?? 'sans-serif'};
  line-height: ${typo.tokens?.lineHeight ?? 1.5};
  background: ${color.tokens?.background ?? '#ffffff'};
  color: ${color.tokens?.foreground ?? '#1a1a1a'};
  ${layoutBlock(layout)}
  ${wildcardBlock(wildcard)}
}
.taste-page h1 {
  font-family: ${typo.tokens?.fontHeading ?? 'sans-serif'};
  color: ${color.tokens?.accent ?? '#000000'};
  ${motionBlock(motion)}
}
.taste-page p { margin-top: 1rem; }`;

  return {
    files: [
      { path: 'src/TastePage.jsx', content: component },
      { path: 'src/TastePage.css', content: styles },
    ],
  };
}

function escapeJsx(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
