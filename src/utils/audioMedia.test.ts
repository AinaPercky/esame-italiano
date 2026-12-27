import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTrackMetadataToQuestions,
  computeEffectiveAssessmentTotalSeconds,
  computeRecommendedAudioGroupSeconds,
  countQuestionsForTrack,
  detachTrackFromQuestions,
  extractAudioTracksFromQuestions,
  formatAudioTime,
  getAudioGroupTotalSeconds,
  getContiguousAudioGroup,
  getQuizAudioSummary,
  isLikelyMp3Url,
  isPlaceholderAudioUrl,
  isSafeAudioUrl,
  mergeMissingAudioMetadata,
  normalizeAudioTimeLimitSeconds,
  normalizeMaxPlays,
  resolveQuestionsWithAudioTracks,
  sanitizeAudioFilename,
  shuffleQuestionsPreservingAudioGroups,
  validateMp3File,
  type QuestionAudioFields
} from './audioMedia.ts';

test('isSafeAudioUrl accepts only http/https URLs', () => {
  assert.equal(isSafeAudioUrl('https://example.com/audio/test.mp3'), true);
  assert.equal(isSafeAudioUrl('http://localhost:3000/test.mp3'), true);
  assert.equal(isSafeAudioUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAudioUrl('data:audio/mpeg;base64,AAA'), false);
  assert.equal(isSafeAudioUrl('blob:https://example.com/123'), false);
  assert.equal(isSafeAudioUrl(''), false);
  assert.equal(isSafeAudioUrl('not-a-url'), false);
});

test('isLikelyMp3Url detects mp3 links and learning-audio bucket urls', () => {
  assert.equal(isLikelyMp3Url('https://cdn.example.com/dialogue.MP3?token=123'), true);
  assert.equal(
    isLikelyMp3Url('https://abc.supabase.co/storage/v1/object/public/learning-audio/quizzes/123.mp3'),
    true
  );
  assert.equal(isLikelyMp3Url('https://cdn.example.com/document.pdf'), false);
  assert.equal(isLikelyMp3Url('javascript:void(0)'), false);
});

test('validateMp3File enforces extension, mime type, non-empty and 20MB limit', () => {
  assert.equal(validateMp3File({ name: 'dialogue.mp3', type: 'audio/mpeg', size: 1024 }).valid, true);
  assert.equal(validateMp3File({ name: 'dialogue.mp3', type: '', size: 1024 }).valid, true);
  assert.equal(validateMp3File({ name: 'notes.pdf', type: 'application/pdf', size: 1024 }).valid, false);
  assert.equal(validateMp3File({ name: 'fake.mp3', type: 'text/html', size: 1024 }).valid, false);
  assert.equal(validateMp3File({ name: 'empty.mp3', type: 'audio/mpeg', size: 0 }).valid, false);
  assert.equal(validateMp3File({ name: 'huge.mp3', type: 'audio/mpeg', size: 25 * 1024 * 1024 }).valid, false);
});

test('sanitizeAudioFilename normalizes accents and unsafe characters', () => {
  assert.equal(sanitizeAudioFilename('../../Écoute café #1!.mp3'), 'Ecoute-cafe-1.mp3');
  assert.equal(sanitizeAudioFilename('track'), 'track.mp3');
});

test('formatAudioTime formats mm:ss and hh:mm:ss', () => {
  assert.equal(formatAudioTime(0), '00:00');
  assert.equal(formatAudioTime(65.9), '01:05');
  assert.equal(formatAudioTime(3661), '01:01:01');
  assert.equal(formatAudioTime(undefined), '00:00');
});

test('normalizeMaxPlays clamps integer values or returns null for unlimited', () => {
  assert.equal(normalizeMaxPlays(null), null);
  assert.equal(normalizeMaxPlays(''), null);
  assert.equal(normalizeMaxPlays(0), null);
  assert.equal(normalizeMaxPlays(2), 2);
  assert.equal(normalizeMaxPlays(99), 20);
  assert.equal(normalizeMaxPlays('3'), 3);
});

test('normalizeAudioTimeLimitSeconds validates 10..7200 range', () => {
  assert.equal(normalizeAudioTimeLimitSeconds(null), null);
  assert.equal(normalizeAudioTimeLimitSeconds(''), null);
  assert.equal(normalizeAudioTimeLimitSeconds(0), null);
  assert.equal(normalizeAudioTimeLimitSeconds(5), null);
  assert.equal(normalizeAudioTimeLimitSeconds(180), 180);
  assert.equal(normalizeAudioTimeLimitSeconds('240'), 240);
  assert.equal(normalizeAudioTimeLimitSeconds(99999), 7200);
});

test('multiple questions can share one audio track and survive metadata updates/detachment', () => {
  const track = {
    id: 'aud-1',
    title: 'Dialogue au bar',
    url: 'https://example.com/bar.mp3',
    filename: 'bar.mp3',
    max_plays: 2,
    time_limit_seconds: 180
  };
  const questions: Array<{ id: string } & QuestionAudioFields> = [
    { id: 'q1', audio_track_id: 'aud-1' },
    { id: 'q2', audio_track_id: 'aud-1' },
    { id: 'q3' }
  ];

  const resolved = resolveQuestionsWithAudioTracks(questions, [track]);
  assert.equal(resolved[0].audio_url, 'https://example.com/bar.mp3');
  assert.equal(resolved[1].audio_url, 'https://example.com/bar.mp3');
  assert.equal(resolved[1].audio_max_plays, 2);
  assert.equal(resolved[1].audio_time_limit_seconds, 180);
  assert.equal(resolved[2].audio_url, undefined);

  const extracted = extractAudioTracksFromQuestions(resolved);
  assert.equal(extracted.length, 1);
  assert.equal(extracted[0].time_limit_seconds, 180);
  assert.equal(countQuestionsForTrack(resolved, extracted[0]), 2);

  const renamed = applyTrackMetadataToQuestions(resolved, { ...track, title: 'Nouveau titre', max_plays: 3, time_limit_seconds: 240 });
  assert.equal(renamed[0].audio_title, 'Nouveau titre');
  assert.equal(renamed[1].audio_max_plays, 3);
  assert.equal(renamed[1].audio_time_limit_seconds, 240);

  const detached = detachTrackFromQuestions(renamed, 'aud-1');
  assert.equal(detached[0].audio_url, undefined);
  assert.equal(detached[1].audio_track_id, undefined);
  assert.equal(detached[1].audio_time_limit_seconds, undefined);
});

test('getContiguousAudioGroup groups >= 2 adjacent questions sharing an audio track', () => {
  const qs: Array<{ id: string; time_limit_seconds?: number } & QuestionAudioFields> = [
    { id: 'q1', audio_track_id: 'a1', audio_url: 'https://example.com/1.mp3', audio_time_limit_seconds: 150, time_limit_seconds: 20 },
    { id: 'q2', audio_track_id: 'a1', audio_url: 'https://example.com/1.mp3', time_limit_seconds: 25 },
    { id: 'q3', time_limit_seconds: 17 },
    { id: 'q4', audio_track_id: 'a2', audio_url: 'https://example.com/2.mp3', time_limit_seconds: 30 }
  ];

  const grp = getContiguousAudioGroup(qs, 0);
  assert.ok(grp);
  assert.equal(grp.startIndex, 0);
  assert.equal(grp.endIndex, 1);
  assert.equal(grp.items.length, 2);
  assert.equal(getAudioGroupTotalSeconds(grp.items, grp.track.time_limit_seconds, (i) => i.time_limit_seconds || 17), 150);
  assert.equal(getAudioGroupTotalSeconds(qs.slice(0, 2).map((q) => ({ ...q, audio_time_limit_seconds: null })), null, (i) => i.time_limit_seconds || 17), 45);
  assert.equal(getContiguousAudioGroup(qs, 2), null);
  assert.equal(getContiguousAudioGroup(qs, 3), null);
});

test('shuffleQuestionsPreservingAudioGroups keeps same-track questions contiguous', () => {
  const qs: Array<{ id: string } & QuestionAudioFields> = [
    { id: 'q1', audio_track_id: 'a1', audio_url: 'https://example.com/1.mp3' },
    { id: 'q2' },
    { id: 'q3', audio_track_id: 'a1', audio_url: 'https://example.com/1.mp3' },
    { id: 'q4', audio_track_id: 'a2', audio_url: 'https://example.com/2.mp3' }
  ];
  const reverse = <U,>(arr: U[]) => [...arr].reverse();
  const shuffled = shuffleQuestionsPreservingAudioGroups(qs, reverse);
  assert.deepEqual(shuffled.map((q) => q.id), ['q4', 'q2', 'q1', 'q3']);
});

test('resolveQuestionsWithAudioTracks strips unsafe audio URLs', () => {
  const resolved = resolveQuestionsWithAudioTracks([
    { id: 'q1', audio_url: 'javascript:alert(1)', audio_title: 'Bad' }
  ]);
  assert.equal(resolved[0].audio_url, undefined);
  assert.equal(resolved[0].audio_title, undefined);
});

test('resolveQuestionsWithAudioTracks inherits track max_plays and time_limit_seconds when question fields are null', () => {
  const tracks = [
    {
      id: 'aud-1',
      title: 'Audio 1',
      url: 'https://proj.supabase.co/storage/v1/object/public/learning-audio/quizzes/1.mp3',
      max_plays: 3,
      time_limit_seconds: 300
    },
    {
      id: 'aud-2',
      title: 'Audio 2',
      url: 'https://proj.supabase.co/storage/v1/object/public/learning-audio/quizzes/2.mp3',
      max_plays: null,
      time_limit_seconds: 120
    }
  ];
  const questions: Array<{ id: string; time_limit_seconds: number } & QuestionAudioFields> = [
    { id: 'q1', time_limit_seconds: 30, audio_track_id: 'aud-1', audio_max_plays: null, audio_time_limit_seconds: null },
    { id: 'q2', time_limit_seconds: 30, audio_track_id: 'aud-1', audio_max_plays: null, audio_time_limit_seconds: null },
    { id: 'q3', time_limit_seconds: 30, audio_track_id: 'aud-2', audio_max_plays: null, audio_time_limit_seconds: null },
    { id: 'q4', time_limit_seconds: 45, audio_track_id: 'aud-2', audio_max_plays: null, audio_time_limit_seconds: null },
    { id: 'q5', time_limit_seconds: 25 }
  ];

  const resolved = resolveQuestionsWithAudioTracks(questions, tracks);
  assert.equal(resolved[0].audio_max_plays, 3);
  assert.equal(resolved[0].audio_time_limit_seconds, 300);
  assert.equal(resolved[2].audio_max_plays, null);
  assert.equal(resolved[2].audio_time_limit_seconds, 120);
  assert.equal(
    computeEffectiveAssessmentTotalSeconds(resolved, (q) => q.time_limit_seconds),
    300 + 120 + 25
  );
  const g1 = getContiguousAudioGroup(resolved, 0);
  assert.equal(g1?.items.length, 2);
  assert.equal(g1?.track.max_plays, 3);
  assert.equal(g1?.track.time_limit_seconds, 300);
});

test('isPlaceholderAudioUrl flags demo example.com hosts and ignores real Supabase URLs', () => {
  assert.equal(isPlaceholderAudioUrl('https://example.com/audio/demo.mp3'), true);
  assert.equal(isPlaceholderAudioUrl('https://proj.supabase.co/storage/v1/object/public/learning-audio/quizzes/a.mp3'), false);
  assert.equal(isPlaceholderAudioUrl(''), false);
});

test('resolveQuestionsWithAudioTracks matches track by audio_url when audio_track_id is missing', () => {
  const url = 'https://proj.supabase.co/storage/v1/object/public/learning-audio/quizzes/domenica.mp3';
  const questions: Array<{ id: string } & QuestionAudioFields> = [
    { id: 'q1', audio_url: url, audio_title: 'Domenica' },
    { id: 'q2', audio_url: url }
  ];
  const resolved = resolveQuestionsWithAudioTracks(
    questions,
    [{ id: 'aud-domenica', title: 'La domenica', url, max_plays: 2, time_limit_seconds: 300 }]
  );
  assert.equal(resolved[0].audio_track_id, 'aud-domenica');
  assert.equal(resolved[0].audio_max_plays, 2);
  assert.equal(resolved[0].audio_time_limit_seconds, 300);
  assert.equal(resolved[1].audio_track_id, 'aud-domenica');
  assert.equal(resolved[1].audio_title, 'La domenica');
});

test('mergeMissingAudioMetadata restores audio fields on stale snapshot questions without overwriting valid audio or prompts', () => {
  const liveUrl = 'https://proj.supabase.co/storage/v1/object/public/learning-audio/quizzes/live.mp3';
  const customUrl = 'https://proj.supabase.co/storage/v1/object/public/learning-audio/quizzes/custom.mp3';
  const snapshot: Array<{ id: string; prompt: string } & QuestionAudioFields> = [
    { id: 'q1', prompt: 'Snapshot prompt 1' },
    { id: 'q2', prompt: 'Snapshot prompt 2', audio_url: customUrl, audio_track_id: 'aud-custom' },
    { id: 'q3', prompt: 'Snapshot prompt 3' }
  ];
  const quizQuestions: Array<{ id: string; prompt: string } & QuestionAudioFields> = [
    {
      id: 'q1',
      prompt: 'Live prompt 1',
      audio_track_id: 'aud-1',
      audio_url: liveUrl,
      audio_title: 'Audio 1',
      audio_filename: 'live.mp3',
      audio_max_plays: 3,
      audio_time_limit_seconds: 240
    },
    {
      id: 'q2',
      prompt: 'Live prompt 2',
      audio_track_id: 'aud-1',
      audio_url: liveUrl,
      audio_title: 'Audio 1'
    }
  ];

  const merged = mergeMissingAudioMetadata(snapshot, quizQuestions);
  assert.equal(merged[0].prompt, 'Snapshot prompt 1');
  assert.equal(merged[0].audio_url, liveUrl);
  assert.equal(merged[0].audio_track_id, 'aud-1');
  assert.equal(merged[0].audio_max_plays, 3);
  assert.equal(merged[0].audio_time_limit_seconds, 240);
  // Existing valid audio_url is preserved untouched
  assert.equal(merged[1].audio_url, customUrl);
  assert.equal(merged[1].audio_track_id, 'aud-custom');
  // Question with no fallback remains unlinked
  assert.equal(merged[2].audio_url, undefined);

  // Placeholder URL on stale snapshot is upgraded when live quiz has a real URL
  const placeholderSnapshot: Array<{ id: string; prompt: string } & QuestionAudioFields> = [
    { id: 'q1', prompt: 'Q1', audio_url: 'https://example.com/demo.mp3', audio_track_id: 'aud-1' }
  ];
  const realQuizSource: Array<{ id: string; prompt: string } & QuestionAudioFields> = [
    { id: 'q1', prompt: 'Q1', audio_url: liveUrl, audio_track_id: 'aud-1', audio_time_limit_seconds: 300 }
  ];
  const upgraded = mergeMissingAudioMetadata(placeholderSnapshot, realQuizSource);
  assert.equal(upgraded[0].audio_url, liveUrl);
  assert.equal(upgraded[0].audio_time_limit_seconds, 300);
});

test('getQuizAudioSummary reports linked counts, distinct tracks, and placeholder flag', () => {
  const realUrl = 'https://proj.supabase.co/storage/v1/object/public/learning-audio/quizzes/a.mp3';
  const demoUrl = 'https://example.com/demo.mp3';
  const summary = getQuizAudioSummary([
    { audio_track_id: 'a1', audio_url: realUrl },
    { audio_track_id: 'a1', audio_url: realUrl },
    { audio_track_id: 'a2', audio_url: demoUrl },
    {}
  ]);
  assert.deepEqual(summary, {
    linkedQuestions: 3,
    totalQuestions: 4,
    trackCount: 2,
    hasPlaceholder: true
  });
});

test('computeRecommendedAudioGroupSeconds sizes group timer above audio duration with replay and answer margin', () => {
  // 154s audio (2m34s), 6 questions, unlimited plays (defaults to 2 listens + 120s = 428 -> 430s)
  assert.equal(computeRecommendedAudioGroupSeconds(154, 6, null), 430);
  // 154s audio, 2 questions, max 1 play (1 * 154 + 40 = 194 -> 200s)
  assert.equal(computeRecommendedAudioGroupSeconds(154, 2, 1), 200);
  // 60s audio, 2 questions, max 3 plays (3 * 60 + 40 = 220s)
  assert.equal(computeRecommendedAudioGroupSeconds(60, 2, 3), 220);
  // Caps listens at 3 even when maxPlays is higher, and clamps total at 7200s
  assert.equal(computeRecommendedAudioGroupSeconds(60, 1, 10), 220);
  assert.equal(computeRecommendedAudioGroupSeconds(4000, 10, 3), 7200);
  // Invalid or zero durations return null
  assert.equal(computeRecommendedAudioGroupSeconds(0, 4, null), null);
  assert.equal(computeRecommendedAudioGroupSeconds(null, 4, null), null);
});

test('timeout migration and student runners preserve already-answered questions without pressing Valider', async () => {
  const { readFileSync } = await import('node:fs');
  const migrationSql = readFileSync(
    new URL('../../supabase/migrations/20261222120000_preserve_answered_on_timeout.sql', import.meta.url),
    'utf8'
  );
  const exercisesView = readFileSync(new URL('../views/ExercisesStudentView.tsx', import.meta.url), 'utf8');
  const writtenExamsView = readFileSync(new URL('../views/StudentWrittenExamsView.tsx', import.meta.url), 'utf8');
  const studentSpaceView = readFileSync(new URL('../views/StudentSpaceView.tsx', import.meta.url), 'utf8');

  // Exercises SQL: answered questions are graded (v_timed_out := NOT v_has_answer AND ...)
  assert.match(migrationSql, /CREATE OR REPLACE FUNCTION public\.exercise_has_submitted_answer/);
  assert.match(migrationSql, /v_timed_out := NOT v_has_answer\s+AND \(v_attempt\.current_question_deadline_at IS NULL OR clock_timestamp\(\) >= v_attempt\.current_question_deadline_at\);/);
  // Quiz launch-scoped SQL: merges unvalidated browser answers with DB-evaluated ones and keeps v_raw_score on timeout
  assert.match(migrationSql, /v_answers := v_browser_answers \|\| coalesce\(v_eval_answers, '\{\}'::jsonb\);/);
  assert.match(migrationSql, /v_score := v_raw_score;/);
  // Written exam SQL: grouped audio sections allow answering/submitting any question in the active group
  assert.match(migrationSql, /CREATE OR REPLACE FUNCTION public\.written_exam_question_windows/);
  assert.match(migrationSql, /CASE WHEN v_win\.is_grouped_audio THEN v_win\.section_start_offset ELSE v_win\.offset_seconds END/);

  // Exercises UI: timeout submits live draft instead of wiping it with '' and advances last group before submitAttemptBatch
  assert.doesNotMatch(exercisesView, /void submit\(activeExerciseGroup \? undefined : ''\)/);
  assert.match(exercisesView, /while \(cursor < activeExerciseGroup\.endIndex\)/);
  assert.match(exercisesView, /batchAnswersRef\.current/);

  // Written Exams UI: grouped audio uses effective durations and checks group remaining time in updateAnswer
  assert.match(writtenExamsView, /getSectionEffectiveQuestionDurations/);
  assert.match(writtenExamsView, /targetRemainingSeconds <= 0/);

  // Quiz UI: timeout banner tells students their answered questions are counted even without clicking Valider
  assert.match(studentSpaceView, /prises en compte pour le calcul de votre note/);

  // QCM components: no option may appear checked/active when unanswered (even if an option value is empty)
  const runner = readFileSync(new URL('../components/AssessmentRunner.tsx', import.meta.url), 'utf8');
  const groupedPanel = readFileSync(new URL('../components/audio/GroupedListeningPanel.tsx', import.meta.url), 'utf8');
  const lessonRenderer = readFileSync(new URL('../components/lessons/LessonRenderer.tsx', import.meta.url), 'utf8');
  assert.match(runner, /Boolean\(selectedValue\) && selectedValue === opt\.value/);
  assert.match(groupedPanel, /Boolean\(selectedValue\) && selectedValue === opt\.value/);
  assert.match(lessonRenderer, /Boolean\(selectedId\) && selectedId === choice\.id/);
});


test('student audio player exposes a visible seek control and reflows its controls on narrow screens', async () => {
  const { readFileSync } = await import('node:fs');
  const player = readFileSync(new URL('../components/audio/AudioPlayer.tsx', import.meta.url), 'utf8');
  assert.match(player, /grid-cols-\[44px_minmax\(0,1fr\)\].*sm:flex/);
  assert.match(player, /audio-player-seek/);
  assert.match(player, /aria-valuetext=/);
  assert.doesNotMatch(player, /opacity-0 disabled:cursor-not-allowed/);
  assert.match(player, /min-h-11|h-11/);
});

