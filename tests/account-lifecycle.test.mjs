import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../scripts/account.js', import.meta.url), 'utf8');

test('account modal removes its document-level Escape listener on every close path', () => {
  assert.match(source, /let escapeHandler = null;/);
  assert.match(source, /if \(escapeHandler\)\s*\{\s*document\.removeEventListener\('keydown', escapeHandler\);\s*escapeHandler = null;/);
  assert.match(source, /escapeHandler = event =>\s*\{[\s\S]*?if \(event\.key === 'Escape'\)\s*\{\s*close\(\);/);
});

test('account modal ignores async account data after the modal has been removed', () => {
  assert.match(source, /const modal = dialog;/);
  assert.match(source, /if \(!modal\.isConnected\) return;/);
});

test('Escape closes the account modal and restores focus to its trigger', () => {
  assert.match(source, /close\(\);\s*entry\.focus\(\);/);
});
