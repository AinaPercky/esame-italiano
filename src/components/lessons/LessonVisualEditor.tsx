import React from 'react';
import {
  ArrowDown, ArrowUp, BookOpen, Copy, Plus, Rows3, Trash2
} from 'lucide-react';
import type { LessonDraft, LessonBlock, LessonBlockType } from '../../types/lessons';

type Props = {
  draft: LessonDraft;
  onChange: (draft: LessonDraft) => void;
};

const blockLabels: Record<LessonBlockType, string> = {
  dialogue: 'Dialogue',
  vocab_cards: 'Cartes de vocabulaire',
  rules_table: 'Tableau de règles',
  rule_cards: 'Cartes de règles',
  example_list: 'Exemples',
  steps_text: 'Explication / étapes',
  key_value_list: 'Liste de notions',
  chips: 'Mots-clés',
  tip: 'À retenir',
  warning: 'Attention / exception',
  recap: 'Résumé de la leçon',
  formula: 'Formule grammaticale',
  exceptions: 'Exceptions',
  discovery: 'Questionnaire guidé',
  module: 'Module pédagogique'
};

const blockTemplates: Record<LessonBlockType, any> = {
  dialogue: { lines: [{ speaker: 'Marta', side: 'left', it: '', fr: '' }, { speaker: 'Luca', side: 'right', it: '', fr: '' }] },
  vocab_cards: { items: [{ it: '', fr: '' }] },
  rules_table: { title: 'Tableau de grammaire', label: 'Élément', columns: ['Forme', 'Utilisation', 'Exemple'], rows: [{ label: '', cells: ['', '', ''] }] },
  rule_cards: { cards: [{ title: '', text: '', examples: [{ it: '', fr: '' }] }] },
  example_list: { examples: [{ it: '', fr: '' }] },
  steps_text: { steps: [{ title: '', it: '', fr: '' }] },
  key_value_list: { rows: [{ key: '', it: '', fr: '' }] },
  chips: { items: [{ it: '', fr: '' }] },
  tip: { title: 'À retenir', text: '' },
  warning: { title: 'Attention', text: '' },
  recap: { title: 'Résumé', bullets: [''] },
  formula: { title: 'Formule grammaticales', formulas: [{ label: '', parts: [{ text: '', kind: 'fixed' }, { text: '', kind: 'slot', hint: '' }], examples: [{ it: '', fr: '' }] }] },
  exceptions: { title: 'Exceptions', items: [{ rule: '', explanation: '', examples: [{ it: '', fr: '' }] }] },
  discovery: { steps: [{ id: 'step-1', kind: 'choose', prompt: '', data: { options: [{ text: '', correct: true, reply: '' }, { text: '', correct: false, reply: '' }] }, hints: [''], ok: '', ko: '', insight: '' }] },
  module: { title: '', emoji: '📘', tag_type: 'theme', blocks: [{ type: 'tip', content: { text: '' } }] }
};

const humanize = (key: string) => key
  .replace(/_/g, ' ')
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/^./, value => value.toLocaleUpperCase('fr'));

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

function setAtPath(source: any, path: (string | number)[], value: any): any {
  if (!path.length) return value;
  const [head, ...tail] = path;
  const copy = Array.isArray(source) ? [...source] : { ...(source || {}) };
  copy[head as any] = setAtPath(source?.[head as any], tail, value);
  return copy;
}

function emptyLike(value: any): any {
  if (Array.isArray(value)) return [];
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).map(key => [key, emptyLike(value[key])]));
  if (typeof value === 'number') return 0;
  if (typeof value === 'boolean') return false;
  return '';
}

const inputClass = 'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-xs outline-none transition focus:border-[#0b3c5d] focus:ring-2 focus:ring-[#0b3c5d]/15';
const labelClass = 'mb-1 block text-xs font-semibold text-slate-700';

export const LessonVisualEditor: React.FC<Props> = ({ draft, onChange }) => {
  const update = (patch: Partial<LessonDraft>) => onChange({ ...draft, ...patch });
  const updateBlock = (index: number, block: LessonBlock) => {
    const blocks = [...draft.blocks];
    blocks[index] = block;
    update({ blocks });
  };

  const renderNode = (value: any, path: (string | number)[], label: string, depth: number, blockIndex: number, block: LessonBlock): React.ReactNode => {
    const pathKey = path.join('.');
    if (Array.isArray(value)) {
      const sample = value[0];
      return (
        <section key={pathKey} className={depth === 0 ? 'space-y-2' : 'rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700">{humanize(label)} <span className="font-normal text-slate-400">({value.length})</span></label>
            <button type="button" onClick={() => updateBlock(blockIndex, { ...block, content: setAtPath(block.content, path, [...value, sample !== undefined ? emptyLike(sample) : '']) })} className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#0b3c5d]/20 bg-white px-2.5 text-xs font-semibold text-[#0b3c5d] hover:bg-[#e6f0f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d]">
              <Plus size={13} /> Ajouter
            </button>
          </div>
          {value.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-3 text-xs text-slate-500">Aucun élément pour le moment. Utilisez « Ajouter » pour commencer.</p>}
          {value.map((item, index) => (
            <div key={index} className="relative rounded-xl border border-slate-200 bg-white p-3 pr-11">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{humanize(label)} · {index + 1}</span>
                <button type="button" aria-label={`Supprimer ${humanize(label)} ${index + 1}`} onClick={() => updateBlock(blockIndex, { ...block, content: setAtPath(block.content, path, value.filter((_: any, i: number) => i !== index)) })} className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"><Trash2 size={15} /></button>
              </div>
              {renderNode(item, [...path, index], String(index), depth + 1, blockIndex, block)}
            </div>
          ))}
        </section>
      );
    }
    if (value && typeof value === 'object') {
      const entries = Object.entries(value);
      return (
        <div key={pathKey} className={depth === 0 ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
          {entries.map(([key, child]) => {
            const fullPath = [...path, key];
            return (
              <div key={fullPath.join('.')} className={Array.isArray(child) || (child && typeof child === 'object') ? 'sm:col-span-2 min-w-0' : 'min-w-0'}>
                {renderNode(child, fullPath, key, depth + 1, blockIndex, block)}
              </div>
            );
          })}
          {depth > 0 && entries.length === 0 && <p className="text-xs text-slate-400">Objet vide</p>}
        </div>
      );
    }
    if (typeof value === 'boolean') {
      return <label key={pathKey} className="flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"><input type="checkbox" checked={value} onChange={event => updateBlock(blockIndex, { ...block, content: setAtPath(block.content, path, event.target.checked) })} className="h-4 w-4 accent-[#0b3c5d]" />{humanize(label)}</label>;
    }
    if (typeof value === 'number') {
      return <label key={pathKey} className="block"><span className={labelClass}>{humanize(label)}</span><input type="number" value={value} onChange={event => updateBlock(blockIndex, { ...block, content: setAtPath(block.content, path, Number(event.target.value)) })} className={inputClass} /></label>;
    }
    const isLong = String(value ?? '').length > 80 || /text|description|prompt|insight|reply|explanation|content|objective|hint|message|fr|it/i.test(label);
    return <label key={pathKey} className="block"><span className={labelClass}>{humanize(label)}</span>{isLong ? <textarea rows={3} value={value ?? ''} onChange={event => updateBlock(blockIndex, { ...block, content: setAtPath(block.content, path, event.target.value) })} className={inputClass + ' min-h-[84px] resize-y'} /> : <input type="text" value={value ?? ''} onChange={event => updateBlock(blockIndex, { ...block, content: setAtPath(block.content, path, event.target.value) })} className={inputClass} />}</label>;
  };

  const addBlock = (type: LessonBlockType) => {
    update({ blocks: [...draft.blocks, { type, content: clone(blockTemplates[type]), position: draft.blocks.length }] });
  };
  const moveBlock = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= draft.blocks.length) return;
    const blocks = [...draft.blocks];
    [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
    update({ blocks: blocks.map((block, position) => ({ ...block, position })) });
  };

  const renderTableEditor = (block: LessonBlock, index: number) => {
    const content = block.content || {};
    const columns: string[] = Array.isArray(content.columns) ? content.columns : [];
    const rows: Array<{ label?: string; cells?: string[] }> = Array.isArray(content.rows) ? content.rows : [];
    const updateTable = (patch: Record<string, any>) => updateBlock(index, { ...block, content: { ...content, ...patch } });
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block"><span className={labelClass}>Titre du tableau</span><input className={inputClass} value={content.title || ''} onChange={e => updateTable({ title: e.target.value })} /></label>
          <label className="block"><span className={labelClass}>Intitulé de la première colonne</span><input className={inputClass} value={content.label || ''} onChange={e => updateTable({ label: e.target.value })} /></label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="text-xs font-bold text-slate-700">Structure du tableau</h5>
          <button type="button" onClick={() => updateTable({ columns: [...columns, `Colonne ${columns.length + 1}`], rows: rows.map(row => ({ ...row, cells: [...(row.cells || []), ''] })) })} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#0b3c5d]/20 bg-white px-3 text-xs font-semibold text-[#0b3c5d] hover:bg-[#e6f0f7]"><Plus size={14} /> Ajouter une colonne</button>
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-[620px] w-full border-collapse text-left">
            <thead className="bg-slate-50">
              <tr>
                <th className="w-44 border-b border-r border-slate-200 p-2"><span className="text-[11px] font-semibold text-slate-600">{content.label || 'Intitulé'}</span></th>
                {columns.map((column, columnIndex) => <th key={columnIndex} className="min-w-40 border-b border-r border-slate-200 p-2"><label className="sr-only">{`Nom de la colonne ${columnIndex + 1}`}</label><input className={inputClass} value={column} onChange={e => updateTable({ columns: columns.map((item, i) => i === columnIndex ? e.target.value : item) })} /></th>)}
                <th className="w-12 border-b border-slate-200 p-2"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => <tr key={rowIndex}>
                <th className="border-b border-r border-slate-200 bg-slate-50/60 p-2 align-top"><label className="sr-only">{`Intitulé de la ligne ${rowIndex + 1}`}</label><input className={inputClass} value={row.label || ''} onChange={e => updateTable({ rows: rows.map((item, i) => i === rowIndex ? { ...item, label: e.target.value } : item) })} /></th>
                {columns.map((_, columnIndex) => <td key={columnIndex} className="border-b border-r border-slate-200 p-2 align-top"><label className="sr-only">{`Cellule ligne ${rowIndex + 1}, colonne ${columnIndex + 1}`}</label><textarea rows={2} className={inputClass + ' min-h-[64px] resize-y'} value={row.cells?.[columnIndex] || ''} onChange={e => updateTable({ rows: rows.map((item, i) => i === rowIndex ? { ...item, cells: columns.map((__, j) => j === columnIndex ? e.target.value : (item.cells?.[j] || '')) } : item) })} /></td>)}
                <td className="border-b border-slate-200 p-2 align-top"><button type="button" aria-label={`Supprimer la ligne ${rowIndex + 1}`} onClick={() => updateTable({ rows: rows.filter((_, i) => i !== rowIndex) })} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={15} /></button></td>
              </tr>)}
              {!rows.length && <tr><td colSpan={columns.length + 2} className="p-5 text-center text-xs text-slate-500">Aucune ligne. Ajoutez une ligne pour commencer le tableau.</td></tr>}
            </tbody>
          </table>
        </div>
        <button type="button" onClick={() => updateTable({ rows: [...rows, { label: '', cells: columns.map(() => '') }] })} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#e6f0f7] px-3 text-xs font-bold text-[#072a3f] hover:bg-[#d8e9f4]"><Plus size={14} /> Ajouter une ligne</button>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
          <BookOpen size={18} className="text-[#0b3c5d]" />
          <div><h3 className="text-sm font-bold text-slate-900">Informations générales</h3><p className="text-xs text-slate-500">Les informations qui identifient et organisent la leçon.</p></div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block sm:col-span-2"><span className={labelClass}>Titre en italien</span><input className={inputClass} value={draft.title_it} onChange={e => update({ title_it: e.target.value })} /></label>
          <label className="block"><span className={labelClass}>Titre en français</span><input className={inputClass} value={draft.title_fr} onChange={e => update({ title_fr: e.target.value })} /></label>
          <label className="block sm:col-span-2 lg:col-span-3"><span className={labelClass}>Objectif pédagogique</span><textarea rows={2} className={inputClass} value={draft.objective} onChange={e => update({ objective: e.target.value })} /></label>
          <label className="block"><span className={labelClass}>Identifiant (slug)</span><input className={inputClass} value={draft.slug} onChange={e => update({ slug: e.target.value })} /></label>
          <label className="block"><span className={labelClass}>Catégorie</span><select className={inputClass} value={draft.type} onChange={e => update({ type: e.target.value as LessonDraft['type'] })}>{[['grammaire','Grammaire'],['vocabulaire','Vocabulaire'],['fonction','Fonction'],['theme','Thème'],['prononciation','Prononciation']].map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="block"><span className={labelClass}>Niveau</span><select className={inputClass} value={draft.level} onChange={e => update({ level: e.target.value as LessonDraft['level'] })}>{['A1','A2','B1','B2','C1'].map(v => <option key={v}>{v}</option>)}</select></label>
          <label className="block"><span className={labelClass}>Durée (minutes)</span><input type="number" min="1" className={inputClass} value={draft.duration_min} onChange={e => update({ duration_min: Math.max(1, Number(e.target.value)) })} /></label>
          <label className="block"><span className={labelClass}>Méthode</span><select className={inputClass} value={draft.method} onChange={e => update({ method: e.target.value as LessonDraft['method'] })}><option value="inductive">Inductive</option><option value="direct">Directe</option></select></label>
          <label className="block"><span className={labelClass}>Accès</span><select className={inputClass} value={draft.access} onChange={e => update({ access: e.target.value as LessonDraft['access'] })}><option value="free">Gratuit</option><option value="pass">Abonnement</option></select></label>
          <label className="block"><span className={labelClass}>Publication</span><select className={inputClass} value={draft.status} onChange={e => update({ status: e.target.value as LessonDraft['status'] })}><option value="draft">Brouillon</option><option value="published">Publiée</option></select></label>
          <label className="block"><span className={labelClass}>Ordre d'affichage</span><input type="number" className={inputClass} value={draft.sort_order} onChange={e => update({ sort_order: Number(e.target.value) })} /></label>
          <label className="block sm:col-span-2"><span className={labelClass}>Référence de quiz associé (facultatif)</span><input className={inputClass} value={draft.quiz_ref || ''} onChange={e => update({ quiz_ref: e.target.value || null })} placeholder="Identifiant du quiz" /></label>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><h3 className="text-sm font-bold text-slate-900">Contenu pédagogique</h3><p className="text-xs text-slate-500">Chaque partie est un bloc indépendant que vous pouvez compléter et réorganiser.</p></div>
          <span className="rounded-full bg-[#e6f0f7] px-3 py-1 text-xs font-bold text-[#072a3f]">{draft.blocks.length} partie(s)</span>
        </div>
        {draft.blocks.map((block, index) => {
          return (
            <article key={block.id || index} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-3 sm:px-4">
                <div className="flex min-w-0 items-center gap-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e6f0f7] text-[#0b3c5d]"><Rows3 size={16} /></span><div className="min-w-0"><h4 className="truncate text-sm font-bold text-slate-900">{blockLabels[block.type] || humanize(block.type)}</h4><p className="text-[11px] text-slate-500">Partie {index + 1} · {block.type}</p></div></div>
                <div className="flex items-center gap-1">
                  <button type="button" disabled={index === 0} aria-label="Monter la partie" onClick={() => moveBlock(index, -1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35"><ArrowUp size={15} /></button>
                  <button type="button" disabled={index === draft.blocks.length - 1} aria-label="Descendre la partie" onClick={() => moveBlock(index, 1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35"><ArrowDown size={15} /></button>
                  <button type="button" aria-label="Dupliquer la partie" onClick={() => update({ blocks: [...draft.blocks.slice(0,index+1), { ...clone(block), id: undefined }, ...draft.blocks.slice(index+1)] })} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"><Copy size={15} /></button>
                  <button type="button" aria-label="Supprimer la partie" onClick={() => update({ blocks: draft.blocks.filter((_, i) => i !== index).map((item, position) => ({ ...item, position })) })} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"><Trash2 size={15} /></button>
                </div>
              </header>
              <div className="space-y-4 p-3 sm:p-4">
                {block.type === 'rules_table' ? renderTableEditor(block, index) : renderNode(block.content, [], 'Contenu', 0, index, block)}
              </div>
            </article>
          );
        })}
        <div className="rounded-2xl border border-dashed border-[#0b3c5d]/35 bg-[#f5f9fc] p-4">
          <div className="mb-3 flex items-center gap-2"><Plus size={17} className="text-[#0b3c5d]" /><div><h4 className="text-sm font-bold text-slate-900">Ajouter une partie</h4><p className="text-xs text-slate-500">Choisissez le type de contenu à insérer dans la leçon.</p></div></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {(Object.keys(blockLabels) as LessonBlockType[]).map(type => <button key={type} type="button" onClick={() => addBlock(type)} className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 shadow-xs hover:border-[#0b3c5d]/40 hover:bg-[#e6f0f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d]"><Plus size={13} className="shrink-0 text-[#0b3c5d]" /><span>{blockLabels[type]}</span></button>)}
          </div>
        </div>
      </section>
    </div>
  );
};
