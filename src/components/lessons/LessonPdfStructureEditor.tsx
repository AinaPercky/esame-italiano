import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Heading1, ListTree, Plus, Trash2 } from 'lucide-react';
import type { LessonBlock, LessonDraft } from '../../types/lessons';

type NumberingMode = 'auto' | 'none' | 'custom';

type Props = {
  draft: LessonDraft;
  onChange: (draft: LessonDraft) => void;
};

const inputClass = 'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0b3c5d] focus:ring-2 focus:ring-[#0b3c5d]/15';
const buttonClass = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] disabled:cursor-not-allowed disabled:opacity-40';

const labels: Record<string, string> = {
  module: 'Section / sous-section',
  rules_table: 'Tableau de règles',
  formula: 'Formule grammaticale',
  rule_cards: 'Cartes de règles',
  exceptions: 'Exceptions',
  vocab_cards: 'Vocabulaire',
  chips: 'Expressions',
  example_list: 'Exemples',
  steps_text: 'Étapes / liste',
  key_value_list: 'Liste de notions',
  tip: 'Conseil',
  warning: 'Attention',
  recap: 'Bilan'
};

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
  return blocks.map((block, current) => current === index && block.type === 'module'
    ? { ...block, content: { ...block.content, blocks: replaceBlocksAtPath(block.content?.blocks || [], rest, next) } }
    : block);
}

function pathLabel(path: number[]): string {
  return path.map(value => value + 1).join('.');
}

function fallbackTitle(block: LessonBlock): string {
  return String(block.content?.pdf?.title || block.content?.title || labels[block.type] || 'Section');
}

function pdfBlockRank(block: LessonBlock): number {
  const ranks: Record<string, number> = {
    vocab_cards: 1, chips: 1, rules_table: 2, formula: 3, rule_cards: 4, steps_text: 4,
    exceptions: 5, example_list: 6, key_value_list: 6, tip: 7, warning: 7, recap: 8, module: 9
  };
  return ranks[block.type] ?? 8;
}

function orderedPdfEntries(blocks: LessonBlock[]): Array<{ block: LessonBlock; index: number }> {
  const entries = blocks.map((block, index) => ({ block, index }))
    .filter(({ block }) => block.type !== 'dialogue' && block.type !== 'discovery');
  const hasManualOrder = entries.some(({ block }) => Number.isFinite(block.content?.pdf?.order));
  return entries.sort((a, b) => {
    if (hasManualOrder) {
      const aOrder = Number.isFinite(a.block.content?.pdf?.order) ? Number(a.block.content.pdf.order) : pdfBlockRank(a.block) * 1000;
      const bOrder = Number.isFinite(b.block.content?.pdf?.order) ? Number(b.block.content.pdf.order) : pdfBlockRank(b.block) * 1000;
      return aOrder - bOrder;
    }
    return pdfBlockRank(a.block) - pdfBlockRank(b.block);
  });
}

function isPdfHeadingBlock(block: LessonBlock): boolean {
  return !['dialogue', 'discovery', 'tip', 'warning', 'recap'].includes(block.type)
    && !(block.type === 'key_value_list' && !block.content?.title);
}

function withPdfOrder(block: LessonBlock, order: number): LessonBlock {
  return { ...block, content: { ...block.content, pdf: { ...(block.content?.pdf || {}), order } } };
}

export const LessonPdfStructureEditor: React.FC<Props> = ({ draft, onChange }) => {
  const updateSiblings = (parentPath: number[], next: LessonBlock[]) => onChange({
    ...draft,
    blocks: replaceBlocksAtPath(draft.blocks, parentPath, next)
  });

  const updateBlock = (path: number[], patch: Record<string, any>) => {
    const parentPath = path.slice(0, -1);
    const index = path[path.length - 1];
    const siblings = getBlocksAtPath(draft.blocks, parentPath);
    const block = siblings[index];
    if (!block) return;
    const next = siblings.map((item, i) => i === index ? { ...item, content: { ...item.content, ...patch } } : item);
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
    const ordered = orderedPdfEntries(siblings);
    const headings = ordered.filter(({ block }) => isPdfHeadingBlock(block));
    const currentPosition = headings.findIndex(entry => entry.index === index);
    const target = headings[currentPosition + delta];
    if (currentPosition < 0 || !target) return;
    const currentOrderIndex = ordered.findIndex(entry => entry.index === index);
    const targetOrderIndex = ordered.findIndex(entry => entry.index === target.index);
    [ordered[currentOrderIndex], ordered[targetOrderIndex]] = [ordered[targetOrderIndex], ordered[currentOrderIndex]];
    const next = [...siblings];
    ordered.forEach((entry, order) => { next[entry.index] = withPdfOrder(entry.block, order); });
    updateSiblings(parentPath, next);
  };

  const indentBlock = (path: number[]) => {
    const parentPath = path.slice(0, -1);
    const index = path[path.length - 1];
    const siblings = [...getBlocksAtPath(draft.blocks, parentPath)];
    const ordered = orderedPdfEntries(siblings);
    const headings = ordered.filter(({ block }) => isPdfHeadingBlock(block));
    const currentPosition = headings.findIndex(entry => entry.index === index);
    const previousEntry = headings[currentPosition - 1];
    const selected = siblings[index];
    const previous = previousEntry ? siblings[previousEntry.index] : null;
    if (!selected || !previous || previous.type !== 'module') return;
    const previousIndex = previousEntry!.index;
    const nestedBlocks = [...(previous.content?.blocks || []), selected].map((block, order) => withPdfOrder(block, order));
    const updatedPrevious = { ...previous, content: { ...previous.content, blocks: nestedBlocks } };
    const remainingOrdered = ordered.filter(entry => entry.index !== index)
      .map(entry => entry.index === previousIndex ? updatedPrevious : entry.block);
    const orderByBlock = new Map<LessonBlock, number>(remainingOrdered.map((block, order) => [block, order] as const));
    const next = siblings.map((block, i) => i === previousIndex ? updatedPrevious : block)
      .filter((_, i) => i !== index)
      .map(block => orderByBlock.has(block) ? withPdfOrder(block, orderByBlock.get(block)!) : block);
    updateSiblings(parentPath, next);
  };

  const outdentBlock = (path: number[]) => {
    const parentPath = path.slice(0, -1);
    if (!parentPath.length) return;
    const index = path[path.length - 1];
    const parentIndex = parentPath[parentPath.length - 1];
    const grandPath = parentPath.slice(0, -1);
    const parentSiblings = [...getBlocksAtPath(draft.blocks, parentPath)];
    const selected = parentSiblings[index];
    const grandSiblings = [...getBlocksAtPath(draft.blocks, grandPath)];
    const parent = grandSiblings[parentIndex];
    if (!selected || !parent || parent.type !== 'module') return;
    const remainingChildren = parentSiblings.filter((_, i) => i !== index).map((block, order) => ({
      ...block,
      content: { ...block.content, pdf: { ...(block.content?.pdf || {}), order } }
    }));
    const updatedParent = {
      ...parent,
      content: { ...parent.content, blocks: remainingChildren }
    };
    const next = grandSiblings.flatMap((block, i) => i === parentIndex ? [updatedParent, selected] : [block])
      .map((block, order) => ({ ...block, content: { ...block.content, pdf: { ...(block.content?.pdf || {}), order } } }));
    updateSiblings(grandPath, next);
  };

  const addHeading = (parentPath: number[] = []) => {
    const siblings = getBlocksAtPath(draft.blocks, parentPath);
    const next = [...siblings, {
      type: 'module' as const,
      content: {
        title: 'Nouvelle section',
        blocks: [],
        pdf: { numbering: 'auto' as NumberingMode, includeHeading: true, order: siblings.length }
      }
    }].map((block, order) => ({
      ...block,
      content: { ...block.content, pdf: { ...(block.content?.pdf || {}), order } }
    }));
    updateSiblings(parentPath, next);
  };

  const removeHeading = (path: number[]) => {
    const parentPath = path.slice(0, -1);
    const index = path[path.length - 1];
    const siblings = getBlocksAtPath(draft.blocks, parentPath);
    const block = siblings[index];
    if (!block) return;
    const hasChildren = block.type === 'module' && (block.content?.blocks || []).length > 0;
    const message = hasChildren
      ? 'Supprimer cette section et tous ses sous-éléments du contenu de la leçon ?'
      : 'Supprimer cet élément du contenu de la leçon ?';
    if (!window.confirm(message)) return;
    updateSiblings(parentPath, siblings.filter((_, i) => i !== index));
  };

  const renderTree = (blocks: LessonBlock[], parentPath: number[] = [], depth = 0): React.ReactNode => {
    const ordered = orderedPdfEntries(blocks);
    const headings = ordered.filter(({ block }) => isPdfHeadingBlock(block));
    return (
      <div className={depth ? 'ml-3 space-y-2 border-l-2 border-[#dce8ef] pl-3 sm:ml-6 sm:pl-4' : 'space-y-3'}>
        {headings.map(({ block, index }, headingIndex) => {
          const path = [...parentPath, index];
          const pdf = block.content?.pdf || {};
          const numbering = (pdf.numbering || 'auto') as NumberingMode;
          const title = fallbackTitle(block);
          const listSteps: any[] = block.type === 'steps_text' && Array.isArray(block.content?.steps) ? block.content.steps : [];
          const previousHeading = headings[headingIndex - 1];
          return (
            <article key={block.id || path.join('-')} className="rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e6f0f7] text-[#0b3c5d]"><Heading1 size={16} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Titre {pathLabel(path)} · {labels[block.type] || block.type}</p>
                  <p className="truncate text-sm font-semibold text-slate-900">{title || 'Titre sans nom'}</p>
                </div>
                <button type="button" className={buttonClass} aria-label={`Remonter le niveau du titre ${pathLabel(path)}`} onClick={() => outdentBlock(path)} disabled={parentPath.length === 0}><ArrowLeft size={14} /></button>
                <button type="button" className={buttonClass} aria-label={`Indenter le titre ${pathLabel(path)}`} onClick={() => indentBlock(path)} disabled={!previousHeading || previousHeading.block.type !== 'module'}><ArrowRight size={14} /></button>
                <button type="button" className={buttonClass} aria-label={`Monter le titre ${pathLabel(path)}`} onClick={() => moveBlock(path, -1)} disabled={headingIndex === 0}><ArrowUp size={14} /></button>
                <button type="button" className={buttonClass} aria-label={`Descendre le titre ${pathLabel(path)}`} onClick={() => moveBlock(path, 1)} disabled={headingIndex === headings.length - 1}><ArrowDown size={14} /></button>
                <button type="button" className={buttonClass + ' text-rose-700 hover:bg-rose-50'} aria-label={`Supprimer le bloc ${pathLabel(path)}`} onClick={() => removeHeading(path)}><Trash2 size={14} /></button>
              </div>
              <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Titre affiché dans le PDF</span>
                  <input className={inputClass} value={pdf.title ?? block.content?.title ?? ''} onChange={event => updatePdf(path, { title: event.target.value })} placeholder={labels[block.type] || 'Titre de section'} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Numérotation</span>
                  <select className={inputClass} value={numbering} onChange={event => updatePdf(path, { numbering: event.target.value })}>
                    <option value="auto">Automatique (1, 1.1, 1.1.1)</option>
                    <option value="none">Sans numéro</option>
                    <option value="custom">Numéro personnalisé</option>
                  </select>
                </label>
                {numbering === 'custom' && <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Numéro personnalisé</span>
                  <input className={inputClass} value={pdf.customNumber || ''} onChange={event => updatePdf(path, { customNumber: event.target.value })} placeholder="Ex. A.2 ou 3 bis" />
                </label>}
                <label className="flex min-h-10 items-center gap-2 text-xs font-medium text-slate-700">
                  <input type="checkbox" className="h-4 w-4 accent-[#0b3c5d]" checked={pdf.includeHeading !== false} onChange={event => updatePdf(path, { includeHeading: event.target.checked })} />
                  Afficher ce titre dans le PDF
                </label>
              </div>
              {block.type === 'steps_text' && (
                <section className="border-t border-slate-100 p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2"><ListTree size={16} className="text-[#0b3c5d]" /><h5 className="text-xs font-bold text-slate-800">Liste à plusieurs niveaux</h5></div>
                    <button type="button" className={buttonClass} onClick={() => updateBlock(path, { steps: [...listSteps, { title: '', it: '', fr: '', pdfLevel: 0, pdfMarker: 'number' }] })}><Plus size={13} /> Ajouter un élément</button>
                  </div>
                  <div className="space-y-2">
                    {listSteps.map((step, stepIndex) => {
                      const updateStep = (patch: Record<string, any>) => updateBlock(path, { steps: listSteps.map((item, i) => i === stepIndex ? { ...item, ...patch } : item) });
                      return <div key={step.id || stepIndex} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 sm:grid-cols-[minmax(0,1fr)_110px_130px_auto] sm:items-end">
                        <label className="block"><span className="mb-1 block text-[11px] font-semibold text-slate-600">Élément {stepIndex + 1}</span><input className={inputClass} value={step.title || step.it || ''} onChange={event => updateStep({ title: event.target.value })} placeholder="Titre de l'élément" /></label>
                        <label className="block"><span className="mb-1 block text-[11px] font-semibold text-slate-600">Niveau</span><select className={inputClass} value={Math.min(3, Math.max(0, Number(step.pdfLevel) || 0))} onChange={event => updateStep({ pdfLevel: Number(event.target.value) })}>{[0,1,2,3].map(level => <option key={level} value={level}>{level + 1}</option>)}</select></label>
                        <label className="block"><span className="mb-1 block text-[11px] font-semibold text-slate-600">Marqueur</span><select className={inputClass} value={step.pdfMarker || 'number'} onChange={event => updateStep({ pdfMarker: event.target.value })}><option value="number">1. Numérique</option><option value="letter">a) Alphabétique</option><option value="bullet">• Puce</option><option value="none">Aucun</option></select></label>
                        <div className="flex gap-1">
                          <button type="button" className={buttonClass} aria-label={`Monter l'élément ${stepIndex + 1}`} disabled={stepIndex === 0} onClick={() => updateBlock(path, { steps: listSteps.map((item, i) => i === stepIndex - 1 ? listSteps[stepIndex] : i === stepIndex ? listSteps[stepIndex - 1] : item) })}><ArrowUp size={14} /></button>
                          <button type="button" className={buttonClass} aria-label={`Descendre l'élément ${stepIndex + 1}`} disabled={stepIndex === listSteps.length - 1} onClick={() => updateBlock(path, { steps: listSteps.map((item, i) => i === stepIndex ? listSteps[stepIndex + 1] : i === stepIndex + 1 ? listSteps[stepIndex] : item) })}><ArrowDown size={14} /></button>
                          <button type="button" className={buttonClass + ' text-rose-700 hover:bg-rose-50'} aria-label={`Supprimer l'élément ${stepIndex + 1}`} onClick={() => updateBlock(path, { steps: listSteps.filter((_, i) => i !== stepIndex) })}><Trash2 size={14} /></button>
                        </div>
                      </div>;
                    })}
                    {!listSteps.length && <p className="rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-500">Aucun élément dans cette liste.</p>}
                  </div>
                </section>
              )}
              {block.type === 'module' && (
                <div className="border-t border-slate-100 p-3">
                  <button type="button" className={buttonClass} onClick={() => addHeading(path)}><Plus size={13} /> Ajouter une sous-section</button>
                  {renderTree(block.content?.blocks || [], path, depth + 1)}
                </div>
              )}
            </article>
          );
        })}
      </div>
    );
  };

  return (
    <section className="rounded-2xl border border-[#0b3c5d]/20 bg-[#f7fafc] p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#072a3f] text-white"><ListTree size={18} /></div>
          <div><h3 className="text-sm font-bold text-[#072a3f]">Structure du PDF</h3><p className="text-xs text-slate-600">Titres, numérotation et listes hiérarchiques. Les modifications restent dans le brouillon jusqu’à l’enregistrement de la leçon.</p></div>
        </div>
        <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#072a3f] px-3 py-2 text-xs font-bold text-white hover:bg-[#0b3c5d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2fa36b] focus-visible:ring-offset-2" onClick={() => addHeading()}>
          <Plus size={14} /> Ajouter un titre
        </button>
      </div>
      <div className="mb-3 rounded-lg border border-[#d6e5ef] bg-white p-3 text-xs text-slate-600">
        <strong className="text-[#072a3f]">Convention :</strong> numérotation hiérarchique automatique 1, 1.1, 1.1.1. Vous pouvez désactiver un numéro ou saisir une référence personnalisée. Les boutons fléchés réorganisent les éléments sans glisser-déposer.
      </div>
      {renderTree(draft.blocks)}
    </section>
  );
};
