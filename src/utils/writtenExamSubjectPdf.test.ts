import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createWrittenExamSubjectPdf,
  getWrittenExamQuestionScoringLabel,
  getWrittenExamSubjectSummary,
  sanitizePdfText
} from './writtenExamSubjectPdf';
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

test('sanitizePdfText replaces arrows and unsupported Unicode while keeping French/Italian accents', () => {
  assert.equal(
    sanitizePdfText('Esempio: (tu) Compra [il pane] [a me]! → Compramelo!'),
    'Esempio: (tu) Compra [il pane] [a me]! -> Compramelo!'
  );
  assert.equal(sanitizePdfText('A\u202FB · é è à ù ì ò ç ’ « » –'), 'A B · é è à ù ì ò ç ’ « » –');
  assert.equal(sanitizePdfText('a ≤ b ≠ c ≥ d ★'), 'a <= b != c >= d *');
  assert.equal(sanitizePdfText('e\u0301'), 'é');
});

test('teacher subject PDF prevents UTF-16 null-byte corruption for arrow instructions and fixes singular point label', () => {
  const exam = {
    title: 'Imperativo e pronomi',
    description: 'Esercizi di trasformazione.',
    level: 'B1',
    target_language: 'it',
    instruction_language: 'fr',
    duration_minutes: 6,
    class_ids: [],
    status: 'draft',
    display_scale: 20,
    expression_writing_max_points: 0,
    max_attempts: 1,
    shuffle_sections: false,
    shuffle_questions: false,
    shuffle_options: false,
    navigation_mode: 'sequential',
    show_score_after_publish: true,
    show_corrections_after_publish: false,
    integrity_settings: { fullscreen: false, warn_on_tab_switch: false, watermark: false },
    sections: [{
      id: 'sec-1',
      title: 'IMPERATIVO E PRONOMI COMBINATI',
      instructions: 'Riscrivi la frase e sostituisci le parti tra parentesi quadre con i pronomi. Esempio: (tu) Compra [il pane] [a me]! → Compramelo!',
      points: 5,
      shuffle: false,
      questions: [{
        id: 'q1',
        type: 'text',
        prompt: "(tu) Da' [il libro] [a me]!",
        points: 1,
        time_limit_seconds: 60,
        answer_key: { acceptedAnswers: ['Dammelo!'] }
      }, {
        id: 'q2',
        type: 'reorder',
        prompt: 'Riordina le parole.',
        points: 2,
        items: [{ id: 'i1', text: 'Ciao' }, { id: 'i2', text: 'Marco' }],
        answer_key: { correctOrder: ['i1', 'i2'] }
      }]
    }]
  } as WrittenExam;

  const pdf = createWrittenExamSubjectPdf(exam);
  const raw = pdf.output();
  assert.ok(!raw.includes('\u0000R'), 'PDF stream must not encode Helvetica text as UTF-16BE with null bytes');
  assert.ok(raw.includes('->'), 'Arrow in instructions must be safely rendered as ->');
  assert.ok(raw.includes('Compramelo!'), 'Instruction example after arrow must remain intact');
  assert.ok(raw.includes('PARTE 1'), 'Section banner label must be in Italian');
  assert.ok(raw.includes('1. Esercizio 1'), 'Exercise label must be in Italian');
  assert.ok(raw.includes('CONSEGNA'), 'Instructions callout label must be in Italian');
  assert.ok(raw.includes('Punteggio:'), 'Scoring label must appear in Italian on detailed question types');
  assert.ok(raw.includes('Pagina 1 /'), 'Footer pagination label must be in Italian');
  assert.ok(raw.includes('1 punto'), 'Singular 1-point exercises must render "1 punto"');
  assert.ok(!raw.includes('1 points'), 'French plural label must not appear');
  assert.ok(!raw.includes('Exercice '), 'French "Exercice" label must not appear');
  assert.ok(!raw.includes('Dammelo!'), 'Private answer keys must never be printed in the student subject PDF');
});

test('inline-blank text questions omit extra full-width answer lines and fit compactly on one page', () => {
  const inlineQuestions = Array.from({ length: 10 }, (_, idx) => ({
    id: `p${idx + 1}`,
    type: 'text' as const,
    prompt: `Hai telefonato a tua madre? Sì, ___ ho telefonato stamattina (${idx + 1}).`,
    points: 0.5,
    time_limit_seconds: 60,
    answer_key: { acceptedAnswers: ['le'] }
  }));

  const exam = {
    title: 'Esame Vianova A2',
    description: '',
    level: 'A2',
    target_language: 'it',
    instruction_language: 'it',
    duration_minutes: 9,
    class_ids: [],
    status: 'draft',
    display_scale: 20,
    expression_writing_max_points: 0,
    max_attempts: 1,
    shuffle_sections: false,
    shuffle_questions: false,
    shuffle_options: false,
    navigation_mode: 'sequential',
    show_score_after_publish: true,
    show_corrections_after_publish: false,
    integrity_settings: { fullscreen: false, warn_on_tab_switch: false, watermark: false },
    sections: [{
      id: 'sec-pron',
      title: 'IL PRONOME GIUSTO',
      instructions: 'Completa con un pronome diretto, indiretto, riflessivo, ci o ne.',
      points: 5,
      shuffle: false,
      questions: inlineQuestions
    }]
  } as WrittenExam;

  const pdf = createWrittenExamSubjectPdf(exam);
  const raw = pdf.output();
  assert.equal(pdf.getNumberOfPages(), 1, '10 inline-blank pronoun questions must fit comfortably on a single page');
  assert.ok(raw.includes('__________ ho telefonato'), 'Short inline blank should be widened for handwriting');
  assert.ok(!raw.includes('Punteggio:'), 'Plain text questions must not duplicate their point value in a Punteggio sub-line');
});

test('Vianova A2 PDF uses explicit section durations and counts Produzione scritta only once', () => {
  const exam = {
    title: 'Esame Vianova A2 - Dicembre 2026',
    description: 'Verifica finale A2.',
    level: 'A2',
    target_language: 'it',
    instruction_language: 'it',
    duration_minutes: 90,
    class_ids: [],
    status: 'published',
    display_scale: 100,
    expression_writing_max_points: 20,
    max_attempts: 1,
    shuffle_sections: false,
    shuffle_questions: false,
    shuffle_options: false,
    navigation_mode: 'sequential',
    show_score_after_publish: true,
    show_corrections_after_publish: false,
    integrity_settings: { fullscreen: false, warn_on_tab_switch: false, watermark: false },
    sections: [
      { id: 's1', title: 'Cristina e la sua famiglia', instructions: '8 min · 6 punti', points: 6, shuffle: false, questions: [{ id: 'q1', type: 'qcm', prompt: 'Domanda', points: 6, options: [], answer_key: {} }] },
      { id: 's2', title: 'Vero o falso?', instructions: '8 min · 10 punti', points: 10, shuffle: false, questions: [{ id: 'q2', type: 'qcm', prompt: 'Domanda', points: 10, options: [], answer_key: {} }] },
      { id: 's3', title: 'Grammatica – Coniuga il verbo', instructions: '14 min · 18 punti', points: 18, shuffle: false, questions: [{ id: 'q3', type: 'verbes_trous', prompt: 'Completa', points: 18, verbes_trous: { points_par_phrase: 1.5, banque: [], phrases: [] }, answer_key: {} }] },
      { id: 's4', title: 'Vocabolario – Completa le frasi', instructions: '6 min · 10 punti', points: 10, shuffle: false, questions: [{ id: 'q4', type: 'mots_trous', prompt: 'Completa', points: 10, mots_trous: { points_par_phrase: 1, banque: [], phrases: [] }, answer_key: {} }] },
      { id: 's5', title: 'Il pronome giusto', instructions: '12 min · 10 punti', points: 10, shuffle: false, questions: [{ id: 'q5', type: 'text', prompt: 'Completa ____', points: 10, answer_key: {} }] },
      { id: 's6', title: 'Imperativo e pronomi combinati', instructions: '9 min · 10 punti', points: 10, shuffle: false, questions: [{ id: 'q6', type: 'text', prompt: 'Completa ____', points: 10, answer_key: {} }] },
      { id: 's7', title: 'Piacere al passato prossimo', instructions: '4 min · 5 punti', points: 5, shuffle: false, questions: [{ id: 'q7', type: 'text', prompt: 'Completa ____', points: 5, answer_key: {} }] },
      { id: 's8', title: 'La parola precisa', instructions: '4 min · 5 punti', points: 5, shuffle: false, questions: [{ id: 'q8', type: 'qcm', prompt: 'Domanda', points: 5, options: [], answer_key: {} }] },
      { id: 's9', title: 'Trova l’intruso', instructions: '3 min · 6 punti', points: 6, shuffle: false, questions: [{ id: 'q9', type: 'text', prompt: 'Completa ____', points: 6, answer_key: {} }] },
      { id: 's10', title: 'Produzione scritta', instructions: '22 min · 20 punti\\nScrivi da 80 a 100 parole.', points: 20, shuffle: false, questions: [{ id: 'q10', type: 'expression_ecrite', prompt: 'Scrivi un testo.', points: 20, answer_key: {} }] }
    ]
  } as WrittenExam;
  const summary = getWrittenExamSubjectSummary(exam);
  assert.equal(summary.totalPoints, 100);
  assert.deepEqual(summary.sections.map(section => section.durationSeconds / 60), [8, 8, 14, 6, 12, 9, 4, 4, 3, 22]);
  const raw = createWrittenExamSubjectPdf(exam).output();
  assert.ok(raw.includes('Punteggio totale: 100 punti'));
  assert.ok(raw.includes('Produzione scritta (correzione manuale)') === false);
  assert.match(raw, /10\.\s+Produzione scritta/);
  assert.ok(raw.includes('_____ / 100'));
  assert.ok(!raw.includes('Punteggio totale: 120 punti'), 'The PDF total must not include the duplicated written-expression score');
});
