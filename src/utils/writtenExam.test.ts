import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { A1_TEMPLATE, L135_TEMPLATE, DEFAULT_WRITTEN_EXPRESSION_TIME_LIMIT_SECONDS, createWrittenExamFromTemplate, createQuestion, createSection, getWrittenExamTotals, getVerbesTrousPoints, normalizeMotsTrousAnswerKey, validateWrittenExam, applyWrittenExamOrder, getWrittenQuestionTimeLimit, getSectionEffectiveQuestionDurations, hasGroupedGapQuestions, hasGroupedReadingQuestions, getTimedQuestionIndex, getTimedQuestionRemainingSeconds, formatWrittenExamSaveError, formatWrittenExamTimeSaveError, shouldDisqualifyWrittenExamVisibilityChange, hasPendingExpressionWritingScore, getWrittenAttemptCorrectionStatus, groupWrittenExamIntegrityEvents, isExpressionEcriteQuestion, countExpressionEcriteWords, formatWrittenDurationLabel, captureLiveExpressionAnswer, stripWrittenExamJsonComments, parseWrittenExamImport } from './writtenExam';

test('the two built-in JSON templates create independent new exams, not persisted exam records',()=>{
 const a1=createWrittenExamFromTemplate(A1_TEMPLATE);
 const l135=createWrittenExamFromTemplate(L135_TEMPLATE);
 assert.equal(A1_TEMPLATE.id,undefined);
 assert.equal(L135_TEMPLATE.id,undefined);
 assert.equal(a1.id,undefined);
 assert.equal(l135.id,undefined);
 assert.equal(a1.status,'draft');
 assert.equal(l135.status,'draft');
 assert.deepEqual(a1.class_ids,[]);
 assert.deepEqual(l135.class_ids,[]);
 a1.sections[0].title='Edited copy';
 assert.notEqual(A1_TEMPLATE.sections[0].title,'Edited copy');
 assert.notEqual(a1.sections[0],A1_TEMPLATE.sections[0]);
});

test('L135 model starts with a 90-point configurable allocation and 105-minute duration',()=>{
 assert.equal(L135_TEMPLATE.sections.reduce((n,s)=>n+s.points,0),90);
 assert.equal(getWrittenExamTotals(L135_TEMPLATE).raw,90);
 assert.equal(L135_TEMPLATE.duration_minutes,105);
 assert.equal(L135_TEMPLATE.display_scale,100);
 assert.equal(L135_TEMPLATE.expression_writing_max_points,10);
 assert.equal(getWrittenExamTotals(L135_TEMPLATE).totalWithExpression,100);
 assert.deepEqual(L135_TEMPLATE.sections.map(s=>s.points),[20,10,10,10,10,10,10,10]);
});
test('A1 model preserves its 60 questions with an 80-point scale and 80-minute duration',()=>{
 assert.equal(A1_TEMPLATE.sections.reduce((n,s)=>n+s.points,0),80);
 assert.equal(getWrittenExamTotals(A1_TEMPLATE).raw,80);
 assert.equal(A1_TEMPLATE.duration_minutes,80);
 assert.equal(A1_TEMPLATE.display_scale,100);
 assert.equal(A1_TEMPLATE.expression_writing_max_points,20);
 assert.equal(getWrittenExamTotals(A1_TEMPLATE).totalWithExpression,100);
 assert.equal(A1_TEMPLATE.sections.reduce((n,s)=>n+s.questions.length,0),60);
 assert.deepEqual(A1_TEMPLATE.sections.map(s=>s.points),[20,5,5,5,5,5,5,5,5,20]);
 assert.deepEqual(validateWrittenExam({...A1_TEMPLATE,class_ids:['class-1']}),[]);
});
test('reading comprehension timers include a separate first-question reading allowance',()=>{
 const a1=A1_TEMPLATE.sections[0].questions;
 const l135=L135_TEMPLATE.sections[0].questions;
 assert.equal(a1[0].time_limit_seconds,(a1[0].type==='qcm'?50:90)+60);
 assert.equal(l135[0].time_limit_seconds,(l135[0].type==='qcm'?50:90)+90);
 for(const question of [...a1.slice(1),...l135.slice(1)]){
  assert.equal(question.time_limit_seconds,question.type==='qcm'?50:90);
 }
});
test('exam template instructions stay concise and corrections are enabled by default',()=>{
 for(const template of [A1_TEMPLATE,L135_TEMPLATE]){
  assert.equal(template.show_corrections_after_publish,true);
  assert.ok(template.sections[0].instructions.length<180);
  assert.ok(template.sections.every(section=>section.instructions.length<300));
 }
});
test('A1 and L135 template prompts use short instructions without answer hints',()=>{
 for(const template of [A1_TEMPLATE,L135_TEMPLATE]){
  const prepositions=template.sections.find(section=>section.title.includes('Prépositions'));
  assert.ok(prepositions);
  assert.ok(prepositions!.instructions.length<80);
  for(const question of prepositions!.questions){
   assert.match(question.prompt,/^Completa con la preposizione corretta:/);
   assert.doesNotMatch(question.prompt,/\b(?:destinazione|Paese|posizione|provenienza|durata|da quanto tempo)\b/i);
   assert.ok(question.prompt.length<100);
  }
 }
});
test('expression_ecrite question points are included once and suppress the separate expression component',()=>{
 const section=createSection('Produzione scritta',20);
 section.questions=[{...createQuestion('expression_ecrite'),points:20,prompt:'Scrivi un testo.'}];
 const exam={...A1_TEMPLATE,class_ids:['class-1'],sections:[section],expression_writing_max_points:20 as const};
 const totals=getWrittenExamTotals(exam);
 assert.equal(totals.raw,20);
 assert.equal(totals.totalWithExpression,20);
 assert.ok(validateWrittenExam(exam).some(error=>error.includes('désactivez la note globale séparée')));
 const valid={...exam,expression_writing_max_points:0 as const};
 assert.equal(getWrittenExamTotals(valid).totalWithExpression,20);
 assert.deepEqual(validateWrittenExam(valid),[]);
});

test('raw maximum follows actual question points, not a fixed template total',()=>{
 const section=createSection('Compréhension',10);
 section.questions=[{id:'q1',type:'text',prompt:'Ciao?',points:2,answer_key:{acceptedAnswers:['ciao']}}];
 assert.equal(getWrittenExamTotals({sections:[section],display_scale:100}).raw,2);
 assert.equal(getWrittenExamTotals({sections:[section],display_scale:100}).planned,10);
});
test('L135 comprehension contains the source text and ten questions with complete-sentence answer guidance',()=>{
 const section=L135_TEMPLATE.sections[0];
 assert.equal(section.questions.length,10);
 assert.ok(section.support_text?.includes('La cucina italiana non è una sola'));
 assert.ok(!section.support_text?.includes('{{'));
 assert.equal(section.questions.reduce((n,q)=>n+q.points,0),20);
 assert.deepEqual(validateWrittenExam({...L135_TEMPLATE,class_ids:['class-1']}),[]);
 assert.ok(section.questions[7].answer_key.acceptedAnswers?.includes('Il tempo totale è di 100 minuti.'));
 assert.equal(section.questions[9].manual_review,true);
});
test('A1 comprehension accepts full sentences and equivalent answers for Marco',()=>{
 const questions=A1_TEMPLATE.sections[0].questions;
 const residence=questions.find(q=>q.answer_key.acceptedAnswers?.includes('Marco abita a Roma.'));
 assert.ok(residence?.answer_key.acceptedAnswers?.includes('Marco abita a Roma.'));
 assert.ok(residence?.answer_key.acceptedAnswers?.includes('Marco vive a Roma.'));
 assert.ok(residence?.answer_key.acceptedAnswers?.includes('A Roma.'));
 const age=questions.find(q=>q.answer_key.acceptedAnswers?.includes('Marco ha vent’anni.'));
 assert.ok(age?.answer_key.acceptedAnswers?.includes('Marco ha vent’anni.'));
});
test('missing per-question timer RPC error gives migration and safe re-save instructions',()=>{
 const message=formatWrittenExamTimeSaveError({code:'PGRST202',message:'Could not find the function public.save_written_exam_question_time_limits(p_time_limits, p_version_id) in the schema cache'});
 assert.match(message,/20261110000000_written_exam_question_timers\.sql/);
 assert.match(message,/brouillon du sujet a déjà été enregistré/);
 assert.match(message,/réenregistrez ce même sujet/);
 assert.equal(formatWrittenExamTimeSaveError({message:'Erreur réseau'}),'Erreur réseau');
 assert.match(
  formatWrittenExamSaveError({message:'new row for relation "written_exam_questions" violates check constraint "written_exam_questions_question_type_check"'}),
  /20261221150000_written_exam_expression_ecrite\.sql/
 );
 assert.equal(formatWrittenExamSaveError({message:'Autre erreur'}),'Autre erreur');
});
test('validation rejects missing class, missing questions and invalid answer keys',()=>{
 const errors=validateWrittenExam({...A1_TEMPLATE,class_ids:[],sections:[createSection('Grammaire',5)]});
 assert.ok(errors.some(error=>error.includes('classe')));
 assert.ok(errors.some(error=>error.includes('ajoutez au moins une question')));
});
test('question order restores the exact stored attempt order and option order',()=>{
 const sections=[{id:'s1',questions:[{id:'q1',public_data:{options:[{id:'a'},{id:'b'}]}}]}];
 const ordered=applyWrittenExamOrder(sections,{sections:['s1'],questions:{s1:['q1']},options:{q1:['b','a']},items:{}});
 assert.deepEqual(ordered[0].questions[0].options.map((x:any)=>x.id),['b','a']);
});

test('quiz-imported questions preserve their individual time limit and use a safe default',()=>{
 assert.equal(getWrittenQuestionTimeLimit({time_limit_seconds:8}),8);
 assert.equal(getWrittenQuestionTimeLimit({public_data:{time_limit_seconds:45}}),45);
 assert.equal(getWrittenQuestionTimeLimit({type:'qcm'}),17);
 assert.equal(getWrittenQuestionTimeLimit({type:'text'}),32);
 assert.equal(getWrittenQuestionTimeLimit({type:'verbes_trous'}),32);
 assert.equal(getWrittenQuestionTimeLimit({type:'mots_trous'}),32);
 assert.equal(getWrittenQuestionTimeLimit({type:'text',time_limit_seconds:0}),32);
});
test('per-question clock resumes at the correct randomized question from the server start time',()=>{
 const sections=[{questions:[{id:'q-b',time_limit_seconds:8},{id:'q-a',time_limit_seconds:15},{id:'q-c',time_limit_seconds:10}]}];
 const startedAt='2026-11-08T10:00:00.000Z';
 assert.equal(getTimedQuestionIndex(sections,startedAt,new Date(startedAt).getTime()+7_000),0);
 assert.equal(getTimedQuestionRemainingSeconds(sections,0,startedAt,new Date(startedAt).getTime()+7_000),1);
 assert.equal(getTimedQuestionIndex(sections,startedAt,new Date(startedAt).getTime()+8_000),1);
 assert.equal(getTimedQuestionRemainingSeconds(sections,1,startedAt,new Date(startedAt).getTime()+18_000),5);
 assert.equal(getTimedQuestionIndex(sections,startedAt,new Date(startedAt).getTime()+33_000),3);
});

test('new manually created questions receive quiz-compatible defaults and invalid timer values are rejected',()=>{
 assert.equal(createQuestion('qcm').time_limit_seconds,17);
 assert.equal(createQuestion('text').time_limit_seconds,32);
 assert.equal(createQuestion('mots_trous').time_limit_seconds,32);
 const section=createSection('Timed');
 section.questions=[{id:'bad-time',type:'text',prompt:'Ciao?',points:1,time_limit_seconds:3601,answer_key:{acceptedAnswers:['ciao']}}];
 const errors=validateWrittenExam({...A1_TEMPLATE,class_ids:['class-1'],sections:[section]});
 assert.ok(errors.some(error=>error.includes('temps doit être compris entre 1 et 3600')));
});

test('verbes_trous preserves fractional points per phrase in imports, edits, and validation',()=>{
 const phrases=Array.from({length:12},(_,index)=>({id:index+1,debut:'La frase ',fin:' ogni giorno.'}));
 const answerPhrases=phrases.map((phrase,index)=>({...phrase,verbe:'verbo'+index,reponses:['forma'+index]}));
 const definition={points_par_phrase:1.5,banque:answerPhrases.map(phrase=>phrase.verbe),phrases};
 assert.equal(getVerbesTrousPoints(definition),18);
 const question={id:'verbs-12',type:'verbes_trous' as const,prompt:'Completa le 12 frasi.',points:18,verbes_trous:definition,answer_key:{phrases:answerPhrases}};
 const section=createSection('Grammatica',18);
 section.questions=[question];
 assert.deepEqual(validateWrittenExam({...A1_TEMPLATE,class_ids:['class-1'],sections:[section]}),[]);
 section.questions=[{...question,points:36}];
 assert.ok(validateWrittenExam({...A1_TEMPLATE,class_ids:['class-1'],sections:[section]}).some(error=>error.includes('barème doit être de 1.5 point(s) par phrase')));
});
test('legacy mots_trous answer keys using parola are normalized to mot',()=>{
 const normalized=normalizeMotsTrousAnswerKey({phrases:[{id:1,parola:'affitto'},{id:2,mot:'',parola:'ombrello'}] as any});
 assert.equal((normalized.phrases?.[0] as any).mot,'affitto');
 assert.equal((normalized.phrases?.[1] as any).mot,'ombrello');
});
test('mots_trous question validates bank, unique words, and matching points_par_phrase',()=>{
 const baseQuestion=createQuestion('mots_trous');
 const validQuestion={
  ...baseQuestion,
  points:2,
  mots_trous:{
   titre:'Al bar',
   consigne:'Glissez chaque mot dans la phrase.',
   points_par_phrase:1,
   banque:['caffè','cornetto','tè'],
   phrases:[
    {id:1,debut:'Bevo un ',fin:' caldo.'},
    {id:2,debut:'Mangio un ',fin:' dolce.'}
   ]
  },
  answer_key:{
   phrases:[
    {id:1,debut:'Bevo un ',fin:' caldo.',mot:'caffè'},
    {id:2,debut:'Mangio un ',fin:' dolce.',mot:'cornetto'}
   ]
  }
 };
 const section=createSection('Vocabulaire');
 section.questions=[validQuestion];
 assert.deepEqual(validateWrittenExam({...A1_TEMPLATE,class_ids:['class-1'],sections:[section]}),[]);

 const broken={
  ...validQuestion,
  points:5,
  mots_trous:{
   ...validQuestion.mots_trous,
   banque:['caffè']
  }
 };
 section.questions=[broken];
 const errors=validateWrittenExam({...A1_TEMPLATE,class_ids:['class-1'],sections:[section]});
 assert.ok(errors.some(e=>e.includes('banque de mots')));
 assert.ok(errors.some(e=>e.includes('barème')));
});
test('mots_trous supports fractional scoring and still requires an expected missing word for every phrase',()=>{
 const section=createSection('Vocabolario');
 const question={
  ...createQuestion('mots_trous'),
  points:3,
  mots_trous:{
   titre:'Al bar',
   consigne:'Completa ogni frase.',
   points_par_phrase:1.5,
   banque:['caffè','cornetto'],
   phrases:[
    {id:1,debut:'Bevo un ',fin:' caldo.'},
    {id:2,debut:'Mangio un ',fin:' dolce.'}
   ]
  },
  answer_key:{phrases:[
   {id:1,debut:'Bevo un ',fin:' caldo.',mot:'caffè'},
   {id:2,debut:'Mangio un ',fin:' dolce.',mot:'cornetto'}
  ]}
 };
 section.questions=[question];
 assert.deepEqual(validateWrittenExam({...A1_TEMPLATE,class_ids:['class-1'],sections:[section]}),[]);
 section.questions=[{...question,answer_key:{phrases:[question.answer_key.phrases[0],{...question.answer_key.phrases[1],mot:''}]}}];
 const errors=validateWrittenExam({...A1_TEMPLATE,class_ids:['class-1'],sections:[section]});
 assert.ok(errors.some(error=>error.includes('Chaque phrase doit définir le mot manquant attendu.')));
});
test('iOS and other mobile visibility changes never disqualify a written exam',()=>{
 assert.equal(shouldDisqualifyWrittenExamVisibilityChange(true),false);
 assert.equal(shouldDisqualifyWrittenExamVisibilityChange(false),true);
});

test('expression-writing correction remains pending independently of score and integrity status',()=>{
 const flagged={status:'graded',integrity_failed:true,raw_score:0,expression_writing_max_points:10,expression_writing_score:null};
 assert.equal(hasPendingExpressionWritingScore(flagged),true);
 assert.equal(getWrittenAttemptCorrectionStatus(flagged),'expression_pending');
 assert.equal(flagged.integrity_failed,true);
 assert.equal(flagged.raw_score,0);
 const scored={...flagged,expression_writing_score:0};
 assert.equal(hasPendingExpressionWritingScore(scored),false);
 assert.equal(getWrittenAttemptCorrectionStatus(scored),'graded');
 const noExpression={status:'graded',expression_writing_max_points:0,expression_writing_score:null};
 assert.equal(hasPendingExpressionWritingScore(noExpression),false);
 assert.equal(getWrittenAttemptCorrectionStatus(noExpression),'graded');
});

test('integrity events are attributed only to their own attempt',()=>{
 const grouped=groupWrittenExamIntegrityEvents([
  {id:'e1',attempt_id:'ben-attempt',event_type:'copy_attempt'},
  {id:'e2',attempt_id:'ben-attempt',event_type:'visibility_hidden'},
  {id:'e3',attempt_id:'other-attempt',event_type:'visibility_hidden'}
 ]);
 assert.deepEqual(grouped['ben-attempt'].map(e=>e.id),['e1','e2']);
 assert.deepEqual(grouped['other-attempt'].map(e=>e.id),['e3']);
 assert.equal(grouped['chris-attempt'],undefined);
});

test('expression_ecrite defaults, validation, mixed exam totals, and helper functions work properly',()=>{
 const q1=createQuestion('expression_ecrite');
 const q2=createQuestion('expression_ecrite');
 assert.equal(q1.type,'expression_ecrite');
 assert.equal(q1.time_limit_seconds,DEFAULT_WRITTEN_EXPRESSION_TIME_LIMIT_SECONDS);
 assert.equal(q1.manual_review,true);
 assert.equal(q1.points,10);
 assert.equal(isExpressionEcriteQuestion(q1),true);
 assert.equal(isExpressionEcriteQuestion({question_type:'expression_ecrite'}),true);
 assert.equal(isExpressionEcriteQuestion({type:'text'}),false);
 assert.equal(getWrittenQuestionTimeLimit({type:'expression_ecrite'}),900);

 const section=createSection('Épreuve mixte');
 section.questions=[
  createQuestion('qcm'),
  {...q1,prompt:'Rédigez une lettre formelle en italien.'},
  {...q2,prompt:'Décrivez votre ville préférée en 15 lignes.',points:15,time_limit_seconds:1200}
 ];
 section.questions[0].options=[{id:'a',label:'A'},{id:'b',label:'B'}];
 section.questions[0].answer_key={correctOptionId:'a'};
 assert.deepEqual(validateWrittenExam({...A1_TEMPLATE,expression_writing_max_points:0,class_ids:['class-1'],sections:[section]}),[]);
 assert.equal(getWrittenExamTotals({sections:[section],display_scale:100,expression_writing_max_points:0}).raw,26);

 const invalidManual={...q1,manual_review:false};
 section.questions=[invalidManual];
 const errors=validateWrittenExam({...A1_TEMPLATE,expression_writing_max_points:0,class_ids:['class-1'],sections:[section]});
 assert.ok(errors.some(e=>e.toLowerCase().includes('manuelle')));

 assert.equal(countExpressionEcriteWords(''),0);
 assert.equal(countExpressionEcriteWords('   \n\t  '),0);
 assert.equal(countExpressionEcriteWords('Ciao a tutti!\nCome state oggi?'),6);
 assert.equal(formatWrittenDurationLabel(45),'45 s');
 assert.equal(formatWrittenDurationLabel(900),'15 min');
 assert.equal(formatWrittenDurationLabel(930),'15 min 30 s');

 const baseAnswers:Record<string,unknown>={other:'ok'};
 assert.equal(captureLiveExpressionAnswer(baseAnswers,'q1',undefined),baseAnswers);
 assert.equal(captureLiveExpressionAnswer({q1:'same'},'q1','same').q1,'same');
 const captured=captureLiveExpressionAnswer(baseAnswers,'q1','Ligne 1\nLigne 2 complète');
 assert.equal(captured.q1,'Ligne 1\nLigne 2 complète');
 assert.equal(captured.other,'ok');
});

test('written-exam-import-template.jsonc parses cleanly, covers all 6 question types, and passes validation',()=>{
 const raw=readFileSync(new URL('../data/written-exam-import-template.jsonc',import.meta.url),'utf8');
 const stripped=raw.replace(/\/\*[\s\S]*?\*\//g,'').split('\n').map(line=>line.replace(/(^|\s)\/\/.*$/,'')).join('\n').replace(/,\s*([}\]])/g,'$1');
 const parsed=JSON.parse(stripped);
 assert.deepEqual(validateWrittenExam(parsed),[]);
 const types=new Set<string>(parsed.sections.flatMap((s:any)=>s.questions.map((q:any)=>q.type)));
 assert.deepEqual(
  Array.from(types).sort(),
  ['expression_ecrite','mots_trous','qcm','reorder','text','verbes_trous']
 );
 assert.equal(parsed.expression_writing_max_points,0);
 assert.equal(getWrittenExamTotals(parsed).raw,46);
 const essays=parsed.sections.flatMap((s:any)=>s.questions.filter((q:any)=>q.type==='expression_ecrite'));
 assert.equal(essays.length,2);
 assert.ok(essays.every((q:any)=>q.manual_review===true));
});

test('docs/examen-test-technique-complet.json is valid strict JSON covering all exam features',()=>{
 const raw=readFileSync(new URL('../../docs/examen-test-technique-complet.json',import.meta.url),'utf8');
 const parsed=JSON.parse(raw);
 assert.deepEqual(validateWrittenExam(parsed),[]);
 assert.equal(parsed.display_scale,100);
 assert.equal(parsed.max_attempts,3);
 assert.equal(parsed.integrity_settings.watermark,true);
 assert.equal(parsed.sections.some((s:any)=>s.points===0),true);
 assert.equal(parsed.sections.some((s:any)=>s.fixed_position===true),true);
 assert.equal(parsed.sections.some((s:any)=>s.fixed_position===false),true);
 assert.equal(parsed.sections.some((s:any)=>typeof s.support_url==='string'&&s.support_url.startsWith('https://')),true);
 assert.equal(getWrittenExamTotals(parsed).raw,54);
 const allQuestions=parsed.sections.flatMap((s:any)=>s.questions);
 const types=new Set<string>(allQuestions.map((q:any)=>q.type));
 assert.deepEqual(
  Array.from(types).sort(),
  ['expression_ecrite','mots_trous','qcm','reorder','text','verbes_trous']
 );
 assert.ok(allQuestions.some((q:any)=>q.type==='text'&&q.blank_count===3));
 assert.ok(allQuestions.some((q:any)=>q.type==='text'&&q.manual_review===true));
 assert.ok(allQuestions.some((q:any)=>q.type==='mots_trous'&&q.mots_trous.points_par_phrase===2));
 const essays=allQuestions.filter((q:any)=>q.type==='expression_ecrite');
 assert.equal(essays.length,2);
 assert.ok(essays.some((q:any)=>q.time_limit_seconds===30));
 assert.ok(essays.every((q:any)=>q.manual_review===true));
});

test('parseWrittenExamImport strips BOM/comments safely, filters fake class IDs, and summarizes totals',()=>{
 const raw=readFileSync(new URL('../../docs/examen-test-technique-complet.json',import.meta.url),'utf8');
 const defaults={...createWrittenExamFromTemplate(L135_TEMPLATE),title:'Nouvel examen',description:'',sections:[]};
 const realClassId='11111111-1111-4111-8111-111111111111';
 const withBom='\uFEFF'+raw;
 const result=parseWrittenExamImport(withBom,defaults,[realClassId]);
 assert.equal(result.sectionCount,3);
 assert.equal(result.questionCount,10);
 assert.equal(result.totalPoints,54);
 assert.deepEqual(result.removedClassIds,['UUID_REEL_DE_CLASSE']);
 assert.deepEqual(result.exam.class_ids,[]);
 assert.deepEqual(validateWrittenExam({...result.exam,class_ids:[realClassId]}),[]);

 const jsoncWithStringUrls='{\n // commentaire\n "title": "Test // keep /* keep */",\n "support_url": "https://example.com/a,b",\n "sections": [\n  { "title": "S1", "questions": [ { "type": "expression_ecrite", "prompt": "Test", "points": 10, "manual_review": false, }, ], },\n ],\n}';
 const stripped=stripWrittenExamJsonComments(jsoncWithStringUrls);
 const parsed=JSON.parse(stripped);
 assert.equal(parsed.title,'Test // keep /* keep */');
 assert.equal(parsed.support_url,'https://example.com/a,b');
 const importedEssay=parseWrittenExamImport(jsoncWithStringUrls,defaults,[realClassId]);
 assert.equal(importedEssay.exam.sections[0].questions[0].manual_review,true);
 assert.equal(importedEssay.exam.sections[0].questions[0].time_limit_seconds,DEFAULT_WRITTEN_EXPRESSION_TIME_LIMIT_SECONDS);
 assert.deepEqual(importedEssay.exam.sections[0].questions[0].answer_key,{});
});

test('grouped audio sections extend the last question duration to honor support_audio_time_limit_seconds while leaving normal sections unchanged',()=>{
 const groupedAudioSection={
  id:'sec-audio',
  support_audio_url:'https://cdn.example.com/audio/dialogo.mp3',
  support_audio_time_limit_seconds:180,
  questions:[
   {id:'q1',type:'qcm',time_limit_seconds:17},
   {id:'q2',type:'qcm',time_limit_seconds:17},
   {id:'q3',type:'text',time_limit_seconds:32}
  ]
 };
 assert.deepEqual(getSectionEffectiveQuestionDurations(groupedAudioSection),[17,17,146]);

 // Non-audio section or single-question audio section keeps raw per-question durations
 const normalSection={
  id:'sec-text',
  support_audio_time_limit_seconds:300,
  questions:[
   {id:'n1',type:'qcm',time_limit_seconds:17},
   {id:'n2',type:'text',time_limit_seconds:32}
  ]
 };
 assert.deepEqual(getSectionEffectiveQuestionDurations(normalSection),[17,32]);

 const sections=[groupedAudioSection,normalSection];
 const startedAt='2026-12-22T10:00:00.000Z';
 // At t=+100s (well past 17+17+32=66s), the student is still inside the grouped audio section (q3, 80s left)
 assert.equal(getTimedQuestionIndex(sections,startedAt,new Date(startedAt).getTime()+100_000),2);
 assert.equal(getTimedQuestionRemainingSeconds(sections,2,startedAt,new Date(startedAt).getTime()+100_000),80);
 // At t=+180s, the student advances to n1 of normalSection
 assert.equal(getTimedQuestionIndex(sections,startedAt,new Date(startedAt).getTime()+180_000),3);
});


test('keeps verb-gap grammar and word-gap vocabulary in separate groups',()=>{
 const verbs={questions:[
  {id:'verbs-1',type:'verbes_trous'},
  {id:'verbs-2',type:'verbes_trous'}
 ]};
 const words={questions:[
  {id:'words-1',type:'mots_trous'},
  {id:'words-2',type:'mots_trous'}
 ]};
 assert.equal(hasGroupedGapQuestions(verbs),true);
 assert.equal(hasGroupedGapQuestions(words),true);
 assert.equal(hasGroupedGapQuestions({questions:[{question_type:'verbes_trous'},{question_type:'mots_trous'}]}),false);
 assert.equal(hasGroupedGapQuestions({questions:[{type:'verbes_trous'}]}),false);
 assert.equal(hasGroupedGapQuestions({questions:[{type:'verbes_trous'},{type:'qcm'}]}),false);
 assert.equal(hasGroupedGapQuestions({questions:[]}),false);
});


test('groups written reading comprehension text and its questions in one section',()=>{
 const reading={title:'Compréhension du texte',support_text:'Un texte italien suffisamment long.',questions:[
  {id:'q1',type:'qcm'},{id:'q2',type:'text'},{id:'q3',type:'qcm'}
 ]};
 assert.equal(hasGroupedReadingQuestions(reading),true);
 assert.equal(hasGroupedReadingQuestions({...reading,title:'Comprensione del testo'}),true);
 assert.equal(hasGroupedReadingQuestions({...reading,title:'Compréhension écrite'}),true);
 assert.equal(hasGroupedReadingQuestions({...reading,support_text:'   '}),false);
 assert.equal(hasGroupedReadingQuestions({...reading,questions:[{id:'q1',type:'qcm'}]}),false);
 assert.equal(hasGroupedReadingQuestions({...reading,title:'Grammaire et vocabulaire'}),true);
 assert.equal(hasGroupedReadingQuestions({...reading,title:'Vero o falso?'}),true);
});


test('configured grouped listening duration is an exact total even when shorter than individual timers',()=>{
 const section={
  support_audio_url:'https://cdn.example.com/audio/listening.mp3',
  support_audio_time_limit_seconds:480,
  questions:Array.from({length:10},(_,index)=>({id:'listen-'+index,type:'qcm',time_limit_seconds:50}))
 };
 const durations=getSectionEffectiveQuestionDurations(section);
 assert.equal(durations.reduce((sum,value)=>sum+value,0),480);
 assert.ok(durations.every(value=>value>=1));
 const startedAt='2026-12-28T08:00:00.000Z';
 assert.equal(getTimedQuestionIndex([section],startedAt,new Date(startedAt).getTime()+479_000),9);
 assert.equal(getTimedQuestionIndex([section],startedAt,new Date(startedAt).getTime()+480_000),10);
 assert.equal(getTimedQuestionRemainingSeconds([section],9,startedAt,new Date(startedAt).getTime()+479_000),1);
});

test('grouped listening duration preserves individual windows when the configured total is longer',()=>{
 const section={
  support_audio_url:'https://cdn.example.com/audio/listening.mp3',
  support_audio_time_limit_seconds:180,
  questions:[
   {id:'q1',type:'qcm',time_limit_seconds:17},
   {id:'q2',type:'qcm',time_limit_seconds:17},
   {id:'q3',type:'text',time_limit_seconds:32}
  ]
 };
 assert.deepEqual(getSectionEffectiveQuestionDurations(section),[17,17,146]);
});

test('grouped reading sections are detected when a shared text and multiple questions are present',()=>{
 assert.equal(hasGroupedReadingQuestions({
  support_text:'Testo comune',
  questions:[{id:'read-1',type:'expression_ecrite'},{id:'read-2',type:'qcm'}]
 }),true);
 assert.equal(hasGroupedReadingQuestions({
  support_text:'Testo comune',
  questions:[{id:'read-1',type:'expression_ecrite'}]
 }),false);
});


test('legacy MP3 support_url also activates the shared listening timer',()=>{
 const section={
  support_url:'https://project.supabase.co/storage/v1/object/public/learning-audio/legacy-track',
  support_audio_time_limit_seconds:120,
  questions:[
   {id:'legacy-1',type:'qcm',time_limit_seconds:90},
   {id:'legacy-2',type:'qcm',time_limit_seconds:90}
  ]
 };
 assert.equal(getSectionEffectiveQuestionDurations(section).reduce((sum,value)=>sum+value,0),120);
});
