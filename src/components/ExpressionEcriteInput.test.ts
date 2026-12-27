import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExpressionEcriteInput } from './ExpressionEcriteInput';

test('ExpressionEcriteInput disables autocorrect/spellcheck/autocomplete/autocapitalize and shows live counts', () => {
  const value = 'Prima riga della redazione.\n\nSeconda riga più lunga.';
  const html = renderToStaticMarkup(
    React.createElement(ExpressionEcriteInput, {
      value,
      onChange: () => {}
    })
  );

  assert.match(html, /<textarea[^>]*spellcheck="false"/i);
  assert.match(html, /<textarea[^>]*autocomplete="off"/i);
  assert.match(html, /<textarea[^>]*autocorrect="off"/i);
  assert.match(html, /<textarea[^>]*autocapitalize="off"/i);
  assert.match(html, /data-gramm="false"/i);
  assert.match(html, /data-enable-grammarly="false"/i);
  assert.match(html, /Copier-coller désactivé/);
  assert.match(html, /Correcteur automatique désactivé/);
  assert.match(html, /<label[^>]*>Zone de rédaction d’expression écrite<\/label>/);
  assert.match(html, /<fieldset[^>]*lang="it"/);
  assert.match(html, /aria-label="Insérer le caractère à"/);
  assert.match(html, /min-h-\[260px\]/);
  assert.match(html, /8 mots/);
  assert.match(html, new RegExp(`${value.length} caractères`));
  assert.ok(html.includes('Prima riga della redazione.\n\nSeconda riga più lunga.'));
});

test('ExpressionEcriteInput handles empty value and disabled state cleanly', () => {
  const html = renderToStaticMarkup(
    React.createElement(ExpressionEcriteInput, {
      value: '',
      disabled: true,
      onChange: () => {}
    })
  );

  assert.match(html, /0 mot/);
  assert.match(html, /0 caractère/);
  assert.match(html, /disabled=""/i);
  assert.match(html, /<fieldset[^>]*disabled=""/i);
  assert.match(html, /enregistrée/i);
});
