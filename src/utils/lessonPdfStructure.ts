import type { LessonBlock } from '../types/lessons';

export type PdfNumberingMode = 'auto' | 'none' | 'custom';
export type PdfListMarker = 'number' | 'letter' | 'bullet' | 'none';

export interface PdfHeadingConfig {
  numbering?: PdfNumberingMode;
  customNumber?: string;
  title?: string;
  includeHeading?: boolean;
  order?: number;
  level?: number;
}

export interface ComputedListStep {
  index: number;
  step: any;
  level: number;
  marker: PdfListMarker;
  prefix: string;
  titleText: string;
  exampleText: string;
}

export interface ComputedRuleCardNode {
  index: number;
  card: any;
  relLevel: number;
  effectiveRelLevel: number;
  pdfPath: number[];
  isVisible: boolean;
  numbering: PdfNumberingMode;
  customNumber: string;
  titleText: string;
  computedNumberLabel: string;
  computedHeading: string;
}

export interface PdfStructureNode {
  id: string;
  block: LessonBlock;
  path: number[];
  depth: number;
  relLevel: number;
  effectiveRelLevel: number;
  pdfPath: number[];
  headingIndex: number;
  siblingCount: number;
  isVisible: boolean;
  numbering: PdfNumberingMode;
  customNumber: string;
  titleText: string;
  defaultTitle: string;
  computedNumberLabel: string;
  computedHeading: string;
  canOutdent: boolean;
  canIndent: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  previousSiblingIsSection: boolean;
  children: PdfStructureNode[];
  listSteps: ComputedListStep[];
  ruleCards: ComputedRuleCardNode[];
}

export function stripInlineHighlightMarkers(value: unknown): string {
  return String(value ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/==([^=\r\n]+)==/g, '$1')
    .replace(/\+\+([^+\r\n]+)\+\+/g, '$1')
    .replace(/==|\+\+/g, '')
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function stripLeadingSectionNumber(value: unknown): string {
  return stripInlineHighlightMarkers(value)
    .replace(/^\s*(?:\d+(?:\.\d+)*[.)]?|\(\d+(?:\.\d+)*\))\s+/, '')
    .trim();
}

export function pdfBlockRank(block: LessonBlock): number {
  const ranks: Record<string, number> = {
    vocab_cards: 1,
    chips: 1,
    rules_table: 2,
    formula: 3,
    rule_cards: 4,
    steps_text: 4,
    exceptions: 5,
    example_list: 6,
    key_value_list: 6,
    tip: 7,
    warning: 7,
    module: 9,
    recap: 100
  };
  return ranks[block.type] ?? 8;
}

export function isRecapBlock(block: LessonBlock): boolean {
  return block.type === 'recap';
}

export function orderedCourseEntries(blocks: LessonBlock[] = []): Array<{ block: LessonBlock; index: number }> {
  const entries = (Array.isArray(blocks) ? blocks : [])
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => block.type !== 'dialogue' && block.type !== 'discovery');
  const hasManualOrder = entries.some(({ block }) => Number.isFinite(block.content?.pdf?.order));
  return [...entries].sort((a, b) => {
    const aIsRecap = isRecapBlock(a.block) ? 1 : 0;
    const bIsRecap = isRecapBlock(b.block) ? 1 : 0;
    if (aIsRecap !== bIsRecap) return aIsRecap - bIsRecap;
    if (hasManualOrder) {
      const aOrder = Number.isFinite(a.block.content?.pdf?.order)
        ? Number(a.block.content.pdf.order)
        : pdfBlockRank(a.block) * 1000;
      const bOrder = Number.isFinite(b.block.content?.pdf?.order)
        ? Number(b.block.content.pdf.order)
        : pdfBlockRank(b.block) * 1000;
      return aOrder - bOrder;
    }
    return pdfBlockRank(a.block) - pdfBlockRank(b.block);
  });
}

export function pinRecapBlocksLast(blocks: LessonBlock[] = []): LessonBlock[] {
  if (!Array.isArray(blocks) || blocks.length === 0) return [];
  const hasManualOrder = blocks.some(block => Number.isFinite(block.content?.pdf?.order));
  const nonPrintable = blocks.filter(block => block.type === 'dialogue' || block.type === 'discovery');
  const courseBlocks = blocks.filter(block => block.type !== 'dialogue' && block.type !== 'discovery');
  const normalizedCourse = courseBlocks.map(block =>
    block.type === 'module' && Array.isArray(block.content?.blocks)
      ? { ...block, content: { ...block.content, blocks: pinRecapBlocksLast(block.content.blocks) } }
      : block
  );
  const regular = normalizedCourse.filter(block => !isRecapBlock(block));
  const recaps = normalizedCourse.filter(block => isRecapBlock(block));
  const combined = [...regular, ...recaps];
  const reordered = hasManualOrder
    ? combined.map((block, order) => withOrderMeta(block, order))
    : combined;
  return [...nonPrintable, ...reordered];
}

export function collectRecapBlocks(blocks: LessonBlock[] = []): LessonBlock[] {
  const ordered = orderedCourseEntries(blocks);
  const result: LessonBlock[] = [];
  for (const { block } of ordered) {
    if (isRecapBlock(block)) {
      result.push(block);
    } else if (block.type === 'module' && Array.isArray(block.content?.blocks)) {
      result.push(...collectRecapBlocks(block.content.blocks));
    }
  }
  return result;
}

export function isPdfHeadingBlock(block: LessonBlock): boolean {
  return (
    block.type !== 'dialogue' &&
    block.type !== 'discovery' &&
    block.type !== 'tip' &&
    block.type !== 'warning' &&
    block.type !== 'recap' &&
    !(block.type === 'key_value_list' && !block.content?.title)
  );
}

export function getDefaultSectionTitle(block: LessonBlock): string {
  const content = block.content || {};
  if (content.pdf?.title) return stripInlineHighlightMarkers(content.pdf.title);
  if (block.type === 'module') return stripInlineHighlightMarkers(content.title || 'Module');
  if (block.type === 'rules_table') return stripInlineHighlightMarkers(content.title || 'Tableau de synthèse');
  if (block.type === 'formula') return stripInlineHighlightMarkers(content.title || 'Formule générale');
  if (block.type === 'rule_cards') return stripInlineHighlightMarkers(content.title) || 'Règles d’emploi';
  if (block.type === 'exceptions') return stripInlineHighlightMarkers(content.title || 'Exceptions');
  if (block.type === 'vocab_cards' || block.type === 'chips') {
    return stripInlineHighlightMarkers(content.title || (block.type === 'vocab_cards' ? 'Vocabulaire essentiel' : 'Expressions utiles'));
  }
  if (block.type === 'example_list') return stripInlineHighlightMarkers(content.title || 'Exemples d’utilisation');
  if (block.type === 'steps_text') return stripInlineHighlightMarkers(content.title || 'Étapes à suivre');
  return stripInlineHighlightMarkers(content.title || 'Section');
}

export function formatSectionHeading(path: number[], title: string, config: PdfHeadingConfig = {}): string {
  const cleanTitle = stripLeadingSectionNumber(config.title || title);
  if (config.numbering === 'none') return cleanTitle;
  if (config.numbering === 'custom') {
    return [String(config.customNumber || '').trim(), cleanTitle].filter(Boolean).join(' ');
  }
  return `${path.join('.')}${path.length === 1 ? '. ' : ' '}${cleanTitle}`;
}

export function formatPdfListPrefix(index: number, marker: PdfListMarker = 'number'): string {
  if (marker === 'bullet') return '•';
  if (marker === 'none') return '';
  if (marker === 'letter') return `${String.fromCharCode(97 + (Math.max(0, index) % 26))})`;
  return `${Math.max(0, index) + 1}.`;
}

export function computeMultiLevelSteps(steps: any[] = []): ComputedListStep[] {
  const listCounters: number[] = [];
  return (Array.isArray(steps) ? steps : []).map((step, index) => {
    const level = Math.min(3, Math.max(0, Number(step?.pdfLevel) || 0));
    listCounters.length = level + 1;
    listCounters[level] = (listCounters[level] || 0) + 1;
    const rawMarker = step?.pdfMarker;
    const marker: PdfListMarker =
      rawMarker === 'letter' || rawMarker === 'bullet' || rawMarker === 'none' || rawMarker === 'number'
        ? rawMarker
        : 'number';
    const prefix = formatPdfListPrefix(listCounters[level] - 1, marker);
    const rawTitle = String(step?.title ?? '');
    const rawIt = String(step?.it ?? '');
    const cleanedTitle = rawTitle ? stripLeadingSectionNumber(rawTitle) : '';
    return {
      index,
      step,
      level,
      marker,
      prefix,
      titleText: cleanedTitle,
      exampleText: rawIt
    };
  });
}

function formatNumberBadge(pdfPath: number[], numbering: PdfNumberingMode, customNumber: string, isVisible: boolean): string {
  if (!isVisible) return 'Masqué';
  if (numbering === 'none') return 'Sans n°';
  if (numbering === 'custom') return customNumber.trim() || 'Perso';
  if (!pdfPath.length) return '1.';
  return pdfPath.length === 1 ? `${pdfPath[0]}.` : pdfPath.join('.');
}

export function computeRuleCardHierarchy(
  cards: any[] = [],
  basePath: number[] = []
): ComputedRuleCardNode[] {
  const relCounters: number[] = [];
  return (Array.isArray(cards) ? cards : []).map((card, cardIndex) => {
    const cardPdf = (card?.pdf || {}) as PdfHeadingConfig;
    const isVisible = cardPdf.includeHeading !== false;
    const numbering = (cardPdf.numbering || 'auto') as PdfNumberingMode;
    const customNumber = String(cardPdf.customNumber || '');
    const rawRelLevel = Math.min(2, Math.max(0, Number(cardPdf.level) || 0));
    const effectiveRelLevel = isVisible
      ? Math.min(rawRelLevel, relCounters.length)
      : Math.min(rawRelLevel, relCounters.length);

    let pdfPath: number[];
    if (isVisible) {
      relCounters.length = effectiveRelLevel + 1;
      relCounters[effectiveRelLevel] = (relCounters[effectiveRelLevel] || 0) + 1;
      pdfPath = [...basePath, ...relCounters];
    } else {
      pdfPath = [...basePath, ...relCounters];
    }

    const defaultTitle = stripLeadingSectionNumber(card?.title || 'Règle');
    return {
      index: cardIndex,
      card,
      relLevel: rawRelLevel,
      effectiveRelLevel,
      pdfPath,
      isVisible,
      numbering,
      customNumber,
      titleText: String(cardPdf.title ?? card?.title ?? ''),
      computedNumberLabel: formatNumberBadge(pdfPath, numbering, customNumber, isVisible),
      computedHeading: isVisible ? formatSectionHeading(pdfPath, defaultTitle, cardPdf) : defaultTitle
    };
  });
}

export interface PlannedCourseBlock {
  block: LessonBlock;
  path: number[];
  effectiveRelLevel: number;
}

export function computeCourseBlockPaths(
  blocks: LessonBlock[] = [],
  parentPath: number[] = []
): PlannedCourseBlock[] {
  const ordered = orderedCourseEntries(blocks);
  const relCounters: number[] = [];
  const ruleCardOffsets = new Map<number, number>();
  const planned: PlannedCourseBlock[] = [];

  for (const { block } of ordered) {
    if (!isPdfHeadingBlock(block)) {
      planned.push({ block, path: [...parentPath, ...relCounters], effectiveRelLevel: 0 });
      continue;
    }
    const pdf = (block.content?.pdf || {}) as PdfHeadingConfig;
    const isVisible = pdf.includeHeading !== false;
    const rawRelLevel = Math.min(3, Math.max(0, Number(pdf.level) || 0));
    const effectiveRelLevel = Math.min(rawRelLevel, relCounters.length);

    if (isVisible) {
      const inheritedOffset =
        effectiveRelLevel === relCounters.length ? (ruleCardOffsets.get(effectiveRelLevel) || 0) : 0;
      for (const key of Array.from(ruleCardOffsets.keys())) {
        if (key >= effectiveRelLevel) ruleCardOffsets.delete(key);
      }
      relCounters.length = effectiveRelLevel + 1;
      relCounters[effectiveRelLevel] = (relCounters[effectiveRelLevel] || 0) + inheritedOffset + 1;
      const nextPath = [...parentPath, ...relCounters];
      if (block.type === 'rule_cards') {
        const cardNodes = computeRuleCardHierarchy(block.content?.cards || [], nextPath);
        const level0Cards = cardNodes.filter(c => c.isVisible && c.effectiveRelLevel === 0).length;
        if (level0Cards > 0) {
          ruleCardOffsets.set(effectiveRelLevel + 1, level0Cards);
        }
      }
      planned.push({ block, path: nextPath, effectiveRelLevel });
    } else {
      const nextPath = [...parentPath, ...relCounters];
      if (block.type === 'rule_cards') {
        const cardNodes = computeRuleCardHierarchy(block.content?.cards || [], nextPath);
        const level0Cards = cardNodes.filter(c => c.isVisible && c.effectiveRelLevel === 0).length;
        if (level0Cards > 0) {
          const targetLevel = relCounters.length;
          ruleCardOffsets.set(targetLevel, (ruleCardOffsets.get(targetLevel) || 0) + level0Cards);
        }
      }
      planned.push({ block, path: nextPath, effectiveRelLevel });
    }
  }

  return planned;
}

export function buildPdfStructureTree(
  blocks: LessonBlock[] = [],
  parentPath: number[] = [],
  parentPdfPath: number[] = [],
  baseDepth = 0
): PdfStructureNode[] {
  const ordered = orderedCourseEntries(blocks);
  const headings = ordered.filter(({ block }) => isPdfHeadingBlock(block));
  const relCounters: number[] = [];
  const ruleCardOffsets = new Map<number, number>();
  let prevEffectiveRelLevel = -1;

  return headings.map(({ block, index }, headingIndex) => {
    const path = [...parentPath, index];
    const pdf = (block.content?.pdf || {}) as PdfHeadingConfig;
    const isVisible = pdf.includeHeading !== false;
    const numbering = (pdf.numbering || 'auto') as PdfNumberingMode;
    const customNumber = String(pdf.customNumber || '');
    const rawRelLevel = Math.min(3, Math.max(0, Number(pdf.level) || 0));
    const effectiveRelLevel = Math.min(rawRelLevel, relCounters.length);

    let pdfPath: number[];
    let ruleCards: ComputedRuleCardNode[] = [];
    if (isVisible) {
      const inheritedOffset =
        effectiveRelLevel === relCounters.length ? (ruleCardOffsets.get(effectiveRelLevel) || 0) : 0;
      for (const key of Array.from(ruleCardOffsets.keys())) {
        if (key >= effectiveRelLevel) ruleCardOffsets.delete(key);
      }
      relCounters.length = effectiveRelLevel + 1;
      relCounters[effectiveRelLevel] = (relCounters[effectiveRelLevel] || 0) + inheritedOffset + 1;
      pdfPath = [...parentPdfPath, ...relCounters];
      if (block.type === 'rule_cards') {
        ruleCards = computeRuleCardHierarchy(block.content?.cards || [], pdfPath);
        const level0Cards = ruleCards.filter(c => c.isVisible && c.effectiveRelLevel === 0).length;
        if (level0Cards > 0) {
          ruleCardOffsets.set(effectiveRelLevel + 1, level0Cards);
        }
      }
    } else {
      pdfPath = [...parentPdfPath, ...relCounters];
      if (block.type === 'rule_cards') {
        ruleCards = computeRuleCardHierarchy(block.content?.cards || [], pdfPath);
        const level0Cards = ruleCards.filter(c => c.isVisible && c.effectiveRelLevel === 0).length;
        if (level0Cards > 0) {
          const targetLevel = relCounters.length;
          ruleCardOffsets.set(targetLevel, (ruleCardOffsets.get(targetLevel) || 0) + level0Cards);
        }
      }
    }

    const depth = Math.min(4, baseDepth + effectiveRelLevel);
    const defaultTitle = getDefaultSectionTitle(block);
    const titleText = String(pdf.title ?? block.content?.title ?? '');
    const previousHeading = headings[headingIndex - 1];
    const previousSiblingIsSection = Boolean(previousHeading && previousHeading.block.type === 'module');
    const computedHeading = isVisible
      ? formatSectionHeading(pdfPath, defaultTitle, pdf)
      : stripLeadingSectionNumber(pdf.title || defaultTitle);

    const canIndentIntoModule = previousSiblingIsSection && effectiveRelLevel === 0;
    const canIndentRelative =
      headingIndex > 0 &&
      prevEffectiveRelLevel >= 0 &&
      effectiveRelLevel < Math.min(3, prevEffectiveRelLevel + 1);
    const canIndent = canIndentIntoModule || canIndentRelative;
    const canOutdent = effectiveRelLevel > 0 || parentPath.length > 0;

    prevEffectiveRelLevel = effectiveRelLevel;

    return {
      id: String(block.id || path.join('-')),
      block,
      path,
      depth,
      relLevel: rawRelLevel,
      effectiveRelLevel,
      pdfPath,
      headingIndex,
      siblingCount: headings.length,
      isVisible,
      numbering,
      customNumber,
      titleText,
      defaultTitle,
      computedNumberLabel: formatNumberBadge(pdfPath, numbering, customNumber, isVisible),
      computedHeading,
      canOutdent,
      canIndent,
      canMoveUp: headingIndex > 0,
      canMoveDown: headingIndex < headings.length - 1,
      previousSiblingIsSection,
      children:
        block.type === 'module'
          ? buildPdfStructureTree(block.content?.blocks || [], path, pdfPath, depth + 1)
          : [],
      listSteps:
        block.type === 'steps_text'
          ? computeMultiLevelSteps(block.content?.steps || [])
          : [],
      ruleCards
    };
  });
}

export function flattenPdfStructureTree(nodes: PdfStructureNode[]): PdfStructureNode[] {
  return nodes.flatMap(node => [node, ...flattenPdfStructureTree(node.children)]);
}

function getBlocksAtStructurePath(blocks: LessonBlock[], path: number[]): LessonBlock[] {
  if (!path.length) return blocks;
  const [index, ...rest] = path;
  const block = blocks[index];
  if (!block || block.type !== 'module') return [];
  return getBlocksAtStructurePath(Array.isArray(block.content?.blocks) ? block.content.blocks : [], rest);
}

function replaceBlocksAtStructurePath(
  blocks: LessonBlock[],
  path: number[],
  next: LessonBlock[]
): LessonBlock[] {
  if (!path.length) return next;
  const [index, ...rest] = path;
  return blocks.map((block, current) =>
    current === index && block.type === 'module'
      ? {
          ...block,
          content: {
            ...block.content,
            blocks: replaceBlocksAtStructurePath(block.content?.blocks || [], rest, next)
          }
        }
      : block
  );
}

function withOrderMeta(block: LessonBlock, order: number): LessonBlock {
  return { ...block, content: { ...block.content, pdf: { ...(block.content?.pdf || {}), order } } };
}

export function addSubtitleToBlocks(
  blocks: LessonBlock[],
  targetPath: number[],
  newId: string,
  title = 'Nouveau sous-titre'
): LessonBlock[] {
  if (!targetPath.length) {
    const newRoot: LessonBlock = {
      id: newId,
      type: 'module',
      content: {
        title: title || 'Nouvelle section',
        blocks: [],
        pdf: { numbering: 'auto' as PdfNumberingMode, includeHeading: true, level: 0, order: blocks.length }
      }
    };
    return pinRecapBlocksLast([...blocks, newRoot].map((block, order) => withOrderMeta(block, order)));
  }

  const parentPath = targetPath.slice(0, -1);
  const index = targetPath[targetPath.length - 1];
  const siblings = getBlocksAtStructurePath(blocks, parentPath);
  const target = siblings[index];
  if (!target) return blocks;

  if (target.type === 'module') {
    const currentChildren = Array.isArray(target.content?.blocks) ? target.content.blocks : [];
    const childBlock: LessonBlock = {
      id: newId,
      type: 'module',
      content: {
        title,
        blocks: [],
        pdf: {
          numbering: 'auto' as PdfNumberingMode,
          includeHeading: true,
          level: 0,
          order: currentChildren.length
        }
      }
    };
    const nextChildren = pinRecapBlocksLast(
      [...currentChildren, childBlock].map((block, order) => withOrderMeta(block, order))
    );
    const nextSiblings = siblings.map((item, i) =>
      i === index ? { ...item, content: { ...item.content, blocks: nextChildren } } : item
    );
    return replaceBlocksAtStructurePath(blocks, parentPath, nextSiblings);
  }

  const ordered = orderedCourseEntries(siblings);
  const targetOrderedPos = ordered.findIndex(entry => entry.index === index);
  if (targetOrderedPos < 0) return blocks;

  const targetLevel = Math.min(3, Math.max(0, Number(target.content?.pdf?.level) || 0));
  let insertAfterPos = targetOrderedPos;
  while (insertAfterPos + 1 < ordered.length) {
    const nextBlock = ordered[insertAfterPos + 1].block;
    if (!isPdfHeadingBlock(nextBlock)) break;
    const nextLevel = Math.min(3, Math.max(0, Number(nextBlock.content?.pdf?.level) || 0));
    if (nextLevel <= targetLevel) break;
    insertAfterPos += 1;
  }

  const subHeadingBlock: LessonBlock = {
    id: newId,
    type: 'module',
    content: {
      title,
      blocks: [],
      pdf: {
        numbering: 'auto' as PdfNumberingMode,
        includeHeading: true,
        level: Math.min(3, targetLevel + 1)
      }
    }
  };

  const reorderedEntries = [
    ...ordered.slice(0, insertAfterPos + 1).map(entry => entry.block),
    subHeadingBlock,
    ...ordered.slice(insertAfterPos + 1).map(entry => entry.block)
  ];
  const nonPrintable = siblings.filter(block => block.type === 'dialogue' || block.type === 'discovery');
  const nextSiblings = pinRecapBlocksLast([
    ...nonPrintable,
    ...reorderedEntries.map((block, order) => withOrderMeta(block, order))
  ]);
  return replaceBlocksAtStructurePath(blocks, parentPath, nextSiblings);
}

export type HeadingCreationDepth = 0 | 1 | 2;

export function getDefaultCreatedHeadingTitle(depth: HeadingCreationDepth): string {
  if (depth === 0) return 'Nouveau titre';
  if (depth === 1) return 'Nouveau sous-titre';
  return 'Nouveau sous-sous-titre';
}

function findLastDepthOneDescendantOrFlat(
  nodes: PdfStructureNode[],
  rootNode: PdfStructureNode
): PdfStructureNode | null {
  if (rootNode.children.length > 0) {
    return rootNode.children[rootNode.children.length - 1];
  }
  const flat = flattenPdfStructureTree(nodes);
  const rootPos = flat.findIndex(n => n.id === rootNode.id);
  if (rootPos < 0) return null;
  let lastDepthOne: PdfStructureNode | null = null;
  for (let i = rootPos + 1; i < flat.length; i += 1) {
    if (flat[i].depth <= rootNode.depth) break;
    if (flat[i].depth === 1) lastDepthOne = flat[i];
  }
  return lastDepthOne;
}

function findAncestorAtDepth(
  nodes: PdfStructureNode[],
  targetNode: PdfStructureNode,
  desiredDepth: number
): PdfStructureNode | null {
  if (targetNode.depth === desiredDepth) return targetNode;
  const flat = flattenPdfStructureTree(nodes);
  const targetPos = flat.findIndex(n => n.id === targetNode.id);
  if (targetPos < 0) return null;
  for (let i = targetPos - 1; i >= 0; i -= 1) {
    if (flat[i].depth === desiredDepth) return flat[i];
    if (flat[i].depth < desiredDepth) break;
  }
  return null;
}

function insertSiblingAfterSubtree(
  blocks: LessonBlock[],
  anchorPath: number[],
  newBlock: LessonBlock,
  newLevel: number
): LessonBlock[] {
  const parentPath = anchorPath.slice(0, -1);
  const index = anchorPath[anchorPath.length - 1];
  const siblings = getBlocksAtStructurePath(blocks, parentPath);
  const anchor = siblings[index];
  if (!anchor) return blocks;

  const ordered = orderedCourseEntries(siblings);
  const anchorOrderedPos = ordered.findIndex(entry => entry.index === index);
  if (anchorOrderedPos < 0) return blocks;

  const anchorLevel = Math.min(3, Math.max(0, Number(anchor.content?.pdf?.level) || 0));
  let insertAfterPos = anchorOrderedPos;
  while (insertAfterPos + 1 < ordered.length) {
    const nextBlock = ordered[insertAfterPos + 1].block;
    if (!isPdfHeadingBlock(nextBlock)) break;
    const nextLevel = Math.min(3, Math.max(0, Number(nextBlock.content?.pdf?.level) || 0));
    if (nextLevel <= anchorLevel) break;
    insertAfterPos += 1;
  }

  const preparedBlock: LessonBlock = {
    ...newBlock,
    content: {
      ...newBlock.content,
      pdf: { ...(newBlock.content?.pdf || {}), level: Math.min(3, Math.max(0, newLevel)) }
    }
  };

  const reorderedEntries = [
    ...ordered.slice(0, insertAfterPos + 1).map(entry => entry.block),
    preparedBlock,
    ...ordered.slice(insertAfterPos + 1).map(entry => entry.block)
  ];
  const nonPrintable = siblings.filter(block => block.type === 'dialogue' || block.type === 'discovery');
  const nextSiblings = pinRecapBlocksLast([
    ...nonPrintable,
    ...reorderedEntries.map((block, order) => withOrderMeta(block, order))
  ]);
  return replaceBlocksAtStructurePath(blocks, parentPath, nextSiblings);
}

export function resolveHeadingCreationParent(
  blocks: LessonBlock[],
  referenceId: string | null,
  targetDepth: HeadingCreationDepth
): { mode: 'root-append' | 'after-anchor' | 'child-of'; anchor: PdfStructureNode | null; reason?: string } {
  const tree = buildPdfStructureTree(blocks);
  const flat = flattenPdfStructureTree(tree);
  if (!flat.length || !referenceId) {
    return { mode: 'root-append', anchor: null };
  }

  const refNode = flat.find(n => n.id === referenceId);
  if (!refNode) return { mode: 'root-append', anchor: null };

  if (targetDepth === 0) {
    const topAnchor = refNode.depth === 0 ? refNode : findAncestorAtDepth(tree, refNode, 0);
    return { mode: 'after-anchor', anchor: topAnchor || refNode };
  }

  if (targetDepth === 1) {
    if (refNode.depth === 0) {
      return { mode: 'child-of', anchor: refNode };
    }
    const subAnchor = refNode.depth === 1 ? refNode : findAncestorAtDepth(tree, refNode, 1);
    return { mode: 'after-anchor', anchor: subAnchor || refNode };
  }

  // targetDepth === 2 (sous-sous-titre)
  if (refNode.depth === 0) {
    const lastSub = findLastDepthOneDescendantOrFlat(tree, refNode);
    if (!lastSub) {
      return {
        mode: 'child-of',
        anchor: null,
        reason: 'Ajoutez d’abord un sous-titre (niveau 2) sous ce titre.'
      };
    }
    return { mode: 'child-of', anchor: lastSub };
  }

  if (refNode.depth === 1) {
    return { mode: 'child-of', anchor: refNode };
  }

  const subSubAnchor = refNode.depth === 2 ? refNode : findAncestorAtDepth(tree, refNode, 2);
  return { mode: 'after-anchor', anchor: subSubAnchor || refNode };
}

export function createHeadingFromReference(
  blocks: LessonBlock[],
  referenceId: string | null,
  targetDepth: HeadingCreationDepth,
  newId: string,
  rawTitle?: string
): LessonBlock[] {
  const title = rawTitle?.trim() || getDefaultCreatedHeadingTitle(targetDepth);
  const newBlock: LessonBlock = {
    id: newId,
    type: 'module',
    content: {
      title,
      blocks: [],
      pdf: { numbering: 'auto' as PdfNumberingMode, includeHeading: true, level: 0 }
    }
  };

  const plan = resolveHeadingCreationParent(blocks, referenceId, targetDepth);
  if (plan.reason) return blocks;

  if (plan.mode === 'root-append' || !plan.anchor) {
    return pinRecapBlocksLast(
      [...blocks, { ...newBlock, content: { ...newBlock.content, pdf: { ...newBlock.content.pdf, order: blocks.length } } }].map(
        (block, order) => withOrderMeta(block, order)
      )
    );
  }

  if (plan.mode === 'child-of') {
    return addSubtitleToBlocks(blocks, plan.anchor.path, newId, title);
  }

  const anchorLevel =
    plan.anchor.path.length > 1
      ? Math.min(3, Math.max(0, Number(plan.anchor.block.content?.pdf?.level) || 0))
      : targetDepth === 0
        ? 0
        : Math.min(3, Math.max(0, Number(plan.anchor.block.content?.pdf?.level) || 0));

  return insertSiblingAfterSubtree(blocks, plan.anchor.path, newBlock, anchorLevel);
}

function findBlockPathByRefInTree(blocks: LessonBlock[], target: LessonBlock, prefix: number[] = []): number[] | null {
  for (let i = 0; i < blocks.length; i += 1) {
    const currentPath = [...prefix, i];
    if (blocks[i] === target) return currentPath;
    if (blocks[i]?.type === 'module' && Array.isArray(blocks[i].content?.blocks)) {
      const nested = findBlockPathByRefInTree(blocks[i].content.blocks, target, currentPath);
      if (nested) return nested;
    }
  }
  return null;
}

export function moveRuleCardsToSection(
  blocks: LessonBlock[],
  sourceRuleCardsPath: number[],
  cardIndices: number[],
  targetPath: number[],
  idFactory?: (cardIndex: number) => string
): LessonBlock[] {
  if (!sourceRuleCardsPath.length || !targetPath.length || !cardIndices.length) return blocks;

  const sourceParentPath = sourceRuleCardsPath.slice(0, -1);
  const sourceIndex = sourceRuleCardsPath[sourceRuleCardsPath.length - 1];
  const sourceSiblings = getBlocksAtStructurePath(blocks, sourceParentPath);
  const sourceBlock = sourceSiblings[sourceIndex];
  if (!sourceBlock || sourceBlock.type !== 'rule_cards') return blocks;

  const sourceCards: any[] = Array.isArray(sourceBlock.content?.cards) ? sourceBlock.content.cards : [];
  const targetParentPath = targetPath.slice(0, -1);
  const targetIndex = targetPath[targetPath.length - 1];
  const targetSiblings = getBlocksAtStructurePath(blocks, targetParentPath);
  const targetBlock = targetSiblings[targetIndex];
  if (!targetBlock || targetBlock === sourceBlock) return blocks;

  const validSortedIndices = Array.from(new Set(cardIndices))
    .filter(idx => Number.isInteger(idx) && idx >= 0 && idx < sourceCards.length)
    .sort((a, b) => a - b);
  if (!validSortedIndices.length) return blocks;

  const selectedSet = new Set(validSortedIndices);
  const extractedBlocks: LessonBlock[] = validSortedIndices.map(cardIdx => {
    const card = sourceCards[cardIdx] || {};
    const extractedTitle = stripLeadingSectionNumber(card?.pdf?.title || card?.title || 'Règle');
    const cardPdf = { ...(card?.pdf || {}) };
    const nextCard = {
      ...card,
      pdf: {
        ...cardPdf,
        includeHeading: false,
        level: 0
      }
    };
    const nextPdf: PdfHeadingConfig = {
      numbering: (cardPdf.numbering || 'auto') as PdfNumberingMode,
      ...(cardPdf.customNumber ? { customNumber: cardPdf.customNumber } : {}),
      includeHeading: cardPdf.includeHeading !== false,
      level: 0
    };
    return {
      id: idFactory
        ? idFactory(cardIdx)
        : `card-sub-${Date.now()}-${cardIdx}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'rule_cards',
      content: {
        title: extractedTitle,
        cards: [nextCard],
        pdf: nextPdf
      }
    };
  });

  const remainingCards = sourceCards.filter((_, idx) => !selectedSet.has(idx));
  const updatedSourceBlock: LessonBlock = {
    ...sourceBlock,
    content: {
      ...sourceBlock.content,
      cards: remainingCards
    }
  };
  const nextSourceSiblings = sourceSiblings.map((item, i) => (i === sourceIndex ? updatedSourceBlock : item));
  const blocksWithUpdatedSource = replaceBlocksAtStructurePath(blocks, sourceParentPath, nextSourceSiblings);

  const resolvedTargetPath = findBlockPathByRefInTree(blocksWithUpdatedSource, targetBlock);
  if (!resolvedTargetPath) return blocks;

  const resolvedTargetParentPath = resolvedTargetPath.slice(0, -1);
  const resolvedTargetIndex = resolvedTargetPath[resolvedTargetPath.length - 1];
  const resolvedTargetSiblings = getBlocksAtStructurePath(blocksWithUpdatedSource, resolvedTargetParentPath);
  const resolvedTarget = resolvedTargetSiblings[resolvedTargetIndex];
  if (!resolvedTarget) return blocks;

  if (resolvedTarget.type === 'module') {
    const currentChildren = Array.isArray(resolvedTarget.content?.blocks) ? resolvedTarget.content.blocks : [];
    const nextChildren = pinRecapBlocksLast(
      [...currentChildren, ...extractedBlocks].map((block, order) => withOrderMeta(block, order))
    );
    const nextSiblings = resolvedTargetSiblings.map((item, i) =>
      i === resolvedTargetIndex ? { ...item, content: { ...item.content, blocks: nextChildren } } : item
    );
    return replaceBlocksAtStructurePath(blocksWithUpdatedSource, resolvedTargetParentPath, nextSiblings);
  }

  // Fallback for non-module target heading: insert sequentially after its subtree at targetLevel + 1
  const ordered = orderedCourseEntries(resolvedTargetSiblings);
  const targetOrderedPos = ordered.findIndex(entry => entry.index === resolvedTargetIndex);
  if (targetOrderedPos < 0) return blocks;
  const targetLevel = Math.min(3, Math.max(0, Number(resolvedTarget.content?.pdf?.level) || 0));
  let insertAfterPos = targetOrderedPos;
  while (insertAfterPos + 1 < ordered.length) {
    const nextBlock = ordered[insertAfterPos + 1].block;
    if (!isPdfHeadingBlock(nextBlock)) break;
    const nextLevel = Math.min(3, Math.max(0, Number(nextBlock.content?.pdf?.level) || 0));
    if (nextLevel <= targetLevel) break;
    insertAfterPos += 1;
  }
  const leveledExtracted = extractedBlocks.map(block => ({
    ...block,
    content: {
      ...block.content,
      pdf: { ...(block.content?.pdf || {}), level: Math.min(3, targetLevel + 1) }
    }
  }));
  const reorderedEntries = [
    ...ordered.slice(0, insertAfterPos + 1).map(entry => entry.block),
    ...leveledExtracted,
    ...ordered.slice(insertAfterPos + 1).map(entry => entry.block)
  ];
  const nonPrintable = resolvedTargetSiblings.filter(block => block.type === 'dialogue' || block.type === 'discovery');
  const nextSiblings = pinRecapBlocksLast([
    ...nonPrintable,
    ...reorderedEntries.map((block, order) => withOrderMeta(block, order))
  ]);
  return replaceBlocksAtStructurePath(blocksWithUpdatedSource, resolvedTargetParentPath, nextSiblings);
}
