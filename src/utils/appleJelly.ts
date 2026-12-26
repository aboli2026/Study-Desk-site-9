/**
 * Global Apple-style tactile jelly/spring rebound animation for all clickable elements.
 * Uses the standalone CSS `scale` property so it composes cleanly with Tailwind's
 * `transform` utilities (e.g. `-translate-y-1/2`, `rotate-180`) without clobbering positioning.
 */

const INTERACTIVE_SELECTOR = [
  'button:not(:disabled):not([aria-disabled="true"])',
  'a[href]',
  '[role="button"]:not([aria-disabled="true"])',
  'label:has(input[type="radio"])',
  'label:has(input[type="checkbox"])',
  'article.cursor-pointer',
  '.task-card-contain.cursor-pointer',
].join(',');

const IGNORED_TARGET_SELECTOR = 'input[type="text"], input[type="search"], input[type="range"], textarea, select, [contenteditable="true"]';

const activeAnimations = new WeakMap<Element, Animation>();

function shouldSkipMotion(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  if (document.documentElement.classList.contains('eco-mode')) return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function playJellyRebound(el: HTMLElement) {
  if (typeof el.animate !== 'function') return;

  const prev = activeAnimations.get(el);
  if (prev) {
    prev.cancel();
  }

  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const isCardOrWide =
    el.tagName === 'ARTICLE' ||
    el.classList.contains('task-card-contain') ||
    el.tagName === 'LABEL' ||
    rect.width > 260;

  const keyframes: Keyframe[] = isCardOrWide
    ? [
        { scale: '0.98 0.974', offset: 0, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
        { scale: '1.012 0.993', offset: 0.44, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
        { scale: '0.997 1.004', offset: 0.74, easing: 'ease-out' },
        { scale: '1 1', offset: 1 },
      ]
    : [
        { scale: '0.92 0.9', offset: 0, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
        { scale: '1.045 0.968', offset: 0.42, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
        { scale: '0.985 1.016', offset: 0.72, easing: 'ease-out' },
        { scale: '1 1', offset: 1 },
      ];

  const animation = el.animate(keyframes, {
    duration: isCardOrWide ? 230 : 260,
    easing: 'linear',
    fill: 'none',
  });

  activeAnimations.set(el, animation);
  animation.onfinish = () => {
    if (activeAnimations.get(el) === animation) {
      activeAnimations.delete(el);
    }
  };
  animation.oncancel = () => {
    if (activeAnimations.get(el) === animation) {
      activeAnimations.delete(el);
    }
  };
}

let initialized = false;

export function initAppleJellyInteractions(): void {
  if (initialized || typeof document === 'undefined') return;
  initialized = true;

  document.addEventListener(
    'click',
    (event) => {
      if (shouldSkipMotion()) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest(IGNORED_TARGET_SELECTOR)) return;

      const interactive = target.closest(INTERACTIVE_SELECTOR);
      if (!(interactive instanceof HTMLElement)) return;
      if (interactive.matches(':disabled, [aria-disabled="true"]')) return;

      playJellyRebound(interactive);
    },
    { capture: true, passive: true }
  );
}
