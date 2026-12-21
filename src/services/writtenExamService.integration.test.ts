import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { writtenExamService } from './writtenExamService';
import { supabaseService } from './supabaseService';
import { A1_TEMPLATE, createWrittenExamFromTemplate } from '../utils/writtenExam';

type RpcCall = { name: string; args: Record<string, unknown> };
const originalGetClient = supabaseService.getClient;
let calls: RpcCall[] = [];
let responses: Record<string, unknown> = {};
let tableCalls: Array<{table:string;columns:string;filters:Array<[string,string]>;limit:number|null}> = [];

function installSupabaseRpcFake() {
  calls = [];
  tableCalls = [];
  responses = {
    save_written_exam_definition: { exam_id: 'exam-1', version_id: 'version-1' },
    save_written_exam_question_time_limits: null,
    set_written_exam_expression_writing_max_points: null,
    publish_written_exam: { exam_id: 'exam-1', status: 'published' },
    list_available_written_exams: [{ id: 'exam-1', title: 'Esame A1' }],
    start_written_exam: {
      attempt_id: 'attempt-1', status: 'in_progress',
      deadline_at: '2026-11-11T11:00:00.000Z', started_at: '2026-11-11T10:00:00.000Z',
      answers: {}, order_manifest: { sections: [], questions: {}, options: {}, items: {} },
      exam: { integrity_settings: {} }, sections: []
    },
    get_or_start_written_exam_question_timer: { question_timer_started_at: '2026-11-11T10:00:00.000Z' },
    save_written_exam_question_answer: { saved: true },
    submit_written_exam: { status: 'submitted' },
    grade_written_exam_attempt: { status: 'graded', raw_score: 8 },
    grade_written_exam_expression_writing: { expression_writing_score: 8 },
    publish_written_exam_results: { published: true },
    get_my_written_exam_corrections: [{
      title: 'Esame A1', raw_score: 16, raw_max: 20, results_published: true,
      sections: [{ section_title: 'Grammaire', questions: [{ question_id: 'q1', student_answer: 'sono' }] }]
    }]
  };
  const fakeClient = {
    from: (table: string) => {
      const query = { table, columns: '', filters: [] as Array<[string,string]>, rowLimit: null as number | null,
        select(columns: string) { this.columns = columns; return this; },
        eq(column: string, value: string) { this.filters.push([column, value]); return this; },
        limit(count: number) { this.rowLimit = count; tableCalls.push({ table: this.table, columns: this.columns, filters: this.filters, limit: this.rowLimit }); return Promise.resolve({ data: responses.__written_exam_attempts || [], error: null }); }
      };
      return query;
    },
    rpc: async (name: string, args: Record<string, unknown> = {}) => {
      calls.push({ name, args });
      if (!(name in responses)) return { data: null, error: { message: 'RPC inattendu: ' + name } };
      const value = responses[name];
      if (value instanceof Error) return { data: null, error: { message: value.message } };
      return { data: value, error: null };
    }
  };
  (supabaseService as any).getClient = () => fakeClient;
}

afterEach(() => { (supabaseService as any).getClient = originalGetClient; });

test('professeur : crée un brouillon puis publie la version sauvegardée', async () => {
  installSupabaseRpcFake();
  const exam = { ...createWrittenExamFromTemplate(A1_TEMPLATE), id: undefined, class_ids: ['class-1'] };
  const saved = await writtenExamService.saveDefinition(exam);
  assert.equal(saved.exam_id, 'exam-1');
  assert.equal(saved.definition_id, 'version-1');
  assert.deepEqual(calls.map(call => call.name), [
    'save_written_exam_definition', 'save_written_exam_question_time_limits',
    'set_written_exam_expression_writing_max_points'
  ]);
  const definition = calls[0].args.p_definition as any;
  assert.equal(definition.shuffle_questions, true);
  assert.equal(definition.navigation_mode, 'sequential');
  assert.equal(definition.integrity_settings.fullscreen, true);
  assert.ok(definition.sections.every((section: any) => section.questions.every(
    (question: any) => Number.isInteger(question.time_limit_seconds) && question.time_limit_seconds > 0
  )));
  const published = await writtenExamService.publish(saved.exam_id, saved.definition_id);
  assert.equal(published.status, 'published');
  assert.deepEqual(calls[3], { name: 'publish_written_exam', args: { p_exam_id: 'exam-1', p_version_id: 'version-1' } });
});

test('élève : découvre, démarre, répond, valide puis remet son examen', async () => {
  installSupabaseRpcFake();
  const available = await writtenExamService.listAvailable();
  assert.equal(available.length, 1);
  assert.equal(available[0].id, 'exam-1');
  const attempt = await writtenExamService.start('exam-1');
  assert.equal(attempt.attempt_id, 'attempt-1');
  assert.equal(attempt.question_timer_started_at, '2026-11-11T10:00:00.000Z');
  await writtenExamService.saveQuestionAnswer('attempt-1', 'question-1', 'sono', true);
  await writtenExamService.submit('attempt-1');
  assert.deepEqual(calls.map(call => call.name), [
    'list_available_written_exams', 'start_written_exam', 'get_or_start_written_exam_question_timer',
    'save_written_exam_question_answer', 'submit_written_exam'
  ]);
  assert.deepEqual(calls[3].args, {
    p_attempt_id: 'attempt-1', p_question_id: 'question-1', p_answer: 'sono', p_advance: true
  });
});

test('professeur : corrige, saisit la note d’expression écrite et publie les résultats', async () => {
  installSupabaseRpcFake();
  await writtenExamService.grade('attempt-1', { 'manual-question-1': 2 });
  await writtenExamService.gradeExpressionWriting('attempt-1', 8);
  const result = await writtenExamService.publishResults('exam-1');
  assert.equal(result.published, true);
  assert.deepEqual(calls.map(call => call.name), [
    'grade_written_exam_attempt', 'grade_written_exam_expression_writing', 'publish_written_exam_results'
  ]);
  assert.deepEqual(calls[0].args, { p_attempt_id: 'attempt-1', p_manual_scores: { 'manual-question-1': 2 } });
  assert.equal(calls[1].args.p_score, 8);
});

test('élève : récupère la copie détaillée via le RPC de corrigés publiés', async () => {
  installSupabaseRpcFake();
  const copies = await writtenExamService.getCorrections('exam-1');
  assert.equal(copies[0].results_published, true);
  assert.equal(copies[0].sections[0].questions[0].student_answer, 'sono');
  assert.deepEqual(calls[0], { name: 'get_my_written_exam_corrections', args: { p_exam_id: 'exam-1' } });
});

test('une réponse expirée ou inactive est rejetée', async () => {
  installSupabaseRpcFake();
  responses.save_written_exam_question_answer = { saved: false, expired: true };
  await assert.rejects(writtenExamService.saveQuestionAnswer('attempt-1', 'question-1', 'sono'), /délai.*écoulé/i);
});

test('une erreur Supabase de publication est remontée au professeur', async () => {
  installSupabaseRpcFake();
  responses.publish_written_exam_results = new Error('Publication refusée: copie non corrigée');
  await assert.rejects(writtenExamService.publishResults('exam-1'), /copie non corrigée/);
});


test('professeur : vérifie le verrouillage sans charger les copies complètes', async () => {
  installSupabaseRpcFake();
  responses.__written_exam_attempts = [{ id: 'attempt-1' }];
  assert.equal(await writtenExamService.hasAttempts('exam-1'), true);
  assert.deepEqual(tableCalls, [{
    table: 'written_exam_attempts', columns: 'id', filters: [['exam_id', 'exam-1']], limit: 1
  }]);
  tableCalls = [];
  responses.__written_exam_attempts = [];
  assert.equal(await writtenExamService.hasAttempts('exam-2'), false);
  assert.equal(tableCalls[0].limit, 1);
});

test('professeur : saveDefinition force manual_review=true et answer_key vide pour expression_ecrite', async () => {
  installSupabaseRpcFake();
  const base = createWrittenExamFromTemplate(A1_TEMPLATE);
  const exam = {
    ...base,
    id: undefined,
    class_ids: ['class-1'],
    expression_writing_max_points: 0 as const,
    sections: [
      {
        id: 'sec-ee',
        title: 'Expression écrite',
        instructions: 'Rédigez un texte long.',
        points: 10,
        shuffle: true,
        questions: [
          {
            id: 'q-ee-1',
            type: 'expression_ecrite' as const,
            prompt: 'Présentez votre parcours.',
            points: 10,
            manual_review: false,
            answer_key: { acceptedAnswers: ['ne pas garder'] }
          }
        ]
      }
    ]
  };
  await writtenExamService.saveDefinition(exam);
  const definition = calls[0].args.p_definition as any;
  const savedQ = definition.sections[0].questions[0];
  assert.equal(savedQ.type, 'expression_ecrite');
  assert.equal(savedQ.manual_review, true);
  assert.deepEqual(savedQ.answer_key, {});
  assert.equal(savedQ.time_limit_seconds, 900);
});
