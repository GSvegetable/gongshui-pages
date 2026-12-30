/* Shuffle the gallery on every load — v1.1.0
 *
 * The order of the cards is not content: every refresh reorders the works with a
 * fresh Fisher–Yates shuffle, so no work is permanently first or last — except the
 * pinned card (data-pinned, 糸守湖), which always stays first and never joins the
 * shuffle. Nothing is stored anywhere, and the shuffle runs before preview-boot.js
 * and main.js read the DOM order, so the works list, the lazy iframe observer and
 * the search filter all see the same order.
 */
(() => {
  'use strict';

  const grid = document.getElementById('works');
  if (!grid) return;
  const cards = [...grid.querySelectorAll(':scope > .preview-card')];
  if (cards.length < 2) return;

  const pinned = cards.filter(card => card.hasAttribute('data-pinned'));
  const rest = cards.filter(card => !card.hasAttribute('data-pinned'));
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  // appendChild moves the existing nodes: listeners, iframes and state stay attached.
  const fragment = document.createDocumentFragment();
  pinned.forEach(card => fragment.appendChild(card));
  rest.forEach(card => fragment.appendChild(card));
  grid.appendChild(fragment);
})();
