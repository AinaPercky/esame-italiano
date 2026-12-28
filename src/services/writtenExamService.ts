import { logGradingDiagnostic } from '../utils/gradingDiagnostics';
import { supabaseService } from './supabaseService';
import {formatWrittenExamSaveError,formatWrittenExamTimeSaveError,getDefaultWrittenQuestionTimeLimit} from '../utils/writtenExam';
import type { WrittenExam, WrittenAttempt } from '../utils/writtenExam';
function client(){const db=supabaseService.getClient();if(!db)throw new Error('Supabase n’est pas configuré.');return db;}
function unwrap<T>(data:T,error:any):T{if(error)throw new Error(error.message||'Erreur Supabase.');return data;}
export const writtenExamService={
 async saveDefinition(exam:WrittenExam){const definition:WrittenExam={...exam,shuffle_questions:true,navigation_mode:'sequential',integrity_settings:{...exam.integrity_settings,fullscreen:true},sections:exam.sections.map(section=>({...section,shuffle:true,questions:section.questions.map(question=>({...question,manual_review:question.type==='expression_ecrite'?true:question.manual_review,answer_key:question.type==='expression_ecrite'?{}:question.answer_key,time_limit_seconds:Number(question.time_limit_seconds)||getDefaultWrittenQuestionTimeLimit(question)}))}))};const {data,error}=await client().rpc('save_written_exam_definition',{p_exam_id:exam.id||null,p_definition:definition});if(error)throw new Error(formatWrittenExamSaveError(error));const saved=data as any;const timeLimits=Object.fromEntries(definition.sections.flatMap(section=>section.questions.map(question=>[question.id,Number(question.time_limit_seconds)||getDefaultWrittenQuestionTimeLimit(question)])));const {error:timerError}=await client().rpc('save_written_exam_question_time_limits',{p_version_id:saved.version_id,p_time_limits:timeLimits});if(timerError)throw new Error(formatWrittenExamTimeSaveError(timerError));const {error:writingError}=await client().rpc('set_written_exam_expression_writing_max_points',{p_version_id:saved.version_id,p_max_points:Number(exam.expression_writing_max_points||0)});if(writingError)throw new Error(writingError.message||'Configuration de la note d’expression écrite impossible.');return {...saved,definition_id:saved.version_id};},
 async publish(examId:string,definitionId:string){const {data,error}=await client().rpc('publish_written_exam',{p_exam_id:examId,p_version_id:definitionId});return unwrap<any>(data,error);},
 async close(examId:string){const {data,error}=await client().rpc('close_written_exam',{p_exam_id:examId});return unwrap<any>(data,error);},
 async resetAttempts(examId:string){const {data,error}=await client().rpc('reset_written_exam_attempts',{p_exam_id:examId});return unwrap<{exam_id:string;title:string;deleted_attempts:number}>(data,error);},
 async deleteExam(examId:string){
  const db=client();
  const {data,error}=await db.rpc('delete_written_exam',{p_exam_id:examId});
  if(!error)return data as {exam_id:string;title:string;previous_status:string;deleted:boolean;deleted_attempts:number};
  const errMsg=String(error?.message||'');
  const isMissingRpcCache=error?.code==='PGRST202'||/delete_written_exam.*schema cache/i.test(errMsg);
  if(!isMissingRpcCache)throw new Error(errMsg||'Erreur Supabase.');

  // Fallback via les tables déjà exposées par PostgREST (protégées par RLS written_admin_all)
  const {data:existingExam,error:readError}=await db.from('written_exams').select('id,title,status').eq('id',examId).maybeSingle();
  if(readError)throw new Error(readError.message||'Lecture de l’examen impossible.');
  if(!existingExam)throw new Error('Sujet d’examen introuvable.');

  const {data:deletedAttemptRows,error:attemptDeleteError}=await db.from('written_exam_attempts').delete().eq('exam_id',examId).select('id');
  if(attemptDeleteError)throw new Error(attemptDeleteError.message||'Suppression des tentatives impossible.');

  const {data:deletedExamRows,error:examDeleteError}=await db.from('written_exams').delete().eq('id',examId).select('id');
  if(examDeleteError)throw new Error(examDeleteError.message||'Suppression de l’examen impossible.');
  if(!deletedExamRows||deletedExamRows.length===0){
   throw new Error('Suppression refusée : rechargez le schéma API Supabase (Settings → API) ou utilisez un compte administrateur.');
  }

  return {
   exam_id:existingExam.id,
   title:existingExam.title,
   previous_status:existingExam.status,
   deleted:true,
   deleted_attempts:deletedAttemptRows?.length||0
  };
 },
 async listTeacherExams(){const {data,error}=await client().from('written_exams').select('*,written_exam_classes(class_id)').order('created_at',{ascending:false});return unwrap<any[]>(data||[],error);},
 async getDefinition(examId:string){const db=client();const {data:exam,error}=await db.from('written_exams').select('*,written_exam_classes(class_id)').eq('id',examId).single();unwrap(exam,error);const {data:definitions,error:definitionError}=await db.from('written_exam_versions').select('*,written_exam_sections(*,written_exam_questions(*,written_exam_answer_keys(*)))').eq('exam_id',examId).order('version_number',{ascending:false});unwrap(definitions,definitionError);return {...exam,class_ids:(exam.written_exam_classes||[]).map((x:any)=>x.class_id),definitions};},
 async hasAttempts(examId:string){const {data,error}=await client().from('written_exam_attempts').select('id').eq('exam_id',examId).limit(1);return unwrap<any[]>(data||[],error).length>0;},
 async listAttempts(examId:string){const {data,error}=await client().from('written_exam_attempts').select('*,students(first_name,last_name,student_number),written_exam_section_results(*)').eq('exam_id',examId).order('started_at',{ascending:false});return unwrap<any[]>(data||[],error);},
 async listIntegrityEvents(examId:string){const {data,error}=await client().from('written_exam_integrity_events').select('*,written_exam_attempts!inner(id,exam_id,student_id,integrity_failed,integrity_failure_reason,students(first_name,last_name,email))').eq('written_exam_attempts.exam_id',examId).order('occurred_at',{ascending:false});return unwrap<any[]>(data||[],error);},
 async grade(attemptId:string,manualScores:Record<string,number>){const {data,error}=await client().rpc('grade_written_exam_attempt',{p_attempt_id:attemptId,p_manual_scores:manualScores});return unwrap<any>(data,error);},
 async gradeExpressionWriting(attemptId:string,score:number){const {data,error}=await client().rpc('grade_written_exam_expression_writing',{p_attempt_id:attemptId,p_score:score});return unwrap<any>(data,error);},
 async publishResults(examId:string){const {data,error}=await client().rpc('publish_written_exam_results',{p_exam_id:examId});return unwrap<any>(data,error);},
 async listAvailable(){const {data,error}=await client().rpc('list_available_written_exams');return unwrap<any[]>(data||[],error);},
 async start(examId:string){const db=client();const {data,error}=await db.rpc('start_written_exam',{p_exam_id:examId});const attempt=unwrap<WrittenAttempt>(data,error);const {data:timer,error:timerError}=await db.rpc('get_or_start_written_exam_question_timer',{p_attempt_id:attempt.attempt_id});if(timerError)throw new Error(timerError.message||'Initialisation du chronomètre impossible.');return {...attempt,question_timer_started_at:timer?.question_timer_started_at||attempt.started_at};},
 async saveQuestionAnswer(attemptId:string,questionId:string,answer:unknown,advance=false){const {data,error}=await client().rpc('save_written_exam_question_answer',{p_attempt_id:attemptId,p_question_id:questionId,p_answer:answer??null,p_advance:advance});const result=unwrap<any>(data,error);if(result?.saved===false)throw new Error(result.expired?'Le délai de cette question ou de l’examen est écoulé. La réponse n’a pas été enregistrée.':'Cette question n’est plus active. La réponse n’a pas été enregistrée.');return result;},
 async submit(attemptId:string){const {data,error}=await client().rpc('submit_written_exam',{p_attempt_id:attemptId});const result=unwrap<any>(data,error);logGradingDiagnostic({module:'written_exam',attemptId,submittedAnswers:null,gradingResult:result});return result;},
 async advanceQuestion(attemptId:string,questionId:string){const {data,error}=await client().rpc('advance_written_exam_question',{p_attempt_id:attemptId,p_question_id:questionId});const result=unwrap<any>(data,error);if(result?.advanced===false)throw new Error('Le serveur refuse cette progression : la question active ne correspond plus.');return result;},
 async submitWithAnswers(attemptId:string,answers:Record<string,unknown>){const {data,error}=await client().rpc('submit_written_exam_with_answers',{p_attempt_id:attemptId,p_answers:answers||{}});const result=unwrap<any>(data,error);logGradingDiagnostic({module:'written_exam',attemptId,submittedAnswers:answers||{},gradingResult:result});return result;},
 async getCorrections(examId:string){const {data,error}=await client().rpc('get_my_written_exam_corrections',{p_exam_id:examId});return unwrap<any[]>(data||[],error);},
 async logIntegrity(attemptId:string,eventType:string,details:Record<string,unknown>={}){const {error}=await client().rpc('log_written_exam_integrity_event',{p_attempt_id:attemptId,p_event_type:eventType,p_details:details});if(error)throw new Error(error.message);},
 async flagIntegrityViolation(attemptId:string,eventType:'visibility_hidden'|'window_blur'|'screenshot_attempt',details:Record<string,unknown>={}){const {data,error}=await client().rpc('flag_written_exam_integrity_violation',{p_attempt_id:attemptId,p_event_type:eventType,p_details:details});return unwrap<any>(data,error);}
};
