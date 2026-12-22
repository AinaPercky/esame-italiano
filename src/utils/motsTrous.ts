export type MotsTrousPhrase = {
  id: string | number;
  debut: string;
  fin: string;
};

export type MotsTrousAnswerKeyPhrase = MotsTrousPhrase & {
  mot: string;
};

export type MotsTrousDefinition = {
  titre?: string;
  consigne?: string;
  points_par_phrase?: number;
  reutiliser_banque?: boolean;
  banque: string[];
  phrases: MotsTrousPhrase[];
};

export type MotsTrousAnswers = Record<string, string>;

export type MotsTrousPhraseScore = {
  id: string | number;
  points: number;
  maxPoints: number;
  correct: boolean;
  chosenWord: string;
  expectedWord: string;
};

export type MotsTrousScore = {
  score: number;
  maxScore: number;
  phrases: MotsTrousPhraseScore[];
};

export function normalizeMotsTrousAnswer(value: unknown): string {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u00A0\u202F]/g, ' ')
    .trim()
    .toLocaleLowerCase('it-IT')
    .replace(/[’‘`]/g, "'")
    .replace(/'\s+/g, "'")
    .replace(/\s+/g, ' ');
}

function extractWordEntry(entry: unknown): string {
  if (typeof entry === 'string') return entry.trim();
  if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
    const obj = entry as Record<string, unknown>;
    const candidate = obj.mot_choisi ?? obj.mot ?? obj.word ?? obj.value ?? '';
    return typeof candidate === 'string' ? candidate.trim() : String(candidate ?? '').trim();
  }
  return '';
}

export function parseMotsTrousAnswers(
  value: unknown,
  phrases?: Array<{ id: string | number }>
): MotsTrousAnswers {
  let rawObj: unknown = value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return {};
    try {
      rawObj = JSON.parse(trimmed);
    } catch {
      return {};
    }
  }

  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return {};
  }

  const obj = rawObj as Record<string, unknown>;
  const result: MotsTrousAnswers = {};

  if (obj.choices && typeof obj.choices === 'object' && !Array.isArray(obj.choices)) {
    const choices = obj.choices as Record<string, unknown>;
    if (Array.isArray(phrases) && phrases.length > 0) {
      const phraseIds = new Set(phrases.map(p => String(p.id)));
      phrases.forEach((phrase, idx) => {
        const idKey = String(phrase.id);
        const idxKey = String(idx);
        const entry =
          choices[idKey] !== undefined
            ? choices[idKey]
            : (!phraseIds.has(idxKey) ? choices[idxKey] : undefined);
        const word = extractWordEntry(entry);
        if (word) result[idKey] = word;
      });
    } else {
      Object.entries(choices).forEach(([key, entry]) => {
        const word = extractWordEntry(entry);
        if (word) result[key] = word;
      });
    }
    return result;
  }

  Object.entries(obj).forEach(([key, entry]) => {
    const word = extractWordEntry(entry);
    if (word) result[key] = word;
  });

  return result;
}

export function getMotsTrousBankCounts(banque: string[] = []): Map<string, number> {
  const counts = new Map<string, number>();
  banque.forEach(word => {
    const norm = normalizeMotsTrousAnswer(word);
    if (!norm) return;
    counts.set(norm, (counts.get(norm) || 0) + 1);
  });
  return counts;
}

export function uniqueMotsTrousBank(banque: string[] = []): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  banque.forEach(word => {
    const clean = String(word ?? '').trim();
    const norm = normalizeMotsTrousAnswer(clean);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    result.push(clean);
  });
  return result;
}

/**
 * Détermine si une banque mots_trous doit rester réutilisable (ex. « ne » / « ci » pour 5 phrases).
 * Activé uniquement lorsque enableAutoReuse est vrai (mode leçon/éditeur) afin de conserver
 * le comportement strict 1-pour-1 dans les quiz et examens.
 */
export function isReusableMotsTrousBank(
  definition: Pick<MotsTrousDefinition, 'banque' | 'phrases' | 'reutiliser_banque'> | undefined,
  enableAutoReuse = false
): boolean {
  if (!enableAutoReuse || !definition) return false;
  if (definition.reutiliser_banque === true) return true;
  if (definition.reutiliser_banque === false) return false;

  const banque = (definition.banque || []).filter(word => Boolean(normalizeMotsTrousAnswer(word)));
  const phrases = definition.phrases || [];
  if (banque.length === 0 || phrases.length === 0) return false;

  // Cas classique : moins de mots dans la banque que de phrases à compléter (ex. ["ne", "ci"] pour 5 phrases).
  if (banque.length < phrases.length) return true;

  // Cas où la banque est plus longue que les phrases mais une réponse attendue se répète plus que dans la banque.
  const bankCounts = getMotsTrousBankCounts(banque);
  const expectedCounts = new Map<string, number>();
  phrases.forEach(phrase => {
    const expected = (phrase as { mot?: string }).mot;
    const norm = normalizeMotsTrousAnswer(expected);
    if (!norm) return;
    expectedCounts.set(norm, (expectedCounts.get(norm) || 0) + 1);
  });
  for (const [normWord, needed] of expectedCounts.entries()) {
    if (needed > (bankCounts.get(normWord) || 0)) {
      return true;
    }
  }

  return false;
}

export function placerMot(
  answers: MotsTrousAnswers,
  phraseId: string | number,
  mot: string,
  options?: { allowReuse?: boolean; maxCount?: number }
): MotsTrousAnswers {
  const targetId = String(phraseId);
  const cleanWord = mot.trim();
  if (!cleanWord) return answers;

  if (options?.allowReuse) {
    return { ...answers, [targetId]: cleanWord };
  }

  const normalizedWord = normalizeMotsTrousAnswer(cleanWord);
  const maxOthers = Math.max(0, (options?.maxCount ?? 1) - 1);
  const next: MotsTrousAnswers = {};
  let keptSameWord = 0;

  Object.entries(answers).forEach(([id, value]) => {
    if (id === targetId) return;
    if (normalizeMotsTrousAnswer(value) === normalizedWord) {
      if (keptSameWord < maxOthers) {
        next[id] = value;
        keptSameWord += 1;
      }
      return;
    }
    next[id] = value;
  });

  next[targetId] = cleanWord;
  return next;
}

export function deplacerOuEchangerMot(
  answers: MotsTrousAnswers,
  sourcePhraseId: string | number,
  targetPhraseId: string | number
): MotsTrousAnswers {
  const sourceId = String(sourcePhraseId);
  const targetId = String(targetPhraseId);
  if (sourceId === targetId) return answers;

  const sourceWord = answers[sourceId];
  if (!sourceWord) return answers;

  const next = { ...answers };
  const existingTargetWord = next[targetId];

  next[targetId] = sourceWord;
  if (existingTargetWord) {
    next[sourceId] = existingTargetWord;
  } else {
    delete next[sourceId];
  }
  return next;
}

export function retirerMot(
  answers: MotsTrousAnswers,
  phraseId: string | number
): MotsTrousAnswers {
  const targetId = String(phraseId);
  if (!(targetId in answers)) return answers;
  const next = { ...answers };
  delete next[targetId];
  return next;
}

export function banqueRestanteMots(
  banque: string[],
  answers: MotsTrousAnswers,
  options?: { allowReuse?: boolean }
): string[] {
  if (options?.allowReuse) {
    return uniqueMotsTrousBank(banque);
  }
  const usedCounts = new Map<string, number>();
  Object.values(answers).forEach(word => {
    const norm = normalizeMotsTrousAnswer(word);
    if (!norm) return;
    usedCounts.set(norm, (usedCounts.get(norm) || 0) + 1);
  });
  return (banque || []).filter(word => {
    const norm = normalizeMotsTrousAnswer(word);
    const remaining = usedCounts.get(norm) || 0;
    if (remaining > 0) {
      usedCounts.set(norm, remaining - 1);
      return false;
    }
    return true;
  });
}

export function noterPhraseMot(
  phrase: MotsTrousAnswerKeyPhrase,
  chosenWord: string | undefined,
  pointsParPhrase = 1
): MotsTrousPhraseScore {
  const safePointsPerPhrase = Math.max(1, Math.round(Number(pointsParPhrase) || 1));
  const normalizedChosen = normalizeMotsTrousAnswer(chosenWord);
  const normalizedExpected = normalizeMotsTrousAnswer(phrase.mot);
  const correct = Boolean(normalizedChosen && normalizedExpected && normalizedChosen === normalizedExpected);
  return {
    id: phrase.id,
    points: correct ? safePointsPerPhrase : 0,
    maxPoints: safePointsPerPhrase,
    correct,
    chosenWord: (chosenWord || '').trim(),
    expectedWord: (phrase.mot || '').trim()
  };
}

export function noterMotsTrous(
  definition: MotsTrousDefinition,
  answerValue: unknown,
  answerKeyPhrases?: MotsTrousAnswerKeyPhrase[],
  options?: { allowReuse?: boolean; allowDuplicateBank?: boolean }
): MotsTrousScore {
  const keyPhrases =
    answerKeyPhrases || (definition.phrases as MotsTrousAnswerKeyPhrase[]) || [];
  const pointsParPhrase = Math.max(1, Math.round(Number(definition.points_par_phrase) || 1));
  const answersMap = parseMotsTrousAnswers(answerValue, keyPhrases);
  const bankCounts = getMotsTrousBankCounts(definition.banque || []);
  const allowReuse = Boolean(options?.allowReuse);
  const allowDuplicateBank = Boolean(options?.allowDuplicateBank);
  const remainingCounts = new Map(bankCounts);
  const usedWords = new Set<string>();

  const phrases = keyPhrases.map(phrase => {
    const rawChosen = answersMap[String(phrase.id)];
    const normChosen = normalizeMotsTrousAnswer(rawChosen);

    if (!normChosen || (bankCounts.size > 0 && !bankCounts.has(normChosen))) {
      return noterPhraseMot(phrase, '', pointsParPhrase);
    }

    if (!allowReuse) {
      if (allowDuplicateBank && bankCounts.size > 0) {
        const available = remainingCounts.get(normChosen) || 0;
        if (available <= 0) {
          return noterPhraseMot(phrase, '', pointsParPhrase);
        }
        remainingCounts.set(normChosen, available - 1);
      } else {
        if (usedWords.has(normChosen)) {
          return noterPhraseMot(phrase, '', pointsParPhrase);
        }
        usedWords.add(normChosen);
      }
    }

    return noterPhraseMot(phrase, rawChosen, pointsParPhrase);
  });

  return {
    score: phrases.reduce((sum, phrase) => sum + phrase.points, 0),
    maxScore: keyPhrases.length * pointsParPhrase,
    phrases
  };
}

export function trouverPhraseVideMot(
  phrases: MotsTrousPhrase[],
  answers: MotsTrousAnswers
): string | null {
  const next = (phrases || []).find(phrase => !answers[String(phrase.id)]);
  return next ? String(next.id) : null;
}

export function formatMotsTrousAnswerForDisplay(
  definition: Pick<MotsTrousDefinition, 'phrases'> | undefined,
  answerValue: unknown,
  fallbackPhrases?: Array<{ id: string | number }>
): string {
  const phrases = definition?.phrases || fallbackPhrases || [];
  const answers = parseMotsTrousAnswers(answerValue, phrases);
  if (phrases.length === 0) {
    const entries = Object.entries(answers);
    return entries.length > 0
      ? entries.map(([id, word]) => `${id}: ${word}`).join(' · ')
      : 'Aucune réponse';
  }

  const parts = phrases.map((phrase, index) => {
    const chosen = answers[String(phrase.id)];
    return `${index + 1}. ${chosen || '—'}`;
  });
  return parts.join(' · ');
}

export function formatCorrectMotsTrousForDisplay(
  definition: Pick<MotsTrousDefinition, 'phrases'> | undefined,
  answerKeyPhrases?: Array<{ id: string | number; mot?: string }>
): string {
  const phrases = (answerKeyPhrases && answerKeyPhrases.length > 0
    ? answerKeyPhrases
    : (definition?.phrases as Array<{ id: string | number; mot?: string }> | undefined)) || [];
  if (phrases.length === 0) return 'Correction non disponible';
  return phrases
    .map((phrase, index) => `${index + 1}. ${String(phrase.mot || '').trim() || '—'}`)
    .join(' · ');
}

export function validateMotsTrousDefinition(
  definition: Partial<MotsTrousDefinition> | undefined,
  answerKey?: Array<{ id?: string | number; mot?: string }>
): string[] {
  const errors: string[] = [];
  if (!definition) {
    errors.push('La configuration « Mots à trous avec banque » est manquante.');
    return errors;
  }

  const phrases = Array.isArray(definition.phrases) ? definition.phrases : [];
  const banque = Array.isArray(definition.banque) ? definition.banque : [];
  const pointsPerPhrase =
    definition.points_par_phrase === undefined ? 1 : Number(definition.points_par_phrase);

  if (!Number.isInteger(pointsPerPhrase) || pointsPerPhrase < 1) {
    errors.push('Le barème par phrase (points_par_phrase) doit être un entier supérieur ou égal à 1.');
  }

  if (phrases.length < 1) {
    errors.push('Ajoutez au moins une phrase à trou.');
  }

  if (banque.length < phrases.length) {
    errors.push('La banque de mots doit contenir au moins autant de mots que de phrases.');
  }

  const bankNorms = banque.map(word => normalizeMotsTrousAnswer(word)).filter(Boolean);
  if (bankNorms.length !== banque.length || new Set(bankNorms).size !== bankNorms.length) {
    errors.push('La banque de mots contient des entrées vides ou des doublons.');
  }

  const expectedWords = phrases.map((phrase, idx) => {
    const keyItem = answerKey?.[idx];
    return String(keyItem?.mot ?? (phrase as { mot?: string }).mot ?? '').trim();
  });

  if (expectedWords.some(word => !word)) {
    errors.push('Chaque phrase doit définir le mot manquant attendu.');
  }

  const expectedNorms = expectedWords.map(word => normalizeMotsTrousAnswer(word)).filter(Boolean);
  if (new Set(expectedNorms).size !== expectedNorms.length) {
    errors.push('Chaque phrase doit avoir un mot attendu différent.');
  }

  const missingFromBank = expectedWords.filter(word => {
    const norm = normalizeMotsTrousAnswer(word);
    return norm && !bankNorms.includes(norm);
  });
  if (missingFromBank.length > 0) {
    errors.push(`Mots attendus absents de la banque : ${missingFromBank.join(', ')}.`);
  }

  return errors;
}
