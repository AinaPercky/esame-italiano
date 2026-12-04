import test from 'node:test';
import assert from 'node:assert/strict';
import { auditMetadata, renderMarkdown } from './audit-pedagogical-metadata.mjs';

test('detects missing level, non-canonical category and incomplete question diagnostics', () => {
  const report = auditMetadata({
    quizzes: [{
      id: 'q-1', title: 'Quiz A', status: 'launched', category: 'Grammatica',
      questions: [{ id: 'question-1', competency: 'Pronoms COD' }],
    }],
    exercises: [{ id: 'e-1', title: 'Exercice', category: 'Grammaire', level: 'A1', status: 'published' }],
    lessons: [{ id: 'l-1', title_it: 'Lezione', type: 'grammar', level: 'B1' }],
  });
  assert.equal(report.counts.quizzes.missing_level, 1);
  assert.ok(report.issues.some(item => item.code === 'NON_CANONICAL_CATEGORY'));
  assert.ok(report.issues.some(item => item.code === 'QUESTION_DIAGNOSTIC_METADATA_INCOMPLETE'));
});

test('reports duplicate titles without merging distinct records', () => {
  const report = auditMetadata({
    quizzes: [
      { id: 'q-a', title: 'La cucina e le ricette', category: 'Vocabulaire', level: 'A1', status: 'draft', questions: [] },
      { id: 'q-b', title: 'La cucina e le ricette', category: 'Vocabulaire', level: 'A1', status: 'launched', questions: [] },
    ],
  });
  const duplicate = report.issues.find(item => item.code === 'DUPLICATE_TITLE_REVIEW');
  assert.match(duplicate.message, /q-a, q-b/);
  assert.equal(report.counts.quizzes.total, 2);
});

test('rejects invalid levels and statuses while accepting canonical metadata', () => {
  const report = auditMetadata({
    exercises: [{ id: 'e-1', title: 'E', category: 'Grammaire', level: 'D1', status: 'launched' }],
  });
  assert.ok(report.issues.some(item => item.code === 'INVALID_LEVEL'));
  assert.ok(report.issues.some(item => item.code === 'INVALID_STATUS'));
});

test('renders a Markdown summary', () => {
  const markdown = renderMarkdown(auditMetadata({ quizzes: [], exercises: [], lessons: [] }));
  assert.match(markdown, /Rapport d’audit/);
  assert.match(markdown, /Aucune anomalie détectée/);
});
