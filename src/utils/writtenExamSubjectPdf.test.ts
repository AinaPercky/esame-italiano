import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWrittenExamSubjectPdf, getWrittenExamQuestionScoringLabel, getWrittenExamSubjectSummary } from './writtenExamSubjectPdf';
import type { WrittenExam } from './writtenExam';

test('teacher subject PDF renders shared reading text and cloze questions without mutating the definition', () => {
  const exam = {
    title: 'Verifica A2',
    description: 'Comprensione e grammatica.',
    level: 'A2',
    target_language: 'it',
    instruction_language: 'fr',
    duration_minutes: 90,
    class_ids: [],
    status: 'draft',
    display_scale: 100,
    expression_writing_max_points: 10,
    max_attempts: 1,
    shuffle_sections: false,
    shuffle_questions: true,
    shuffle_options: true,
    navigation_mode: 'sequential',
    show_score_after_publish: true,
    show_corrections_after_publish: false,
    integrity_settings: { fullscreen: true, warn_on_tab_switch: true, watermark: false },
    sections: [{
      id: 'reading',
      title: 'Compréhension écrite',
      instructions: 'Leggi il testo e rispondi.',
      points: 4,
      shuffle: true,
      support_text: 'Maria abita a Torino e lavora in una scuola.',
      questions: [{
        id: 'q1', type: 'qcm', prompt: 'Dove abita Maria?', points: 2,
        options: [{ id: 'a', label: 'A Torino' }, { id: 'b', label: 'A Roma' }],
        answer_key: { correctOptionId: 'a' }
      }, {
        id: 'q2', type: 'text', prompt: 'Dove lavora Maria?', points: 2,
        answer_key: { acceptedAnswers: ['In una scuola'] }
      }]
    }, {
      id: 'grammar',
      title: 'Grammaire – Verbes à trous',
      instructions: 'Scegli il verbo e coniugalo.',
      points: 2,
      shuffle: true,
      questions: [{
        id: 'q3', type: 'verbes_trous', prompt: 'Completa le frasi.', points: 2,
        verbes_trous: {
          titre: 'Quale verbo?',
          consigne: 'Trascina il verbo e scrivi la forma corretta.',
          points_par_phrase: 2,
          banque: ['essere', 'andare'],
          phrases: [{ id: 'v1', debut: 'Domani noi ', fin: ' a Roma.' }]
        },
        answer_key: { phrases: [{ id: 'v1', verbe: 'andare', reponses: ['andremo'] }] }
      }]
    }]
  } as WrittenExam;
  const before = JSON.stringify(exam);
  const pdf = createWrittenExamSubjectPdf(exam);
  assert.ok(pdf.output('arraybuffer').byteLength > 1000);
  const summary = getWrittenExamSubjectSummary(exam);
  assert.equal(summary.totalPoints, 16);
  assert.equal(summary.durationMinutes, 90);
  assert.deepEqual(summary.sections.map(section => section.points), [4, 2]);
  assert.deepEqual(summary.sections.map(section => section.durationSeconds), [49, 32]);
  assert.match(getWrittenExamQuestionScoringLabel(exam.sections[1].questions[0]), /pt\(s\) par phrase/);
  assert.equal(JSON.stringify(exam), before, 'PDF generation must not mutate the exam or its private answer keys');
});

test('teacher subject PDF scoring labels distinguish QCM, verb gaps, word gaps and written expression', () => {
  assert.equal(getWrittenExamQuestionScoringLabel({ id: 'qcm-test', type: 'qcm', prompt: 'Question', points: 2, answer_key: {} } as WrittenExam['sections'][number]['questions'][number]), '2 pt(s) pour la bonne réponse');
  assert.equal(getWrittenExamQuestionScoringLabel({ id: 'mots-test', type: 'mots_trous', prompt: 'Question', points: 6, answer_key: {}, mots_trous: { points_par_phrase: 2, banque: [], phrases: [{ id: '1', debut: '', fin: '' }, { id: '2', debut: '', fin: '' }, { id: '3', debut: '', fin: '' }] } } as WrittenExam['sections'][number]['questions'][number]), '2 pt(s) par mot correctement placé');
  assert.match(getWrittenExamQuestionScoringLabel({ id: 'expression-test', type: 'expression_ecrite', prompt: 'Question', points: 10, answer_key: {} } as WrittenExam['sections'][number]['questions'][number]), /correction manuelle/);
});
