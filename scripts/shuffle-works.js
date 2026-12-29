/* Shuffle the gallery on every load — v1.0.0
 *
 * The order of the cards is not content: every refresh reorders the works with a
 * fresh Fisher–Yates shuffle, so no work is permanently first or last. Nothing is
 * stored anywhere, and the shuffle runs before preview-boot.js and
 * main.js read the DOM order, so the works list, the lazy iframe observer and the
 * search filter all see the same order.
 */
(() => {
  'use strict';

  const grid = document.getElementById('works');
  if (!grid) return;
  const cards = [...grid.querySelectorAll(':scope > .preview-card')];
  if (cards.length < 2) return;

  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  // appendChild moves the existing nodes: listeners, iframes and state stay attached.
  const fragment = document.createDocumentFragment();
  cards.forEach(card => fragment.appendChild(card));
  grid.appendChild(fragment);
})();
