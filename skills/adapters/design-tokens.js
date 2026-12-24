/**
 * Converts resolved dimension tokens into CSS declarations so the generated
 * output actually reflects the chosen layout, motion and wildcard instead of
 * always defaulting to a centered column.
 *
 * Each adapter assembles these into its stylesheet. Kept in one place so
 * vanilla, react, vue and svelte map answers to the same visual behavior.
 */
export function layoutBlock(layout) {
  const t = layout && layout.tokens ? layout.tokens : {};
  switch (layout && layout.id) {
    case 'asymmetric-grid':
      return `display: grid;\n  grid-template-columns: ${t.grid ?? 'irregular-tracks'};\n  gap: ${t.gap ?? '1.5rem'};\n`;
    case 'card-cluster':
      return `display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));\n  gap: ${t.gap ?? '2rem'};\n  border-radius: ${t.cardRadius ?? '0.5rem'};\n`;
    case 'full-bleed-sections':
      return `width: ${t.width ?? '100%'};\n  padding: ${t.sectionPadding ?? '4rem 0'};\n`;
    case 'sidebar-content':
      return `display: grid;\n  grid-template-columns: ${t.sidebarWidth ?? '260px'} 1fr;\n  gap: 2rem;\n`;
    case 'newspaper-columns':
      return `column-count: ${t.columnCount ?? 3};\n  text-align: ${t.textAlign ?? 'justify'};\n`;
    case 'centered-column':
    default:
      return `max-width: ${t.maxWidth ?? '64ch'};\n  margin: ${t.margin ?? '0 auto'};\n  padding: ${t.padding ?? '2rem'};\n`;
  }
}

export function motionBlock(motion) {
  const t = motion && motion.tokens ? motion.tokens : {};
  switch (motion && motion.id) {
    case 'stagger':
      return `transition: ${t.transition ?? 'opacity 200ms ease-out'};\n  animation-delay: sequential-reveal;\n`;
    case 'subtle-fade':
      return `transition: ${t.transition ?? 'opacity 200ms ease-out'};\n`;
    case 'slide-in':
      return `transition: ${t.transition ?? 'transform 300ms ease-out'};\n`;
    case 'bounce':
      return `transition: ${t.transition ?? 'all 400ms cubic-bezier(0.68,-0.55,0.27,1.55)'};\n`;
    case 'morph':
      return `transition: ${t.transition ?? 'all 400ms ease'};\n`;
    case 'none':
    default:
      return `transition: ${t.transition ?? 'none'};\n`;
  }
}

export function wildcardBlock(wildcard) {
  const t = wildcard && wildcard.tokens ? wildcard.tokens : {};
  switch (wildcard && wildcard.id) {
    case 'glitch-accent':
      return `&:hover { outline: 2px solid var(--accent); animation: chromatic-hover 0.4s infinite alternate; }\n`;
    case 'paper-texture-overlay':
      return `background-image: ${t.effect === 'background-grain' ? 'linear-gradient(rgba(0,0,0,0.03) 50%, transparent 50%)' : 'none'};\n`;
    case 'hand-drawn-borders':
      return `border: 1px dashed var(--fg); border-radius: 4px;\n`;
    case 'gradient-mesh-background':
      return `background: radial-gradient(circle at center, var(--accent) 0%, var(--bg) 70%);\n`;
    case 'asymmetric-shadows':
      return `box-shadow: ${t.effect === 'irregular-shadow' ? '10px 10px 0 var(--accent)' : 'none'};\n`;
    case 'rotated-elements':
      return `transform: rotate(${t.effect === 'rotation' ? '1.5deg' : '0deg'});\n`;
    default:
      return '';
  }
}
