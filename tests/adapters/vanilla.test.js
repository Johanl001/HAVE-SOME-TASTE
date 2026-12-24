import { describe, it } from 'node:test';
import assert from 'node:assert';
import { generate } from '../../skills/adapters/vanilla.js';

function baseCombo() {
  return {
    typography: { id: 'printed-book', tokens: { fontHeading: 'serif', fontBody: 'serif', lineHeight: 1.6, maxWidth: '64ch' } },
    'color-logic': { id: 'muted-earth', tokens: { background: '#f5f1e8', foreground: '#3d3a33', accent: '#b06a3e', palette: [] } },
    motion: { id: 'none', tokens: { motion: 'none', transition: 'none' } },
    layout: { id: 'centered-column', tokens: { layout: 'centered-column', maxWidth: '64ch', margin: 'auto', padding: '2rem' } },
    wildcard: { id: 'paper-texture-overlay', tokens: { wildcard: 'paper-texture-overlay', effect: 'background-grain' } },
  };
}

function cssOf(combo) {
  const { files } = generate({ combo, concept: 'a concept' });
  return files.find((f) => f.path === 'style.css').content;
}

describe('vanilla adapter layout mapping', () => {
  it('applies asymmetric-grid layout instead of always centered-column', () => {
    const combo = { ...baseCombo(), layout: { id: 'asymmetric-grid', tokens: { layout: 'asymmetric-grid', grid: 'irregular-tracks', gap: '1.5rem' } } };
    const css = cssOf(combo);
    assert.ok(css.includes('grid'), 'asymmetric grid should produce grid layout CSS');
    assert.ok(css.includes('1.5rem'), 'gap should be applied');
    assert.ok(!/margin:\s*0\s*auto/.test(css), 'should not default to centered-column auto margins');
  });

  it('applies card-cluster layout with gap', () => {
    const combo = { ...baseCombo(), layout: { id: 'card-cluster', tokens: { layout: 'card-cluster', gap: '2rem', cardRadius: '0.5rem' } } };
    const css = cssOf(combo);
    assert.ok(css.includes('gap'), 'card cluster should apply gap');
    assert.ok(css.includes('2rem'), 'card gap should be 2rem');
  });

  it('applies glitch-accent wildcard effect', () => {
    const combo = { ...baseCombo(), wildcard: { id: 'glitch-accent', tokens: { wildcard: 'glitch-accent', effect: 'chromatic-hover' } } };
    const css = cssOf(combo);
    assert.ok(/glitch|chromatic/i.test(css), 'glitch-accent wildcard should produce a glitch/chromatic effect');
  });

  it('applies stagger motion as sequential reveal', () => {
    const combo = { ...baseCombo(), motion: { id: 'stagger', tokens: { motion: 'stagger', delay: 'sequential-reveal' } } };
    const css = cssOf(combo);
    assert.ok(/stagger|sequential/i.test(css), 'stagger motion should produce a sequential-reveal effect');
  });
});
