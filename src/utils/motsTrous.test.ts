import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  banqueRestanteMots,
  deplacerOuEchangerMot,
  formatCorrectMotsTrousForDisplay,
  formatMotsTrousAnswerForDisplay,
  isReusableMotsTrousBank,
  normalizeMotsTrousAnswer,
  noterMotsTrous,
  parseMotsTrousAnswers,
  placerMot,
  retirerMot,
  trouverPhraseVideMot,
  validateMotsTrousDefinition
} from './motsTrous';
import { parseJsonWithComments } from './parseJsonWithComments';

const definition = {
  titre: 'Al bar in Italia',
  consigne: 'Glisse chaque mot dans le trou de la phrase correspondante.',
  points_par_phrase: 2,
  banque: ['caffè', 'cornetto', "un'aranciata", 'tè'],
  phrases: [
    { id: 1, debut: 'La mattina bevo un ', fin: ' caldo.', mot: 'caffè' },
    { id: 2, debut: 'Mangio un ', fin: ' alla crema.', mot: 'cornetto' },
    { id: 3, debut: 'Prendo ', fin: ' fresca.', mot: "un'aranciata" }
  ]
};

test('normalise la casse, les espaces et les apostrophes sans effacer les accents', () => {
  assert.equal(normalizeMotsTrousAnswer("  UN’  ARANCIATA "), "un'aranciata");
  assert.equal(normalizeMotsTrousAnswer('  Caffè   Caldo '), 'caffè caldo');
  assert.notEqual(normalizeMotsTrousAnswer('caffe'), normalizeMotsTrousAnswer('caffè'));
  assert.equal(normalizeMotsTrousAnswer('caffe\u0300'), normalizeMotsTrousAnswer('caffè'));
});

test('note correctement une réponse Unicode visuellement identique en NFC et NFD', () => {
  const decomposed = 'caffe\u0300';
  const score = noterMotsTrous(definition, { '1': decomposed });
  assert.equal(score.phrases[0].correct, true);
  assert.equal(score.score, 2);
});

test('place un mot, évite les doublons et calcule la banque restante avec pièges', () => {
  const step1 = placerMot({}, 1, 'caffè');
  assert.deepEqual(step1, { '1': 'caffè' });
  const moved = placerMot(step1, 2, 'caffè');
  assert.deepEqual(moved, { '2': 'caffè' });
  assert.deepEqual(banqueRestanteMots(definition.banque, moved), ['cornetto', "un'aranciata", 'tè']);
});

test('déplace ou échange deux mots placés et remet un mot dans la banque', () => {
  const initial = { '1': 'cornetto', '2': 'caffè' };
  const swapped = deplacerOuEchangerMot(initial, 1, 2);
  assert.deepEqual(swapped, { '1': 'caffè', '2': 'cornetto' });
  const movedEmpty = deplacerOuEchangerMot(swapped, 2, 3);
  assert.deepEqual(movedEmpty, { '1': 'caffè', '3': 'cornetto' });
  const removed = retirerMot(movedEmpty, 1);
  assert.deepEqual(removed, { '3': 'cornetto' });
});

test('note avec points_par_phrase configurable, anti-réutilisation et contrôle de banque', () => {
  const full = noterMotsTrous(definition, { '1': 'CAFFÈ', '2': 'cornetto', '3': "un’aranciata" });
  assert.equal(full.score, 6);
  assert.equal(full.maxScore, 6);

  const partial = noterMotsTrous(definition, { '1': 'caffè', '2': 'tè', '3': 'caffè' });
  assert.equal(partial.score, 2);
  assert.deepEqual(partial.phrases.map(p => p.points), [2, 0, 0]);

  const outsideBank = noterMotsTrous(definition, { '1': 'pizza' });
  assert.equal(outsideBank.score, 0);
});

test('gère answer_key séparé (format examen écrit) et affichage formaté', () => {
  const publicDef = {
    points_par_phrase: 1,
    banque: ['caffè', 'cornetto', 'succo'],
    phrases: [
      { id: 1, debut: 'Un ', fin: '.' },
      { id: 2, debut: 'Un ', fin: '.' }
    ]
  };
  const key = [
    { id: 1, debut: 'Un ', fin: '.', mot: 'caffè' },
    { id: 2, debut: 'Un ', fin: '.', mot: 'cornetto' }
  ];
  const score = noterMotsTrous(publicDef, JSON.stringify({ '1': 'caffè' }), key);
  assert.equal(score.score, 1);
  assert.equal(score.maxScore, 2);
  assert.equal(formatMotsTrousAnswerForDisplay(publicDef, { '1': 'caffè' }), '1. caffè · 2. —');
  assert.equal(formatCorrectMotsTrousForDisplay(publicDef, key), '1. caffè · 2. cornetto');
});

test('parse les réponses JSON (directes ou choices) et trouve la première phrase vide', () => {
  const parsed = parseMotsTrousAnswers('{"choices":{"1":{"mot_choisi":"caffè"}}}', definition.phrases);
  assert.deepEqual(parsed, { '1': 'caffè' });
  assert.equal(trouverPhraseVideMot(definition.phrases, parsed), '2');
});

test('valide la configuration mots_trous', () => {
  assert.deepEqual(validateMotsTrousDefinition(definition), []);
  const errs = validateMotsTrousDefinition({
    points_par_phrase: 0,
    banque: ['caffè', 'caffè'],
    phrases: [
      { id: 1, debut: 'A ', fin: '.', mot: 'caffè' },
      { id: 2, debut: 'B ', fin: '.', mot: 'latte' },
      { id: 3, debut: 'C ', fin: '.', mot: 'latte' }
    ] as any
  });
  assert.ok(errs.some(e => e.includes('points_par_phrase')));
  assert.ok(errs.some(e => e.includes('doublons')));
  assert.ok(errs.some(e => e.includes('différent')));
  assert.ok(errs.some(e => e.includes('absents de la banque')));
});

test('le modèle JSONC de documentation quiz-import-template reste valide et documente mots_trous', () => {
  const templatePath = path.resolve(process.cwd(), 'src/data/quiz-import-template.jsonc');
  const raw = fs.readFileSync(templatePath, 'utf8');
  assert.ok(raw.includes('"type": "mots_trous"'));
  const parsed = parseJsonWithComments<{ title: string; questions: unknown[] }>(raw);
  assert.equal(parsed.title, 'La cucina e il cibo');
  assert.equal(parsed.questions.length, 10);
});

test('gère les banques réutilisables (ex. ne / ci pour 5 phrases) dans les leçons sans impacter les quiz/examens', () => {
  const neCiDef = {
    titre: 'Ne o ci?',
    consigne: 'Choisissez le bon petit mot.',
    banque: ['ne', 'ci'],
    phrases: [
      { id: 1, debut: 'Mangi la pasta? Sì, ', fin: ' mangio tanta.', mot: 'ne' },
      { id: 2, debut: 'Oggi non ', fin: ' posso andare.', mot: 'ci' },
      { id: 3, debut: 'Quanti libri hai letto? ', fin: ' ho letto uno.', mot: 'ne' },
      { id: 4, debut: 'Non ti preoccupare, ', fin: ' penso io.', mot: 'ci' },
      { id: 5, debut: 'Quanto tempo ', fin: ' vuole?', mot: 'ci' }
    ]
  };

  // Désactivé par défaut (mode quiz/examen strict).
  assert.equal(isReusableMotsTrousBank(neCiDef, false), false);
  // Activé automatiquement en mode leçon.
  assert.equal(isReusableMotsTrousBank(neCiDef, true), true);

  let ans = placerMot({}, 2, 'ci', { allowReuse: true });
  ans = placerMot(ans, 3, 'ne', { allowReuse: true });
  // La banque ne doit jamais se vider !
  assert.deepEqual(banqueRestanteMots(neCiDef.banque, ans, { allowReuse: true }), ['ne', 'ci']);

  ans = placerMot(ans, 1, 'ne', { allowReuse: true });
  ans = placerMot(ans, 4, 'ci', { allowReuse: true });
  ans = placerMot(ans, 5, 'ci', { allowReuse: true });
  assert.deepEqual(ans, { '1': 'ne', '2': 'ci', '3': 'ne', '4': 'ci', '5': 'ci' });

  const lessonScore = noterMotsTrous(neCiDef, ans, undefined, { allowReuse: true, allowDuplicateBank: true });
  assert.equal(lessonScore.score, 5);
  assert.equal(lessonScore.maxScore, 5);

  // En mode strict (sans options), la réutilisation reste bloquée pour les quiz/examens.
  const strictScore = noterMotsTrous(neCiDef, ans);
  assert.equal(strictScore.score, 2);

  // Les mots hors banque restent refusés même en mode réutilisable.
  const invalidWordScore = noterMotsTrous(neCiDef, { ...ans, '1': 'lo' }, undefined, { allowReuse: true });
  assert.equal(invalidWordScore.score, 4);
});

test('gère les banques avec doublons explicites (multiset) et la détection auto quand une réponse se répète', () => {
  const multisetDef = {
    banque: ['ne', 'ne', 'ci', 'ci', 'ci'],
    phrases: [
      { id: 1, debut: 'A ', fin: '.', mot: 'ne' },
      { id: 2, debut: 'B ', fin: '.', mot: 'ci' },
      { id: 3, debut: 'C ', fin: '.', mot: 'ne' },
      { id: 4, debut: 'D ', fin: '.', mot: 'ci' },
      { id: 5, debut: 'E ', fin: '.', mot: 'ci' }
    ]
  };
  assert.equal(isReusableMotsTrousBank(multisetDef, true), false);

  let ans = placerMot({}, 2, 'ci', { maxCount: 3 });
  ans = placerMot(ans, 3, 'ne', { maxCount: 2 });
  assert.deepEqual(banqueRestanteMots(multisetDef.banque, ans), ['ne', 'ci', 'ci']);

  ans = placerMot(ans, 1, 'ne', { maxCount: 2 });
  assert.deepEqual(ans, { '1': 'ne', '2': 'ci', '3': 'ne' });
  assert.deepEqual(banqueRestanteMots(multisetDef.banque, ans), ['ci', 'ci']);

  const okScore = noterMotsTrous(
    multisetDef,
    { '1': 'ne', '2': 'ci', '3': 'ne', '4': 'ci', '5': 'ci' },
    undefined,
    { allowDuplicateBank: true }
  );
  assert.equal(okScore.score, 5);

  const tooManyNe = noterMotsTrous(
    multisetDef,
    { '1': 'ne', '2': 'ne', '3': 'ne', '4': 'ci', '5': 'ci' },
    undefined,
    { allowDuplicateBank: true }
  );
  assert.equal(tooManyNe.score, 3);

  // Banque >= nombre de phrases, mais une réponse attendue se répète => auto-réutilisable en leçon.
  const longBankRepeated = {
    banque: ['ne', 'ci', 'lo', 'la', 'li'],
    phrases: [
      { id: 1, debut: 'A ', fin: '.', mot: 'ci' },
      { id: 2, debut: 'B ', fin: '.', mot: 'ci' },
      { id: 3, debut: 'C ', fin: '.', mot: 'ne' }
    ]
  };
  assert.equal(isReusableMotsTrousBank(longBankRepeated, true), true);
  assert.equal(isReusableMotsTrousBank({ ...longBankRepeated, reutiliser_banque: false }, true), false);
  assert.equal(isReusableMotsTrousBank({ banque: ['a', 'b', 'c'], phrases: [{ id: 1, debut: '', fin: '' }], reutiliser_banque: true }, true), true);
});

