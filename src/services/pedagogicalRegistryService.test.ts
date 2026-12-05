import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRegistryCatalog, parseRegistryEditorOptions } from './pedagogicalRegistryService';

test('parseRegistryCatalog keeps staff resource links and validates pagination', () => {
  const result = parseRegistryCatalog({
    items: [{
      id: 'family-1',
      resource_code: 'IT-GRAM-CODCOI-A1-001',
      title: 'Pronomi COD e COI',
      language_code: 'it',
      domain_code: 'GRAM',
      topic_code: 'CODCOI',
      topic_label: 'Pronomi COD e COI',
      cefr_level: 'A1',
      difficulty_code: 'D1',
      objective_code: 'RECOGNIZE',
      status: 'draft',
      created_at: '2026-12-05T00:00:00Z',
      updated_at: '2026-12-05T00:00:00Z',
      tags: [{ slug: 'pronomi', label: 'Pronomi' }],
      formats: { quiz: 1, exercise: 2 },
      resource_links: [{ format: 'quiz', id: 'quiz-1' }]
    }],
    total: 1, page: 1, page_size: 20, has_more: false
  });
  assert.equal(result.total, 1);
  assert.equal(result.items[0].resource_links[0].id, 'quiz-1');
  assert.equal(result.items[0].formats.exercise, 2);
});

test('parseRegistryCatalog rejects malformed family links', () => {
  assert.throws(() => parseRegistryCatalog({
    items: [{
      id: 'family-1', resource_code: 'X', title: 'T', language_code: 'it',
      domain_code: 'GRAM', topic_code: 'CODCOI', topic_label: 'Topic',
      status: 'draft', resource_links: [{ format: 'unknown', id: '1' }]
    }],
    total: 1, page: 1, page_size: 20
  }), /liaison de ressource/);
});

test('parseRegistryEditorOptions validates all editor reference lists', () => {
  const options = parseRegistryEditorOptions({
    languages: [{ code: 'it', label: 'Italiano' }],
    domains: [{ code: 'GRAM', label: 'Grammatica' }],
    topics: [{ id: 'topic-1', code: 'CODCOI', label: 'Pronomi COD e COI', language_code: 'it', domain_code: 'GRAM' }],
    difficulties: [{ code: 'D1', label: 'Découverte', description: 'Reconnaissance', position: 1 }],
    objectives: [{ code: 'RECOGNIZE', label: 'Reconnaître' }],
    tags: [{ slug: 'pronomi', label: 'Pronomi' }]
  });
  assert.equal(options.topics[0].code, 'CODCOI');
  assert.equal(options.tags[0].slug, 'pronomi');
});

test('parseRegistryEditorOptions rejects malformed reference data', () => {
  assert.throws(() => parseRegistryEditorOptions({
    languages: [], domains: [], topics: [], difficulties: [], objectives: [], tags: [null]
  }), /option du registre/);
});
