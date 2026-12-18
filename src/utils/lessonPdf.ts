import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Lesson, LessonBlock } from '../types/lessons';

const BRAND = {
  navy: [7, 42, 63] as [number, number, number],
  blue: [42, 111, 171] as [number, number, number],
  turquoise: [27, 157, 154] as [number, number, number],
  orange: [210, 120, 32] as [number, number, number],
  yellow: [248, 224, 116] as [number, number, number],
  yellowPale: [255, 249, 221] as [number, number, number],
  green: [47, 163, 107] as [number, number, number],
  red: [215, 38, 61] as [number, number, number],
  ink: [31, 49, 71] as [number, number, number],
  muted: [91, 107, 134] as [number, number, number],
  line: [205, 216, 226] as [number, number, number],
  softBlue: [239, 247, 253] as [number, number, number],
  softTurquoise: [235, 249, 247] as [number, number, number],
  highlightYellow: [254, 240, 138] as [number, number, number],
  highlightYellowInk: [92, 61, 0] as [number, number, number],
  highlightGreen: [201, 241, 221] as [number, number, number],
  highlightGreenInk: [8, 115, 70] as [number, number, number]
};

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 22;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const TOP_CONTENT = 34;
const FOOTER_Y = PAGE_HEIGHT - 16;
const FONT_REGULAR = 'NotoSans';
const FONT_BOLD = 'NotoSans-Bold';

type RasterImageData = { data: string; width: number; height: number } | null;

export type PdfHighlightKind = 'none' | 'yellow' | 'green';

export interface PdfRichRun {
  text: string;
  highlight: PdfHighlightKind;
}

export interface LessonPdfOptions {
  avatarUrl?: string | null;
  displayName?: string;
  logoDataUrl?: string | null;
  avatarDataUrl?: string | null;
  mindMapDataUrl?: string | null;
}

function normalizeInlinePdfChars(value: string): string {
  return value
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/[→⇒⟶➜]/g, ' devient ');
}

export function normalizePdfText(value: unknown): string {
  return normalizeInlinePdfChars(String(value ?? ''))
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function stripPdfMarkers(value: unknown): string {
  return normalizePdfText(
    String(value ?? '')
      .replace(/==([^=\r\n]+)==/g, '$1')
      .replace(/\+\+([^+\r\n]+)\+\+/g, '$1')
      .replace(/==|\+\+/g, '')
  );
}

export function parsePdfRichParagraphs(value: unknown): PdfRichRun[][] {
  const normalized = normalizeInlinePdfChars(String(value ?? '')).replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');
  const paragraphs: PdfRichRun[][] = [];

  for (const rawLine of rawLines) {
    const trimmedLine = rawLine.replace(/\t+/g, ' ').replace(/ {2,}/g, ' ').trim();
    if (!trimmedLine) {
      if (paragraphs.length > 0 && paragraphs[paragraphs.length - 1].length > 0) {
        paragraphs.push([]);
      }
      continue;
    }

    const parts = trimmedLine.split(/(==[^=\n]+==|\+\+[^+\n]+\+\+)/g);
    const runs: PdfRichRun[] = [];
    for (const part of parts) {
      if (!part) continue;
      if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
        const inner = part.slice(2, -2);
        if (inner) runs.push({ text: inner, highlight: 'yellow' });
      } else if (part.startsWith('++') && part.endsWith('++') && part.length > 4) {
        const inner = part.slice(2, -2);
        if (inner) runs.push({ text: inner, highlight: 'green' });
      } else {
        const clean = part.replace(/==|\+\+/g, '');
        if (clean) runs.push({ text: clean, highlight: 'none' });
      }
    }

    if (runs.length > 0) paragraphs.push(runs);
  }

  while (paragraphs.length > 0 && paragraphs[paragraphs.length - 1].length === 0) {
    paragraphs.pop();
  }

  return paragraphs;
}

function loadImageAsPng(source: string, circular = false): Promise<RasterImageData> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      const outputSize = 384;
      canvas.width = circular ? outputSize : image.naturalWidth || 768;
      canvas.height = circular ? outputSize : image.naturalHeight || 768;
      const context = canvas.getContext('2d');
      if (!context) return resolve(null);
      try {
        if (circular) {
          const scale = Math.max(outputSize / (image.naturalWidth || outputSize), outputSize / (image.naturalHeight || outputSize));
          const width = (image.naturalWidth || outputSize) * scale;
          const height = (image.naturalHeight || outputSize) * scale;
          context.beginPath();
          context.arc(outputSize / 2, outputSize / 2, outputSize / 2 - 2, 0, Math.PI * 2);
          context.clip();
          context.drawImage(image, (outputSize - width) / 2, (outputSize - height) / 2, width, height);
        } else context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve({ data: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height });
      } catch { resolve(null); }
    };
    image.onerror = () => resolve(null);
    if (!source.startsWith('data:') && /^https?:\/\//i.test(source)) image.crossOrigin = 'anonymous';
    image.src = source;
  });
}

async function loadBrandLogo(): Promise<RasterImageData> { return loadImageAsPng('/percky-lingua-logo.webp'); }
async function loadProfileAvatar(source?: string | null): Promise<RasterImageData> { return source ? loadImageAsPng(source, true) : null; }

async function addEmbeddedFonts(doc: jsPDF): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  try {
    const files = await Promise.all(['/fonts/NotoSans-Regular.ttf', '/fonts/NotoSans-Bold.ttf'].map(url => fetch(url).then(r => r.arrayBuffer())));
    files.forEach((buffer, index) => {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);
      doc.addFileToVFS(index === 0 ? 'NotoSans-Regular.ttf' : 'NotoSans-Bold.ttf', base64);
    });
    doc.addFont('NotoSans-Regular.ttf', FONT_REGULAR, 'normal');
    doc.addFont('NotoSans-Bold.ttf', FONT_BOLD, 'normal');
  } catch {
    // Fallback to the PDF-safe standard font in tests/offline exports.
  }
}

function safeFilename(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lecon-italien';
}

function courseBlocks(blocks: LessonBlock[] = []): LessonBlock[] {
  return blocks.flatMap(block => {
    if (block.type === 'module') {
      const children = courseBlocks(block.content?.blocks || []);
      return children.length ? [{ ...block, content: { ...block.content, blocks: children } }] : [];
    }
    return [block];
  });
}

function blockRank(block: LessonBlock): number {
  const ranks: Record<string, number> = {
    vocab_cards: 1, chips: 1, rules_table: 2, formula: 3, rule_cards: 4, steps_text: 4,
    exceptions: 5, example_list: 6, key_value_list: 6, tip: 7, warning: 7, recap: 8, module: 9
  };
  return ranks[block.type] ?? 8;
}

function orderedCourseBlocks(blocks: LessonBlock[] = []): LessonBlock[] {
  return blocks
    .filter(block => block.type !== 'dialogue' && block.type !== 'discovery')
    .sort((a, b) => blockRank(a) - blockRank(b));
}

function lessonTypeLabel(type: string): string {
  return ({ grammaire: 'Grammaire', vocabulaire: 'Vocabulaire', fonction: 'Fonction', theme: 'Thème', prononciation: 'Prononciation' } as Record<string, string>)[type] || 'Leçon';
}

export async function createLessonPdf(lesson: Lesson, options: LessonPdfOptions = {}): Promise<jsPDF> {
  const logo = options.logoDataUrl === undefined ? await loadBrandLogo() : null;
  const logoData = typeof options.logoDataUrl === 'string' ? { data: options.logoDataUrl, width: 1, height: 1 } : logo;
  const avatar = options.avatarDataUrl === undefined ? await loadProfileAvatar(options.avatarUrl) : null;
  const avatarData = typeof options.avatarDataUrl === 'string' ? { data: options.avatarDataUrl, width: 1, height: 1 } : avatar;
  const mindMap = options.mindMapDataUrl === undefined ? (lesson.mind_map_url ? await loadImageAsPng(lesson.mind_map_url) : null) : (options.mindMapDataUrl ? await loadImageAsPng(options.mindMapDataUrl) : null);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
  await addEmbeddedFonts(doc);
  const regularFont = doc.getFontList()[FONT_REGULAR] ? FONT_REGULAR : 'helvetica';
  const boldFont = doc.getFontList()[FONT_BOLD] ? FONT_BOLD : 'helvetica';
  doc.setProperties({ title: `${lesson.title_it} — PerckyLingua`, subject: lesson.title_fr, creator: 'PerckyLingua', keywords: 'italien, grammaire, leçon' });
  (doc as any).setLanguage?.('fr-FR');

  let y = TOP_CONTENT;
  const font = (bold = false) => doc.setFont(bold ? boldFont : regularFont, bold && boldFont === 'helvetica' ? 'bold' : 'normal');
  const measureText = (text: string, size: number, bold = false): number => {
    font(bold); doc.setFontSize(size); doc.setCharSpace(0);
    return doc.getTextWidth(text);
  };
  const wrapped = (text: unknown, width = CONTENT_WIDTH, size = 10, bold = false): string[] => {
    font(bold); doc.setFontSize(size); doc.setCharSpace(0);
    return doc.splitTextToSize(stripPdfMarkers(text), Math.max(10, width - 1)) as string[];
  };
  const pageBottom = FOOTER_Y - 4;
  const ensureSpace = (height: number) => {
    if (y + height > pageBottom) { doc.addPage(); y = TOP_CONTENT; }
  };
  const addPageBreak = () => { doc.addPage(); y = TOP_CONTENT; };

  type WrappedPiece = { text: string; highlight: PdfHighlightKind; bold: boolean; width: number; isSpace: boolean };
  const wrapRichRuns = (runs: PdfRichRun[], width: number, size: number, baseBold: boolean): WrappedPiece[][] => {
    const maxWidth = Math.max(10, width - 1);
    const tokens: Array<{ kind: 'space'; highlight: PdfHighlightKind } | { kind: 'cluster'; pieces: WrappedPiece[] }> = [];
    let cluster: WrappedPiece[] = [];
    const flushCluster = () => {
      if (cluster.length > 0) {
        tokens.push({ kind: 'cluster', pieces: cluster });
        cluster = [];
      }
    };

    for (const run of runs) {
      const parts = run.text.match(/\S+|\s+/g) || [];
      for (const part of parts) {
        if (/^\s+$/.test(part)) {
          flushCluster();
          if (tokens.length > 0 && tokens[tokens.length - 1].kind !== 'space') {
            tokens.push({ kind: 'space', highlight: run.highlight });
          }
        } else {
          const pieceBold = baseBold || run.highlight !== 'none';
          cluster.push({
            text: part,
            highlight: run.highlight,
            bold: pieceBold,
            width: measureText(part, size, pieceBold),
            isSpace: false
          });
        }
      }
    }
    flushCluster();
    if (tokens.length > 0 && tokens[tokens.length - 1].kind === 'space') {
      tokens.pop();
    }

    const spaceWidth = measureText(' ', size, baseBold);
    const lines: WrappedPiece[][] = [];
    let currentLine: WrappedPiece[] = [];
    let currentWidth = 0;
    let pendingSpace: PdfHighlightKind | null = null;

    for (const token of tokens) {
      if (token.kind === 'space') {
        if (currentLine.length > 0) pendingSpace = token.highlight;
        continue;
      }
      const clusterWidth = token.pieces.reduce((sum, piece) => sum + piece.width, 0);
      if (clusterWidth > maxWidth) {
        if (currentLine.length > 0) {
          lines.push(currentLine);
          currentLine = [];
          currentWidth = 0;
          pendingSpace = null;
        }
        for (const piece of token.pieces) {
          font(piece.bold); doc.setFontSize(size); doc.setCharSpace(0);
          const chunks = doc.splitTextToSize(piece.text, maxWidth) as string[];
          for (const chunk of chunks) {
            lines.push([{
              text: chunk,
              highlight: piece.highlight,
              bold: piece.bold,
              width: measureText(chunk, size, piece.bold),
              isSpace: false
            }]);
          }
        }
        continue;
      }

      const neededSpace = currentLine.length > 0 && pendingSpace !== null ? spaceWidth : 0;
      if (currentLine.length > 0 && currentWidth + neededSpace + clusterWidth > maxWidth) {
        lines.push(currentLine);
        currentLine = [...token.pieces];
        currentWidth = clusterWidth;
        pendingSpace = null;
      } else {
        if (neededSpace > 0) {
          currentLine.push({ text: ' ', highlight: pendingSpace || 'none', bold: baseBold, width: spaceWidth, isSpace: true });
          currentWidth += spaceWidth;
        }
        currentLine.push(...token.pieces);
        currentWidth += clusterWidth;
        pendingSpace = null;
      }
    }

    if (currentLine.length > 0) lines.push(currentLine);
    return lines;
  };

  const drawWrappedRichLine = (
    line: WrappedPiece[],
    x: number,
    baselineY: number,
    size: number,
    color: [number, number, number]
  ) => {
    let cursorX = x;
    for (let i = 0; i < line.length; i += 1) {
      const piece = line[i];
      const activeHighlight = piece.isSpace
        ? (i > 0 && i < line.length - 1 && piece.highlight !== 'none' && line[i - 1].highlight === piece.highlight && line[i + 1].highlight === piece.highlight
          ? piece.highlight
          : 'none')
        : piece.highlight;
      if (activeHighlight !== 'none') {
        const prevTight = i > 0 && (!line[i - 1].isSpace || line[i - 1].highlight === activeHighlight);
        const nextTight = i < line.length - 1 && (!line[i + 1].isSpace || line[i + 1].highlight === activeHighlight);
        const padLeft = prevTight ? 0.08 : 0.45;
        const padRight = nextTight ? 0.08 : 0.45;
        const fill = activeHighlight === 'yellow' ? BRAND.highlightYellow : BRAND.highlightGreen;
        doc.setFillColor(...fill);
        doc.roundedRect(cursorX - padLeft, baselineY - size * 0.305, piece.width + padLeft + padRight, size * 0.405, 0.7, 0.7, 'F');
      }
      cursorX += piece.width;
    }

    cursorX = x;
    for (const piece of line) {
      if (!piece.isSpace) {
        const textColor = piece.highlight === 'yellow'
          ? BRAND.highlightYellowInk
          : piece.highlight === 'green'
            ? BRAND.highlightGreenInk
            : color;
        font(piece.bold);
        doc.setFontSize(size);
        doc.setCharSpace(0);
        doc.setTextColor(...textColor);
        doc.text(piece.text, cursorX, baselineY);
      }
      cursorX += piece.width;
    }
  };

  const addRichParagraph = (
    text: unknown,
    opts: { bold?: boolean; color?: [number, number, number]; size?: number; indent?: number; width?: number; lineHeight?: number; bottomGap?: number; paragraphGap?: number; titleFirstLine?: boolean } = {}
  ) => {
    const paragraphs = parsePdfRichParagraphs(text);
    if (!paragraphs.length) return;
    const size = opts.size || 10.5;
    const lineHeight = opts.lineHeight || size * 0.46;
    const x = MARGIN + (opts.indent || 0);
    const width = opts.width ?? (CONTENT_WIDTH - (opts.indent || 0));
    const paragraphGap = opts.paragraphGap ?? 2.2;
    const bottomGap = opts.bottomGap ?? 3;
    const color = opts.color || BRAND.ink;

    const wrappedParagraphs = paragraphs.map((runs, index) => {
      if (!runs.length) return { empty: true as const, lines: [] as WrappedPiece[][] };
      const isHeadingLine = Boolean(
        opts.titleFirstLine
        && index === 0
        && paragraphs.length > 1
        && runs.map(r => r.text).join('').length <= 72
      );
      return {
        empty: false as const,
        isHeadingLine,
        lines: wrapRichRuns(runs, width, size, isHeadingLine || Boolean(opts.bold))
      };
    });

    const totalLines = wrappedParagraphs.reduce((sum, p) => sum + p.lines.length, 0);
    const totalEmpty = wrappedParagraphs.filter(p => p.empty).length;
    if (totalLines <= 4) {
      ensureSpace(totalLines * lineHeight + totalEmpty * paragraphGap + bottomGap);
    }

    for (const block of wrappedParagraphs) {
      if (block.empty) {
        if (y > TOP_CONTENT) {
          if (y + paragraphGap > pageBottom) {
            doc.addPage();
            y = TOP_CONTENT;
          } else {
            y += paragraphGap;
          }
        }
        continue;
      }
      if (block.isHeadingLine) {
        ensureSpace((block.lines.length + 2) * lineHeight + paragraphGap);
      }
      const lineColor = block.isHeadingLine ? BRAND.navy : color;
      for (const line of block.lines) {
        ensureSpace(lineHeight + 1);
        drawWrappedRichLine(line, x, y, size, lineColor);
        y += lineHeight;
      }
    }
    y += bottomGap;
  };

  const addParagraph = (text: unknown, opts: { bold?: boolean; color?: [number, number, number]; size?: number; indent?: number; italic?: boolean } = {}) => {
    if (text === undefined || text === null || String(text).trim() === '') return;
    addRichParagraph(text, opts);
  };

  const addHeading = (title: string, level = 1) => {
    if (!title?.trim()) return;
    const size = level === 1 ? 15 : 12.5;
    const lines = wrapped(title, CONTENT_WIDTH, size, true);
    ensureSpace(lines.length * 6 + 9);
    font(true); doc.setFontSize(size); doc.setTextColor(...BRAND.navy);
    doc.text(lines, MARGIN, y);
    y += lines.length * 5.5 + 6;
  };

  const addSection = (title: string, level = 1) => addHeading(title, level);

  const addCallout = (title: string, text: unknown, kind: 'objectif' | 'conseil' | 'attention' | 'exception' | 'retenir' = 'conseil') => {
    if (!text) return;
    const colors = {
      objectif: { fill: BRAND.softBlue, accent: BRAND.blue }, conseil: { fill: BRAND.softTurquoise, accent: BRAND.turquoise },
      attention: { fill: [255, 247, 235] as [number, number, number], accent: BRAND.orange },
      exception: { fill: [255, 255, 255] as [number, number, number], accent: BRAND.orange }, retenir: { fill: BRAND.yellowPale, accent: BRAND.yellow }
    }[kind];
    const paragraphs = parsePdfRichParagraphs(text).filter(p => p.length > 0);
    const lines = paragraphs.flatMap(p => wrapRichRuns(p, CONTENT_WIDTH - 13, 9.7, false));
    if (!lines.length) return;
    const height = 11 + lines.length * 4.5;
    ensureSpace(height + 5);
    doc.setFillColor(...colors.fill); doc.setDrawColor(...colors.accent); doc.setLineWidth(0.65);
    if (kind === 'exception') doc.setLineDashPattern([1.2, 1.2], 0);
    doc.roundedRect(MARGIN, y - 2, CONTENT_WIDTH, height, 1.8, 1.8, 'FD');
    doc.setLineDashPattern([], 0);
    doc.setFillColor(...colors.accent); doc.rect(MARGIN, y - 2, 2, height, 'F');
    font(true); doc.setFontSize(8.5); doc.setTextColor(...BRAND.navy); doc.text(stripPdfMarkers(title).toUpperCase(), MARGIN + 7, y + 4);
    lines.forEach((line, index) => {
      drawWrappedRichLine(line, MARGIN + 7, y + 9 + index * 4.5, 9.7, BRAND.ink);
    });
    y += height + 5;
  };

  const addRecap = (bullets: string[], model?: any) => {
    const items = bullets
      .filter(Boolean)
      .map(point => parsePdfRichParagraphs(point).filter(p => p.length > 0).flatMap(p => wrapRichRuns(p, CONTENT_WIDTH - 17, 9.8, false)));
    const modelLines = model
      ? parsePdfRichParagraphs(model.it || '').filter(p => p.length > 0).flatMap(p => wrapRichRuns(p, CONTENT_WIDTH - 34, 9.8, true))
      : [];
    const height = 13 + items.reduce((sum, lines) => sum + Math.max(1, lines.length) * 4.5 + 1.5, 0) + (modelLines.length ? modelLines.length * 4.5 + 5 : 0);
    ensureSpace(height + 5);
    doc.setFillColor(...BRAND.yellowPale); doc.setDrawColor(...BRAND.yellow); doc.setLineWidth(0.55);
    doc.roundedRect(MARGIN, y - 2, CONTENT_WIDTH, height, 1.8, 1.8, 'FD');
    doc.setFillColor(...BRAND.yellow); doc.rect(MARGIN, y - 2, 2.5, height, 'F');
    font(true); doc.setFontSize(9); doc.setTextColor(...BRAND.navy); doc.text('À RETENIR', MARGIN + 8, y + 5);
    let itemY = y + 11;
    items.forEach(lines => {
      font(true); doc.setFontSize(10); doc.setTextColor(...BRAND.orange); doc.text('•', MARGIN + 8, itemY);
      lines.forEach(line => {
        drawWrappedRichLine(line, MARGIN + 13, itemY, 9.8, BRAND.ink);
        itemY += 4.5;
      });
      itemY += 1.5;
    });
    if (modelLines.length) {
      font(true); doc.setFontSize(8.5); doc.setTextColor(...BRAND.muted); doc.text('FORMULE', MARGIN + 8, itemY + 1);
      modelLines.forEach(line => {
        drawWrappedRichLine(line, MARGIN + 30, itemY + 1, 9.8, BRAND.navy);
        itemY += 4.5;
      });
    }
    y += height + 5;
  };

  const addDialogue = (lines: any[]) => {
    if (!lines?.length) return;
    addSection('Dialogue de départ', 1);
    lines.forEach((line: any) => {
      const itParagraphs = parsePdfRichParagraphs(line.it || '').filter(p => p.length > 0);
      const itLines = itParagraphs.flatMap(p => wrapRichRuns(p, CONTENT_WIDTH * 0.57, 10.2, true));
      const frLines = wrapped(line.fr || '', CONTENT_WIDTH * 0.35, 9.2);
      const h = Math.max(itLines.length * 4.6, frLines.length * 4.4) + 5;
      ensureSpace(h);
      font(true); doc.setFontSize(8); doc.setTextColor(...BRAND.muted); doc.text(stripPdfMarkers(line.speaker || '—'), MARGIN, y);
      itLines.forEach((richLine, index) => {
        drawWrappedRichLine(richLine, MARGIN + 18, y + index * 4.6, 10.2, BRAND.navy);
      });
      font(false); doc.setFontSize(9.2); doc.setTextColor(...BRAND.muted); doc.text(frLines, MARGIN + CONTENT_WIDTH * 0.62, y);
      y += h + 2;
    });
  };

  const addExample = (italian: unknown) => {
    if (italian === undefined || italian === null || String(italian).trim() === '') return;
    const raw = String(italian);
    const isLongPassage = raw.includes('\n') || raw.length > 140;
    addRichParagraph(italian, {
      bold: !isLongPassage,
      color: isLongPassage ? BRAND.ink : BRAND.navy,
      size: isLongPassage ? 10.1 : 10.3,
      lineHeight: isLongPassage ? 4.9 : 4.6,
      bottomGap: isLongPassage ? 4.5 : 3,
      paragraphGap: 2.5,
      titleFirstLine: isLongPassage
    });
  };

  const addVocabTable = (items: any[], title: string) => {
    if (!items?.length) return;
    addSection(title, 1);
    autoTable(doc, {
      startY: y, head: [['Italien', 'Français']], body: items.map(item => [stripPdfMarkers(item.it), stripPdfMarkers(item.fr)]),
      theme: 'plain', margin: { left: MARGIN, right: MARGIN, bottom: 22 }, pageBreak: 'auto', rowPageBreak: 'avoid',
      styles: { font: regularFont, fontSize: 10, cellPadding: { top: 2.5, right: 2, bottom: 2.5, left: 2 }, textColor: BRAND.ink, lineColor: BRAND.line, lineWidth: 0.25 },
      headStyles: { font: boldFont, fillColor: BRAND.navy, textColor: [255, 255, 255], lineWidth: 0.45, lineColor: BRAND.navy },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: CONTENT_WIDTH * 0.48 }, 1: { fontStyle: 'normal', textColor: BRAND.muted, cellWidth: CONTENT_WIDTH * 0.52 } },
      didDrawPage: () => { y = TOP_CONTENT; }
    });
    y = (doc as any).lastAutoTable.finalY + 7;
  };

  const addRulesTable = (content: any) => {
    if (content.title) addSection(content.title, 1);
    const columns: string[] = content.columns || []; const rows = content.rows || [];
    if (!rows.length) return;
    autoTable(doc, {
      startY: y, head: [[stripPdfMarkers(content.label || ''), ...columns.map(stripPdfMarkers)]], body: rows.map((row: any) => [stripPdfMarkers(row.label || ''), ...(row.cells || []).map(stripPdfMarkers)]),
      theme: 'plain', margin: { left: MARGIN, right: MARGIN, bottom: 22 }, rowPageBreak: 'avoid',
      styles: { font: regularFont, fontSize: 9.4, cellPadding: 2.5, textColor: BRAND.ink, lineColor: BRAND.line, lineWidth: 0.22 },
      headStyles: { font: boldFont, fillColor: BRAND.navy, textColor: [255, 255, 255], lineColor: BRAND.navy, lineWidth: 0.4 },
      alternateRowStyles: { fillColor: [250, 252, 253] },
      didDrawPage: () => { y = TOP_CONTENT; }
    });
    y = (doc as any).lastAutoTable.finalY + 7;
  };

  const addFormula = (formula: any) => {
    if (formula.label) addParagraph(formula.label, { bold: true, color: BRAND.navy, size: 10.2 });
    const parts = formula.parts || [];
    ensureSpace(12);
    let x = MARGIN;
    parts.forEach((part: any) => {
      const text = stripPdfMarkers(part.text || part.hint || '');
      if (!text) return;
      const color = part.kind === 'slot' ? BRAND.green : part.kind === 'operator' ? BRAND.muted : BRAND.orange;
      font(true); doc.setFontSize(13); doc.setTextColor(...color); doc.text(text, x, y);
      x += doc.getTextWidth(text) + 4;
    });
    y += 8;
    (formula.examples || []).forEach((example: any) => addExample(example.it));
  };

  const addWritingWorkshop = (title: string) => {
    addSection(title, 1);
    addParagraph('Écris six phrases au passato prossimo à partir des indications. Ne consulte pas la correction : cette page sert à garder une trace de tes essais.', { size: 10 });
    const prompts = ['Hier, je…', 'La semaine dernière, nous…', 'Ce matin, elle…', 'Pendant les vacances, ils…', 'Un événement important : …', 'Une phrase avec essere : …'];
    prompts.forEach((prompt, index) => {
      ensureSpace(18);
      font(true); doc.setFontSize(9.5); doc.setTextColor(...BRAND.navy); doc.text(`${index + 1}. ${prompt}`, MARGIN, y);
      doc.setDrawColor(...BRAND.line); doc.setLineWidth(0.3); doc.line(MARGIN + 8, y + 7, PAGE_WIDTH - MARGIN, y + 7); doc.line(MARGIN + 8, y + 13, PAGE_WIDTH - MARGIN, y + 13);
      y += 18;
    });
  };

  const addDiscoveries = (block: any) => {
    addPageBreak(); addSection('Mes découvertes', 1);
    addParagraph('Avant de lire la règle, note ce que tu observes dans le dialogue. Utilise tes mots : il n’y a pas une seule formulation attendue.', { size: 10 });
    const steps = block?.content?.steps || [];
    steps.slice(0, 6).forEach((step: any, index: number) => {
      ensureSpace(25); font(true); doc.setFontSize(9.7); doc.setTextColor(...BRAND.navy); doc.text(`${index + 1}. ${stripPdfMarkers(step.prompt || 'Qu’observes-tu ?')}`, MARGIN, y);
      for (let line = 0; line < 3; line += 1) { doc.setDrawColor(...BRAND.line); doc.setLineWidth(0.25); doc.line(MARGIN, y + 7 + line * 6, PAGE_WIDTH - MARGIN, y + 7 + line * 6); }
      y += 27;
    });
  };

  const renderBlock = (block: LessonBlock, numbering: { n: number }) => {
    const content = block.content || {};
    if (block.type === 'dialogue') { addDialogue(content.lines || []); return; }
    if (block.type === 'discovery') { addDiscoveries(block); return; }
    numbering.n += 1;
    const sectionNo = numbering.n;
    if (block.type === 'module') { addSection(`${sectionNo}. ${content.title || 'Module'}`, 1); courseBlocks(content.blocks || []).forEach(child => renderBlock(child, numbering)); return; }
    if (block.type === 'rules_table') { if (content.title) addSection(`${sectionNo}. ${content.title}`, 1); addRulesTable({ ...content, title: '' }); return; }
    if (block.type === 'formula') { addSection(`${sectionNo}. ${content.title || 'Formule générale'}`, 1); (content.formulas || []).forEach(addFormula); return; }
    if (block.type === 'rule_cards') { (content.cards || []).forEach((card: any, index: number) => { addSection(`${sectionNo}.${index + 1} ${card.title || 'Règle'}`, 2); addParagraph(card.text); (card.examples || []).forEach((example: any) => addExample(example.it)); }); return; }
    if (block.type === 'exceptions') { addSection(`${sectionNo}. ${content.title || 'Exceptions'}`, 1); (content.items || []).forEach((item: any) => { addCallout(item.rule || 'Exception', `${item.explanation || ''}${item.examples?.length ? ` ${item.examples.map((e: any) => e.it).join(' · ')}` : ''}`, 'exception'); }); return; }
    if (block.type === 'vocab_cards' || block.type === 'chips') { addVocabTable(content.items || [], `${sectionNo}. ${content.title || (block.type === 'vocab_cards' ? 'Vocabulaire essentiel' : 'Expressions utiles')}`); return; }
    if (block.type === 'example_list') { const title = content.title || 'Exemples d’utilisation'; addSection(`${sectionNo}. ${title}`, 1); (content.examples || []).forEach((example: any) => addExample(example.it)); return; }
    if (block.type === 'steps_text') { addSection(`${sectionNo}. ${content.title || 'Étapes à suivre'}`, 1); (content.steps || []).forEach((step: any, index: number) => { addParagraph(`${index + 1}. ${step.title || step.it || ''}`, { bold: true, color: BRAND.navy }); if (step.it && step.title) addExample(step.it); }); return; }
    if (block.type === 'key_value_list') { if (content.title) addSection(`${sectionNo}. ${content.title}`, 1); (content.rows || []).forEach((row: any) => addExample(`${row.key || ''} : ${row.it || ''}`)); return; }
    if (block.type === 'recap') { addRecap(content.bullets || [], content.model); return; }
    if (block.type === 'tip' || block.type === 'warning') { addCallout(block.type === 'tip' ? 'Conseil' : 'Attention', content.text, block.type === 'tip' ? 'conseil' : 'attention'); }
  };

  // Première page : en-tête léger puis entrée inductive.
  const titleLines = wrapped(lesson.title_it || 'Leçon d’italien', CONTENT_WIDTH - 30, 18, true);
  const subtitleLines = wrapped(lesson.title_fr || '', CONTENT_WIDTH - 30, 10.5);
  font(true); doc.setFontSize(18); doc.setTextColor(...BRAND.navy); doc.text(titleLines, MARGIN, y);
  y += titleLines.length * 7.5 + 1; font(false); doc.setFontSize(10.5); doc.setTextColor(...BRAND.muted); if (subtitleLines.length) doc.text(subtitleLines, MARGIN, y);
  y += Math.max(1, subtitleLines.length) * 4.8 + 3;
  font(true); doc.setFontSize(8.5); doc.setTextColor(...BRAND.blue); doc.text(`${lessonTypeLabel(lesson.type).toUpperCase()}  ·  ${lesson.level}  ·  ${lesson.duration_min} MIN`, MARGIN, y); y += 7;
  if (lesson.objective) addCallout('Objectif', lesson.objective, 'objectif');
  addParagraph('Cette fiche rassemble les notions, tableaux et exemples utiles pour réviser la leçon de façon autonome.', { color: BRAND.muted, size: 10 });

  // Les blocs dialogue/discovery restent interactifs dans l’application, mais ne sont pas imprimés.
  const numbering = { n: 0 };
  orderedCourseBlocks(lesson.blocks || []).forEach(block => renderBlock(block, numbering));
  if (y <= TOP_CONTENT + 5) addParagraph('Le contenu pédagogique de cette leçon sera bientôt disponible.');

  let mindMapPage: number | null = null;
  if (mindMap) {
    // Le mind map dispose de sa propre page A4 paysage, sans en-tête ni pied de page,
    // afin de maximiser la surface imprimable et de conserver les proportions de l'image.
    doc.addPage('a4', 'landscape');
    mindMapPage = doc.getNumberOfPages();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const safeMargin = 3;
    const maxWidth = pageWidth - safeMargin * 2;
    const maxHeight = pageHeight - safeMargin * 2;
    const scale = Math.min(maxWidth / mindMap.width, maxHeight / mindMap.height);
    const imageWidth = mindMap.width * scale;
    const imageHeight = mindMap.height * scale;
    const imageX = (pageWidth - imageWidth) / 2;
    const imageY = (pageHeight - imageHeight) / 2;
    doc.addImage(mindMap.data, 'PNG', imageX, imageY, imageWidth, imageHeight, undefined, 'FAST');
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    // La page du mind map reste entièrement dédiée à l'image en A4 paysage.
    if (page === mindMapPage) continue;
    // En-tête courant, clair et économe en encre.
    doc.setDrawColor(...BRAND.line); doc.setLineWidth(0.35); doc.line(MARGIN, 16, PAGE_WIDTH - MARGIN, 16);
    font(true); doc.setFontSize(8); doc.setTextColor(...BRAND.navy); doc.text(`Leçon ${(lesson.sort_order || 0) + 1} · ${normalizePdfText(lesson.title_it)}`, MARGIN, 12);
    if (logoData && page === 1) { const ratio = logoData.width / Math.max(1, logoData.height); const w = ratio >= 1 ? 14 : 14 * ratio; const h = ratio >= 1 ? 14 / ratio : 14; doc.addImage(logoData.data, 'PNG', PAGE_WIDTH - MARGIN - w, 4.5, w, h, undefined, 'FAST'); }
    if (avatarData && page === 1) { doc.addImage(avatarData.data, 'PNG', PAGE_WIDTH - MARGIN - 18, 18.5, 8, 8, undefined, 'FAST'); font(false); doc.setFontSize(7); doc.setTextColor(...BRAND.muted); doc.text(normalizePdfText(options.displayName || 'Mon profil'), PAGE_WIDTH - MARGIN - 20, 24, { align: 'right' }); }
    doc.setDrawColor(...BRAND.line); doc.setLineWidth(0.35); doc.line(MARGIN, FOOTER_Y, PAGE_WIDTH - MARGIN, FOOTER_Y);
    font(false); doc.setFontSize(8); doc.setTextColor(...BRAND.muted); doc.text('PerckyLingua  ·  Apprendre l’italien, pas à pas', MARGIN, FOOTER_Y + 6); doc.text(`Page ${page} sur ${pageCount}`, PAGE_WIDTH - MARGIN, FOOTER_Y + 6, { align: 'right' });
  }
  const outline = (doc as any).outline;
  if (outline?.add) outline.add(null, 'Leçon', 1);
  return doc;
}

export async function downloadLessonPdf(lesson: Lesson, profile: Pick<LessonPdfOptions, 'avatarUrl' | 'displayName'> = {}): Promise<void> {
  const doc = await createLessonPdf(lesson, profile);
  const date = new Date().toISOString().slice(0, 10);
  doc.save(`PerckyLingua-${safeFilename(lesson.title_it)}-${date}.pdf`);
}
