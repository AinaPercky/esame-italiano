export type VerbesTrousPhrase = {
  id: string | number;
  debut: string;
  fin: string;
};
export type VerbesTrousAnswerKeyPhrase = VerbesTrousPhrase & {
  verbe: string;
  reponses: string[];
};
export type VerbesTrousDefinition = {
  titre?: string;
  consigne?: string;
  points_par_phrase?: number;
  banque: string[];
  phrases: VerbesTrousPhrase[];
};
export type VerbesTrousPhraseAnswer = {
  verbe_choisi: string | null;
  texte_saisi: string;
};
export type VerbesTrousAnswers = Record<string, VerbesTrousPhraseAnswer>;
export type VerbesTrousPhraseScore = {
  id: string | number;
  points_verbe: 0 | 1;
  points_conjugaison: 0 | 2;
  total: number;
  correct: boolean;
  expectedVerb: string;
  expectedAnswers: string[];
};
export type VerbesTrousScore = {
  score: number;
  maxScore: number;
  phrases: VerbesTrousPhraseScore[];
};

export function normalizeVerbesTrousAnswer(value: unknown, stripTerminalPunctuation = false): string {
  let text = String(value ?? '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u00A0\u202F]/g, ' ')
    .trim()
    .toLocaleLowerCase('it-IT')
    .replace(/[’‘`]/g, "'")
    .replace(/'\s+/g, "'")
    .replace(/[«»“”]/g, '"')
    .replace(/\s+/g, ' ');
  if (stripTerminalPunctuation) {
    text = text.replace(/[.?!;:]+$/, '').trim();
  }
  return text;
}

export function parseVerbesTrousAnswers(value: unknown): VerbesTrousAnswers {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as VerbesTrousAnswers;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as VerbesTrousAnswers;
    } catch { /* réponse encore vide ou JSON incomplet */ }
  }
  return {};
}

export function placerVerbe(
  answers: VerbesTrousAnswers,
  phraseId: string | number,
  verb: string
): VerbesTrousAnswers {
  const id = String(phraseId);
  if (Object.values(answers).some((answer) => answer.verbe_choisi === verb)) return answers;
  return { ...answers, [id]: { verbe_choisi: verb, texte_saisi: '' } };
}

export function rendreVerbe(answers: VerbesTrousAnswers, phraseId: string | number): VerbesTrousAnswers {
  const id = String(phraseId);
  const next = { ...answers };
  delete next[id];
  return next;
}

export function banqueRestante(banque: string[], answers: VerbesTrousAnswers): string[] {
  const used = new Set(Object.values(answers).map((answer) => answer.verbe_choisi).filter(Boolean));
  return banque.filter((verb) => !used.has(verb));
}

export function noterPhrase(
  phrase: VerbesTrousAnswerKeyPhrase,
  answer?: VerbesTrousPhraseAnswer,
  pointsParPhrase = 3
): VerbesTrousPhraseScore {
  const chosen = normalizeVerbesTrousAnswer(answer?.verbe_choisi);
  const expectedVerb = normalizeVerbesTrousAnswer(phrase.verbe);
  const typed = normalizeVerbesTrousAnswer(answer?.texte_saisi, true);
  const points_verbe = chosen && chosen === expectedVerb ? 1 : 0;
  const accepted = (phrase.reponses || [])
    .flatMap(r => String(r || '').split(/\s*[\/;|]\s*/))
    .map(r => normalizeVerbesTrousAnswer(r, true))
    .filter(Boolean);
  const points_conjugaison = chosen && typed && accepted.includes(typed) ? 2 : 0;
  const rawTotal = points_verbe + points_conjugaison;
  const total = pointsParPhrase * rawTotal / 3;
  return {
    id: phrase.id,
    points_verbe: points_verbe as 0 | 1,
    points_conjugaison: points_conjugaison as 0 | 2,
    total: Math.min(pointsParPhrase, total),
    correct: rawTotal === 3,
    expectedVerb: phrase.verbe,
    expectedAnswers: phrase.reponses || []
  };
}

export function noterQuiz(
  definition: VerbesTrousDefinition,
  answerValue: unknown,
  answerKeyPhrases?: VerbesTrousAnswerKeyPhrase[]
): VerbesTrousScore {
  const keyPhrases = answerKeyPhrases || (definition.phrases as VerbesTrousAnswerKeyPhrase[]);
  const pointsParPhrase = Number(definition.points_par_phrase) || 3;
  let rawObj: any = {};
  if (typeof answerValue === 'string') {
    try {
      rawObj = JSON.parse(answerValue);
    } catch {
      rawObj = {};
    }
  } else if (answerValue && typeof answerValue === 'object') {
    rawObj = answerValue;
  }

  let answersMap: Record<string, VerbesTrousPhraseAnswer> = {};
  if (rawObj && typeof rawObj === 'object' && !Array.isArray(rawObj)) {
    if ('choices' in rawObj || 'saisies' in rawObj) {
      const choices = rawObj.choices || {};
      const saisies = rawObj.saisies || {};
      keyPhrases.forEach((phrase, idx) => {
        const verb = choices[idx] !== undefined ? choices[idx] : choices[phrase.id];
        const text = saisies[idx] !== undefined ? saisies[idx] : saisies[phrase.id];
        if (verb || text) {
          answersMap[String(phrase.id)] = { verbe_choisi: verb || null, texte_saisi: text || '' };
        }
      });
    } else {
      answersMap = parseVerbesTrousAnswers(answerValue);
    }
  }

  const usedVerbs = new Set<string>();
  const phrases = keyPhrases.map((phrase) => {
    const answer = answersMap[String(phrase.id)];
    const chosen = normalizeVerbesTrousAnswer(answer?.verbe_choisi);
    if (chosen && usedVerbs.has(chosen)) return noterPhrase(phrase, undefined, pointsParPhrase);
    if (chosen) usedVerbs.add(chosen);
    return noterPhrase(phrase, answer, pointsParPhrase);
  });
  return {
    score: phrases.reduce((sum, phrase) => sum + phrase.total, 0),
    maxScore: keyPhrases.length * pointsParPhrase,
    phrases
  };
}

export function trouverPhraseVide(
  phrases: VerbesTrousPhrase[],
  answers: VerbesTrousAnswers
): string | null {
  const next = phrases.find((phrase) => !answers[String(phrase.id)]?.verbe_choisi);
  return next ? String(next.id) : null;
}
