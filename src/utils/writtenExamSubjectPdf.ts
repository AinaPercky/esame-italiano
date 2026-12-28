import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { WrittenExam, WrittenQuestion, WrittenSection } from './writtenExam';
import { formatWrittenDurationLabel, getSectionEffectiveQuestionDurations, getWrittenQuestionTimeLimit } from './writtenExam';

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 13;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FIRST_PAGE_TOP = 10;
const CONTINUATION_TOP = 17.5;
const BOTTOM = 281;

const DARK_NAVY: [number, number, number] = [7, 42, 63];
const NAVY: [number, number, number] = [11, 60, 93];
const EMERALD: [number, number, number] = [47, 163, 107];
const PALE_BLUE: [number, number, number] = [232, 241, 248];
const CALLOUT_BG: [number, number, number] = [244, 248, 252];
const CARD_BG: [number, number, number] = [250, 252, 254];
const ZEBRA_BG: [number, number, number] = [248, 250, 252];
const BORDER: [number, number, number] = [203, 213, 225];
const RULE: [number, number, number] = [226, 232, 240];
const WRITE_LINE: [number, number, number] = [176, 190, 200];
const BODY: [number, number, number] = [30, 41, 59];
const MUTED: [number, number, number] = [100, 116, 139];

/**
 * Characters outside ISO-8859-1 that jsPDF's built-in WinAnsi Helvetica font
 * still encodes safely as single bytes (verified against installed jsPDF).
 */
const WINANSI_SAFE_EXTRAS = new Set([
  '\u2018', '\u2019', '\u201A', '\u201C', '\u201D', '\u201E',
  '\u2013', '\u2014', '\u2026', '\u2022', '\u20AC', '\u0152',
  '\u0153', '\u0160', '\u0161', '\u017D', '\u017E', '\u0178',
  '\u2020', '\u2021', '\u02C6', '\u2030', '\u2039', '\u203A',
  '\u2122', '\u0192', '\u02DC'
]);

const PDF_SYMBOL_REPLACEMENTS: Array<[RegExp, string]> = [
  [/[\u200B-\u200D\uFEFF]/g, ''],
  [/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' '],
  [/\s*[→⟶➜➔➝▸►▶↦]\s*/g, ' -> '],
  [/\s*[←⟵◂◄]\s*/g, ' <- '],
  [/\s*[↔⟷]\s*/g, ' <-> '],
  [/\s*[⇒⟹]\s*/g, ' => '],
  [/\s*⇐\s*/g, ' <= '],
  [/\s*⇔\s*/g, ' <=> '],
  [/≤/g, '<='],
  [/≥/g, '>='],
  [/≠/g, '!='],
  [/≈/g, '~'],
  [/−/g, '-'],
  [/[′`]/g, "'"],
  [/″/g, '"'],
  [/[✓✔]/g, '[OK]'],
  [/[✗✘]/g, '[X]'],
  [/[★☆]/g, '*'],
  [/[▪▫■□]/g, '-']
];

/**
 * Normalizes text so jsPDF built-in Helvetica never falls back to raw UTF-16BE
 * encoding (which injects null bytes, doubles letter spacing, and breaks wrapping).
 */
export function sanitizePdfText(value: unknown): string {
  let text = String(value ?? '').replace(/\r\n?/g, '\n');
  if (typeof text.normalize === 'function') {
    text = text.normalize('NFC');
  }
  for (const [pattern, replacement] of PDF_SYMBOL_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }
  let safe = '';
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (
      char === '\n'
      || char === '\t'
      || (code >= 0x20 && code <= 0xFF)
      || WINANSI_SAFE_EXTRAS.has(char)
    ) {
      safe += char;
    }
  }
  return safe
    .replace(/[ \t]+(\n)/g, '$1')
    .replace(/(\n)[ \t]+/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

const safeName = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'examen';

const shuffled = <T,>(values: T[]): T[] => {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

const questionPoints = (question: WrittenQuestion) => Math.max(0, Number(question.points) || 0);
const sectionPoints = (section: WrittenSection) => section.questions.reduce((sum, question) => sum + questionPoints(question), 0);
const questionDuration = (section: WrittenSection, index: number) => {
  const explicit = explicitSectionDuration(section);
  const base = getSectionEffectiveQuestionDurations(section);
  if (explicit !== null && base.length) {
    const baseTotal = base.reduce((sum, seconds) => sum + seconds, 0);
    if (baseTotal > 0) {
      if (index === base.length - 1) {
        const allocated = base.slice(0, -1).reduce((sum, seconds) => sum + Math.round(seconds * explicit / baseTotal), 0);
        return Math.max(1, explicit - allocated);
      }
      return Math.max(1, Math.round((base[index] || 0) * explicit / baseTotal));
    }
    return Math.max(1, Math.floor(explicit / base.length));
  }
  return base[index] ?? getWrittenQuestionTimeLimit(section.questions[index]);
};
const explicitSectionDuration = (section: WrittenSection): number | null => {
  const match = String(section.instructions || '').match(/^\\s*(\\d+)\\s*min\\b/i);
  return match ? Number(match[1]) * 60 : null;
};
const sectionDuration = (section: WrittenSection) =>
  explicitSectionDuration(section)
  ?? getSectionEffectiveQuestionDurations(section).reduce((sum, seconds) => sum + seconds, 0);
const hasWrittenExpressionSection = (exam: WrittenExam) =>
  exam.sections.some(section => section.questions.some(question => question.type === 'expression_ecrite'));

const numberLabel = (value: number) => sanitizePdfText(
  Number.isInteger(value)
    ? String(value)
    : value.toLocaleString('it-IT', { maximumFractionDigits: 2 })
);

const pointsLabel = (value: number) => `${numberLabel(value)} ${value === 1 ? 'punto' : 'punti'}`;
const ptShortLabel = (value: number) => `${numberLabel(value)} pt`;

export const getWrittenExamQuestionScoringLabel = (question: WrittenQuestion): string => {
  const points = questionPoints(question);
  if (question.type === 'verbes_trous' && question.verbes_trous) {
    const perPhrase = Number(question.verbes_trous.points_par_phrase) || 3;
    const count = question.verbes_trous.phrases?.length || 0;
    const partVerb = numberLabel(perPhrase / 3);
    const partConjugation = numberLabel((perPhrase * 2) / 3);
    return count
      ? `${numberLabel(perPhrase)} pt(s) par phrase : ${partVerb} pour le verbe + ${partConjugation} pour la conjugaison`
      : `${numberLabel(points)} pt(s)`;
  }
  if (question.type === 'mots_trous' && question.mots_trous) {
    const perPhrase = Number(question.mots_trous.points_par_phrase) || 1;
    return `${numberLabel(perPhrase)} pt(s) par mot correctement placé`;
  }
  if (question.type === 'qcm') return `${numberLabel(points)} pt(s) pour la bonne réponse`;
  if (question.type === 'reorder') return `${numberLabel(points)} pt(s) · notation partielle selon les positions correctes`;
  if (question.type === 'expression_ecrite') return `${numberLabel(points)} pt(s) · correction manuelle du professeur`;
  if (question.manual_review) return `${numberLabel(points)} pt(s) · correction manuelle`;
  return `${numberLabel(points)} pt(s)`;
};

const formatPdfScoringLabel = (question: WrittenQuestion): string => {
  const points = questionPoints(question);
  if (question.type === 'verbes_trous' && question.verbes_trous) {
    const perPhrase = Number(question.verbes_trous.points_par_phrase) || 3;
    const count = question.verbes_trous.phrases?.length || 0;
    const partVerb = numberLabel(perPhrase / 3);
    const partConjugation = numberLabel((perPhrase * 2) / 3);
    return count
      ? `${pointsLabel(perPhrase)} per frase: ${partVerb} per il verbo + ${partConjugation} per la coniugazione`
      : pointsLabel(points);
  }
  if (question.type === 'mots_trous' && question.mots_trous) {
    const perPhrase = Number(question.mots_trous.points_par_phrase) || 1;
    return `${pointsLabel(perPhrase)} per parola inserita correttamente`;
  }
  if (question.type === 'qcm') return `${pointsLabel(points)} per la risposta corretta`;
  if (question.type === 'reorder') return `${pointsLabel(points)} · punteggio parziale in base alle posizioni corrette`;
  if (question.type === 'expression_ecrite') return `${pointsLabel(points)} · correzione manuale del docente`;
  if (question.manual_review) return `${pointsLabel(points)} · correzione manuale`;
  return ptShortLabel(points);
};

const INLINE_BLANK_REGEX = /_{2,}|\.{4,}/;
const hasInlineBlank = (text: string): boolean => INLINE_BLANK_REGEX.test(text);
const expandShortInlineBlanks = (text: string): string =>
  text.replace(/_+/g, (match) => (match.length >= 2 && match.length <= 7 ? '__________' : match));

const shouldShowScoringLine = (question: WrittenQuestion): boolean =>
  question.type === 'verbes_trous'
  || question.type === 'mots_trous'
  || question.type === 'reorder'
  || question.type === 'expression_ecrite'
  || Boolean(question.manual_review);

const questionTitle = (question: WrittenQuestion, index: number) =>
  sanitizePdfText(question.verbes_trous?.titre || question.mots_trous?.titre || `Esercizio ${index}`);

const formatMinutes = (seconds: number) => {
  if (!seconds) return '—';
  const roundedMinutes = Math.round(seconds / 60);
  return roundedMinutes > 0 ? `${roundedMinutes} min` : sanitizePdfText(formatWrittenDurationLabel(seconds));
};

const totalExamPoints = (exam: WrittenExam) => {
  const sectionTotal = exam.sections.reduce((sum, section) => sum + sectionPoints(section), 0);
  // expression_writing_max_points mirrors the expression_ecrite question when it
  // is already part of a section; do not count the same 20 points twice.
  return sectionTotal + (hasWrittenExpressionSection(exam)
    ? 0
    : Math.max(0, Number(exam.expression_writing_max_points) || 0));
};

export const getWrittenExamSubjectSummary = (exam: WrittenExam) => ({
  sections: exam.sections.map((section) => ({
    title: section.title,
    durationSeconds: sectionDuration(section),
    points: sectionPoints(section)
  })),
  durationMinutes: Number(exam.duration_minutes) || 0,
  totalPoints: totalExamPoints(exam)
});

/** Creates a student-facing exam PDF. Private answer keys and explanations are never printed. */
export function createWrittenExamSubjectPdf(exam: WrittenExam): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = FIRST_PAGE_TOP;

  const setFont = (style: 'normal' | 'bold' | 'italic' | 'bolditalic', size: number, color: [number, number, number]) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };

  const wrap = (
    value: unknown,
    maxWidth: number,
    style: 'normal' | 'bold' | 'italic' | 'bolditalic',
    size: number
  ): string[] => {
    const clean = sanitizePdfText(value);
    if (!clean) return [];
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(clean, Math.max(12, maxWidth));
    return Array.isArray(lines) ? lines : [String(lines)];
  };

  const newPage = () => {
    doc.addPage();
    y = CONTINUATION_TOP;
  };

  const ensure = (height: number) => {
    if (y + height > BOTTOM) {
      newPage();
    }
  };

  const paragraph = (
    value: unknown,
    options: {
      size?: number;
      lineHeight?: number;
      indent?: number;
      rightPad?: number;
      style?: 'normal' | 'bold' | 'italic' | 'bolditalic';
      color?: [number, number, number];
      after?: number;
    } = {}
  ) => {
    const {
      size = 9.2,
      lineHeight = 4.4,
      indent = 0,
      rightPad = 0,
      style = 'normal',
      color = BODY,
      after = 1.1
    } = options;
    const lines = wrap(value, CONTENT_WIDTH - indent - rightPad, style, size);
    if (!lines.length) return;
    setFont(style, size, color);
    for (const line of lines) {
      ensure(lineHeight + 1);
      doc.text(line, MARGIN + indent, y);
      y += lineHeight;
    }
    y += after;
  };

  const drawCalloutBox = (
    value: unknown,
    options: {
      label?: string;
      size?: number;
      lineHeight?: number;
      bg?: [number, number, number];
      accent?: [number, number, number];
      border?: boolean;
      after?: number;
      italic?: boolean;
    } = {}
  ) => {
    const {
      label,
      size = 8.6,
      lineHeight = 4.2,
      bg = CALLOUT_BG,
      accent = NAVY,
      border = false,
      after = 3,
      italic = false
    } = options;
    const padX = 4;
    const padTop = label ? 5.8 : 3.2;
    const padBottom = 2.4;
    const style = italic ? 'italic' : 'normal';
    const allLines = wrap(value, CONTENT_WIDTH - padX * 2 - 1.5, style, size);
    if (!allLines.length) return;

    const fullHeight = padTop + allLines.length * lineHeight + padBottom;
    // Split multi-page support passages gracefully while keeping normal callouts intact.
    if (fullHeight <= BOTTOM - CONTINUATION_TOP) {
      ensure(fullHeight);
      const boxTop = y;
      doc.setFillColor(...bg);
      if (border) {
        doc.setDrawColor(...BORDER);
        doc.setLineWidth(0.25);
        doc.rect(MARGIN, boxTop, CONTENT_WIDTH, fullHeight, 'FD');
      } else {
        doc.rect(MARGIN, boxTop, CONTENT_WIDTH, fullHeight, 'F');
      }
      doc.setFillColor(...accent);
      doc.rect(MARGIN, boxTop, 1.1, fullHeight, 'F');

      if (label) {
        setFont('bold', 6.8, accent);
        doc.text(sanitizePdfText(label).toLocaleUpperCase(), MARGIN + padX + 0.5, boxTop + 3.6);
      }

      setFont(style, size, BODY);
      let lineY = boxTop + padTop + 1.4;
      for (const line of allLines) {
        doc.text(line, MARGIN + padX + 0.5, lineY);
        lineY += lineHeight;
      }
      y = boxTop + fullHeight + after;
      return;
    }

    let index = 0;
    let chunkIndex = 0;
    while (index < allLines.length) {
      const available = BOTTOM - y;
      const headerHeight = chunkIndex === 0 && label ? 5.8 : 3.2;
      const minChunkHeight = headerHeight + lineHeight * 2 + padBottom;
      if (available < minChunkHeight) {
        newPage();
      }
      const usableHeight = BOTTOM - y;
      const maxLines = Math.max(1, Math.floor((usableHeight - headerHeight - padBottom) / lineHeight));
      const chunk = allLines.slice(index, index + maxLines);
      const chunkHeight = headerHeight + chunk.length * lineHeight + padBottom;
      const boxTop = y;

      doc.setFillColor(...bg);
      if (border) {
        doc.setDrawColor(...BORDER);
        doc.setLineWidth(0.25);
        doc.rect(MARGIN, boxTop, CONTENT_WIDTH, chunkHeight, 'FD');
      } else {
        doc.rect(MARGIN, boxTop, CONTENT_WIDTH, chunkHeight, 'F');
      }
      doc.setFillColor(...accent);
      doc.rect(MARGIN, boxTop, 1.1, chunkHeight, 'F');

      if (label && chunkIndex === 0) {
        setFont('bold', 6.8, accent);
        doc.text(sanitizePdfText(label).toLocaleUpperCase(), MARGIN + padX + 0.5, boxTop + 3.6);
      }

      setFont(style, size, BODY);
      let lineY = boxTop + headerHeight + 1.4;
      for (const line of chunk) {
        doc.text(line, MARGIN + padX + 0.5, lineY);
        lineY += lineHeight;
      }
      y = boxTop + chunkHeight + (index + maxLines < allLines.length ? 2.5 : after);
      index += maxLines;
      chunkIndex += 1;
    }
  };

  const drawResourceStrip = (label: string, title: string, url: string, extra?: string) => {
    const cleanLabel = sanitizePdfText(label).toLocaleUpperCase();
    const cleanTitle = sanitizePdfText(title);
    const cleanUrl = sanitizePdfText(url);
    const cleanExtra = sanitizePdfText(extra || '');
    const innerWidth = CONTENT_WIDTH - 8;
    const headerText = cleanExtra ? `${cleanLabel} · ${cleanTitle} (${cleanExtra})` : `${cleanLabel} · ${cleanTitle}`;
    const headerLines = wrap(headerText, innerWidth, 'bold', 7.6);
    const urlLines = cleanUrl ? wrap(cleanUrl, innerWidth, 'normal', 7.2) : [];
    const boxHeight = 2.6 + headerLines.length * 3.5 + (urlLines.length ? urlLines.length * 3.3 + 0.5 : 0) + 1.9;

    ensure(boxHeight + 1.5);
    const boxTop = y;
    doc.setFillColor(...CARD_BG);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.roundedRect(MARGIN, boxTop, CONTENT_WIDTH, boxHeight, 1.2, 1.2, 'FD');

    let textY = boxTop + 4;
    setFont('bold', 7.6, NAVY);
    for (const line of headerLines) {
      doc.text(line, MARGIN + 3.8, textY);
      textY += 3.5;
    }
    if (urlLines.length) {
      textY += 0.2;
      setFont('normal', 7.2, MUTED);
      urlLines.forEach((line, idx) => {
        if (idx === 0 && urlLines.length === 1 && /^https?:\/\//i.test(cleanUrl)) {
          doc.textWithLink(line, MARGIN + 3.8, textY, { url: cleanUrl });
        } else {
          doc.text(line, MARGIN + 3.8, textY);
        }
        textY += 3.3;
      });
    }
    y = boxTop + boxHeight + 2.4;
  };

  const drawWordBank = (label: string, words: string[]) => {
    const cleanWords = words.map(sanitizePdfText).filter(Boolean);
    if (!cleanWords.length) return;
    const content = cleanWords.join('   ·   ');
    const padX = 4;
    const lines = wrap(content, CONTENT_WIDTH - padX * 2, 'bold', 8.8);
    const boxHeight = 6 + lines.length * 4.4 + 2.2;
    ensure(boxHeight + 2);
    const boxTop = y;

    doc.setFillColor(...CALLOUT_BG);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.28);
    doc.roundedRect(MARGIN, boxTop, CONTENT_WIDTH, boxHeight, 1.4, 1.4, 'FD');

    setFont('bold', 6.6, NAVY);
    doc.text(sanitizePdfText(label).toLocaleUpperCase(), MARGIN + padX, boxTop + 3.8);

    setFont('bold', 8.8, DARK_NAVY);
    let lineY = boxTop + 7.6;
    for (const line of lines) {
      doc.text(line, MARGIN + padX, lineY);
      lineY += 4.4;
    }
    y = boxTop + boxHeight + 2.6;
  };

  const answerLines = (count = 1, lineGap = 7.6) => {
    const lines = Math.max(1, Math.min(24, count));
    for (let i = 0; i < lines; i += 1) {
      ensure(lineGap + 1.5);
      y += lineGap;
      doc.setDrawColor(...WRITE_LINE);
      doc.setLineWidth(0.25);
      doc.line(MARGIN + 1, y, PAGE_WIDTH - MARGIN - 1, y);
    }
    y += 2;
  };

  const drawWritingFrame = (lines = 12, lineGap = 7.4) => {
    const frameHeight = lines * lineGap + 4.5;
    if (frameHeight <= BOTTOM - CONTINUATION_TOP) {
      ensure(frameHeight + 1.5);
      const top = y;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.25);
      doc.roundedRect(MARGIN, top, CONTENT_WIDTH, frameHeight, 1.2, 1.2, 'FD');
      doc.setDrawColor(...RULE);
      doc.setLineWidth(0.22);
      for (let i = 1; i <= lines; i += 1) {
        const lineY = top + 1.2 + i * lineGap;
        doc.line(MARGIN + 3.5, lineY, PAGE_WIDTH - MARGIN - 3.5, lineY);
      }
      y = top + frameHeight + 2.4;
      return;
    }
    answerLines(lines, lineGap);
  };

  const drawSectionBanner = (
    sectionNumber: number,
    title: string,
    duration: number,
    points: number,
    minFollowHeight = 16
  ) => {
    const meta = sanitizePdfText(`${formatMinutes(duration)}  ·  ${pointsLabel(points)}`);
    setFont('bold', 8, [255, 255, 255]);
    const metaWidth = doc.getTextWidth(meta) + 8;

    const fullTitle = sanitizePdfText(`Parte ${sectionNumber} — ${title}`).toLocaleUpperCase();
    const titleLines = wrap(fullTitle, CONTENT_WIDTH - metaWidth - 10, 'bold', 9.8);
    const bannerHeight = Math.max(9.2, titleLines.length * 4.4 + 4.4);

    ensure(bannerHeight + minFollowHeight);
    const top = y;

    doc.setFillColor(...NAVY);
    doc.rect(MARGIN, top, CONTENT_WIDTH, bannerHeight, 'F');
    doc.setFillColor(...EMERALD);
    doc.rect(MARGIN, top, 2.2, bannerHeight, 'F');

    setFont('bold', 9.8, [255, 255, 255]);
    const titleStartY = top + (bannerHeight - (titleLines.length - 1) * 4.4) / 2 + 1.2;
    titleLines.forEach((line, idx) => {
      doc.text(line, MARGIN + 5.2, titleStartY + idx * 4.4);
    });

    setFont('normal', 8, [226, 238, 247]);
    doc.text(meta, PAGE_WIDTH - MARGIN - 3.8, top + bannerHeight / 2 + 1, { align: 'right' });

    y = top + bannerHeight + 2.8;
  };

  const estimateQuestionStartHeight = (question: WrittenQuestion): number => {
    const promptLines = wrap(question.prompt || '', CONTENT_WIDTH, 'normal', 9.2);
    const scoringPad = shouldShowScoringLine(question) ? 4.2 : 0;
    const baseHeader = 8.5 + scoringPad + promptLines.length * 4.4;
    if (question.type === 'qcm') {
      const optionsCount = (question.options || []).length;
      const estimatedRows = optionsCount >= 4 ? Math.ceil(optionsCount / 2) : Math.min(2, optionsCount);
      return baseHeader + estimatedRows * 5.8 + 2;
    }
    if (question.type === 'verbes_trous' || question.type === 'mots_trous') {
      return baseHeader + 22;
    }
    if (question.type === 'reorder') {
      return baseHeader + Math.min(3, (question.items || []).length) * 5 + 10;
    }
    if (question.type === 'expression_ecrite') {
      return baseHeader + 34;
    }
    if (hasInlineBlank(sanitizePdfText(question.prompt || ''))) {
      return baseHeader + 2.5;
    }
    return baseHeader + Math.min(2, Math.max(1, question.blank_count || 1)) * 7.6 + 2;
  };

  const drawExerciseHeading = (
    title: string,
    duration: number,
    question: WrittenQuestion,
    index: number,
    showDivider: boolean
  ) => {
    ensure(estimateQuestionStartHeight(question));

    if (showDivider) {
      doc.setDrawColor(...RULE);
      doc.setLineWidth(0.2);
      doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
      y += 2.6;
    }

    const meta = sanitizePdfText(`${formatMinutes(duration)}  ·  ${pointsLabel(questionPoints(question))}`);
    setFont('normal', 7.8, MUTED);
    const metaWidth = doc.getTextWidth(meta) + 6;
    const titleLines = wrap(`${index}. ${title}`, CONTENT_WIDTH - metaWidth, 'bold', 9.4);

    setFont('bold', 9.4, DARK_NAVY);
    const firstLineY = y + 2.5;
    titleLines.forEach((line, idx) => {
      doc.text(line, MARGIN, firstLineY + idx * 4.2);
    });

    setFont('normal', 7.8, MUTED);
    doc.text(meta, PAGE_WIDTH - MARGIN, firstLineY, { align: 'right' });

    y = firstLineY + (titleLines.length - 1) * 4.2 + 3.9;

    if (shouldShowScoringLine(question)) {
      const scoring = sanitizePdfText(`Punteggio: ${formatPdfScoringLabel(question)}`);
      const scoringLines = wrap(scoring, CONTENT_WIDTH, 'italic', 7.5);
      setFont('italic', 7.5, MUTED);
      scoringLines.forEach((line) => {
        ensure(3.8);
        doc.text(line, MARGIN, y);
        y += 3.5;
      });
      y += 0.8;
    }
  };

  // =========================================================================
  // PREMIÈRE PAGE : EN-TÊTE ACADÉMIQUE, FICHE ÉLÈVE & TABLEAU RÉCAPITULATIF
  // =========================================================================
  doc.setFillColor(...NAVY);
  doc.rect(MARGIN, y, CONTENT_WIDTH, 1.6, 'F');
  doc.setFillColor(...EMERALD);
  doc.rect(MARGIN, y, 36, 1.6, 'F');
  y += 5.8;

  const language = sanitizePdfText(exam.target_language === 'it' ? 'Italiano' : (exam.target_language || 'Esame'));
  const levelText = sanitizePdfText(exam.level ? `Livello ${exam.level}` : '');
  const badgeText = sanitizePdfText([language, levelText].filter(Boolean).join(' · ')).toLocaleUpperCase();

  setFont('bold', 7.3, EMERALD);
  doc.text('PERCKYLINGUA  ·  TRACCIA D’ESAME', MARGIN, y);

  if (badgeText) {
    setFont('bold', 7, NAVY);
    const badgeW = doc.getTextWidth(badgeText) + 5.5;
    doc.setFillColor(...PALE_BLUE);
    doc.roundedRect(PAGE_WIDTH - MARGIN - badgeW, y - 3.4, badgeW, 4.6, 1, 1, 'F');
    doc.text(badgeText, PAGE_WIDTH - MARGIN - badgeW / 2, y - 0.1, { align: 'center' });
  }
  y += 6.5;

  const titleLines = wrap(exam.title || 'Traccia d’esame', CONTENT_WIDTH, 'bold', 16.5);
  setFont('bold', 16.5, DARK_NAVY);
  titleLines.forEach((line) => {
    doc.text(line, MARGIN, y);
    y += 6.8;
  });

  if (exam.description) {
    paragraph(exam.description, { size: 8.8, lineHeight: 4.1, color: MUTED, after: 2 });
  } else {
    y += 1.2;
  }

  // Scheda di identificazione dello studente
  const cardTop = y + 0.5;
  const cardHeight = 16.5;
  doc.setFillColor(...CARD_BG);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.26);
  doc.roundedRect(MARGIN, cardTop, CONTENT_WIDTH, cardHeight, 1.4, 1.4, 'FD');

  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.2);
  doc.line(MARGIN + 3, cardTop + 8.2, PAGE_WIDTH - MARGIN - 3, cardTop + 8.2);

  setFont('bold', 8, DARK_NAVY);
  doc.text('Cognome:', MARGIN + 3.8, cardTop + 5.5);
  doc.setDrawColor(...WRITE_LINE);
  doc.setLineWidth(0.22);
  doc.line(MARGIN + 20, cardTop + 6, MARGIN + 89, cardTop + 6);

  doc.text('Nome:', MARGIN + 95, cardTop + 5.5);
  doc.line(MARGIN + 106.5, cardTop + 6, PAGE_WIDTH - MARGIN - 3.8, cardTop + 6);

  doc.text('Classe:', MARGIN + 3.8, cardTop + 13.6);
  doc.line(MARGIN + 17, cardTop + 14.1, MARGIN + 69, cardTop + 14.1);

  doc.text('Data:', MARGIN + 75, cardTop + 13.6);
  doc.line(MARGIN + 85, cardTop + 14.1, MARGIN + 126, cardTop + 14.1);

  const totalDurationLabel = formatMinutes(Number(exam.duration_minutes || 0) * 60);
  const totalPts = totalExamPoints(exam);
  setFont('bold', 8, NAVY);
  doc.text(
    sanitizePdfText(`Durata: ${totalDurationLabel}   ·   Punteggio totale: ${numberLabel(totalPts)} punti`),
    PAGE_WIDTH - MARGIN - 3.8,
    cardTop + 13.6,
    { align: 'right' }
  );

  y = cardTop + cardHeight + 4.2;

  const summaryRows: Array<[string, string, string, string]> = exam.sections.map((section, index) => [
    sanitizePdfText(`${index + 1}.  ${section.title || `Parte ${index + 1}`}`),
    formatMinutes(sectionDuration(section)),
    numberLabel(sectionPoints(section)),
    ''
  ]);
  if (Number(exam.expression_writing_max_points) > 0 && !hasWrittenExpressionSection(exam)) {
    summaryRows.push([
      'Produzione scritta (correzione manuale)',
      '—',
      numberLabel(Number(exam.expression_writing_max_points)),
      ''
    ]);
  }
  summaryRows.push([
    'TOTALE',
    totalDurationLabel,
    numberLabel(totalPts),
    `_____ / ${numberLabel(totalPts)}`
  ]);

  autoTable(doc, {
    startY: y,
    head: [['PARTE / PROVA', 'DURATA', 'PUNTI', 'VOTO']],
    body: summaryRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.3,
      cellPadding: { top: 1.9, right: 2.8, bottom: 1.9, left: 2.8 },
      textColor: BODY,
      lineColor: BORDER,
      lineWidth: 0.2,
      valign: 'middle'
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.4,
      lineWidth: 0.2,
      lineColor: NAVY
    },
    alternateRowStyles: {
      fillColor: ZEBRA_BG
    },
    columnStyles: {
      0: { cellWidth: 106 },
      1: { cellWidth: 26, halign: 'center' },
      2: { cellWidth: 22, halign: 'center' },
      3: { cellWidth: 30, halign: 'center' }
    },
    margin: { left: MARGIN, right: MARGIN, top: CONTINUATION_TOP },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index > 0) {
        data.cell.styles.halign = 'center';
      }
      if (data.section === 'body' && data.row.index === summaryRows.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = PALE_BLUE;
        data.cell.styles.textColor = DARK_NAVY;
      }
    }
  });

  const lastAutoTableY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;
  y = (lastAutoTableY || y + 22) + 2.8;

  paragraph('Leggi attentamente ogni consegna prima di rispondere. Scrivi in modo leggibile negli spazi previsti.', {
    size: 7.8,
    lineHeight: 3.6,
    style: 'italic',
    color: MUTED,
    after: 3.5
  });

  // =========================================================================
  // CORPS DE L'ÉPREUVE : PARTIES & EXERCICES
  // =========================================================================
  (exam.sections || []).forEach((section, sectionIndex) => {
    if (sectionIndex > 0) {
      y += 2.6;
    }

    const instructionLines = section.instructions
      ? wrap(section.instructions, CONTENT_WIDTH - 9.5, 'normal', 8.5)
      : [];
    const instructionHeight = instructionLines.length ? instructionLines.length * 4.1 + 6.5 : 0;
    const firstQuestionHeight = section.questions?.[0]
      ? Math.min(36, estimateQuestionStartHeight(section.questions[0]))
      : 14;

    drawSectionBanner(
      sectionIndex + 1,
      section.title || `Parte ${sectionIndex + 1}`,
      sectionDuration(section),
      sectionPoints(section),
      Math.min(58, instructionHeight + (section.support_text ? 22 : firstQuestionHeight))
    );

    if (section.instructions) {
      drawCalloutBox(section.instructions, {
        label: 'Consegna',
        size: 8.5,
        lineHeight: 4.1,
        bg: CALLOUT_BG,
        accent: NAVY,
        border: false,
        after: 3
      });
    }

    if (section.support_text) {
      drawCalloutBox(section.support_text, {
        label: 'Testo di riferimento',
        size: 9.1,
        lineHeight: 4.6,
        bg: CARD_BG,
        accent: DARK_NAVY,
        border: true,
        after: 3
      });
    }

    if (section.support_url) {
      drawResourceStrip('Documento complementare', 'Link di riferimento', section.support_url);
    }

    if (section.support_audio_url) {
      const playsNote = section.support_audio_max_plays
        ? `${section.support_audio_max_plays} ${section.support_audio_max_plays > 1 ? 'ascolti consentiti' : 'ascolto consentito'}`
        : undefined;
      drawResourceStrip('Supporto audio', section.support_audio_title || 'Registrazione MP3', section.support_audio_url, playsNote);
    }

    (section.questions || []).forEach((question, questionIndex) => {
      const nestedTitle = sanitizePdfText(question.verbes_trous?.titre || question.mots_trous?.titre || '');
      const cleanPrompt = sanitizePdfText(question.prompt || '');
      const inlineBlank = question.type === 'text' && hasInlineBlank(cleanPrompt);
      const compactInlineRow = inlineBlank
        && !nestedTitle
        && !question.audio_url
        && !shouldShowScoringLine(question);

      if (compactInlineRow) {
        const displayPrompt = expandShortInlineBlanks(cleanPrompt);
        const duration = questionDuration(section, questionIndex);
        const meta = sanitizePdfText(`${formatMinutes(duration)}  ·  ${pointsLabel(questionPoints(question))}`);
        setFont('normal', 7.6, MUTED);
        const metaWidth = doc.getTextWidth(meta) + 5;
        const numberPrefix = `${questionIndex + 1}.`;
        const textLines = wrap(displayPrompt, CONTENT_WIDTH - metaWidth - 7, 'normal', 9.2);
        const rowHeight = Math.max(6.2, textLines.length * 4.8 + 1.4);

        ensure(rowHeight + (questionIndex > 0 ? 2.5 : 0));
        if (questionIndex > 0) {
          doc.setDrawColor(...RULE);
          doc.setLineWidth(0.18);
          doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
          y += 2.2;
        }

        const rowY = y + 3;
        setFont('bold', 9, DARK_NAVY);
        doc.text(numberPrefix, MARGIN, rowY);

        setFont('normal', 9.2, BODY);
        textLines.forEach((line, lineIdx) => {
          doc.text(line, MARGIN + 6.5, rowY + lineIdx * 4.8);
        });

        setFont('normal', 7.6, MUTED);
        doc.text(meta, PAGE_WIDTH - MARGIN, rowY, { align: 'right' });

        y = rowY + (textLines.length - 1) * 4.8 + 3.4;
        return;
      }

      const title = questionTitle(question, questionIndex + 1);
      drawExerciseHeading(
        title,
        questionDuration(section, questionIndex),
        question,
        questionIndex + 1,
        questionIndex > 0
      );

      const displayPrompt = inlineBlank ? expandShortInlineBlanks(cleanPrompt) : cleanPrompt;
      if (displayPrompt && cleanPrompt !== nestedTitle) {
        paragraph(displayPrompt, {
          size: 9.2,
          lineHeight: inlineBlank ? 5.2 : 4.5,
          color: BODY,
          after: inlineBlank ? 2.2 : 1.5
        });
      }

      if (question.audio_url) {
        const playsNote = question.audio_max_plays
          ? `${question.audio_max_plays} ${question.audio_max_plays > 1 ? 'ascolti' : 'ascolto'}`
          : undefined;
        drawResourceStrip('Audio', question.audio_title || 'Traccia audio', question.audio_url, playsNote);
      }

      if (question.type === 'qcm') {
        const options = question.options || [];
        const colWidth = CONTENT_WIDTH / 2 - 2;
        const canUseTwoColumns = options.length >= 4 && options.every((option) => {
          const rawLabel = typeof option === 'string' ? option : option.label;
          return wrap(rawLabel, colWidth - 13, 'normal', 9).length <= 1;
        });

        if (canUseTwoColumns) {
          for (let i = 0; i < options.length; i += 2) {
            ensure(5.8);
            for (let col = 0; col < 2; col += 1) {
              const idx = i + col;
              if (idx >= options.length) continue;
              const rawLabel = typeof options[idx] === 'string' ? options[idx] : options[idx].label;
              const letter = String.fromCharCode(97 + idx);
              const x = MARGIN + col * (colWidth + 4);

              doc.setDrawColor(...NAVY);
              doc.setLineWidth(0.28);
              doc.circle(x + 2.8, y - 1, 1.45);

              setFont('bold', 8.8, DARK_NAVY);
              doc.text(`${letter})`, x + 6.4, y);

              setFont('normal', 9, BODY);
              doc.text(sanitizePdfText(rawLabel), x + 11, y);
            }
            y += 5.4;
          }
          y += 0.8;
        } else {
          options.forEach((option, index) => {
            const rawLabel = typeof option === 'string' ? option : option.label;
            const letter = String.fromCharCode(97 + index);
            const optLines = wrap(rawLabel, CONTENT_WIDTH - 13, 'normal', 9.1);
            if (!optLines.length) return;
            ensure(Math.max(5.4, optLines.length * 4.3 + 1.3));

            doc.setDrawColor(...NAVY);
            doc.setLineWidth(0.28);
            doc.circle(MARGIN + 2.8, y - 1, 1.45);

            setFont('bold', 8.8, DARK_NAVY);
            doc.text(`${letter})`, MARGIN + 6.4, y);

            setFont('normal', 9.1, BODY);
            optLines.forEach((line, lineIdx) => {
              doc.text(line, MARGIN + 11, y + lineIdx * 4.3);
            });
            y += optLines.length * 4.3 + 1.3;
          });
          y += 0.8;
        }
      } else if (question.type === 'verbes_trous' && question.verbes_trous) {
        const exercise = question.verbes_trous;
        if (exercise.consigne) {
          paragraph(exercise.consigne, { size: 8.4, lineHeight: 4, style: 'italic', color: MUTED, after: 1.8 });
        }
        if (exercise.banque?.length) {
          drawWordBank('Verbi', shuffled(exercise.banque));
        }
        (exercise.phrases || []).forEach((phrase, index) => {
          const text = `${index + 1}.  ${phrase.debut || ''} __________________ ${phrase.fin || ''}`;
          paragraph(text, { size: 9.2, lineHeight: 5.5, after: 1.1 });
        });
      } else if (question.type === 'mots_trous' && question.mots_trous) {
        const exercise = question.mots_trous;
        if (exercise.consigne) {
          paragraph(exercise.consigne, { size: 8.4, lineHeight: 4, style: 'italic', color: MUTED, after: 1.8 });
        }
        if (exercise.banque?.length) {
          drawWordBank('Parole', shuffled(exercise.banque));
        }
        (exercise.phrases || []).forEach((phrase, index) => {
          const text = `${index + 1}.  ${phrase.debut || ''} __________________ ${phrase.fin || ''}`;
          paragraph(text, { size: 9.2, lineHeight: 5.5, after: 1.1 });
        });
      } else if (question.type === 'reorder') {
        const items = shuffled(question.items || []);
        items.forEach((item, index) => {
          paragraph(`${index + 1}.  ${item.text}`, { size: 9.1, lineHeight: 4.5, indent: 2, after: 0.8 });
        });
        y += 0.8;
        paragraph('Riscrivi gli elementi nell’ordine corretto:', {
          size: 8.2,
          lineHeight: 3.9,
          style: 'italic',
          color: MUTED,
          after: 0.8
        });
        answerLines(Math.max(1, Math.min(2, items.length)), 7.2);
      } else if (question.type === 'expression_ecrite') {
        drawWritingFrame(12, 7.4);
      } else if (!inlineBlank) {
        answerLines(question.blank_count || 1, 7.6);
      }

      y += inlineBlank ? 1.4 : 2;
    });

    y += 1.4;
  });

  // =========================================================================
  // INTESTAZIONI SUCCESSIVE (PAGINE 2+) E PIÈ DI PAGINA
  // =========================================================================
  const pageCount = doc.getNumberOfPages();
  const runningTitleRaw = sanitizePdfText(exam.title || 'Traccia d’esame');
  const runningTitle = runningTitleRaw.length > 82 ? `${runningTitleRaw.slice(0, 79)}...` : runningTitleRaw;

  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);

    if (page > 1) {
      setFont('normal', 7.4, MUTED);
      doc.text(runningTitle, MARGIN, 9.5);
      if (badgeText) {
        doc.text(badgeText, PAGE_WIDTH - MARGIN, 9.5, { align: 'right' });
      }
      doc.setDrawColor(...RULE);
      doc.setLineWidth(0.2);
      doc.line(MARGIN, 11.8, PAGE_WIDTH - MARGIN, 11.8);
    }

    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, PAGE_HEIGHT - 11.5, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 11.5);

    setFont('normal', 7.5, MUTED);
    doc.text('PerckyLingua  ·  Traccia d’esame', MARGIN, PAGE_HEIGHT - 7.2);
    doc.text(`Pagina ${page} / ${pageCount}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 7.2, { align: 'right' });
  }

  return doc;
}

export function downloadWrittenExamSubjectPdf(exam: WrittenExam): void {
  createWrittenExamSubjectPdf(exam).save('traccia-' + safeName(exam.title) + '.pdf');
}
