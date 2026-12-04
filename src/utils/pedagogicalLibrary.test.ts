import test from 'node:test';
import assert from 'node:assert/strict';
import type { Quiz, ExerciseDefinition } from '../types';
import type { Lesson } from '../types/lessons';
import { filterAndSortCatalog, isCatalogItemIncomplete, fromExercise, fromLesson, fromQuiz, getLibraryTargetTab, normalizeCatalogText, paginateCatalog } from './pedagogicalLibrary';

const quiz = (id: string, title: string): Quiz => ({
  id, title, description: 'Révision générale', category: 'Grammaire',
  class_id: 'c1', created_at: '2026-01-01T00:00:00Z', duration_minutes: 10,
  status: 'draft', questions: [], total_points: 0
} as Quiz);

const exercise = (id: string, title: string): ExerciseDefinition => ({
  id, title, description: 'Les pronoms directs', category: 'Grammaire', level: 'A1',
  status: 'published', created_at: '2026-02-01T00:00:00Z', updated_at: '2026-02-02T00:00:00Z',
  current_version_number: 1, class_ids: [], questions: []
});

const lesson = (id: string): Lesson => ({
  id, slug: id, type: 'grammaire', level: 'A1', duration_min: 15,
  title_it: 'I pronomi diretti', title_fr: 'Les pronoms directs',
  objective: 'Identifier les pronoms COD', status: 'published', method: 'inductive',
  sort_order: 1, access: 'free', created_at: '2026-02-01T00:00:00Z',
  updated_at: '2026-02-03T00:00:00Z', blocks: []
});

test('chaque format dirige vers son module d’origine', () => {
  assert.equal(getLibraryTargetTab('quiz'), 'quizzes');
  assert.equal(getLibraryTargetTab('exercise'), 'exercises');
  assert.equal(getLibraryTargetTab('lesson'), 'lessons');
});

test('normalisation ignore accents, casse et espaces périphériques', () => {
  assert.equal(normalizeCatalogText('  ÉLÈVES À l’ÉCOLE  '), 'eleves a l’ecole');
});

test('les adaptateurs conservent le format et exactement l’identifiant source', () => {
  const q = fromQuiz(quiz('quiz-42', 'Même titre'));
  const e = fromExercise(exercise('ex-42', 'Même titre'));
  const l = fromLesson(lesson('lesson-42'));
  assert.deepEqual([q.sourceType, q.sourceId], ['quiz', 'quiz-42']);
  assert.deepEqual([e.sourceType, e.sourceId], ['exercise', 'ex-42']);
  assert.deepEqual([l.sourceType, l.sourceId], ['lesson', 'lesson-42']);
});

test('les titres identiques restent des ressources distinctes et les filtres se combinent', () => {
  const items = [fromQuiz(quiz('q1', 'Pronomi diretti')), fromExercise(exercise('e1', 'Pronomi diretti')), fromLesson(lesson('l1'))];
  assert.equal(filterAndSortCatalog(items, { query: 'PRONOMI DIRETTI' }).length, 3);
  assert.deepEqual(filterAndSortCatalog(items, { format: 'exercise', level: 'A1', status: 'published' }).map(x => x.sourceId), ['e1']);
});

test('la recherche sans accents retrouve les contenus accentués', () => {
  const item = fromQuiz(quiz('q2', 'Verbi e coniugazione'));
  assert.equal(filterAndSortCatalog([item], { query: 'coniugazione' }).length, 1);
  assert.equal(filterAndSortCatalog([item], { query: 'inesistente' }).length, 0);
});

test('le tri est déterministe et la pagination borne les numéros de page', () => {
  const items = [fromQuiz(quiz('q2', 'Zeta')), fromQuiz(quiz('q1', 'Alfa'))];
  assert.deepEqual(filterAndSortCatalog(items, { sort: 'title' }).map(x => x.title), ['Alfa', 'Zeta']);
  assert.deepEqual(paginateCatalog(items, 99, 1), { items: [items[1]], page: 2, pageCount: 2 });
  assert.deepEqual(paginateCatalog(items, 0, 0).items.length, 1);
});


test('la qualité des métadonnées repère les ressources à compléter sans les modifier', () => {
  const complete = fromExercise(exercise('e-complete', 'Pronomi diretti'));
  const missingLevel = fromQuiz({ ...quiz('q-missing', 'Verbi'), level: null } as Quiz);
  const missingCategory = fromLesson({ ...lesson('l-missing'), type: undefined as unknown as Lesson['type'] });
  assert.equal(isCatalogItemIncomplete(complete), false);
  assert.equal(isCatalogItemIncomplete(missingLevel), true);
  assert.equal(isCatalogItemIncomplete(missingCategory), true);
  const filtered = filterAndSortCatalog([complete, missingLevel, missingCategory], { quality: 'incomplete' });
  assert.deepEqual(filtered.map(item => item.sourceId).sort(), ['l-missing', 'q-missing']);
  assert.equal(complete.level, 'A1');
  assert.equal(complete.category, 'Grammaire');
});
