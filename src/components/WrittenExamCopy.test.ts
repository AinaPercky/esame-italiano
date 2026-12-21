import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWrittenExamCopyPdf, getWrittenQuestionAutoScore } from './WrittenExamCopy';

test('written exam PDF is generated with the original student answer and teacher-awarded score',()=>{
 const attempt={
  students:{first_name:'Ada',last_name:'Rossi'},
  submitted_at:'2026-11-10T10:00:00.000Z',
  raw_score:2,raw_max:2,normalized_score:100,
  answers:{'q-text':'Ciao, vivo a Roma.'},
  manual_scores:{'q-text':2},
  order_manifest:{sections:['s1'],questions:{s1:['q-text']}},
  written_exam_section_results:[{section_id:'s1',raw_score:2,raw_max:2}]
 };
 const originalAnswer=JSON.stringify(attempt.answers);
 const version={title:'Test esame',written_exam_sections:[{
  id:'s1',title:'Comprensione',
  written_exam_questions:[{
   id:'q-text',question_key:'q-text',question_type:'text',prompt:'Dove abita Ada?',
   points:2,manual_review:false,public_data:{},
   written_exam_answer_keys:[{answer_key:{acceptedAnswers:['Ada abita a Roma.']}}]
  }]
 }]};
 const pdf=createWrittenExamCopyPdf(attempt,version);
 const bytes=pdf.output('arraybuffer');
 assert.ok(bytes.byteLength>1000,'the generated PDF should contain a real document');
 assert.equal(JSON.stringify(attempt.answers),originalAnswer,'PDF generation must not mutate student answers');
});

test('written exam accepts every declared text alternative and preserves partial multi-blank scoring', () => {
 const single = {
  question_type: 'text',
  points: 2,
  written_exam_answer_keys: [{ answer_key: { acceptedAnswers: ['ventitré', '23'] } }]
 };
 assert.equal(getWrittenQuestionAutoScore(single, '23'), 2);
 assert.equal(getWrittenQuestionAutoScore(single, 'ventitre\u0301'), 2);
 assert.equal(getWrittenQuestionAutoScore(single, 'venti'), 0);

 const multi = {
  question_type: 'text',
  points: 4,
  written_exam_answer_keys: [{ answer_key: { answers: [['sono', 'io sono'], ['ho', 'possiedo']] } }]
 };
 assert.equal(getWrittenQuestionAutoScore(multi, ['IO SONO', 'possiedo']), 4);
 assert.equal(getWrittenQuestionAutoScore(multi, ['sono', 'wrong']), 2);
});

test('expression_ecrite always scores 0 automatically and generates teacher PDF with multiline essay', () => {
 const essay = 'Paragraphe 1: Ho visitato Firenze.\n\nParagraphe 2: La cucina era fantastica.';
 const question = {
  id: 'q-ee', question_key: 'q-ee', question_type: 'expression_ecrite',
  prompt: 'Racconta un viaggio.', points: 15, manual_review: true, public_data: {},
  written_exam_answer_keys: [{ answer_key: {} }]
 };
 assert.equal(getWrittenQuestionAutoScore(question, essay), 0);

 const attempt = {
  students: { first_name: 'Luca', last_name: 'Bianchi' },
  submitted_at: '2026-12-21T10:00:00.000Z',
  raw_score: 12, raw_max: 15, normalized_score: 80,
  answers: { 'q-ee': essay },
  manual_scores: { 'q-ee': 12 },
  order_manifest: { sections: ['s1'], questions: { s1: ['q-ee'] } },
  written_exam_section_results: [{ section_id: 's1', raw_score: 12, raw_max: 15 }]
 };
 const pdf = createWrittenExamCopyPdf(attempt, {
  title: 'Test expression',
  written_exam_sections: [{ id: 's1', title: 'Expression écrite', written_exam_questions: [question] }]
 });
 assert.ok(pdf.output('arraybuffer').byteLength > 1000);
 assert.equal(attempt.answers['q-ee'], essay);
});
