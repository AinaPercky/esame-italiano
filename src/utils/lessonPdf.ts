import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Lesson, LessonBlock } from '../types/lessons';

const BRAND = {
  navy: [11, 42, 66] as [number, number, number],          // #0B2A42
  navyDark: [7, 42, 63] as [number, number, number],       // #072A3F
  blue: [43, 108, 176] as [number, number, number],        // #2B6CB0
  blueSoft: [234, 243, 251] as [number, number, number],   // #EAF3FB
  green: [47, 133, 90] as [number, number, number],        // #2F855A
  greenSoft: [234, 247, 238] as [number, number, number],  // #EAF7EE
  red: [197, 48, 48] as [number, number, number],          // #C53030
  redSoft: [253, 236, 236] as [number, number, number],    // #FDECEC
  amber: [183, 121, 31] as [number, number, number],       // #B7791F
  amberSoft: [255, 248, 225] as [number, number, number],  // #FFF8E1
  slate: [74, 85, 104] as [number, number, number],        // #4A5568
  slateSoft: [244, 246, 248] as [number, number, number],  // #F4F6F8
  turquoise: [27, 157, 154] as [number, number, number],
  orange: [210, 120, 32] as [number, number, number],
  ink: [31, 49, 71] as [number, number, number],           // #1F3147
  muted: [91, 107, 134] as [number, number, number],       // #5B6B86
  line: [226, 232, 240] as [number, number, number],       // #E2E8F0
  rowAlt: [248, 250, 252] as [number, number, number],     // #F8FAFC
  conjAlt: [244, 248, 253] as [number, number, number],    // #F4F8FD
  highlightYellow: [255, 229, 138] as [number, number, number], // #FFE58A
  highlightYellowInk: [92, 61, 0] as [number, number, number],
  highlightGreen: [201, 241, 221] as [number, number, number],
  highlightGreenInk: [8, 115, 70] as [number, number, number]
};

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 20;
const TOP_MARGIN = 18;
const BOTTOM_MARGIN = 18;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const TOP_CONTENT = TOP_MARGIN + 8; // 26mm: clearance under running header line at 16.5mm
const FOOTER_Y = PAGE_HEIGHT - BOTTOM_MARGIN; // 279mm
const FONT_FAMILY = 'NotoSans';

type RasterImageData = { data: string; width: number; height: number } | null;

export type PdfHighlightKind = 'none' | 'yellow' | 'green';

export interface PdfRichRun {
  text: string;
  highlight: PdfHighlightKind;
  isArrow?: boolean;
  bold?: boolean;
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
    .replace(/[\u00A0\u202F]/g, ' ');
}

export function normalizePdfText(value: unknown): string {
  return normalizeInlinePdfChars(String(value ?? ''))
    .replace(/[→⇒⟶➜]/g, ' devient ')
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

function stripMarkersKeepArrows(value: unknown): string {
  return normalizeInlinePdfChars(String(value ?? ''))
    .replace(/==([^=\r\n]+)==/g, '$1')
    .replace(/\+\+([^+\r\n]+)\+\+/g, '$1')
    .replace(/==|\+\+/g, '')
    .replace(/[→⇒⟶➜]/g, ' -> ')
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function splitPlainSegmentIntoRuns(text: string, highlight: PdfHighlightKind, runs: PdfRichRun[]) {
  const arrowParts = text.split(/([→⇒⟶➜])/g);
  for (const arrowPart of arrowParts) {
    if (!arrowPart) continue;
    if (/^[→⇒⟶➜]$/.test(arrowPart)) {
      runs.push({ text: '→', highlight: 'none', isArrow: true });
    } else {
      runs.push({ text: arrowPart, highlight });
    }
  }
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
        if (inner) splitPlainSegmentIntoRuns(inner, 'yellow', runs);
      } else if (part.startsWith('++') && part.endsWith('++') && part.length > 4) {
        const inner = part.slice(2, -2);
        if (inner) splitPlainSegmentIntoRuns(inner, 'green', runs);
      } else {
        const clean = part.replace(/==|\+\+/g, '');
        if (clean) splitPlainSegmentIntoRuns(clean, 'none', runs);
      }
    }

    if (runs.length > 0) paragraphs.push(runs);
  }

  while (paragraphs.length > 0 && paragraphs[paragraphs.length - 1].length === 0) {
    paragraphs.pop();
  }

  return paragraphs;
}

function trimCanvasOuterWhitespace(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const { width, height } = sourceCanvas;
  if (width < 24 || height < 24) return sourceCanvas;
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx) return sourceCanvas;

  try {
    const { data } = ctx.getImageData(0, 0, width, height);
    const isBgPixel = (px: number, py: number, allowNearWhite: boolean): boolean => {
      const idx = (py * width + px) * 4;
      const a = data[idx + 3];
      if (a < 12) return true;
      if (!allowNearWhite) return false;
      return data[idx] >= 245 && data[idx + 1] >= 245 && data[idx + 2] >= 245;
    };

    const corners = [
      [0, 0],
      [width - 1, 0],
      [0, height - 1],
      [width - 1, height - 1]
    ];
    const lightBgCorners = corners.filter(([cx, cy]) => isBgPixel(cx, cy, true)).length;
    const allowNearWhite = lightBgCorners >= 3;

    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let py = 0; py < height; py += 1) {
      for (let px = 0; px < width; px += 1) {
        if (!isBgPixel(px, py, allowNearWhite)) {
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) return sourceCanvas;
    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    if (cropW < 20 || cropH < 20) return sourceCanvas;
    if (cropW >= width * 0.98 && cropH >= height * 0.98) return sourceCanvas;

    const pad = Math.max(4, Math.round(Math.min(cropW, cropH) * 0.01));
    const trimmed = document.createElement('canvas');
    trimmed.width = cropW + pad * 2;
    trimmed.height = cropH + pad * 2;
    const trimmedCtx = trimmed.getContext('2d');
    if (!trimmedCtx) return sourceCanvas;
    trimmedCtx.drawImage(sourceCanvas, minX, minY, cropW, cropH, pad, pad, cropW, cropH);
    return trimmed;
  } catch {
    return sourceCanvas;
  }
}

function loadImageAsPng(source: string, circular = false, trimWhitespace = false): Promise<RasterImageData> {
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
        const outputCanvas = !circular && trimWhitespace ? trimCanvasOuterWhitespace(canvas) : canvas;
        resolve({ data: outputCanvas.toDataURL('image/png'), width: outputCanvas.width, height: outputCanvas.height });
      } catch { resolve(null); }
    };
    image.onerror = () => resolve(null);
    if (!source.startsWith('data:') && /^https?:\/\//i.test(source)) image.crossOrigin = 'anonymous';
    image.src = source;
  });
}

async function loadBrandLogo(): Promise<RasterImageData> { return loadImageAsPng('/percky-lingua-logo.webp'); }
async function loadProfileAvatar(source?: string | null): Promise<RasterImageData> { return source ? loadImageAsPng(source, true) : null; }

async function addEmbeddedFonts(doc: jsPDF): Promise<boolean> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return false;
  try {
    const files = await Promise.all(['/fonts/NotoSans-Regular.ttf', '/fonts/NotoSans-Bold.ttf'].map(url => fetch(url).then(r => {
      if (!r.ok) throw new Error(`Font fetch failed: ${r.status}`);
      return r.arrayBuffer();
    })));
    files.forEach((buffer, index) => {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);
      doc.addFileToVFS(index === 0 ? 'NotoSans-Regular.ttf' : 'NotoSans-Bold.ttf', base64);
    });
    // Register all styles under the single NotoSans family so autoTable never falls back to Times.
    doc.addFont('NotoSans-Regular.ttf', FONT_FAMILY, 'normal');
    doc.addFont('NotoSans-Bold.ttf', FONT_FAMILY, 'bold');
    doc.addFont('NotoSans-Regular.ttf', FONT_FAMILY, 'italic');
    doc.addFont('NotoSans-Bold.ttf', FONT_FAMILY, 'bolditalic');
    return true;
  } catch {
    return false;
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
  const printable = blocks.filter(block => block.type !== 'dialogue' && block.type !== 'discovery');
  const hasManualOrder = printable.some(block => Number.isFinite(block.content?.pdf?.order));
  return printable.sort((a, b) => {
    if (hasManualOrder) {
      const aOrder = Number.isFinite(a.content?.pdf?.order) ? Number(a.content.pdf.order) : blockRank(a) * 1000;
      const bOrder = Number.isFinite(b.content?.pdf?.order) ? Number(b.content.pdf.order) : blockRank(b) * 1000;
      return aOrder - bOrder;
    }
    return blockRank(a) - blockRank(b);
  });
}

function lessonTypeLabel(type: string): string {
  return ({ grammaire: 'Grammaire', vocabulaire: 'Vocabulaire', fonction: 'Fonction', theme: 'Thème', prononciation: 'Prononciation' } as Record<string, string>)[type] || 'Leçon';
}

function isConjugationTable(content: any): boolean {
  const title = stripPdfMarkers(content?.title || '').toLowerCase();
  const label = stripPdfMarkers(content?.label || '').toLowerCase();
  const columns = (content?.columns || []).map((c: any) => stripPdfMarkers(c).toLowerCase()).join(' ');
  const rowLabels = (content?.rows || []).map((r: any) => stripPdfMarkers(r?.label || '').toLowerCase());
  const pronounSet = new Set(['io', 'tu', 'lui', 'lei', 'lui / lei', 'lui/lei', 'noi', 'voi', 'loro', 'esso', 'essa']);
  const pronounMatches = rowLabels.filter((row: string) => pronounSet.has(row.replace(/\s*\(.*?\)\s*/g, '').trim())).length;
  if (pronounMatches >= 3) return true;
  if (/conjug|terminaison|désinence|imperfetto|presente|passato|futuro|condizionale|congiuntivo|verbi|verbes/.test(`${title} ${label} ${columns}`)) {
    return true;
  }
  const cells = (content?.rows || []).flatMap((r: any) => (r?.cells || []).map((c: any) => stripPdfMarkers(c)));
  return cells.some((cell: string) => /^-(?:avo|avi|ava|avamo|avate|avano|evo|evi|eva|evamo|evate|evano|ivo|ivi|iva|ivamo|ivate|ivano|ato|uto|ito|endo|ando|o|i|a|e|iamo|ate|ete|ite|ono|ano)$/i.test(cell.trim()));
}

const CONJ_ENDING_PATTERN = /^(.{2,}?)(-?(?:avamo|avate|avano|evamo|evate|evano|ivamo|ivate|ivano|avo|avi|ava|evo|evi|eva|ivo|ivi|iva|iamo|ate|ete|ite|ato|uto|ito|endo|ando|ono|ano))$/i;

function splitConjugationEnding(value: string): { stem: string; ending: string } | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^-[\p{L}]+$/u.test(trimmed)) {
    return { stem: '', ending: trimmed };
  }
  const hyphenated = trimmed.match(/^(.+?)\s*[-+/]\s*([\p{L}]+)$/u);
  if (hyphenated) {
    return { stem: hyphenated[1], ending: hyphenated[2] };
  }
  if (!trimmed.includes(' ')) {
    const match = trimmed.match(CONJ_ENDING_PATTERN);
    if (match) {
      return { stem: match[1], ending: match[2] };
    }
  }
  return null;
}

type SectionPath = number[];

export interface LessonPdfSection {
  block: LessonBlock;
  path: SectionPath;
}

function isNumberedBlock(block: LessonBlock): boolean {
  if (block.type === 'dialogue' || block.type === 'discovery' || block.type === 'tip' || block.type === 'warning' || block.type === 'recap') return false;
  return !(block.type === 'key_value_list' && !block.content?.title);
}

function stripLeadingSectionNumber(value: unknown): string {
  return stripPdfMarkers(value).replace(/^\s*(?:\d+(?:\.\d+)*[.)]?|\(\d+(?:\.\d+)*\))\s+/, '').trim();
}

function sectionTitle(block: LessonBlock): string {
  const content = block.content || {};
  if (content.pdf?.title) return stripPdfMarkers(content.pdf.title);
  if (block.type === 'module') return stripPdfMarkers(content.title || 'Module');
  if (block.type === 'rules_table') return stripPdfMarkers(content.title || 'Tableau de synthèse');
  if (block.type === 'formula') return stripPdfMarkers(content.title || 'Formule générale');
  if (block.type === 'rule_cards') return stripPdfMarkers(content.title) || 'Règles d’emploi';
  if (block.type === 'exceptions') return stripPdfMarkers(content.title || 'Exceptions');
  if (block.type === 'vocab_cards' || block.type === 'chips') return stripPdfMarkers(content.title || (block.type === 'vocab_cards' ? 'Vocabulaire essentiel' : 'Expressions utiles'));
  if (block.type === 'example_list') return stripPdfMarkers(content.title || 'Exemples d’utilisation');
  if (block.type === 'steps_text') return stripPdfMarkers(content.title || 'Étapes à suivre');
  return stripPdfMarkers(content.title || 'Section');
}

function sectionNumber(path: SectionPath): string {
  return path.join('.');
}

type PdfHeadingConfig = { numbering?: 'auto' | 'none' | 'custom'; customNumber?: string; title?: string; includeHeading?: boolean };

function formatSectionHeading(path: SectionPath, title: string, config: PdfHeadingConfig = {}): string {
  const cleanTitle = stripLeadingSectionNumber(config.title || title);
  if (config.numbering === 'none') return cleanTitle;
  if (config.numbering === 'custom') return [String(config.customNumber || '').trim(), cleanTitle].filter(Boolean).join(' ');
  return `${sectionNumber(path)}${path.length === 1 ? '. ' : ' '}${cleanTitle}`;
}

export function formatPdfListPrefix(index: number, marker: 'number' | 'letter' | 'bullet' | 'none' = 'number'): string {
  if (marker === 'bullet') return '•';
  if (marker === 'none') return '';
  if (marker === 'letter') return `${String.fromCharCode(97 + (Math.max(0, index) % 26))})`;
  return `${Math.max(0, index) + 1}.`;
}

function getSectionHeading(block: LessonBlock, path: SectionPath, fallbackTitle: string): string {
  const config = (block.content?.pdf || {}) as PdfHeadingConfig;
  return config.includeHeading === false ? '' : formatSectionHeading(path, fallbackTitle, config);
}

function buildSectionPlan(blocks: LessonBlock[], parentPath: SectionPath = []): LessonPdfSection[] {
  const sections: LessonPdfSection[] = [];
  let localIndex = 0;
  for (const block of orderedCourseBlocks(blocks)) {
    if (!isNumberedBlock(block)) continue;
    const visibleHeading = block.content?.pdf?.includeHeading !== false;
    const path = visibleHeading ? [...parentPath, ++localIndex] : parentPath;
    if (visibleHeading) sections.push({ block, path });
    if (block.type === 'module') {
      sections.push(...buildSectionPlan(block.content?.blocks || [], path));
    }
  }
  return sections;
}

function containsRecap(blocks: LessonBlock[]): boolean {
  return blocks.some(block => block.type === 'recap' || (block.type === 'module' && containsRecap(block.content?.blocks || [])));
}

export function collectTocEntries(blocks: LessonBlock[]): string[] {
  const entries: string[] = [];
  for (const section of buildSectionPlan(blocks)) {
    const { block, path } = section;
    if (block.content?.pdf?.includeHeading !== false) entries.push(getSectionHeading(block, path, sectionTitle(block)));
    if (block.type === 'rule_cards') {
      (block.content?.cards || []).forEach((card: any, index: number) => {
        if (card.pdf?.includeHeading !== false) entries.push(formatSectionHeading([...path, index + 1], stripLeadingSectionNumber(card.title || 'Règle'), card.pdf || {}));
      });
    }
  }
  if (containsRecap(blocks)) entries.push('À retenir');
  return entries;
}

export interface MindMapPageLayout {
  orientation: 'landscape' | 'portrait';
  pageWidth: number;
  pageHeight: number;
  margin: number;
  maxWidth: number;
  maxHeight: number;
  imageX: number;
  imageY: number;
  imageWidth: number;
  imageHeight: number;
}

export function computeMindMapPageLayout(naturalWidth: number, naturalHeight: number): MindMapPageLayout {
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const orientation: 'landscape' | 'portrait' = safeH > safeW * 1.05 ? 'portrait' : 'landscape';
  const pageWidth = orientation === 'landscape' ? PAGE_HEIGHT : PAGE_WIDTH;
  const pageHeight = orientation === 'landscape' ? PAGE_WIDTH : PAGE_HEIGHT;
  const margin = 6;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;
  const scale = Math.min(maxWidth / safeW, maxHeight / safeH);
  const imageWidth = safeW * scale;
  const imageHeight = safeH * scale;
  const imageX = (pageWidth - imageWidth) / 2;
  const imageY = (pageHeight - imageHeight) / 2;
  return {
    orientation,
    pageWidth,
    pageHeight,
    margin,
    maxWidth,
    maxHeight,
    imageX,
    imageY,
    imageWidth,
    imageHeight
  };
}

export async function createLessonPdf(lesson: Lesson, options: LessonPdfOptions = {}): Promise<jsPDF> {
  const logo = options.logoDataUrl === undefined ? await loadBrandLogo() : null;
  const logoData = typeof options.logoDataUrl === 'string' ? { data: options.logoDataUrl, width: 1, height: 1 } : logo;
  const avatar = options.avatarDataUrl === undefined ? await loadProfileAvatar(options.avatarUrl) : null;
  const avatarData = typeof options.avatarDataUrl === 'string' ? { data: options.avatarDataUrl, width: 1, height: 1 } : avatar;
  const mindMap = options.mindMapDataUrl === undefined
    ? (lesson.mind_map_url ? await loadImageAsPng(lesson.mind_map_url, false, true) : null)
    : (options.mindMapDataUrl ? await loadImageAsPng(options.mindMapDataUrl, false, true) : null);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
  const hasNotoSans = await addEmbeddedFonts(doc);
  const activeFont = hasNotoSans ? FONT_FAMILY : 'helvetica';

  doc.setProperties({ title: `${lesson.title_it} — PerckyLingua`, subject: lesson.title_fr, creator: 'PerckyLingua', keywords: 'italien, grammaire, leçon' });
  (doc as any).setLanguage?.('fr-FR');

  let y = TOP_CONTENT;
  const font = (bold = false) => doc.setFont(activeFont, bold ? 'bold' : 'normal');
  const measureText = (text: string, size: number, bold = false): number => {
    font(bold); doc.setFontSize(size); doc.setCharSpace(0);
    return doc.getTextWidth(text);
  };
  const wrapped = (text: unknown, width = CONTENT_WIDTH, size = 10.5, bold = false): string[] => {
    font(bold); doc.setFontSize(size); doc.setCharSpace(0);
    return doc.splitTextToSize(stripPdfMarkers(text), Math.max(10, width - 1)) as string[];
  };
  const pageBottom = FOOTER_Y - 5;
  const ensureSpace = (height: number) => {
    if (y + height > pageBottom) { doc.addPage(); y = TOP_CONTENT; }
  };
  const addPageBreak = () => { doc.addPage(); y = TOP_CONTENT; };

  const drawVectorArrow = (x: number, baselineY: number, size: number, color: [number, number, number]) => {
    const midY = baselineY - size * 0.11;
    const startX = x + 0.55;
    const endX = x + size * 0.41;
    const headLen = Math.max(0.9, size * 0.11);
    doc.setDrawColor(...color);
    doc.setLineWidth(0.42);
    doc.line(startX, midY, endX, midY);
    doc.line(endX - headLen, midY - headLen * 0.78, endX, midY);
    doc.line(endX - headLen, midY + headLen * 0.78, endX, midY);
  };

  const drawCalloutIcon = (
    kind: 'objectif' | 'conseil' | 'attention' | 'exception' | 'retenir' | 'exemple',
    cx: number,
    cy: number,
    color: [number, number, number]
  ) => {
    doc.setDrawColor(...color);
    doc.setFillColor(...color);
    doc.setLineWidth(0.38);
    if (kind === 'objectif') {
      doc.circle(cx, cy, 1.85, 'S');
      doc.circle(cx, cy, 0.75, 'F');
    } else if (kind === 'conseil') {
      doc.circle(cx, cy - 0.35, 1.35, 'S');
      doc.line(cx - 0.65, cy + 1.25, cx + 0.65, cy + 1.25);
      doc.line(cx - 0.45, cy + 1.75, cx + 0.45, cy + 1.75);
    } else if (kind === 'attention' || kind === 'exception') {
      doc.line(cx, cy - 1.85, cx - 1.85, cy + 1.45);
      doc.line(cx - 1.85, cy + 1.45, cx + 1.85, cy + 1.45);
      doc.line(cx + 1.85, cy + 1.45, cx, cy - 1.85);
      doc.line(cx, cy - 0.65, cx, cy + 0.45);
      doc.circle(cx, cy + 1.0, 0.28, 'F');
    } else if (kind === 'retenir') {
      doc.circle(cx, cy, 1.8, 'S');
      doc.line(cx - 0.85, cy + 0.05, cx - 0.2, cy + 0.75);
      doc.line(cx - 0.2, cy + 0.75, cx + 0.95, cy - 0.7);
    } else {
      doc.roundedRect(cx - 1.55, cy - 1.65, 3.1, 3.3, 0.5, 0.5, 'S');
      doc.line(cx - 0.85, cy - 0.45, cx + 0.85, cy - 0.45);
      doc.line(cx - 0.85, cy + 0.55, cx + 0.55, cy + 0.55);
    }
  };

  type WrappedPiece = { text: string; highlight: PdfHighlightKind; bold: boolean; width: number; isSpace: boolean; isArrow?: boolean };
  const wrapRichRuns = (runs: PdfRichRun[], width: number, size: number, baseBold: boolean): WrappedPiece[][] => {
    const maxWidth = Math.max(10, width - 1);
    const arrowWidth = size * 0.48;
    const tokens: Array<{ kind: 'space'; highlight: PdfHighlightKind } | { kind: 'cluster'; pieces: WrappedPiece[] }> = [];
    let cluster: WrappedPiece[] = [];
    const flushCluster = () => {
      if (cluster.length > 0) {
        tokens.push({ kind: 'cluster', pieces: cluster });
        cluster = [];
      }
    };

    for (const run of runs) {
      if (run.isArrow) {
        flushCluster();
        tokens.push({
          kind: 'cluster',
          pieces: [{ text: '→', highlight: 'none', bold: true, width: arrowWidth, isSpace: false, isArrow: true }]
        });
        continue;
      }
      const parts = run.text.match(/\S+|\s+/g) || [];
      for (const part of parts) {
        if (/^\s+$/.test(part)) {
          flushCluster();
          if (tokens.length > 0 && tokens[tokens.length - 1].kind !== 'space') {
            tokens.push({ kind: 'space', highlight: run.highlight });
          }
        } else {
          const pieceBold = baseBold || Boolean(run.bold) || run.highlight !== 'none';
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
          if (piece.isArrow) {
            lines.push([piece]);
            continue;
          }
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
    color: [number, number, number],
    boldColor?: [number, number, number]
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
      if (piece.isArrow) {
        drawVectorArrow(cursorX, baselineY, size, BRAND.slate);
      } else if (!piece.isSpace) {
        const textColor = piece.highlight === 'yellow'
          ? BRAND.highlightYellowInk
          : piece.highlight === 'green'
            ? BRAND.highlightGreenInk
            : (piece.bold && boldColor ? boldColor : color);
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
    opts: {
      bold?: boolean;
      color?: [number, number, number];
      boldColor?: [number, number, number];
      size?: number;
      indent?: number;
      width?: number;
      lineHeight?: number;
      bottomGap?: number;
      paragraphGap?: number;
      titleFirstLine?: boolean;
      bullet?: boolean;
      keyPrefix?: string;
      accentBarColor?: [number, number, number];
      cardBgColor?: [number, number, number];
    } = {}
  ) => {
    const paragraphs = parsePdfRichParagraphs(text);
    if (!paragraphs.length) return;
    if (opts.keyPrefix?.trim()) {
      const prefixRuns = parsePdfRichParagraphs(`${opts.keyPrefix.trim()} : `)[0] || [];
      paragraphs[0] = [
        ...prefixRuns.map(run => ({ ...run, bold: true })),
        ...paragraphs[0]
      ];
    }
    const size = opts.size || 10.5;
    const lineHeight = opts.lineHeight || size * 0.50; // ~1.45-1.5x leading for 10.5pt
    const indent = opts.indent || 0;
    const innerPadLeft = opts.cardBgColor ? 5 : opts.accentBarColor ? 4.5 : 0;
    const innerPadRight = opts.cardBgColor ? 4.5 : 0;
    const x = MARGIN + indent + innerPadLeft;
    const width = (opts.width ?? (CONTENT_WIDTH - indent)) - innerPadLeft - innerPadRight;
    const paragraphGap = opts.paragraphGap ?? 2.6;
    const bottomGap = opts.bottomGap ?? 3.5;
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
    const boxWidth = opts.width ?? (CONTENT_WIDTH - indent);
    const boxX = MARGIN + indent;

    if (opts.cardBgColor && totalLines <= 12) {
      const boxHeight = 5.5 + totalLines * lineHeight + totalEmpty * paragraphGap;
      ensureSpace(boxHeight + bottomGap);
      doc.setFillColor(...opts.cardBgColor);
      doc.roundedRect(boxX, y - 2.5, boxWidth, boxHeight, 1.8, 1.8, 'F');
      if (opts.accentBarColor) {
        doc.setFillColor(...opts.accentBarColor);
        doc.rect(boxX, y - 2.5, 1.35, boxHeight, 'F');
      }
      y += 2;
      for (const block of wrappedParagraphs) {
        if (block.empty) { y += paragraphGap; continue; }
        const lineColor = block.isHeadingLine ? BRAND.navy : color;
        for (const line of block.lines) {
          drawWrappedRichLine(line, x, y, size, lineColor, opts.boldColor);
          y += lineHeight;
        }
      }
      y += bottomGap + 1.5;
      return;
    }

    if (totalLines <= 4) {
      ensureSpace(totalLines * lineHeight + totalEmpty * paragraphGap + bottomGap);
    }

    let bulletDrawn = false;
    for (const block of wrappedParagraphs) {
      if (block.empty) {
        if (y > TOP_CONTENT) {
          if (y + paragraphGap > pageBottom) {
            doc.addPage();
            y = TOP_CONTENT;
          } else {
            if (opts.accentBarColor) {
              doc.setFillColor(...opts.accentBarColor);
              doc.rect(boxX, y - lineHeight + 1.8, 1.2, paragraphGap + 1, 'F');
            }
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
        if (opts.cardBgColor) {
          doc.setFillColor(...opts.cardBgColor);
          doc.rect(boxX, y - size * 0.36, boxWidth, lineHeight + 0.3, 'F');
        }
        if (opts.accentBarColor) {
          doc.setFillColor(...opts.accentBarColor);
          doc.rect(boxX, y - size * 0.36, 1.35, lineHeight + 0.3, 'F');
        }
        if (opts.bullet && !bulletDrawn) {
          const dotX = Math.max(MARGIN + 2, x - 3.2);
          doc.setFillColor(...BRAND.muted);
          doc.circle(dotX, y - size * 0.11, 0.55, 'F');
          bulletDrawn = true;
        }
        drawWrappedRichLine(line, x, y, size, lineColor, opts.boldColor);
        y += lineHeight;
      }
    }
    y += bottomGap;
  };

  const addParagraph = (text: unknown, opts: { bold?: boolean; color?: [number, number, number]; size?: number; indent?: number; italic?: boolean } = {}) => {
    if (text === undefined || text === null || String(text).trim() === '') return;
    addRichParagraph(text, opts);
  };

  const addHeading = (title: string, level = 1, minFollowingSpace?: number) => {
    if (!title?.trim()) return;
    const size = level === 1 ? 16 : 13;
    const lineHeight = level === 1 ? 6.2 : 5.2;
    const lines = wrapped(title, CONTENT_WIDTH, size, true);
    const topSpace = y > TOP_CONTENT + 2 ? (level === 1 ? 5.5 : 3.5) : 0;
    const bottomSpace = level === 1 ? 2.5 : 2.0;
    const guardFollow = minFollowingSpace ?? (level === 1 ? 24 : 18);
    // break-after: avoid — guarantee heading + its opening block stay together.
    ensureSpace(topSpace + lines.length * lineHeight + bottomSpace + guardFollow);
    if (y > TOP_CONTENT + 2) y += topSpace;
    font(true);
    doc.setFontSize(size);
    doc.setTextColor(...(level === 1 ? BRAND.navy : BRAND.ink));
    doc.text(lines, MARGIN, y);
    y += lines.length * lineHeight + bottomSpace;
  };

  const addSection = (title: string, level = 1, minFollowingSpace?: number) => addHeading(title, level, minFollowingSpace);

  const addCallout = (
    title: string,
    text: unknown,
    kind: 'objectif' | 'conseil' | 'attention' | 'exception' | 'retenir' | 'exemple' = 'conseil',
    opts: { bold?: boolean; size?: number; textColor?: [number, number, number] } = {}
  ) => {
    if (!text) return;
    const palette = {
      objectif: { fill: BRAND.blueSoft, accent: BRAND.blue },
      conseil: { fill: BRAND.greenSoft, accent: BRAND.green },
      attention: { fill: BRAND.redSoft, accent: BRAND.red },
      exception: { fill: BRAND.redSoft, accent: BRAND.red },
      retenir: { fill: BRAND.amberSoft, accent: BRAND.amber },
      exemple: { fill: BRAND.slateSoft, accent: BRAND.slate }
    }[kind];

    const bodySize = opts.size || 10.2;
    const lineHeight = bodySize * 0.49;
    const paragraphs = parsePdfRichParagraphs(text).filter(p => p.length > 0);
    const lines = paragraphs.flatMap(p => wrapRichRuns(p, CONTENT_WIDTH - 14, bodySize, Boolean(opts.bold)));
    if (!lines.length) return;

    const paddingTop = 4.2;
    const titleBlockH = 5.4;
    const paddingBottom = 3.2;
    const height = paddingTop + titleBlockH + lines.length * lineHeight + paddingBottom;
    ensureSpace(height + 5.5);

    doc.setFillColor(...palette.fill);
    doc.setDrawColor(...palette.accent);
    doc.setLineWidth(0.3);
    if (kind === 'exception') doc.setLineDashPattern([1.2, 1.2], 0);
    doc.roundedRect(MARGIN, y - 1, CONTENT_WIDTH, height, 2.0, 2.0, 'FD');
    doc.setLineDashPattern([], 0);
    doc.setFillColor(...palette.accent);
    doc.rect(MARGIN, y - 1, 1.5, height, 'F');

    drawCalloutIcon(kind, MARGIN + 6.4, y + 3.4, palette.accent);
    font(true);
    doc.setFontSize(8.5);
    doc.setTextColor(...palette.accent);
    doc.text(stripPdfMarkers(title).toUpperCase(), MARGIN + 10.2, y + 4.3);

    const bodyColor = opts.textColor || BRAND.ink;
    lines.forEach((line, index) => {
      drawWrappedRichLine(line, MARGIN + 5.5, y + 4.3 + titleBlockH + index * lineHeight, bodySize, bodyColor);
    });
    y += height + 5.0;
  };

  const addRecap = (bullets: string[], model?: any) => {
    const cleanBullets = bullets.filter(Boolean);
    const items = cleanBullets.map(point => parsePdfRichParagraphs(point).filter(p => p.length > 0).flatMap(p => wrapRichRuns(p, CONTENT_WIDTH - 16, 10.2, false)));
    const lineHeight = 4.9;
    const height = 13 + items.reduce((sum, lines) => sum + Math.max(1, lines.length) * lineHeight + 1.8, 0);
    ensureSpace(height + 5.5);

    doc.setFillColor(...BRAND.amberSoft);
    doc.setDrawColor(...BRAND.amber);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN, y - 1, CONTENT_WIDTH, height, 2.0, 2.0, 'FD');
    doc.setFillColor(...BRAND.amber);
    doc.rect(MARGIN, y - 1, 1.5, height, 'F');

    drawCalloutIcon('retenir', MARGIN + 6.4, y + 3.4, BRAND.amber);
    font(true);
    doc.setFontSize(8.5);
    doc.setTextColor(...BRAND.amber);
    doc.text('À RETENIR', MARGIN + 10.2, y + 4.3);

    let itemY = y + 10.3;
    items.forEach(lines => {
      font(true); doc.setFontSize(10.5); doc.setTextColor(...BRAND.amber); doc.text('•', MARGIN + 5.5, itemY);
      lines.forEach(line => {
        drawWrappedRichLine(line, MARGIN + 10.5, itemY, 10.2, BRAND.ink);
        itemY += lineHeight;
      });
      itemY += 1.8;
    });
    y += height + 5.0;

    if (model?.it) {
      addCallout('Exemple modèle', model.it, 'exemple', {
        bold: false,
        size: 10.6,
        textColor: BRAND.ink
      });
    }
  };

  const addDialogue = (lines: any[]) => {
    if (!lines?.length) return;
    addSection('Dialogue de départ', 1);
    lines.forEach((line: any) => {
      const itParagraphs = parsePdfRichParagraphs(line.it || '').filter(p => p.length > 0);
      const itLines = itParagraphs.flatMap(p => wrapRichRuns(p, CONTENT_WIDTH * 0.57, 10.5, true));
      const frLines = wrapped(line.fr || '', CONTENT_WIDTH * 0.35, 9.5);
      const h = Math.max(itLines.length * 5.0, frLines.length * 4.5) + 4.5;
      ensureSpace(h);
      font(true); doc.setFontSize(8.5); doc.setTextColor(...BRAND.muted); doc.text(stripPdfMarkers(line.speaker || '—'), MARGIN, y);
      itLines.forEach((richLine, index) => {
        drawWrappedRichLine(richLine, MARGIN + 18, y + index * 5.0, 10.5, BRAND.blue);
      });
      font(false); doc.setFontSize(9.5); doc.setTextColor(...BRAND.muted); doc.text(frLines, MARGIN + CONTENT_WIDTH * 0.62, y);
      y += h + 2;
    });
  };

  const addExample = (italian: unknown, keyPrefix?: string) => {
    if (italian === undefined || italian === null || String(italian).trim() === '') return;
    const raw = String(italian);
    const isLongPassage = raw.includes('\n') || raw.length > 140;
    addRichParagraph(italian, {
      bold: false,
      color: BRAND.ink,
      boldColor: BRAND.navy,
      size: 10.2,
      indent: 7,
      lineHeight: 5.0,
      bottomGap: isLongPassage ? 4.2 : 2.2,
      paragraphGap: 2.6,
      titleFirstLine: isLongPassage,
      bullet: !isLongPassage,
      keyPrefix
    });
  };

  const addVocabTable = (items: any[], title: string) => {
    if (!items?.length) return;
    const useFourColumns = items.length > 14;
    const estRows = useFourColumns ? Math.ceil(items.length / 2) : items.length;
    const estimatedHeight = 10 + estRows * 8;
    const isSmallTable = estRows <= 8 && estimatedHeight <= pageBottom - TOP_CONTENT - 8;
    if (title) addSection(title, 1, isSmallTable ? estimatedHeight : 24);

    if (!useFourColumns) {
      autoTable(doc, {
        startY: y,
        head: [['Italien', 'Français']],
        body: items.map(item => [stripMarkersKeepArrows(item.it), stripMarkersKeepArrows(item.fr)]),
        theme: 'plain',
        margin: { top: TOP_CONTENT, left: MARGIN, right: MARGIN, bottom: BOTTOM_MARGIN + 5 },
        pageBreak: 'auto',
        rowPageBreak: 'avoid',
        showHead: 'everyPage',
        styles: {
          font: activeFont,
          fontStyle: 'normal',
          fontSize: 10,
          cellPadding: { top: 2.6, right: 3, bottom: 2.6, left: 3 },
          textColor: BRAND.ink,
          lineColor: BRAND.line,
          lineWidth: { top: 0, right: 0, bottom: 0.25, left: 0 }
        },
        headStyles: {
          font: activeFont,
          fontStyle: 'bold',
          fontSize: 10,
          fillColor: BRAND.navy,
          textColor: [255, 255, 255],
          lineWidth: 0,
          cellPadding: { top: 3, right: 3, bottom: 3, left: 3 }
        },
        alternateRowStyles: { fillColor: BRAND.rowAlt },
        columnStyles: {
          0: { font: activeFont, fontStyle: 'bold', textColor: BRAND.navy, cellWidth: CONTENT_WIDTH * 0.5 },
          1: { font: activeFont, fontStyle: 'normal', textColor: BRAND.muted, cellWidth: CONTENT_WIDTH * 0.5 }
        },
        didDrawPage: () => { y = TOP_CONTENT; }
      });
      y = (doc as any).lastAutoTable.finalY + 6.5;
      return;
    }

    // Long vocabulary list (e.g. mestieri): 2 columns of pairs [Italien | Français | Italien | Français]
    const groupedBody: any[] = [];
    const hasCategories = items.some(item => item.category || item.theme || item.group);
    if (hasCategories) {
      let currentGroup = '';
      let buffer: any[] = [];
      const flushBuffer = () => {
        for (let i = 0; i < buffer.length; i += 2) {
          const left = buffer[i];
          const right = buffer[i + 1];
          groupedBody.push([
            stripMarkersKeepArrows(left.it),
            stripMarkersKeepArrows(left.fr),
            right ? stripMarkersKeepArrows(right.it) : '',
            right ? stripMarkersKeepArrows(right.fr) : ''
          ]);
        }
        buffer = [];
      };
      for (const item of items) {
        const groupName = stripPdfMarkers(item.category || item.theme || item.group || 'Autres');
        if (groupName !== currentGroup) {
          flushBuffer();
          currentGroup = groupName;
          groupedBody.push([{
            content: groupName.toUpperCase(),
            colSpan: 4,
            styles: { font: activeFont, fontStyle: 'bold', fontSize: 9, fillColor: BRAND.blueSoft, textColor: BRAND.blue, cellPadding: { top: 2.4, right: 3, bottom: 2.4, left: 3 } }
          }]);
        }
        buffer.push(item);
      }
      flushBuffer();
    } else {
      for (let i = 0; i < items.length; i += 2) {
        const left = items[i];
        const right = items[i + 1];
        groupedBody.push([
          stripMarkersKeepArrows(left.it),
          stripMarkersKeepArrows(left.fr),
          right ? stripMarkersKeepArrows(right.it) : '',
          right ? stripMarkersKeepArrows(right.fr) : ''
        ]);
      }
    }

    const colW = CONTENT_WIDTH / 4;
    autoTable(doc, {
      startY: y,
      head: [['Italien', 'Français', 'Italien', 'Français']],
      body: groupedBody,
      theme: 'plain',
      margin: { top: TOP_CONTENT, left: MARGIN, right: MARGIN, bottom: BOTTOM_MARGIN + 5 },
      pageBreak: 'auto',
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      styles: {
        font: activeFont,
        fontStyle: 'normal',
        fontSize: 9.6,
        cellPadding: { top: 2.4, right: 2.4, bottom: 2.4, left: 2.4 },
        textColor: BRAND.ink,
        lineColor: BRAND.line,
        lineWidth: { top: 0, right: 0, bottom: 0.22, left: 0 }
      },
      headStyles: {
        font: activeFont,
        fontStyle: 'bold',
        fontSize: 9.6,
        fillColor: BRAND.navy,
        textColor: [255, 255, 255],
        lineWidth: 0,
        cellPadding: { top: 2.8, right: 2.4, bottom: 2.8, left: 2.4 }
      },
      alternateRowStyles: { fillColor: BRAND.rowAlt },
      columnStyles: {
        0: { font: activeFont, fontStyle: 'bold', textColor: BRAND.navy, cellWidth: colW },
        1: { font: activeFont, fontStyle: 'normal', textColor: BRAND.muted, cellWidth: colW },
        2: { font: activeFont, fontStyle: 'bold', textColor: BRAND.navy, cellWidth: colW },
        3: { font: activeFont, fontStyle: 'normal', textColor: BRAND.muted, cellWidth: colW }
      },
      didDrawCell: data => {
        if (data.section === 'body' && data.column.index === 2 && (data.cell.raw as any)?.colSpan !== 4) {
          doc.setDrawColor(...BRAND.line);
          doc.setLineWidth(0.35);
          doc.line(data.cell.x, data.cell.y, data.cell.x, data.cell.y + data.cell.height);
        }
      },
      didDrawPage: () => { y = TOP_CONTENT; }
    });
    y = (doc as any).lastAutoTable.finalY + 6.5;
  };

  const addRulesTable = (content: any, sectionHeading?: string) => {
    const columns: string[] = content.columns || [];
    const rows = content.rows || [];
    if (!rows.length) {
      if (sectionHeading) addSection(sectionHeading, 1);
      return;
    }
    const conjugationMode = isConjugationTable(content);
    const estimatedHeight = 10 + rows.length * 8;
    const isSmallTable = rows.length <= 8 && estimatedHeight <= pageBottom - TOP_CONTENT - 8;
    if (sectionHeading) {
      addSection(sectionHeading, 1, isSmallTable ? estimatedHeight : 24);
    } else if (isSmallTable) {
      ensureSpace(estimatedHeight);
    }

    autoTable(doc, {
      startY: y,
      head: [[stripMarkersKeepArrows(content.label || ''), ...columns.map(stripMarkersKeepArrows)]],
      body: rows.map((row: any) => [stripMarkersKeepArrows(row.label || ''), ...(row.cells || []).map(stripMarkersKeepArrows)]),
      theme: 'plain',
      margin: { top: TOP_CONTENT, left: MARGIN, right: MARGIN, bottom: BOTTOM_MARGIN + 5 },
      pageBreak: 'auto',
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      styles: {
        font: activeFont,
        fontStyle: 'normal',
        fontSize: 10,
        cellPadding: { top: 2.6, right: 2.8, bottom: 2.6, left: 2.8 },
        textColor: BRAND.ink,
        lineColor: BRAND.line,
        lineWidth: { top: 0, right: 0, bottom: 0.25, left: 0 }
      },
      headStyles: {
        font: activeFont,
        fontStyle: 'bold',
        fontSize: 10,
        fillColor: BRAND.navy,
        textColor: [255, 255, 255],
        lineWidth: 0,
        cellPadding: { top: 3, right: 2.8, bottom: 3, left: 2.8 }
      },
      alternateRowStyles: { fillColor: conjugationMode ? BRAND.conjAlt : BRAND.rowAlt },
      columnStyles: {
        0: { font: activeFont, fontStyle: 'bold', textColor: BRAND.navy }
      },
      willDrawCell: data => {
        if (!conjugationMode || data.section !== 'body' || data.column.index === 0) return;
        const text = String(data.cell.text?.[0] || '');
        if (data.cell.text.length === 1 && splitConjugationEnding(text)) {
          data.cell.text = [''];
        }
      },
      didDrawCell: data => {
        if (!conjugationMode || data.section !== 'body' || data.column.index === 0) return;
        const rawText = stripMarkersKeepArrows(data.cell.raw ?? '');
        const split = splitConjugationEnding(rawText);
        if (!split) return;

        const padLeft = typeof data.cell.styles.cellPadding === 'object' ? (data.cell.styles.cellPadding as any).left || 2.8 : 2.8;
        const textX = data.cell.x + padLeft;
        const baselineY = data.cell.y + data.cell.height / 2 + 1.15;
        let cursorX = textX;

        if (split.stem) {
          font(false);
          doc.setFontSize(10);
          doc.setCharSpace(0);
          doc.setTextColor(...BRAND.ink);
          doc.text(split.stem, cursorX, baselineY);
          cursorX += doc.getTextWidth(split.stem);
        }

        font(true);
        doc.setFontSize(10);
        doc.setCharSpace(0);
        doc.setTextColor(...BRAND.blue);
        doc.text(split.ending, cursorX, baselineY);
      },
      didDrawPage: () => { y = TOP_CONTENT; }
    });
    y = (doc as any).lastAutoTable.finalY + 6.5;
  };

  const addFormula = (formula: any) => {
    if (formula.label) addParagraph(formula.label, { bold: true, color: BRAND.navy, size: 10.5 });
    const parts = formula.parts || [];
    const formulaPadding = 4;
    ensureSpace(14);
    doc.setFillColor(...BRAND.slateSoft);
    doc.setDrawColor(...BRAND.slate);
    doc.setLineWidth(0.25);
    doc.roundedRect(MARGIN, y - 2, CONTENT_WIDTH, 11, 1.8, 1.8, 'FD');
    doc.setFillColor(...BRAND.slate);
    doc.rect(MARGIN, y - 2, 1.4, 11, 'F');

    let x = MARGIN + formulaPadding + 1;
    const formulaY = y + 4.8;
    parts.forEach((part: any) => {
      const rawText = normalizeInlinePdfChars(String(part.text || part.hint || '')).trim();
      if (!rawText) return;
      if (/^[→⇒⟶➜]$/.test(rawText)) {
        drawVectorArrow(x, formulaY, 12.5, BRAND.blue);
        x += 6.5;
        return;
      }
      const text = stripPdfMarkers(rawText);
      if (!text) return;
      const color = part.kind === 'slot' ? BRAND.green : part.kind === 'operator' ? BRAND.muted : BRAND.orange;
      font(true); doc.setFontSize(12.5); doc.setTextColor(...color); doc.text(text, x, formulaY);
      x += doc.getTextWidth(text) + 3.8;
    });
    y += 13;
    (formula.examples || []).forEach((example: any) => addExample(example.it));
  };

  const addDiscoveries = (block: any) => {
    addPageBreak(); addSection('Mes découvertes', 1);
    addParagraph('Avant de lire la règle, note ce que tu observes dans le dialogue. Utilise tes mots : il n’y a pas une seule formulation attendue.', { size: 10.5 });
    const steps = block?.content?.steps || [];
    steps.slice(0, 6).forEach((step: any, index: number) => {
      ensureSpace(25); font(true); doc.setFontSize(10); doc.setTextColor(...BRAND.navy); doc.text(`${index + 1}. ${stripPdfMarkers(step.prompt || 'Qu’observes-tu ?')}`, MARGIN, y);
      for (let line = 0; line < 3; line += 1) { doc.setDrawColor(...BRAND.line); doc.setLineWidth(0.25); doc.line(MARGIN, y + 7 + line * 6, PAGE_WIDTH - MARGIN, y + 7 + line * 6); }
      y += 27;
    });
  };

  const addMiniSommaire = (entries: string[]) => {
    if (!entries.length) return;
    const half = Math.ceil(entries.length / 2);
    const leftEntries = entries.slice(0, half);
    const rightEntries = entries.slice(half);
    const colWidth = (CONTENT_WIDTH - 14) / 2;
    const wrappedLeft = leftEntries.map(item => wrapped(item, colWidth, 9.5, false));
    const wrappedRight = rightEntries.map(item => wrapped(item, colWidth, 9.5, false));
    const leftHeight = wrappedLeft.reduce((sum, l) => sum + l.length * 4.2 + 1.2, 0);
    const rightHeight = wrappedRight.reduce((sum, l) => sum + l.length * 4.2 + 1.2, 0);
    const boxHeight = 11 + Math.max(leftHeight, rightHeight);
    ensureSpace(boxHeight + 5);

    doc.setFillColor(...BRAND.rowAlt);
    doc.setDrawColor(...BRAND.line);
    doc.setLineWidth(0.35);
    doc.roundedRect(MARGIN, y - 1, CONTENT_WIDTH, boxHeight, 2.0, 2.0, 'FD');
    font(true);
    doc.setFontSize(8.5);
    doc.setTextColor(...BRAND.navy);
    doc.text('SOMMAIRE DE LA FICHE', MARGIN + 5, y + 4.2);

    let ly = y + 9.5;
    wrappedLeft.forEach(lines => {
      font(false); doc.setFontSize(9.5); doc.setTextColor(...BRAND.ink);
      doc.text(lines, MARGIN + 5, ly);
      ly += lines.length * 4.2 + 1.2;
    });

    let ry = y + 9.5;
    wrappedRight.forEach(lines => {
      font(false); doc.setFontSize(9.5); doc.setTextColor(...BRAND.ink);
      doc.text(lines, MARGIN + 9 + colWidth, ry);
      ry += lines.length * 4.2 + 1.2;
    });

    y += boxHeight + 5.5;
  };

  const renderBlock = (block: LessonBlock, path: SectionPath) => {
    const content = block.content || {};
    if (block.type === 'dialogue') { addDialogue(content.lines || []); return; }
    if (block.type === 'discovery') { addDiscoveries(block); return; }
    if (block.type === 'recap') { addRecap(content.bullets || [], content.model); return; }
    if (block.type === 'tip' || block.type === 'warning') {
      addCallout(block.type === 'tip' ? 'Conseil' : 'Attention', content.text, block.type === 'tip' ? 'conseil' : 'attention');
      return;
    }
    if (block.type === 'key_value_list' && !content.title) {
      (content.rows || []).forEach((row: any) => addExample(row.it || '', row.key || ''));
      return;
    }
    const heading = getSectionHeading(block, path, sectionTitle(block));
    if (block.type === 'module') {
      if (heading) addSection(heading, 1);
      renderCourseBlocks(content.blocks || [], path);
      return;
    }
    if (block.type === 'rules_table') { addRulesTable(content, heading); return; }
    if (block.type === 'formula') { if (heading) addSection(heading, 1); (content.formulas || []).forEach(addFormula); return; }
    if (block.type === 'rule_cards') {
      if (heading) addSection(heading, 1);
      (content.cards || []).forEach((card: any, index: number) => {
        if (card.pdf?.includeHeading !== false) addSection(formatSectionHeading([...path, index + 1], stripLeadingSectionNumber(card.title || 'Règle'), card.pdf || {}), 2);
        addParagraph(card.text);
        (card.examples || []).forEach((example: any) => addExample(example.it));
      });
      return;
    }
    if (block.type === 'exceptions') {
      if (heading) addSection(heading, 1);
      (content.items || []).forEach((item: any) => {
        addCallout(
          item.rule || 'Exception',
          `${item.explanation || ''}${item.examples?.length ? ` ${item.examples.map((e: any) => e.it).join(' · ')}` : ''}`,
          'exception'
        );
      });
      return;
    }
    if (block.type === 'vocab_cards' || block.type === 'chips') {
      addVocabTable(content.items || [], heading);
      return;
    }
    if (block.type === 'example_list') {
      if (heading) addSection(heading, 1);
      (content.examples || []).forEach((example: any) => addExample(example.it));
      return;
    }
    if (block.type === 'steps_text') {
      if (heading) addSection(heading, 1);
      const listCounters: number[] = [];
      (content.steps || []).forEach((step: any) => {
        const level = Math.min(3, Math.max(0, Number(step.pdfLevel) || 0));
        listCounters.length = level + 1;
        listCounters[level] = (listCounters[level] || 0) + 1;
        const marker = step.pdfMarker || 'number';
        const prefix = formatPdfListPrefix(listCounters[level] - 1, marker);
        addParagraph(`${prefix ? prefix + ' ' : ''}${step.title ? stripLeadingSectionNumber(step.title) : step.it || ''}`, { bold: true, color: BRAND.navy, indent: level * 5 });
        if (step.it && step.title) addExample(step.it);
      });
      return;
    }
    if (block.type === 'key_value_list') {
      if (heading) addSection(heading, 1);
      (content.rows || []).forEach((row: any) => addExample(row.it || '', row.key || ''));
    }
  };

  function renderCourseBlocks(blocks: LessonBlock[], parentPath: SectionPath = []): void {
    let localIndex = 0;
    for (const block of orderedCourseBlocks(blocks)) {
      if (isNumberedBlock(block) && block.content?.pdf?.includeHeading !== false) {
        renderBlock(block, [...parentPath, ++localIndex]);
      } else {
        renderBlock(block, parentPath);
      }
    }
  }

  // Page 1 — En-tête épuré, objectif, mini-sommaire et démarrage direct du contenu.
  const orderedBlocks = orderedCourseBlocks(lesson.blocks || []);
  const titleLines = wrapped(lesson.title_it || 'Leçon d’italien', CONTENT_WIDTH - 26, 24, true);
  const subtitleLines = wrapped(lesson.title_fr || '', CONTENT_WIDTH - 26, 12);
  font(true); doc.setFontSize(24); doc.setTextColor(...BRAND.navy); doc.text(titleLines, MARGIN, y);
  y += titleLines.length * 9.2 + 0.5;
  font(false); doc.setFontSize(12); doc.setTextColor(...BRAND.muted);
  if (subtitleLines.length) {
    doc.text(subtitleLines, MARGIN, y);
    y += subtitleLines.length * 5.2 + 2.5;
  } else {
    y += 2;
  }
  font(true); doc.setFontSize(8.5); doc.setTextColor(...BRAND.blue);
  doc.text(`${lessonTypeLabel(lesson.type).toUpperCase()}  ·  ${lesson.level}  ·  ${lesson.duration_min} MIN`, MARGIN, y);
  y += 6.5;

  if (lesson.objective) addCallout('Objectif', lesson.objective, 'objectif');
  addMiniSommaire(collectTocEntries(orderedBlocks));

  // Les blocs dialogue/discovery restent interactifs dans l’application, mais ne sont pas imprimés.
  renderCourseBlocks(orderedBlocks);
  if (y <= TOP_CONTENT + 5) addParagraph('Le contenu pédagogique de cette leçon sera bientôt disponible.');

  let mindMapPage: number | null = null;
  if (mindMap) {
    // Page dédiée (paysage ou portrait selon le ratio de l'image) sans titre ni en-tête : la carte mentale occupe toute la page.
    const layout = computeMindMapPageLayout(mindMap.width, mindMap.height);
    doc.addPage('a4', layout.orientation);
    mindMapPage = doc.getNumberOfPages();
    doc.addImage(
      mindMap.data,
      'PNG',
      layout.imageX,
      layout.imageY,
      layout.imageWidth,
      layout.imageHeight,
      undefined,
      'FAST'
    );
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    if (page === mindMapPage) continue;
    doc.setDrawColor(...BRAND.line); doc.setLineWidth(0.35); doc.line(MARGIN, 16.5, PAGE_WIDTH - MARGIN, 16.5);
    font(true); doc.setFontSize(8.2); doc.setTextColor(...BRAND.navy);
    doc.text(`Leçon ${(lesson.sort_order || 0) + 1} · ${stripPdfMarkers(lesson.title_it)}`, MARGIN, 11.5);
    if (logoData && page === 1) {
      const ratio = logoData.width / Math.max(1, logoData.height);
      const w = ratio >= 1 ? 12 : 12 * ratio;
      const h = ratio >= 1 ? 12 / ratio : 12;
      doc.addImage(logoData.data, 'PNG', PAGE_WIDTH - MARGIN - w, 3.8, w, h, undefined, 'FAST');
    }
    if (avatarData && page === 1) {
      doc.addImage(avatarData.data, 'PNG', PAGE_WIDTH - MARGIN - 16, 18.5, 7.5, 7.5, undefined, 'FAST');
      font(false); doc.setFontSize(7.2); doc.setTextColor(...BRAND.muted);
      doc.text(stripPdfMarkers(options.displayName || 'Mon profil'), PAGE_WIDTH - MARGIN - 18, 23.5, { align: 'right' });
    }
    doc.setDrawColor(...BRAND.line); doc.setLineWidth(0.35); doc.line(MARGIN, FOOTER_Y, PAGE_WIDTH - MARGIN, FOOTER_Y);
    font(false); doc.setFontSize(8); doc.setTextColor(...BRAND.muted);
    doc.text('PerckyLingua  ·  Apprendre l’italien, pas à pas', MARGIN, FOOTER_Y + 5.5);
    doc.text(`Page ${page} sur ${pageCount}`, PAGE_WIDTH - MARGIN, FOOTER_Y + 5.5, { align: 'right' });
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
