import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { WrittenExam, WrittenQuestion, WrittenSection } from './writtenExam';
import { formatWrittenDurationLabel, getSectionEffectiveQuestionDurations, getWrittenQuestionTimeLimit } from './writtenExam';

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 14;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BOTTOM = 278;
const NAVY: [number, number, number] = [11, 60, 93];
const DARK_NAVY: [number, number, number] = [7, 42, 63];
const PALE_BLUE: [number, number, number] = [230, 240, 247];
const BODY: [number, number, number] = [35, 48, 58];
const MUTED: [number, number, number] = [95, 108, 119];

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
const questionDuration = (section: WrittenSection, index: number) =>
  getSectionEffectiveQuestionDurations(section)[index] ?? getWrittenQuestionTimeLimit(section.questions[index]);
const sectionDuration = (section: WrittenSection) =>
  getSectionEffectiveQuestionDurations(section).reduce((sum, seconds) => sum + seconds, 0);

const numberLabel = (value: number) => Number.isInteger(value)
  ? String(value)
  : value.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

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

const questionTitle = (question: WrittenQuestion, index: number) =>
  question.verbes_trous?.titre || question.mots_trous?.titre || `Exercice ${index}`;

const formatMinutes = (seconds: number) => {
  if (!seconds) return '—';
  const roundedMinutes = Math.round(seconds / 60);
  return roundedMinutes > 0 ? `${roundedMinutes} min` : formatWrittenDurationLabel(seconds);
};

const totalExamPoints = (exam: WrittenExam) =>
  exam.sections.reduce((sum, section) => sum + sectionPoints(section), 0)
  + Math.max(0, Number(exam.expression_writing_max_points) || 0);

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
  let y = 18;

  const ensure = (height: number) => {
    if (y + height > BOTTOM) {
      doc.addPage();
      y = 18;
    }
  };

  const paragraph = (value: unknown, size = 10, lineHeight = 5, indent = 0) => {
    const text = String(value ?? '').trim();
    if (!text) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...BODY);
    const lines = doc.splitTextToSize(text, CONTENT_WIDTH - indent);
    ensure(lines.length * lineHeight + 2);
    doc.text(lines, MARGIN + indent, y);
    y += lines.length * lineHeight + 1;
  };

  const answerLines = (count = 2, lineGap = 8) => {
    const lines = Math.max(1, Math.min(24, count));
    for (let i = 0; i < lines; i += 1) {
      ensure(lineGap + 3);
      y += lineGap;
      doc.setDrawColor(185, 196, 204);
      doc.setLineWidth(0.25);
      doc.line(MARGIN + 2, y, PAGE_WIDTH - MARGIN - 2, y);
      y += 1;
    }
    y += 3;
  };

  const sectionHeading = (title: string, duration: number, points: number) => {
    ensure(14);
    doc.setFillColor(...NAVY);
    doc.rect(MARGIN, y - 5, CONTENT_WIDTH, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(255, 255, 255);
    const titleWidth = CONTENT_WIDTH - 57;
    const titleLines = doc.splitTextToSize(title.toLocaleUpperCase(), titleWidth);
    doc.text(titleLines.slice(0, 1), MARGIN + 3, y + 1.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`${formatMinutes(duration)} · ${numberLabel(points)} points`, PAGE_WIDTH - MARGIN - 3, y + 1.2, { align: 'right' });
    y += 12;
  };

  const exerciseHeading = (title: string, duration: number, question: WrittenQuestion, index: number) => {
    ensure(13);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...DARK_NAVY);
    const meta = `${formatMinutes(duration)} · ${numberLabel(questionPoints(question))} points`;
    const titleLines = doc.splitTextToSize(`${index}. ${title}`, CONTENT_WIDTH - 52);
    doc.text(titleLines.slice(0, 1), MARGIN, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(meta, PAGE_WIDTH - MARGIN, y, { align: 'right' });
    y += 5;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    const scoring = getWrittenExamQuestionScoringLabel(question);
    const scoringLines = doc.splitTextToSize(`Barème : ${scoring}`, CONTENT_WIDTH);
    ensure(scoringLines.length * 4 + 1);
    doc.text(scoringLines, MARGIN, y);
    y += scoringLines.length * 4 + 1;
  };

  // Première page : identité, durée globale et tableau récapitulatif comme le sujet de référence.
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...DARK_NAVY);
  const titleLines = doc.splitTextToSize(exam.title || 'Sujet d’examen', CONTENT_WIDTH);
  doc.text(titleLines, MARGIN, y);
  y += titleLines.length * 7.5 + 3;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...BODY);
  const level = exam.level ? ` · Niveau ${exam.level}` : '';
  const language = exam.target_language === 'it' ? 'Italien' : exam.target_language;
  doc.text(`${language || 'Examen'}${level}`, MARGIN, y);
  y += 6;
  doc.text('Nom : ........................................', MARGIN, y);
  doc.text('Prénom : ........................................', 82, y);
  doc.text('Date : ........................', 153, y);
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...DARK_NAVY);
  doc.text(`Durée totale : ${formatMinutes(Number(exam.duration_minutes || 0) * 60)}`, MARGIN, y);
  y += 4;

  const summaryRows: Array<[string, string, string, string]> = exam.sections.map((section, index) => [
    `${index + 1} – ${section.title}`,
    formatMinutes(sectionDuration(section)),
    numberLabel(sectionPoints(section)),
    ''
  ]);
  if (Number(exam.expression_writing_max_points) > 0) {
    summaryRows.push(['Expression écrite (correction manuelle)', '—', numberLabel(Number(exam.expression_writing_max_points)), '']);
  }
  summaryRows.push([
    'Total',
    formatMinutes(Number(exam.duration_minutes || 0) * 60),
    numberLabel(totalExamPoints(exam)),
    '______'
  ]);

  autoTable(doc, {
    startY: y + 2,
    head: [['Partie', 'Durée', 'Points', 'Note']],
    body: summaryRows,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.2, textColor: BODY, lineColor: [185, 196, 204], lineWidth: 0.2 },
    headStyles: { fillColor: [230, 235, 240], textColor: DARK_NAVY, fontStyle: 'bold', lineWidth: 0.2 },
    columnStyles: { 0: { cellWidth: 105 }, 1: { cellWidth: 27, halign: 'center' }, 2: { cellWidth: 22, halign: 'center' }, 3: { cellWidth: 26, halign: 'center' } },
    margin: { left: MARGIN, right: MARGIN },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === summaryRows.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = PALE_BLUE;
        data.cell.styles.textColor = DARK_NAVY;
      }
    }
  });
  const lastAutoTableY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;
  y = (lastAutoTableY || y + 25) + 9;

  if (exam.description) paragraph(exam.description, 9, 4.5);

  let globalQuestionNumber = 0;
  (exam.sections || []).forEach((section, sectionIndex) => {
    sectionHeading(section.title || `Partie ${sectionIndex + 1}`, sectionDuration(section), sectionPoints(section));
    if (section.instructions) paragraph(section.instructions, 9, 4.5);
    if (section.support_text) {
      paragraph('Texte support', 9, 5);
      paragraph(section.support_text, 10, 5);
    }
    if (section.support_url) paragraph('Document complémentaire : ' + section.support_url, 8, 4);
    if (section.support_audio_url) {
      paragraph((section.support_audio_title || 'Support audio') + ' : ' + section.support_audio_url, 8, 4);
      if (section.support_audio_max_plays) paragraph('Nombre d’écoutes autorisées : ' + section.support_audio_max_plays, 8, 4);
    }

    (section.questions || []).forEach((question, questionIndex) => {
      globalQuestionNumber += 1;
      const title = questionTitle(question, questionIndex + 1);
      exerciseHeading(title, questionDuration(section, questionIndex), question, questionIndex + 1);
      const nestedTitle = question.verbes_trous?.titre || question.mots_trous?.titre;
      if (question.prompt && question.prompt !== nestedTitle) paragraph(question.prompt, 9.5, 4.8);
      if (question.audio_url) paragraph((question.audio_title || 'Audio') + ' : ' + question.audio_url, 8, 4);

      if (question.type === 'qcm') {
        (question.options || []).forEach((option, index) => {
          const label = typeof option === 'string' ? option : option.label;
          ensure(7);
          doc.setDrawColor(55, 70, 82);
          doc.circle(MARGIN + 3, y - 1, 1.5);
          paragraph(String.fromCharCode(97 + index) + ') ' + label, 9.5, 5, 8);
        });
      } else if (question.type === 'verbes_trous' && question.verbes_trous) {
        const exercise = question.verbes_trous;
        if (exercise.consigne) paragraph(exercise.consigne, 9, 4.5);
        if (exercise.banque?.length) paragraph('Verbi : ' + shuffled(exercise.banque).join(' · '), 9, 5);
        (exercise.phrases || []).forEach((phrase, index) => paragraph(
          (index + 1) + '. ' + (phrase.debut || '') + ' ____________________ ' + (phrase.fin || ''), 9.5, 6
        ));
      } else if (question.type === 'mots_trous' && question.mots_trous) {
        const exercise = question.mots_trous;
        if (exercise.consigne) paragraph(exercise.consigne, 9, 4.5);
        if (exercise.banque?.length) paragraph('Parole : ' + shuffled(exercise.banque).join(' · '), 9, 5);
        (exercise.phrases || []).forEach((phrase, index) => paragraph(
          (index + 1) + '. ' + (phrase.debut || '') + ' ____________________ ' + (phrase.fin || ''), 9.5, 6
        ));
      } else if (question.type === 'reorder') {
        const items = shuffled(question.items || []);
        items.forEach((item, index) => paragraph((index + 1) + '.  ' + item.text, 9.5, 5));
        paragraph('Réécrivez les éléments dans le bon ordre :', 9, 5);
        answerLines(Math.max(2, items.length), 7);
      } else if (question.type === 'expression_ecrite') {
        answerLines(14, 8);
      } else {
        answerLines(question.blank_count || 2, 8);
      }
      y += 4;
    });
    y += 3;
  });

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(125, 135, 145);
    doc.text('PerckyLingua – Sujet d’examen', MARGIN, PAGE_HEIGHT - 8);
    doc.text(`Page ${page} / ${pageCount}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 8, { align: 'right' });
  }
  return doc;
}

export function downloadWrittenExamSubjectPdf(exam: WrittenExam): void {
  createWrittenExamSubjectPdf(exam).save('sujet-' + safeName(exam.title) + '.pdf');
}
