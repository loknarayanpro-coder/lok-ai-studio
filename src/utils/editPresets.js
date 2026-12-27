// Conversational quick-action templates for Edit Existing Project.
// Inserts clear, actionable instructions that preserve unrelated files and features.

export const CONVERSATIONAL_PRESETS = [
  {
    id: 'hero-image',
    label: 'Replace hero image',
    template: 'Replace the hero section image with my uploaded image at /assets/hero.png. Ensure proper aspect ratio, crisp object-fit: cover framing, descriptive alt text, and preserve all unrelated sections and functionality.'
  },
  {
    id: 'navbar-logo',
    label: 'Add logo to navbar',
    template: 'Add my company logo from /assets/logo.svg to the navbar left side with clean height sizing (28–36px), accessible alt text, and proper vertical alignment across desktop and mobile. Preserve existing navigation links.'
  },
  {
    id: 'bg-video',
    label: 'Add background video',
    template: 'Add a responsive, muted, looping background video behind the hero section with a subtle dark scrim for text contrast and a fallback poster image. Respect prefers-reduced-motion.'
  },
  {
    id: 'luxury-refresh',
    label: 'Make more luxurious',
    template: 'Elevate the visual direction to feel more refined and editorial: increase whitespace, tighten the typography hierarchy with a tasteful serif display pairing, soften hairline borders, remove flashy gradients, and refine button/hover transitions while keeping all content and routes working.'
  },
  {
    id: 'redesign-pricing',
    label: 'Redesign pricing',
    template: 'Redesign the pricing section with clear tier hierarchy, crisp tabular figures, concise feature checklists, one clearly highlighted recommended plan, and balanced mobile stacking. Preserve existing links and functionality.'
  },
  {
    id: 'portfolio-gallery',
    label: 'Animated gallery',
    template: 'Add a responsive portfolio gallery section with crisp image frames, category filter buttons, smooth opacity/transform hover reveals, and an accessible lightbox modal. Honor prefers-reduced-motion.'
  },
  {
    id: 'mobile-fix',
    label: 'Improve mobile layout',
    template: 'Audit and improve the mobile layout (390px and 768px): ensure zero horizontal overflow, add or fix the collapsible mobile navigation menu, stack multi-column grids cleanly, ensure comfortable 44px touch targets, and keep typography readable without shrinking below 14px body text.'
  }
]
