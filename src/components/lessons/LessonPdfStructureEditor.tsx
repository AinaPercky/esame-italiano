import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  Eye,
  EyeOff,
  FileText,
  IndentDecrease,
  IndentIncrease,
  ListTree,
  Plus,
  RotateCcw,
  Trash2
} from 'lucide-react';
import type { LessonBlock, LessonDraft } from '../../types/lessons';
import {
  addSubtitleToBlocks,
  buildPdfStructureTree,
  collectRecapBlocks,
  createHeadingFromReference,
  flattenPdfStructureTree,
  isPdfHeadingBlock,
  moveRuleCardsToSection,
  orderedCourseEntries,
  pinRecapBlocksLast,
  resolveHeadingCreationParent,
  type HeadingCreationDepth,
  type PdfListMarker,
  type PdfNumberingMode,
  type PdfStructureNode
} from '../../utils/lessonPdfStructure';

type Props = {
  draft: LessonDraft;
  onChange: (draft: LessonDraft) => void;
};

type ViewMode = 'edit' | 'preview';

const inputClass =
  'w-full min-w-0 min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#0b3c5d] focus:ring-2 focus:ring-[#0b3c5d]/15';

const touchActionBtnClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap shrink-0';

const blockTypeLabels: Record<string, string> = {
  module: 'Section / sous-section',
  rules_table: 'Tableau de règles',
  formula: 'Formule grammaticale',
  rule_cards: 'Cartes de règles',
  exceptions: 'Exceptions',
  vocab_cards: 'Vocabulaire',
  chips: 'Expressions',
  example_list: 'Exemples',
  steps_text: 'Liste multiniveau',
  key_value_list: 'Liste de notions',
  tip: 'Conseil',
  warning: 'Attention',
  recap: 'Bilan'
};

const listMarkerOptions: Array<{ value: PdfListMarker; shortLabel: string; label: string }> = [
  { value: 'number', shortLabel: '1.', label: 'Numérique (1., 2.)' },
  { value: 'letter', shortLabel: 'a)', label: 'Alphabétique (a), b))' },
  { value: 'bullet', shortLabel: '•', label: 'Puce (•)' },
  { value: 'none', shortLabel: '—', label: 'Aucun marqueur' }
];

const numberingOptions: Array<{ value: PdfNumberingMode; label: string }> = [
  { value: 'auto', label: 'Auto (1, 1.1)' },
  { value: 'none', label: 'Sans n°' },
  { value: 'custom', label: 'Personnalisé' }
];

const depthRoleLabels = ['Titre', 'Sous-titre', 'Sous-titre niv. 3', 'Sous-titre niv. 4'];

function getBlocksAtPath(blocks: LessonBlock[], path: number[]): LessonBlock[] {
  if (!path.length) return blocks;
  const [index, ...rest] = path;
  const block = blocks[index];
  if (!block || block.type !== 'module') return [];
  return getBlocksAtPath(Array.isArray(block.content?.blocks) ? block.content.blocks : [], rest);
}

function replaceBlocksAtPath(blocks: LessonBlock[], path: number[], next: LessonBlock[]): LessonBlock[] {
  if (!path.length) return next;
  const [index, ...rest] = path;
  return blocks.map((block, current) =>
    current === index && block.type === 'module'
      ? { ...block, content: { ...block.content, blocks: replaceBlocksAtPath(block.content?.blocks || [], rest, next) } }
      : block
  );
}

function findBlockPathByRef(blocks: LessonBlock[], target: LessonBlock, prefix: number[] = []): number[] | null {
  for (let i = 0; i < blocks.length; i += 1) {
    const currentPath = [...prefix, i];
    if (blocks[i] === target) return currentPath;
    if (blocks[i]?.type === 'module' && Array.isArray(blocks[i].content?.blocks)) {
      const nested = findBlockPathByRef(blocks[i].content.blocks, target, currentPath);
      if (nested) return nested;
    }
  }
  return null;
}

function isDescendantOrSelfPath(candidate: number[], ancestor: number[]): boolean {
  if (candidate.length < ancestor.length) return false;
  return ancestor.every((value, idx) => candidate[idx] === value);
}

function withPdfOrder(block: LessonBlock, order: number): LessonBlock {
  return { ...block, content: { ...block.content, pdf: { ...(block.content?.pdf || {}), order } } };
}

function withPdfPatch(block: LessonBlock, patch: Record<string, any>): LessonBlock {
  return { ...block, content: { ...block.content, pdf: { ...(block.content?.pdf || {}), ...patch } } };
}

function mobileIndentClass(depth: number): string {
  if (depth <= 0) return '';
  if (depth === 1) return 'ml-3 sm:ml-6';
  if (depth === 2) return 'ml-5 sm:ml-11';
  return 'ml-6 sm:ml-14';
}

function listStepIndentClass(level: number): string {
  if (level <= 0) return '';
  if (level === 1) return 'ml-3 sm:ml-6';
  if (level === 2) return 'ml-6 sm:ml-12';
  return 'ml-8 sm:ml-16';
}

function smartChildMarker(parentMarker: PdfListMarker): PdfListMarker {
  if (parentMarker === 'number') return 'letter';
  if (parentMarker === 'letter') return 'bullet';
  return 'bullet';
}

export const LessonPdfStructureEditor: React.FC<Props> = ({ draft, onChange }) => {
  const tree = useMemo(() => buildPdfStructureTree(draft.blocks), [draft.blocks]);
  const flatNodes = useMemo(() => flattenPdfStructureTree(tree), [tree]);

  const [viewMode, setViewMode] = useState<ViewMode>('edit');
  const [quickReorder, setQuickReorder] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    const firstStepsOrModule = flatNodes.find(node => node.block.type === 'steps_text') || flatNodes[0];
    if (firstStepsOrModule) initial[firstStepsOrModule.id] = true;
    return initial;
  });
  const [confirmDeleteNodeId, setConfirmDeleteNodeId] = useState<string | null>(null);
  const [confirmDeleteStepKey, setConfirmDeleteStepKey] = useState<string | null>(null);
  const [expandedRuleCardsNodeId, setExpandedRuleCardsNodeId] = useState<Record<string, boolean>>({});
  const [selectedRuleCardsByNode, setSelectedRuleCardsByNode] = useState<Record<string, number[]>>({});
  const [moveTargetByNode, setMoveTargetByNode] = useState<Record<string, string>>({});
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [creatorReferenceId, setCreatorReferenceId] = useState<string | null>(null);
  const [creatorTitle, setCreatorTitle] = useState('');

  const allExpanded = flatNodes.length > 0 && flatNodes.every(node => expandedIds[node.id]);
  const subTitleCount = flatNodes.filter(node => node.depth > 0).length;
  const listBlockCount = flatNodes.filter(node => node.block.type === 'steps_text').length;
  const recapCount = useMemo(() => collectRecapBlocks(draft.blocks).length, [draft.blocks]);
  const hasMindMap = Boolean(draft.mind_map_url);

  const selectedReferenceNode = useMemo(() => {
    if (!flatNodes.length) return null;
    return (
      flatNodes.find(node => node.id === creatorReferenceId) ||
      flatNodes.find(node => node.id === activeNodeId) ||
      flatNodes[0]
    );
  }, [flatNodes, creatorReferenceId, activeNodeId]);

  const toggleNode = (id: string) => {
    setActiveNodeId(id);
    setCreatorReferenceId(id);
    setExpandedIds(current => ({ ...current, [id]: !current[id] }));
    setConfirmDeleteNodeId(current => (current === id ? null : current));
  };

  const toggleAllExpanded = () => {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      setExpandedIds(Object.fromEntries(flatNodes.map(node => [node.id, true])));
    }
  };

  const commitBlocks = (nextBlocks: LessonBlock[]) =>
    onChange({
      ...draft,
      blocks: pinRecapBlocksLast(nextBlocks)
    });

  const updateSiblings = (parentPath: number[], next: LessonBlock[]) =>
    commitBlocks(replaceBlocksAtPath(draft.blocks, parentPath, next));

  const updateBlock = (path: number[], patch: Record<string, any>) => {
    const parentPath = path.slice(0, -1);
    const index = path[path.length - 1];
    const siblings = getBlocksAtPath(draft.blocks, parentPath);
    const block = siblings[index];
    if (!block) return;
    const next = siblings.map((item, i) => (i === index ? { ...item, content: { ...item.content, ...patch } } : item));
    updateSiblings(parentPath, next);
  };

  const updatePdf = (path: number[], patch: Record<string, any>) => {
    const parentPath = path.slice(0, -1);
    const index = path[path.length - 1];
    const siblings = getBlocksAtPath(draft.blocks, parentPath);
    const block = siblings[index];
    if (!block) return;
    updateBlock(path, { pdf: { ...(block.content?.pdf || {}), ...patch } });
  };

  const moveBlock = (path: number[], delta: number) => {
    const parentPath = path.slice(0, -1);
    const index = path[path.length - 1];
    const siblings = [...getBlocksAtPath(draft.blocks, parentPath)];
    const ordered = orderedCourseEntries(siblings);
    const headings = ordered.filter(({ block }) => isPdfHeadingBlock(block));
    const currentPosition = headings.findIndex(entry => entry.index === index);
    const target = headings[currentPosition + delta];
    if (currentPosition < 0 || !target) return;
    const currentOrderIndex = ordered.findIndex(entry => entry.index === index);
    const targetOrderIndex = ordered.findIndex(entry => entry.index === target.index);
    [ordered[currentOrderIndex], ordered[targetOrderIndex]] = [ordered[targetOrderIndex], ordered[currentOrderIndex]];
    const next = [...siblings];
    ordered.forEach((entry, order) => {
      next[entry.index] = withPdfOrder(entry.block, order);
    });
    updateSiblings(parentPath, next);
  };

  const indentBlock = (node: PdfStructureNode) => {
    if (!node.canIndent) return;
    const path = node.path;
    const parentPath = path.slice(0, -1);
    const index = path[path.length - 1];
    const siblings = [...getBlocksAtPath(draft.blocks, parentPath)];
    const ordered = orderedCourseEntries(siblings);
    const headings = ordered.filter(({ block }) => isPdfHeadingBlock(block));
    const currentPosition = headings.findIndex(entry => entry.index === index);
    const previousEntry = headings[currentPosition - 1];
    const selected = siblings[index];
    const previous = previousEntry ? siblings[previousEntry.index] : null;
    if (!selected || !previous) return;

    // If previous sibling is a module section and we are at relative level 0, nest inside module
    if (previous.type === 'module' && node.effectiveRelLevel === 0) {
      const previousIndex = previousEntry!.index;
      const nestedBlocks = [...(previous.content?.blocks || []), withPdfPatch(selected, { level: 0 })].map((block, order) =>
        withPdfOrder(block, order)
      );
      const updatedPrevious = { ...previous, content: { ...previous.content, blocks: nestedBlocks } };
      const remainingOrdered = ordered
        .filter(entry => entry.index !== index)
        .map(entry => (entry.index === previousIndex ? updatedPrevious : entry.block));
      const orderByBlock = new Map<LessonBlock, number>(remainingOrdered.map((block, order) => [block, order] as const));
      const next = siblings
        .map((block, i) => (i === previousIndex ? updatedPrevious : block))
        .filter((_, i) => i !== index)
        .map(block => (orderByBlock.has(block) ? withPdfOrder(block, orderByBlock.get(block)!) : block));
      updateSiblings(parentPath, next);
      return;
    }

    // Otherwise nest directly as a subtitle level (e.g. 1. -> 1.1 -> 1.1.1)
    const nextLevel = Math.min(3, node.effectiveRelLevel + 1);
    updatePdf(path, { level: nextLevel });
  };

  const outdentBlock = (node: PdfStructureNode) => {
    if (!node.canOutdent) return;
    if (node.effectiveRelLevel > 0) {
      updatePdf(node.path, { level: Math.max(0, node.effectiveRelLevel - 1) });
      return;
    }

    const parentPath = node.path.slice(0, -1);
    if (!parentPath.length) return;
    const index = node.path[node.path.length - 1];
    const parentIndex = parentPath[parentPath.length - 1];
    const grandPath = parentPath.slice(0, -1);
    const parentSiblings = [...getBlocksAtPath(draft.blocks, parentPath)];
    const selected = parentSiblings[index];
    const grandSiblings = [...getBlocksAtPath(draft.blocks, grandPath)];
    const parent = grandSiblings[parentIndex];
    if (!selected || !parent || parent.type !== 'module') return;
    const remainingChildren = parentSiblings
      .filter((_, i) => i !== index)
      .map((block, order) => withPdfOrder(block, order));
    const updatedParent = {
      ...parent,
      content: { ...parent.content, blocks: remainingChildren }
    };
    const next = grandSiblings
      .flatMap((block, i) => (i === parentIndex ? [updatedParent, withPdfPatch(selected, { level: 0 })] : [block]))
      .map((block, order) => withPdfOrder(block, order));
    updateSiblings(grandPath, next);
  };

  const nestUnderNode = (sourceNode: PdfStructureNode, targetNode: PdfStructureNode | null) => {
    if (!targetNode) {
      // Promote to top-level title (level 0 at root)
      if (sourceNode.path.length === 1) {
        updatePdf(sourceNode.path, { level: 0 });
        return;
      }
      const sourceParentPath = sourceNode.path.slice(0, -1);
      const sourceIndex = sourceNode.path[sourceNode.path.length - 1];
      const topAncestorIndex = sourceNode.path[0];
      const parentSiblings = getBlocksAtPath(draft.blocks, sourceParentPath);
      const remaining = parentSiblings
        .filter((_, i) => i !== sourceIndex)
        .map((block, order) => withPdfOrder(block, order));
      let nextRootBlocks = replaceBlocksAtPath(draft.blocks, sourceParentPath, remaining);
      const movedBlock = withPdfPatch(sourceNode.block, { level: 0 });
      nextRootBlocks = [
        ...nextRootBlocks.slice(0, topAncestorIndex + 1),
        movedBlock,
        ...nextRootBlocks.slice(topAncestorIndex + 1)
      ].map((block, order) => withPdfOrder(block, order));
      commitBlocks(nextRootBlocks);
      return;
    }

    if (isDescendantOrSelfPath(targetNode.path, sourceNode.path)) return;

    // 1. Remove source from its current location
    const sourceParentPath = sourceNode.path.slice(0, -1);
    const sourceIndex = sourceNode.path[sourceNode.path.length - 1];
    const sourceSiblings = getBlocksAtPath(draft.blocks, sourceParentPath);
    const remainingSourceSiblings = sourceSiblings
      .filter((_, i) => i !== sourceIndex)
      .map((block, order) => withPdfOrder(block, order));
    const blocksWithoutSource = replaceBlocksAtPath(draft.blocks, sourceParentPath, remainingSourceSiblings);

    // 2. Locate target block cleanly by reference in the updated tree
    const targetPath = findBlockPathByRef(blocksWithoutSource, targetNode.block);
    if (!targetPath) return;

    if (targetNode.block.type === 'module') {
      const children = Array.isArray(targetNode.block.content?.blocks) ? targetNode.block.content.blocks : [];
      const nextChildren = [...children, withPdfPatch(sourceNode.block, { level: 0 })].map((block, order) =>
        withPdfOrder(block, order)
      );
      const targetParentPath = targetPath.slice(0, -1);
      const targetIndex = targetPath[targetPath.length - 1];
      const siblings = getBlocksAtPath(blocksWithoutSource, targetParentPath);
      const nextSiblings = siblings.map((item, i) =>
        i === targetIndex ? { ...item, content: { ...item.content, blocks: nextChildren } } : item
      );
      commitBlocks(replaceBlocksAtPath(blocksWithoutSource, targetParentPath, nextSiblings));
      return;
    }

    // 3. Target is a regular heading block: place immediately after its current flat subtree at targetRelLevel + 1
    const targetParentPath = targetPath.slice(0, -1);
    const targetIndex = targetPath[targetPath.length - 1];
    const siblings = [...getBlocksAtPath(blocksWithoutSource, targetParentPath)];
    const ordered = orderedCourseEntries(siblings);
    const targetOrderedPos = ordered.findIndex(entry => entry.index === targetIndex);
    if (targetOrderedPos < 0) return;

    const targetLevel = Math.min(3, Math.max(0, Number(targetNode.block.content?.pdf?.level) || 0));
    let insertAfterPos = targetOrderedPos;
    while (insertAfterPos + 1 < ordered.length) {
      const nextBlock = ordered[insertAfterPos + 1].block;
      if (!isPdfHeadingBlock(nextBlock)) break;
      const nextLevel = Math.min(3, Math.max(0, Number(nextBlock.content?.pdf?.level) || 0));
      if (nextLevel <= targetLevel) break;
      insertAfterPos += 1;
    }

    const insertedBlock = withPdfPatch(sourceNode.block, { level: Math.min(3, targetLevel + 1) });
    const reorderedEntries = [
      ...ordered.slice(0, insertAfterPos + 1).map(entry => entry.block),
      insertedBlock,
      ...ordered.slice(insertAfterPos + 1).map(entry => entry.block)
    ];

    const nonPrintable = siblings.filter(block => block.type === 'dialogue' || block.type === 'discovery');
    const finalSiblings = [
      ...nonPrintable,
      ...reorderedEntries.map((block, order) => withPdfOrder(block, order))
    ];
    commitBlocks(replaceBlocksAtPath(blocksWithoutSource, targetParentPath, finalSiblings));
  };

  const addHeading = (parentPath: number[] = []) => {
    const siblings = getBlocksAtPath(draft.blocks, parentPath);
    const newId = `section-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next = [
      ...siblings,
      {
        id: newId,
        type: 'module' as const,
        content: {
          title: 'Nouvelle section',
          blocks: [],
          pdf: { numbering: 'auto' as PdfNumberingMode, includeHeading: true, level: 0, order: siblings.length }
        }
      }
    ].map((block, order) => withPdfOrder(block, order));
    updateSiblings(parentPath, next);
    setActiveNodeId(newId);
    setExpandedIds(current => ({ ...current, [newId]: true }));
    setViewMode('edit');
  };

  const addSubHeadingForNode = (targetNode?: PdfStructureNode) => {
    const fallbackTarget =
      targetNode ||
      flatNodes.find(n => n.id === activeNodeId && expandedIds[n.id]) ||
      flatNodes.find(n => expandedIds[n.id]) ||
      tree[tree.length - 1];
    if (!fallbackTarget) {
      addHeading([]);
      return;
    }
    const newId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextBlocks = addSubtitleToBlocks(draft.blocks, fallbackTarget.path, newId, 'Nouveau sous-titre');
    onChange({ ...draft, blocks: nextBlocks });
    setActiveNodeId(newId);
    setCreatorReferenceId(newId);
    setExpandedIds(current => ({ ...current, [fallbackTarget.id]: true, [newId]: true }));
    setViewMode('edit');
  };

  const handleCreateFromReference = (targetDepth: HeadingCreationDepth) => {
    const refId = selectedReferenceNode?.id || null;
    const prefix = targetDepth === 0 ? 'title' : targetDepth === 1 ? 'sub' : 'subsub';
    const newId = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextBlocks = createHeadingFromReference(draft.blocks, refId, targetDepth, newId, creatorTitle);
    if (nextBlocks === draft.blocks) return;
    onChange({ ...draft, blocks: nextBlocks });
    setCreatorTitle('');
    setActiveNodeId(newId);
    setCreatorReferenceId(newId);
    setExpandedIds(current => ({
      ...current,
      ...(selectedReferenceNode ? { [selectedReferenceNode.id]: true } : {}),
      [newId]: true
    }));
    setViewMode('edit');
  };

  const removeHeading = (path: number[]) => {
    const parentPath = path.slice(0, -1);
    const index = path[path.length - 1];
    const siblings = getBlocksAtPath(draft.blocks, parentPath);
    setConfirmDeleteNodeId(null);
    updateSiblings(
      parentPath,
      siblings.filter((_, i) => i !== index)
    );
  };

  const toggleRuleCardSelection = (nodeId: string, cardIndex: number) => {
    setSelectedRuleCardsByNode(current => {
      const existing = current[nodeId] || [];
      const next = existing.includes(cardIndex)
        ? existing.filter(idx => idx !== cardIndex)
        : [...existing, cardIndex].sort((a, b) => a - b);
      return { ...current, [nodeId]: next };
    });
  };

  const setAllRuleCardSelection = (nodeId: string, indices: number[]) => {
    setSelectedRuleCardsByNode(current => ({ ...current, [nodeId]: indices }));
  };

  const handleMoveRuleCards = (
    sourceNode: PdfStructureNode,
    cardIndices: number[],
    targetChoice: string
  ) => {
    const uniqueIndices = Array.from(new Set(cardIndices)).sort((a, b) => a - b);
    if (!uniqueIndices.length || !targetChoice) return;

    if (targetChoice === '__new_subtitle__') {
      const newSubId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const blocksWithSub = addSubtitleToBlocks(
        draft.blocks,
        sourceNode.path,
        newSubId,
        'Règles d’emploi'
      );
      const updatedFlat = flattenPdfStructureTree(buildPdfStructureTree(blocksWithSub));
      const refreshedSource = updatedFlat.find(n => n.id === sourceNode.id);
      const newTarget = updatedFlat.find(n => n.id === newSubId);
      if (!refreshedSource || !newTarget) {
        onChange({ ...draft, blocks: blocksWithSub });
        return;
      }
      const nextBlocks = moveRuleCardsToSection(
        blocksWithSub,
        refreshedSource.path,
        uniqueIndices,
        newTarget.path
      );
      onChange({ ...draft, blocks: nextBlocks });
      setSelectedRuleCardsByNode(current => ({ ...current, [sourceNode.id]: [] }));
      setMoveTargetByNode(current => ({ ...current, [sourceNode.id]: newSubId }));
      setActiveNodeId(newSubId);
      setCreatorReferenceId(newSubId);
      setExpandedIds(current => ({ ...current, [sourceNode.id]: true, [newSubId]: true }));
      return;
    }

    const targetNode = flatNodes.find(candidate => candidate.id === targetChoice);
    if (!targetNode || targetNode.id === sourceNode.id) return;

    const nextBlocks = moveRuleCardsToSection(
      draft.blocks,
      sourceNode.path,
      uniqueIndices,
      targetNode.path
    );
    if (nextBlocks === draft.blocks) return;

    onChange({ ...draft, blocks: nextBlocks });
    setSelectedRuleCardsByNode(current => ({ ...current, [sourceNode.id]: [] }));
    setActiveNodeId(targetNode.id);
    setCreatorReferenceId(targetNode.id);
    setExpandedIds(current => ({ ...current, [sourceNode.id]: true, [targetNode.id]: true }));
  };

  const updateStepsList = (path: number[], nextSteps: any[]) => {
    updateBlock(path, { steps: nextSteps });
  };

  const moveStep = (path: number[], steps: any[], stepIndex: number, delta: number) => {
    const target = stepIndex + delta;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    [next[stepIndex], next[target]] = [next[target], next[stepIndex]];
    updateStepsList(path, next);
  };

  const insertStepAfter = (
    path: number[],
    steps: any[],
    afterIndex: number,
    level: number,
    marker: PdfListMarker
  ) => {
    const clampedLevel = Math.min(3, Math.max(0, level));
    const inserted = {
      id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: '',
      it: '',
      fr: '',
      pdfLevel: clampedLevel,
      pdfMarker: marker
    };
    const next = [...steps.slice(0, afterIndex + 1), inserted, ...steps.slice(afterIndex + 1)];
    updateStepsList(path, next);
  };

  const renderMultiLevelListEditor = (node: PdfStructureNode) => {
    const rawSteps: any[] = Array.isArray(node.block.content?.steps) ? node.block.content.steps : [];
    const computedSteps = node.listSteps;

    return (
      <section className="border-t border-slate-200/80 pt-3.5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h5 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Liste à plusieurs niveaux
            </h5>
            <p className="text-xs text-slate-500">
              Ajustez le niveau (1 à 4) et le marqueur de chaque élément en un geste.
            </p>
          </div>
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0b3c5d] px-3.5 text-xs font-semibold text-white transition hover:bg-[#072a3f] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] whitespace-nowrap shrink-0"
            onClick={() => {
              const lastStep = computedSteps[computedSteps.length - 1];
              insertStepAfter(
                node.path,
                rawSteps,
                rawSteps.length - 1,
                lastStep ? lastStep.level : 0,
                lastStep ? lastStep.marker : 'number'
              );
            }}
          >
            <Plus size={14} />
            <span>Ajouter un élément</span>
          </button>
        </div>

        <div className="space-y-2.5">
          {computedSteps.map(({ index: stepIndex, step, level, marker, prefix }) => {
            const stepKey = `${node.id}-step-${step.id || stepIndex}`;
            const isConfirmingDelete = confirmDeleteStepKey === stepKey;
            const hasContent = Boolean((step?.title || step?.it || '').trim());
            const updateStep = (patch: Record<string, any>) =>
              updateStepsList(
                node.path,
                rawSteps.map((item, i) => (i === stepIndex ? { ...item, ...patch } : item))
              );

            return (
              <div
                key={step.id || stepIndex}
                className={`relative transition-all ${listStepIndentClass(level)}`}
              >
                {level > 0 && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-2.5 top-5 h-px w-2.5 bg-slate-300 sm:-left-4 sm:w-4"
                  />
                )}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="inline-flex min-w-7 items-center justify-center rounded-lg bg-[#e6f0f7] px-2 py-1 font-mono text-xs font-bold text-[#072a3f]"
                        aria-label={`Aperçu du marqueur : ${prefix || 'sans marqueur'}`}
                      >
                        {prefix || '—'}
                      </span>
                      <span className="text-xs font-semibold text-slate-600">
                        Niveau {level + 1} · Élément {stepIndex + 1}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0b3c5d] hover:bg-[#e6f0f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] whitespace-nowrap shrink-0"
                      onClick={() =>
                        insertStepAfter(
                          node.path,
                          rawSteps,
                          stepIndex,
                          Math.min(3, level + 1),
                          smartChildMarker(marker)
                        )
                      }
                    >
                      <CornerDownRight size={13} />
                      <span>Sous-élément</span>
                    </button>
                  </div>

                  <div>
                    <label className="block">
                      <span className="sr-only">Intitulé de l’élément {stepIndex + 1}</span>
                      <input
                        className={inputClass}
                        value={step.title ?? ''}
                        onChange={event => updateStep({ title: event.target.value })}
                        placeholder={step.it ? String(step.it) : `Intitulé de l’élément ${stepIndex + 1}`}
                      />
                    </label>
                    {step.it && !step.title && (
                      <p className="mt-1 text-xs text-slate-500">
                        Texte existant conservé : <span className="italic">{step.it}</span>
                      </p>
                    )}
                    {step.it && step.title && (
                      <p className="mt-1 truncate text-xs text-slate-500">
                        Exemple italien associé : <span className="italic">{step.it}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div
                      className="grid grid-cols-4 gap-1.5"
                      role="group"
                      aria-label={`Marqueur de l’élément ${stepIndex + 1}`}
                    >
                      {listMarkerOptions.map(option => {
                        const active = marker === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-label={option.label}
                            aria-pressed={active}
                            onClick={() => updateStep({ pdfMarker: option.value })}
                            className={`inline-flex min-h-11 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] whitespace-nowrap ${
                              active
                                ? 'border-[#0b3c5d] bg-[#0b3c5d] text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span>{option.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>

                    {isConfirmingDelete ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                        <span className="text-xs font-semibold text-rose-800">
                          Retirer cet élément ?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className={touchActionBtnClass}
                            onClick={() => setConfirmDeleteStepKey(null)}
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-rose-700 px-3 text-xs font-semibold text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 whitespace-nowrap shrink-0"
                            onClick={() => {
                              setConfirmDeleteStepKey(null);
                              updateStepsList(
                                node.path,
                                rawSteps.filter((_, i) => i !== stepIndex)
                              );
                            }}
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            className={touchActionBtnClass}
                            aria-label={`Réduire l’indentation de l’élément ${stepIndex + 1}`}
                            disabled={level <= 0}
                            onClick={() => updateStep({ pdfLevel: Math.max(0, level - 1) })}
                          >
                            <IndentDecrease size={15} />
                            <span className="hidden sm:inline">Moins</span>
                          </button>
                          <button
                            type="button"
                            className={touchActionBtnClass}
                            aria-label={`Augmenter l’indentation de l’élément ${stepIndex + 1}`}
                            disabled={level >= 3}
                            onClick={() => updateStep({ pdfLevel: Math.min(3, level + 1) })}
                          >
                            <IndentIncrease size={15} />
                            <span className="hidden sm:inline">Plus</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            className={touchActionBtnClass}
                            aria-label={`Monter l’élément ${stepIndex + 1}`}
                            disabled={stepIndex === 0}
                            onClick={() => moveStep(node.path, rawSteps, stepIndex, -1)}
                          >
                            <ArrowUp size={15} />
                          </button>
                          <button
                            type="button"
                            className={touchActionBtnClass}
                            aria-label={`Descendre l’élément ${stepIndex + 1}`}
                            disabled={stepIndex === rawSteps.length - 1}
                            onClick={() => moveStep(node.path, rawSteps, stepIndex, 1)}
                          >
                            <ArrowDown size={15} />
                          </button>
                          <button
                            type="button"
                            className={`${touchActionBtnClass} border-rose-200 text-rose-700 hover:bg-rose-50`}
                            aria-label={`Supprimer l’élément ${stepIndex + 1}`}
                            onClick={() => {
                              if (!hasContent) {
                                updateStepsList(
                                  node.path,
                                  rawSteps.filter((_, i) => i !== stepIndex)
                                );
                              } else {
                                setConfirmDeleteStepKey(stepKey);
                              }
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {!computedSteps.length && (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
              Aucun élément dans cette liste. Appuyez sur « Ajouter un élément » pour commencer.
            </p>
          )}
        </div>
      </section>
    );
  };

  const renderNode = (node: PdfStructureNode): React.ReactNode => {
    const isExpanded = Boolean(expandedIds[node.id]);
    const isConfirmingDelete = confirmDeleteNodeId === node.id;
    const hasCustomPdfTitle = Boolean(node.block.content?.pdf?.title);
    const hasChildren = node.block.type === 'module' && (node.block.content?.blocks || []).length > 0;
    const typeLabel = blockTypeLabels[node.block.type] || node.block.type;
    const roleLabel = depthRoleLabels[Math.min(depthRoleLabels.length - 1, node.depth)];
    const subMetaParts = [
      roleLabel,
      typeLabel,
      node.block.type === 'steps_text' ? `${node.listSteps.length} élément${node.listSteps.length > 1 ? 's' : ''}` : '',
      node.block.type === 'rule_cards' && node.ruleCards.length ? `${node.ruleCards.length} règle${node.ruleCards.length > 1 ? 's' : ''}` : '',
      node.block.type === 'module' && node.children.length ? `${node.children.length} sous-section${node.children.length > 1 ? 's' : ''}` : ''
    ].filter(Boolean);

    const parentCandidates = flatNodes.filter(
      candidate => !isDescendantOrSelfPath(candidate.path, node.path)
    );

    const levelChoices = [
      { level: 0, label: node.path.length > 1 ? 'Sous-titre (niv. 2)' : 'Titre (1.)' },
      { level: 1, label: node.path.length > 1 ? 'Sous-titre (niv. 3)' : 'Sous-titre (1.1)' },
      { level: 2, label: node.path.length > 1 ? 'Sous-titre (niv. 4)' : 'Niv. 3 (1.1.1)' }
    ];

    return (
      <div key={node.id} className="space-y-2.5">
        <article
          className={`relative rounded-2xl border bg-white transition ${
            mobileIndentClass(node.depth)
          } ${isExpanded ? 'border-[#0b3c5d]/35 shadow-sm' : 'border-slate-200'}`}
        >
          {node.depth > 0 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -left-2.5 top-6 h-px w-2.5 bg-slate-300 sm:-left-4 sm:w-4"
            />
          )}

          {/* Compact, thumb-friendly summary header */}
          <div className="flex items-center gap-2 px-3 py-2.5 sm:px-4">
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => toggleNode(node.id)}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d]"
            >
              <span
                className={`inline-flex min-w-11 shrink-0 items-center justify-center rounded-xl px-2 py-1.5 font-mono text-xs font-bold ${
                  node.isVisible
                    ? 'bg-[#e6f0f7] text-[#072a3f]'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {node.isVisible ? node.computedNumberLabel : <EyeOff size={14} />}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`block truncate text-sm font-semibold ${
                    node.isVisible ? 'text-slate-900' : 'text-slate-400 line-through'
                  }`}
                >
                  {node.titleText || node.defaultTitle || 'Titre sans nom'}
                </span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">
                  {subMetaParts.join(' · ')}
                  {!node.isVisible ? ' · Titre masqué' : ''}
                </span>
              </span>
              <span className="inline-flex h-11 w-9 shrink-0 items-center justify-center text-slate-400">
                {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              </span>
            </button>
          </div>

          {/* Dedicated mobile quick-reorder & nesting strip */}
          {quickReorder && !isExpanded && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 bg-slate-50/80 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className={touchActionBtnClass}
                  aria-label={`Sortir ${node.computedNumberLabel} d’un niveau`}
                  onClick={() => outdentBlock(node)}
                  disabled={!node.canOutdent}
                >
                  <ArrowLeft size={15} />
                  <span>Sortir</span>
                </button>
                <button
                  type="button"
                  className={touchActionBtnClass}
                  aria-label={`Imbriquer ${node.computedNumberLabel} comme sous-titre`}
                  onClick={() => indentBlock(node)}
                  disabled={!node.canIndent}
                >
                  <ArrowRight size={15} />
                  <span>Imbriquer</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className={touchActionBtnClass}
                  aria-label={`Monter ${node.computedNumberLabel}`}
                  onClick={() => moveBlock(node.path, -1)}
                  disabled={!node.canMoveUp}
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  className={touchActionBtnClass}
                  aria-label={`Descendre ${node.computedNumberLabel}`}
                  onClick={() => moveBlock(node.path, 1)}
                  disabled={!node.canMoveDown}
                >
                  <ArrowDown size={15} />
                </button>
              </div>
            </div>
          )}

          {/* Expanded edit drawer */}
          {isExpanded && (
            <div className="space-y-4 border-t border-slate-100 px-3 py-3.5 sm:px-4">
              {/* Hierarchy & reorder bar inside expanded card */}
              <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  className={touchActionBtnClass}
                  aria-label={`Monter le titre ${node.computedNumberLabel}`}
                  onClick={() => moveBlock(node.path, -1)}
                  disabled={!node.canMoveUp}
                >
                  <ArrowUp size={15} />
                  <span>Monter</span>
                </button>
                <button
                  type="button"
                  className={touchActionBtnClass}
                  aria-label={`Descendre le titre ${node.computedNumberLabel}`}
                  onClick={() => moveBlock(node.path, 1)}
                  disabled={!node.canMoveDown}
                >
                  <ArrowDown size={15} />
                  <span>Descendre</span>
                </button>
                <button
                  type="button"
                  className={touchActionBtnClass}
                  aria-label={`Remonter le niveau du titre ${node.computedNumberLabel}`}
                  onClick={() => outdentBlock(node)}
                  disabled={!node.canOutdent}
                >
                  <ArrowLeft size={15} />
                  <span>Sortir</span>
                </button>
                <button
                  type="button"
                  className={touchActionBtnClass}
                  aria-label={`Imbriquer le titre ${node.computedNumberLabel} en sous-titre`}
                  onClick={() => indentBlock(node)}
                  disabled={!node.canIndent}
                >
                  <ArrowRight size={15} />
                  <span>Imbriquer</span>
                </button>
              </div>

              {/* Direct subtitle level & parent nesting controls */}
              <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-700">
                    Niveau d’imbrication du titre
                  </span>
                  <div
                    className="grid grid-cols-3 gap-1.5"
                    role="group"
                    aria-label={`Niveau du titre pour ${node.titleText || node.defaultTitle}`}
                  >
                    {levelChoices.map(choice => {
                      const active = node.effectiveRelLevel === choice.level;
                      const cannotDeepenFirstRoot =
                        choice.level > 0 && node.headingIndex === 0 && node.path.length === 1;
                      return (
                        <button
                          key={choice.level}
                          type="button"
                          aria-pressed={active}
                          disabled={cannotDeepenFirstRoot}
                          onClick={() => updatePdf(node.path, { level: choice.level })}
                          className={`inline-flex min-h-11 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap ${
                            active
                              ? 'border-[#0b3c5d] bg-[#0b3c5d] text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>{choice.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {parentCandidates.length > 0 && (
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-700">
                      Rattacher sous un titre parent
                    </span>
                    <select
                      className={inputClass}
                      value=""
                      aria-label={`Rattacher ${node.titleText || node.defaultTitle} sous un autre titre`}
                      onChange={event => {
                        const val = event.target.value;
                        if (!val) return;
                        if (val === '__root__') {
                          nestUnderNode(node, null);
                          return;
                        }
                        const chosen = parentCandidates.find(c => c.id === val);
                        if (chosen) nestUnderNode(node, chosen);
                      }}
                    >
                      <option value="">Choisir un titre parent pour déplacer et imbriquer…</option>
                      {(node.path.length > 1 || node.effectiveRelLevel > 0) && (
                        <option value="__root__">Aucun — promouvoir en titre principal (niveau 1)</option>
                      )}
                      {parentCandidates.map(candidate => (
                        <option key={candidate.id} value={candidate.id}>
                          {'  '.repeat(candidate.depth)}Sous {candidate.computedNumberLabel} {candidate.titleText || candidate.defaultTitle}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              {/* PDF title field */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor={`pdf-title-${node.id}`} className="text-xs font-semibold text-slate-700">
                    Titre affiché dans le PDF
                  </label>
                  {hasCustomPdfTitle && (
                    <button
                      type="button"
                      onClick={() => updatePdf(node.path, { title: undefined })}
                      className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-[#0b3c5d] hover:underline"
                    >
                      <RotateCcw size={12} />
                      <span>Titre du bloc</span>
                    </button>
                  )}
                </div>
                <input
                  id={`pdf-title-${node.id}`}
                  className={inputClass}
                  value={node.block.content?.pdf?.title ?? node.block.content?.title ?? ''}
                  onChange={event => updatePdf(node.path, { title: event.target.value })}
                  placeholder={node.defaultTitle || 'Titre de section'}
                />
              </div>

              {/* Numbering segmented 1-tap touch controls */}
              <div className="space-y-2.5">
                <span className="block text-xs font-semibold text-slate-700">
                  Numérotation dans le PDF
                </span>
                <div
                  className="grid grid-cols-3 gap-1.5"
                  role="group"
                  aria-label={`Mode de numérotation pour ${node.titleText || node.defaultTitle}`}
                >
                  {numberingOptions.map(option => {
                    const active = node.numbering === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updatePdf(node.path, { numbering: option.value })}
                        className={`inline-flex min-h-11 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] whitespace-nowrap ${
                          active
                            ? 'border-[#0b3c5d] bg-[#0b3c5d] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>

                {node.numbering === 'custom' && (
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-700">
                      Numéro personnalisé
                    </span>
                    <input
                      className={inputClass}
                      value={node.customNumber}
                      onChange={event => updatePdf(node.path, { customNumber: event.target.value })}
                      placeholder="Ex. A.2 ou 3 bis"
                    />
                  </label>
                )}
              </div>

              {/* Heading visibility toggle */}
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs font-medium text-slate-700">
                <span className="flex items-center gap-2">
                  {node.isVisible ? (
                    <Eye size={15} className="shrink-0 text-[#0b3c5d]" />
                  ) : (
                    <EyeOff size={15} className="shrink-0 text-slate-400" />
                  )}
                  <span>Afficher ce titre dans le PDF</span>
                </span>
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0 accent-[#0b3c5d]"
                  checked={node.isVisible}
                  onChange={event => updatePdf(node.path, { includeHeading: event.target.checked })}
                />
              </label>

              {/* Rule cards sub-headings editor with nesting, reorder & move-to-subtitle controls */}
              {node.block.type === 'rule_cards' && node.ruleCards.length > 0 && (() => {
                const currentCards: any[] = Array.isArray(node.block.content?.cards)
                  ? node.block.content.cards
                  : [];
                const targetSections = flatNodes.filter(
                  candidate => candidate.id !== node.id && candidate.block.type === 'module'
                );
                const sourcePos = flatNodes.findIndex(item => item.id === node.id);
                const suggestedTarget =
                  targetSections.find(
                    candidate =>
                      flatNodes.findIndex(item => item.id === candidate.id) > sourcePos &&
                      candidate.depth > node.depth
                  ) || targetSections[0];
                const selectedIndices = (selectedRuleCardsByNode[node.id] || []).filter(
                  idx => idx >= 0 && idx < currentCards.length
                );
                const allSelected =
                  currentCards.length > 0 && selectedIndices.length === currentCards.length;
                const chosenTargetId =
                  moveTargetByNode[node.id] &&
                  (moveTargetByNode[node.id] === '__new_subtitle__' ||
                    targetSections.some(item => item.id === moveTargetByNode[node.id]))
                    ? moveTargetByNode[node.id]
                    : suggestedTarget?.id || '__new_subtitle__';

                return (
                  <section className="border-t border-slate-200/80 pt-3">
                    <button
                      type="button"
                      aria-expanded={Boolean(expandedRuleCardsNodeId[node.id])}
                      onClick={() =>
                        setExpandedRuleCardsNodeId(current => ({ ...current, [node.id]: !current[node.id] }))
                      }
                      className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <span>Sous-titres et imbrication des règles ({node.ruleCards.length})</span>
                      {expandedRuleCardsNodeId[node.id] ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </button>
                    {expandedRuleCardsNodeId[node.id] && (
                      <div className="mt-2.5 space-y-2.5">
                        {/* Batch move bar: move selected rules into a subtitle as sub-sub-titles */}
                        <div className="space-y-2.5 rounded-xl border border-[#0b3c5d]/20 bg-[#f4f8fb] p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs text-slate-700">
                              Cochez des règles pour les déplacer dans un sous-titre comme sous-sous-titres.
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                setAllRuleCardSelection(
                                  node.id,
                                  allSelected ? [] : currentCards.map((_, cIdx) => cIdx)
                                )
                              }
                              className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#0b3c5d] hover:bg-slate-50 whitespace-nowrap"
                            >
                              {allSelected ? 'Tout décocher' : 'Tout cocher'}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                            <label className="block min-w-0">
                              <span className="sr-only">Sous-titre de destination</span>
                              <select
                                className={inputClass}
                                aria-label="Choisir le sous-titre de destination pour les règles cochées"
                                value={chosenTargetId}
                                onChange={event =>
                                  setMoveTargetByNode(current => ({
                                    ...current,
                                    [node.id]: event.target.value
                                  }))
                                }
                              >
                                {targetSections.map(section => (
                                  <option key={section.id} value={section.id}>
                                    {'— '.repeat(Math.min(3, section.depth))}
                                    {section.computedNumberLabel} {section.titleText || section.defaultTitle}
                                  </option>
                                ))}
                                <option value="__new_subtitle__">
                                  + Créer un nouveau sous-titre « Règles d’emploi »
                                </option>
                              </select>
                            </label>
                            <button
                              type="button"
                              disabled={selectedIndices.length === 0}
                              onClick={() => handleMoveRuleCards(node, selectedIndices, chosenTargetId)}
                              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0b3c5d] px-3.5 text-xs font-semibold text-white transition hover:bg-[#072a3f] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                            >
                              <CornerDownRight size={14} />
                              <span>
                                Déplacer ({selectedIndices.length})
                              </span>
                            </button>
                          </div>
                        </div>

                        {node.ruleCards.map((cardNode, idx) => {
                          const prevCard = idx > 0 ? node.ruleCards[idx - 1] : null;
                          const canIndentCard =
                            Boolean(prevCard) &&
                            cardNode.effectiveRelLevel < Math.min(2, (prevCard?.effectiveRelLevel ?? 0) + 1);
                          const isChecked = selectedIndices.includes(cardNode.index);
                          const updateCardPdf = (patch: Record<string, any>) => {
                            const nextCards = currentCards.map((c, cIdx) =>
                              cIdx === cardNode.index
                                ? { ...c, pdf: { ...(c?.pdf || {}), ...patch } }
                                : c
                            );
                            updateBlock(node.path, { cards: nextCards });
                          };
                          const moveCard = (delta: number) => {
                            const target = idx + delta;
                            if (target < 0 || target >= currentCards.length) return;
                            const nextCards = [...currentCards];
                            [nextCards[idx], nextCards[target]] = [nextCards[target], nextCards[idx]];
                            updateBlock(node.path, { cards: nextCards });
                          };
                          return (
                            <div
                              key={cardNode.index}
                              className={`space-y-2.5 rounded-xl border p-3 transition ${
                                isChecked
                                  ? 'border-[#0b3c5d]/50 bg-[#f4f8fb]'
                                  : 'border-slate-200 bg-slate-50/70'
                              } ${mobileIndentClass(cardNode.effectiveRelLevel)}`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 pr-1">
                                  <input
                                    type="checkbox"
                                    className="h-5 w-5 shrink-0 accent-[#0b3c5d]"
                                    checked={isChecked}
                                    aria-label={`Sélectionner la règle ${cardNode.computedNumberLabel}`}
                                    onChange={() => toggleRuleCardSelection(node.id, cardNode.index)}
                                  />
                                  <span className="font-mono text-xs font-bold tabular-nums text-[#0b3c5d]">
                                    {cardNode.computedNumberLabel}
                                  </span>
                                </label>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    className={touchActionBtnClass}
                                    aria-label={`Sortir la règle ${cardNode.computedNumberLabel}`}
                                    disabled={cardNode.effectiveRelLevel <= 0}
                                    onClick={() => updateCardPdf({ level: Math.max(0, cardNode.effectiveRelLevel - 1) })}
                                  >
                                    <ArrowLeft size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    className={touchActionBtnClass}
                                    aria-label={`Imbriquer la règle ${cardNode.computedNumberLabel}`}
                                    disabled={!canIndentCard}
                                    onClick={() => updateCardPdf({ level: Math.min(2, cardNode.effectiveRelLevel + 1) })}
                                  >
                                    <ArrowRight size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    className={touchActionBtnClass}
                                    aria-label={`Monter la règle ${cardNode.computedNumberLabel}`}
                                    disabled={idx === 0}
                                    onClick={() => moveCard(-1)}
                                  >
                                    <ArrowUp size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    className={touchActionBtnClass}
                                    aria-label={`Descendre la règle ${cardNode.computedNumberLabel}`}
                                    disabled={idx === node.ruleCards.length - 1}
                                    onClick={() => moveCard(1)}
                                  >
                                    <ArrowDown size={14} />
                                  </button>
                                </div>
                              </div>
                              <input
                                className={inputClass}
                                value={cardNode.card?.pdf?.title ?? cardNode.card?.title ?? ''}
                                onChange={event => updateCardPdf({ title: event.target.value })}
                                placeholder="Titre de la règle"
                              />
                              <div className="grid grid-cols-3 gap-1.5">
                                {numberingOptions.map(option => (
                                  <button
                                    key={option.value}
                                    type="button"
                                    aria-pressed={cardNode.numbering === option.value}
                                    onClick={() => updateCardPdf({ numbering: option.value })}
                                    className={`inline-flex min-h-11 items-center justify-center rounded-xl border px-2 text-xs font-semibold whitespace-nowrap ${
                                      cardNode.numbering === option.value
                                        ? 'border-[#0b3c5d] bg-[#0b3c5d] text-white'
                                        : 'border-slate-200 bg-white text-slate-700'
                                    }`}
                                  >
                                    {option.label}
                                  </button>
                                ))}
                              </div>
                              {cardNode.numbering === 'custom' && (
                                <input
                                  className={inputClass}
                                  value={cardNode.customNumber}
                                  onChange={event => updateCardPdf({ customNumber: event.target.value })}
                                  placeholder="Ex. A)"
                                />
                              )}
                              {targetSections.length > 0 && (
                                <label className="block">
                                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                                    Déplacer cette règle vers un sous-titre
                                  </span>
                                  <select
                                    className={inputClass}
                                    value=""
                                    aria-label={`Déplacer ${cardNode.titleText || 'cette règle'} vers un sous-titre`}
                                    onChange={event => {
                                      if (!event.target.value) return;
                                      handleMoveRuleCards(node, [cardNode.index], event.target.value);
                                    }}
                                  >
                                    <option value="">Choisir un sous-titre cible…</option>
                                    {targetSections.map(section => (
                                      <option key={section.id} value={section.id}>
                                        {'— '.repeat(Math.min(3, section.depth))}
                                        {section.computedNumberLabel} {section.titleText || section.defaultTitle}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              )}
                              <label className="flex min-h-11 items-center justify-between gap-2 text-xs font-medium text-slate-700">
                                <span>Afficher ce sous-titre dans le PDF</span>
                                <input
                                  type="checkbox"
                                  className="h-5 w-5 accent-[#0b3c5d]"
                                  checked={cardNode.isVisible}
                                  onChange={event => updateCardPdf({ includeHeading: event.target.checked })}
                                />
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Multi-level list editor for steps_text */}
              {node.block.type === 'steps_text' && renderMultiLevelListEditor(node)}

              {/* Sub-title creation & inline delete confirmation */}
              <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
                {(node.block.type === 'module' || node.effectiveRelLevel < 3) ? (
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#0b3c5d]/25 bg-[#f4f8fb] px-3.5 text-xs font-semibold text-[#0b3c5d] hover:bg-[#e6f0f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] whitespace-nowrap"
                    onClick={() => addSubHeadingForNode(node)}
                  >
                    <Plus size={14} />
                    <span>Ajouter un sous-titre</span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">
                    Aperçu : <strong className="text-slate-600">{node.computedHeading || 'Masqué'}</strong>
                  </span>
                )}

                {isConfirmingDelete ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                    <span className="text-xs font-semibold text-rose-800">
                      {hasChildren
                        ? 'Supprimer cette section et ses sous-éléments ?'
                        : 'Supprimer cet élément de la leçon ?'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className={touchActionBtnClass}
                        onClick={() => setConfirmDeleteNodeId(null)}
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-rose-700 px-3.5 text-xs font-semibold text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 whitespace-nowrap"
                        onClick={() => removeHeading(node.path)}
                      >
                        Confirmer
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={`${touchActionBtnClass} border-rose-200 text-rose-700 hover:bg-rose-50`}
                    aria-label={`Supprimer le bloc ${node.computedNumberLabel}`}
                    onClick={() => setConfirmDeleteNodeId(node.id)}
                  >
                    <Trash2 size={15} />
                    <span>Supprimer</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </article>

        {node.children.length > 0 && (
          <div className="space-y-2.5">{node.children.map(renderNode)}</div>
        )}
      </div>
    );
  };

  const renderPreviewNode = (node: PdfStructureNode): React.ReactNode => {
    return (
      <div key={node.id} className={`space-y-1.5 ${node.depth > 0 ? mobileIndentClass(node.depth) : ''}`}>
        <button
          type="button"
          onClick={() => {
            setViewMode('edit');
            setExpandedIds(current => ({ ...current, [node.id]: true }));
          }}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d]"
        >
          <span
            className={`min-w-0 text-sm ${
              node.depth === 0 ? 'font-bold text-[#072a3f]' : 'font-semibold text-slate-800'
            } ${!node.isVisible ? 'text-slate-400 line-through' : ''}`}
          >
            {node.isVisible ? node.computedHeading : `${node.titleText || node.defaultTitle} (titre masqué)`}
          </span>
          <span className="shrink-0 text-xs font-medium text-[#0b3c5d]">Modifier</span>
        </button>

        {node.block.type === 'rule_cards' && node.ruleCards.length > 0 && (
          <div className="ml-4 space-y-1 border-l border-slate-200 pl-3">
            {node.ruleCards.map(cardNode => (
              <button
                key={cardNode.index}
                type="button"
                onClick={() => {
                  setViewMode('edit');
                  setActiveNodeId(node.id);
                  setCreatorReferenceId(node.id);
                  setExpandedIds(current => ({ ...current, [node.id]: true }));
                  setExpandedRuleCardsNodeId(current => ({ ...current, [node.id]: true }));
                }}
                className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] ${mobileIndentClass(cardNode.effectiveRelLevel)}`}
              >
                <span className={cardNode.isVisible ? 'text-slate-700' : 'text-slate-400 line-through'}>
                  {cardNode.isVisible ? cardNode.computedHeading : `${cardNode.titleText || 'Règle'} (masquée)`}
                </span>
                <span className="shrink-0 font-medium text-[#0b3c5d]">Organiser</span>
              </button>
            ))}
          </div>
        )}

        {node.block.type === 'steps_text' && node.listSteps.length > 0 && (
          <div className="ml-3 space-y-1 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
            {node.listSteps.map(stepItem => (
              <div
                key={stepItem.index}
                className={`flex items-baseline gap-2 text-xs text-slate-800 ${listStepIndentClass(stepItem.level)}`}
              >
                {stepItem.prefix && (
                  <span className="font-mono font-bold text-[#0b3c5d]">{stepItem.prefix}</span>
                )}
                <span className="font-medium">
                  {stepItem.titleText || stepItem.exampleText || `Élément ${stepItem.index + 1}`}
                </span>
              </div>
            ))}
          </div>
        )}

        {node.children.length > 0 && (
          <div className="space-y-1.5 pt-0.5">{node.children.map(renderPreviewNode)}</div>
        )}
      </div>
    );
  };

  return (
    <section className="rounded-2xl border border-[#0b3c5d]/20 bg-[#f7fafc] p-3.5 sm:p-5">
      {/* Header */}
      <div className="mb-3.5 flex flex-col gap-3 border-b border-slate-200 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#072a3f] text-white">
            <ListTree size={18} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#072a3f] sm:text-base">Structure du PDF</h3>
            <p className="mt-0.5 text-xs text-slate-600">
              {flatNodes.length} titre{flatNodes.length > 1 ? 's' : ''}
              {subTitleCount ? ` · ${subTitleCount} sous-titre${subTitleCount > 1 ? 's' : ''}` : ''}
              {listBlockCount ? ` · ${listBlockCount} liste${listBlockCount > 1 ? 's' : ''} multiniveau` : ''}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#0b3c5d]/25 bg-white px-3.5 text-xs font-bold text-[#0b3c5d] transition hover:bg-[#e6f0f7] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
            onClick={() => addSubHeadingForNode()}
            disabled={flatNodes.length === 0}
          >
            <Plus size={14} />
            <span>Ajouter un sous-titre</span>
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#072a3f] px-3.5 text-xs font-bold text-white transition hover:bg-[#0b3c5d] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2fa36b] focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
            onClick={() => addHeading()}
          >
            <Plus size={14} />
            <span>Ajouter un titre</span>
          </button>
        </div>
      </div>

      {/* Mode & quick-action toolbar */}
      <div className="mb-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1"
          role="tablist"
          aria-label="Mode d’affichage de la structure PDF"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'edit'}
            onClick={() => setViewMode('edit')}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
              viewMode === 'edit' ? 'bg-[#072a3f] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ListTree size={14} />
            <span>Édition</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'preview'}
            onClick={() => setViewMode('preview')}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
              viewMode === 'preview' ? 'bg-[#072a3f] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <FileText size={14} />
            <span>Aperçu sommaire</span>
          </button>
        </div>

        {viewMode === 'edit' && flatNodes.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <button
              type="button"
              aria-pressed={quickReorder}
              onClick={() => setQuickReorder(current => !current)}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition whitespace-nowrap ${
                quickReorder
                  ? 'border-[#0b3c5d] bg-[#e6f0f7] text-[#072a3f]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ArrowUp size={14} />
              <span>Réorganiser</span>
            </button>
            <button
              type="button"
              onClick={toggleAllExpanded}
              className={touchActionBtnClass}
            >
              <span>{allExpanded ? 'Tout replier' : 'Tout déplier'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Dedicated quick creation section from any selected Title / Subtitle / Sub-subtitle */}
      <div className="mb-3.5 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#072a3f]">
            Créer à partir d’un élément
          </h4>
          <p className="mt-0.5 text-xs text-slate-500">
            Sélectionnez un titre, un sous-titre ou un sous-sous-titre, puis créez directement le niveau souhaité.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-700">
              Point de départ
            </span>
            <select
              className={inputClass}
              aria-label="Sélectionner un titre, sous-titre ou sous-sous-titre de référence"
              value={selectedReferenceNode?.id || ''}
              disabled={flatNodes.length === 0}
              onChange={event => {
                const nextId = event.target.value || null;
                setCreatorReferenceId(nextId);
                if (nextId) setActiveNodeId(nextId);
              }}
            >
              {flatNodes.length === 0 ? (
                <option value="">Aucun titre pour le moment</option>
              ) : (
                flatNodes.map(node => {
                  const role = depthRoleLabels[Math.min(depthRoleLabels.length - 1, node.depth)];
                  const prefixIndent = node.depth > 0 ? `${'— '.repeat(Math.min(3, node.depth))}` : '';
                  const labelText = node.titleText || node.defaultTitle || 'Sans titre';
                  return (
                    <option key={node.id} value={node.id}>
                      {prefixIndent}{node.computedNumberLabel} {labelText} ({role})
                    </option>
                  );
                })
              )}
            </select>
          </label>

          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-700">
              Intitulé du nouvel élément
            </span>
            <input
              type="text"
              className={inputClass}
              value={creatorTitle}
              onChange={event => setCreatorTitle(event.target.value)}
              placeholder="Ex. Cas particuliers (facultatif)"
            />
          </label>
        </div>

        {(() => {
          const refId = selectedReferenceNode?.id || null;
          const plans: Array<{ depth: HeadingCreationDepth; label: string; primary?: boolean }> = [
            { depth: 0, label: 'Créer un titre', primary: true },
            { depth: 1, label: 'Créer un sous-titre' },
            { depth: 2, label: 'Créer un sous-sous-titre' }
          ];
          const resolvedPlans = plans.map(item => ({
            ...item,
            plan: resolveHeadingCreationParent(draft.blocks, refId, item.depth)
          }));
          const subSubPlan = resolvedPlans[2].plan;

          return (
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {resolvedPlans.map(({ depth, label, primary, plan }) => {
                  const disabled = Boolean(plan.reason);
                  const hint = plan.reason
                    ? 'Niv. 2 requis'
                    : plan.mode === 'root-append' || !plan.anchor
                      ? 'À la suite'
                      : plan.mode === 'child-of'
                        ? `Sous ${plan.anchor.computedNumberLabel}`
                        : `Après ${plan.anchor.computedNumberLabel}`;
                  return (
                    <button
                      key={depth}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleCreateFromReference(depth)}
                      className={`inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-xs font-semibold transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] disabled:cursor-not-allowed disabled:opacity-45 ${
                        primary
                          ? 'border-[#072a3f] bg-[#072a3f] text-white hover:bg-[#0b3c5d]'
                          : 'border-[#0b3c5d]/25 bg-[#f4f8fb] text-[#072a3f] hover:bg-[#e6f0f7]'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap">
                        <Plus size={14} className="shrink-0" />
                        <span>{label}</span>
                      </span>
                      <span
                        className={`shrink-0 font-mono text-[11px] font-medium ${
                          primary ? 'text-white/80' : 'text-slate-500'
                        }`}
                      >
                        {hint}
                      </span>
                    </button>
                  );
                })}
              </div>
              {subSubPlan.reason && (
                <p className="text-xs text-slate-500">
                  {subSubPlan.reason}
                </p>
              )}
            </div>
          );
        })()}
      </div>

      {/* Main Content */}
      {viewMode === 'preview' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5">
          <div className="mb-3 border-b border-slate-100 pb-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Sommaire tel qu’imprimé dans le PDF
            </h4>
            <p className="mt-0.5 text-xs text-slate-500">
              Touchez un titre pour revenir directement à son édition.
            </p>
          </div>
          {tree.length > 0 ? (
            <div className="space-y-1.5">{tree.map(renderPreviewNode)}</div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500">
              Aucun titre exportable dans le PDF pour le moment.
            </p>
          )}
          {(recapCount > 0 || hasMindMap) && (
            <div className="mt-3 space-y-1 border-t border-slate-200 pt-3">
              {recapCount > 0 && (
                <div className="flex min-h-10 items-center justify-between gap-2 px-3 text-sm font-bold text-[#072a3f]">
                  <span>À retenir</span>
                  <span className="text-xs font-normal text-slate-500">Fixé en fin de cours</span>
                </div>
              )}
              {hasMindMap && (
                <div className="flex min-h-10 items-center justify-between gap-2 px-3 text-sm font-bold text-[#072a3f]">
                  <span>Carte mentale</span>
                  <span className="text-xs font-normal text-slate-500">Fixée en dernière page</span>
                </div>
              )}
            </div>
          )}
        </div>
      ) : tree.length > 0 ? (
        <div className="space-y-2.5">
          {tree.map(renderNode)}
          {(recapCount > 0 || hasMindMap) && (
            <div className="border-t border-slate-200 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-slate-600">
                <span className="font-semibold text-slate-700">
                  {[
                    recapCount > 0 ? 'À retenir' : '',
                    hasMindMap ? 'Carte mentale' : ''
                  ].filter(Boolean).join(' · ')}
                </span>
                <span>Toujours placés à la fin du document</span>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p className="text-xs text-slate-600">
            Aucun titre configuré pour le PDF. Ajoutez une section ou un bloc pédagogique ci-dessous.
          </p>
        </div>
      )}
    </section>
  );
};
