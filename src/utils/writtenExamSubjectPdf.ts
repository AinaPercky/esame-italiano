import { jsPDF } from 'jspdf';
import type { WrittenExam, WrittenQuestion } from './writtenExam';

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 16;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BOTTOM = 278;

const safeName = (value: string) =>
  value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'examen';

const shuffled = <T,>(values: T[]): T[] => {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

/** Creates a student-facing exam PDF. Private answer keys and explanations are never printed. */
export function createWrittenExamSubjectPdf(exam: WrittenExam): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = 19;

  const ensure = (height: number) => {
    if (y + height > BOTTOM) {
      doc.addPage();
      y = 19;
    }
  };

  const paragraph = (value: unknown, size = 10, lineHeight = 5, indent = 0) => {
    const text = String(value ?? '').trim();
    if (!text) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(35, 48, 58);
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

  const sectionHeading = (title: string, points: number) => {
    ensure(15);
    doc.setFillColor(230, 240, 247);
    doc.roundedRect(MARGIN, y - 5, CONTENT_WIDTH, 10, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(7, 42, 63);
    doc.text(title, MARGIN + 3, y + 1.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(points > 0 ? points + ' points' : ' ', PAGE_WIDTH - MARGIN - 3, y + 1.5, { align: 'right' });
    y += 11;
  };

  const questionHeading = (index: number, question: WrittenQuestion) => {
    ensure(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(11, 60, 93);
    doc.text('Question ' + index + ' · ' + (Number(question.points) || 0) + ' pt(s)', MARGIN, y);
    y += 5;
    paragraph(question.prompt, 10, 5);
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(7, 42, 63);
  const titleLines = doc.splitTextToSize(exam.title || 'Sujet d’examen', CONTENT_WIDTH);
  doc.text(titleLines, MARGIN, y);
  y += titleLines.length * 8 + 2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(75, 90, 102);
  const metadata = [exam.level, exam.duration_minutes ? exam.duration_minutes + ' minutes' : '', exam.target_language === 'it' ? 'Italien' : exam.target_language]
    .filter(Boolean).join(' · ');
  if (metadata) { doc.text(metadata, MARGIN, y); y += 6; }
  if (exam.description) paragraph(exam.description, 9, 4.5);

  doc.setDrawColor(150, 165, 176);
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
  y += 8;
  paragraph('Nom : ____________________________________    Prénom : ____________________________________', 9, 5);
  paragraph('Classe : __________________________________    Date : ______________________________________', 9, 5);
  const total = (exam.sections || []).reduce((sum, section) =>
    sum + (section.questions || []).reduce((part, question) => part + (Number(question.points) || 0), 0), 0)
    + (Number(exam.expression_writing_max_points) || 0);
  paragraph('Durée : ' + (exam.duration_minutes || '—') + ' min     Note : ______ / ' + total, 9, 5);
  y += 3;

  let questionNumber = 0;
  (exam.sections || []).forEach((section) => {
    sectionHeading(section.title || 'Section', Number(section.points) || 0);
    if (section.instructions) paragraph(section.instructions, 9, 4.5);
    if (section.support_text) {
      paragraph('Document / texte support', 9, 5);
      paragraph(section.support_text, 10, 5);
    }
    if (section.support_url) paragraph('Document complémentaire : ' + section.support_url, 8, 4);
    if (section.support_audio_url) {
      paragraph((section.support_audio_title || 'Support audio') + ' : ' + section.support_audio_url, 8, 4);
      if (section.support_audio_max_plays) paragraph('Nombre d’écoutes autorisées : ' + section.support_audio_max_plays, 8, 4);
    }

    (section.questions || []).forEach((question) => {
      questionNumber += 1;
      questionHeading(questionNumber, question);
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
        if (exercise.titre) paragraph(exercise.titre, 9, 5);
        if (exercise.consigne) paragraph(exercise.consigne, 9, 4.5);
        if (exercise.banque?.length) paragraph('Banque de verbes : ' + shuffled(exercise.banque).join(' · '), 9, 5);
        (exercise.phrases || []).forEach((phrase, index) => paragraph(
          (index + 1) + '. ' + (phrase.debut || '') + ' ____________________ ' + (phrase.fin || ''), 9.5, 6
        ));
      } else if (question.type === 'mots_trous' && question.mots_trous) {
        const exercise = question.mots_trous;
        if (exercise.titre) paragraph(exercise.titre, 9, 5);
        if (exercise.consigne) paragraph(exercise.consigne, 9, 4.5);
        if (exercise.banque?.length) paragraph('Banque de mots : ' + shuffled(exercise.banque).join(' · '), 9, 5);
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
    doc.text('PerckyLingua · Sujet d’examen', MARGIN, PAGE_HEIGHT - 8);
    doc.text(page + ' / ' + pageCount, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 8, { align: 'right' });
  }
  return doc;
}

export function downloadWrittenExamSubjectPdf(exam: WrittenExam): void {
  createWrittenExamSubjectPdf(exam).save('sujet-' + safeName(exam.title) + '.pdf');
}
