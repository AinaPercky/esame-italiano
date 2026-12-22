import React from 'react';
import {
  ArrowDown, ArrowUp, BookOpen, Copy, Plus, Rows3, Trash2
} from 'lucide-react';
import type { LessonDraft, LessonBlock, LessonBlockType } from '../../types/lessons';
import { LessonPdfStructureEditor } from './LessonPdfStructureEditor';
import { AudioUploader } from '../audio/AudioUploader';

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
  module: 'Module pédagogique',
  listening: 'Écoute audio (MP3)'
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
  module: { title: '', emoji: '📘', tag_type: 'theme', blocks: [{ type: 'tip', content: { text: '' } }] },
  listening: { title: 'Écoute audio', description: 'Écoutez l’enregistrement puis répondez aux questions.', audio_url: '', audio_filename: '', transcript: '', max_plays: null }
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


const discoveryKindLabels: Record<string, string> = {
  choose: 'QCM', guess_meaning: 'Deviner le sens', compare: 'Comparer', group: 'Classer / regrouper',
  fill_blanks: 'Verbe ou terminaison à trous', mots_trous: 'Mots à trous avec banque',
  complete_table: 'Tableau à compléter', free_text: 'Réponse libre',
  reorder: 'Remettre dans l’ordre', order: 'Ordonner', highlight: 'Repérer / surligner',
  build_formula: 'Construire une formule'
};

const questionDefaults: Record<string, any> = {
  choose: { options: [{ text: '', correct: true, reply: '' }, { text: '', correct: false, reply: '' }] },
  guess_meaning: { options: [{ text: '', correct: true, reply: '' }, { text: '', correct: false, reply: '' }] },
  compare: { options: [{ text: '', correct: true, reply: '' }, { text: '', correct: false, reply: '' }] },
  group: { options: [{ text: '', correct: true, reply: '' }, { text: '', correct: false, reply: '' }] },
  fill_blanks: { group_label: '', items: [{ id: 'item-1', subject: '', stem: '', answer: '' }] },
  mots_trous: { mots_trous: { titre: '', consigne: 'Complétez les phrases avec les mots de la banque.', points_par_phrase: 1, banque: [''], phrases: [{ id: 'phrase-1', debut: '', fin: '', mot: '' }] } },
  complete_table: { columns: ['Colonne 1', 'Colonne 2'], rows: [{ label: '', cells: ['', ''], given: [true, false] }] },
  free_text: { accepted_answers: [''] },
  reorder: { items: [{ id: 'item-1', text: '', value: '' }, { id: 'item-2', text: '', value: '' }], correct_order: ['', ''] },
  order: { items: [{ id: 'item-1', text: '', value: '' }, { id: 'item-2', text: '', value: '' }], correct_order: ['', ''] },
  highlight: { text: '', targets: [''] },
  build_formula: { pieces: [''], correct_answer: '', distractors: [''] }
};

const newQuestion = (index: number, kind = 'choose'): any => ({
  id: `question-${Date.now()}-${index}`, kind, prompt: '', data: clone(questionDefaults[kind]),
  hints: [], ok: '', ko: '', insight: ''
});

const DiscoveryQuestionEditor: React.FC<{ content: any; onChange: (content: any) => void }> = ({ content, onChange }) => {
  const steps: any[] = Array.isArray(content?.steps) ? content.steps : [];
  const patchStep = (index: number, patch: Record<string, any>) => onChange({
    ...content, steps: steps.map((step, i) => i === index ? { ...step, ...patch } : step)
  });
  const patchData = (index: number, patch: Record<string, any>) => patchStep(index, {
    data: { ...(steps[index]?.data || {}), ...patch }
  });
  const updateArray = (index: number, key: string, values: any[]) => patchData(index, { [key]: values });
  const addArrayItem = (index: number, key: string, template: any) => {
    const values = Array.isArray(steps[index]?.data?.[key]) ? steps[index].data[key] : [];
    updateArray(index, key, [...values, clone(template)]);
  };
  const removeArrayItem = (index: number, key: string, itemIndex: number) => {
    const values = steps[index]?.data?.[key] || [];
    updateArray(index, key, values.filter((_: any, i: number) => i !== itemIndex));
  };
  const field = (label: string, value: any, onValue: (value: string) => void, multiline = false) => (
    <label className="block min-w-0"><span className={labelClass}>{label}</span>
      {multiline ? <textarea rows={3} className={inputClass} value={value ?? ''} onChange={e => onValue(e.target.value)} />
        : <input className={inputClass} value={value ?? ''} onChange={e => onValue(e.target.value)} />}
    </label>
  );
  const listEditor = (index: number, key: string, label: string, template: any, renderItem: (item: any, itemIndex: number, update: (patch: any) => void) => React.ReactNode) => {
    const values: any[] = Array.isArray(steps[index]?.data?.[key]) ? steps[index].data[key] : [];
    return <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-2"><h5 className="text-xs font-bold text-slate-700">{label} ({values.length})</h5>
        <button type="button" onClick={() => addArrayItem(index, key, template)} className="rounded-lg border border-[#0b3c5d]/20 bg-white px-2.5 py-2 text-xs font-semibold text-[#0b3c5d]"><Plus size={13} className="mr-1 inline" />Ajouter</button>
      </div>
      {values.map((item, itemIndex) => <div key={item.id || itemIndex} className="relative space-y-2 rounded-lg border border-slate-200 bg-white p-3 pr-10">
        {renderItem(item, itemIndex, patch => updateArray(index, key, values.map((value, i) => i === itemIndex ? (value && typeof value === 'object' ? { ...value, ...patch } : patch) : value)))}
        <button type="button" aria-label={`Supprimer ${label} ${itemIndex + 1}`} onClick={() => removeArrayItem(index, key, itemIndex)} className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 size={14} /></button>
      </div>)}
      {!values.length && <p className="text-xs text-slate-500">Aucun élément. Ajoutez-en un pour commencer.</p>}
    </section>;
  };
  const renderQuestionData = (step: any, index: number) => {
    const data = step.data || {};
    if (['choose', 'guess_meaning', 'compare', 'group'].includes(step.kind)) return <>
      {listEditor(index, 'options', 'Choix de réponse', { text: '', correct: false, reply: '' }, (option, i, update) => <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {field(`Option ${i + 1}`, option.text || option.label || '', value => update({ text: value }))}
        {field('Retour si cette option est choisie', option.reply || '', value => update({ reply: value }), true)}
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={option.correct === true} onChange={e => update({ correct: e.target.checked })} className="h-4 w-4 accent-[#0b3c5d]" />Bonne réponse</label>
      </div>)}
      <p className="text-xs text-slate-500">Cochez au moins une bonne réponse. Le lecteur étudiant présente ces choix sous forme de sélection unique.</p>
    </>;
    if (step.kind === 'fill_blanks') return <>
      {field('Intitulé du groupe (facultatif)', data.group_label, value => patchData(index, { group_label: value }))}
      {listEditor(index, 'items', 'Verbes / terminaisons à compléter', { id: `item-${Date.now()}`, subject: '', stem: '', answer: '' }, (item, i, update) => <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {field('Sujet', item.subject, value => update({ subject: value }))}
        {field('Début du verbe (radical)', item.stem, value => update({ stem: value }))}
        {field('Terminaison attendue', item.answer, value => update({ answer: value }))}
      </div>)}
      <p className="text-xs text-slate-500">Exemple : « io » + « parl » + terminaison attendue « o » affiche « io parl___ ».</p>
    </>;
    if (step.kind === 'mots_trous') {
      const definition = data.mots_trous || questionDefaults.mots_trous.mots_trous;
      const updateDefinition = (patch: any) => patchData(index, { mots_trous: { ...definition, ...patch } });
      return <div className="space-y-3">
        {field('Titre', definition.titre, value => updateDefinition({ titre: value }))}
        {field('Consigne', definition.consigne, value => updateDefinition({ consigne: value }), true)}
        <label className="block"><span className={labelClass}>Points par phrase</span><input type="number" min="1" className={inputClass} value={definition.points_par_phrase ?? 1} onChange={e => updateDefinition({ points_par_phrase: Math.max(1, Number(e.target.value)) })} /></label>
        <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#0b3c5d]" checked={Boolean(definition.reutiliser_banque)} onChange={e => updateDefinition({ reutiliser_banque: e.target.checked })} />
          <span><strong className="font-semibold text-slate-900">Autoriser la réutilisation des mots de la banque</strong><span className="mt-0.5 block text-[11px] text-slate-500">Utile pour des exercices de choix répétés (ex. « ne » / « ci » pour plusieurs phrases). Détecté aussi automatiquement si la banque contient moins de mots que de phrases ou si une réponse attendue se répète.</span></span>
        </label>
        <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between"><h5 className="text-xs font-bold text-slate-700">Banque de mots ({(definition.banque || []).length})</h5>
            <button type="button" onClick={() => updateDefinition({ banque: [...(definition.banque || []), ''] })} className="rounded-lg border border-[#0b3c5d]/20 bg-white px-2.5 py-2 text-xs font-semibold text-[#0b3c5d]"><Plus size={13} className="mr-1 inline" />Ajouter un mot</button></div>
          {(definition.banque || []).map((word: string, i: number) => <div key={i} className="flex gap-2"><input className={inputClass} value={word} onChange={e => updateDefinition({ banque: definition.banque.map((v: string, j: number) => j === i ? e.target.value : v) })} /><button type="button" onClick={() => updateDefinition({ banque: definition.banque.filter((_: string, j: number) => j !== i) })} className="h-10 w-10 shrink-0 rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 size={15} /></button></div>)}
        </section>
        <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between"><h5 className="text-xs font-bold text-slate-700">Phrases à trous ({(definition.phrases || []).length})</h5>
            <button type="button" onClick={() => updateDefinition({ phrases: [...(definition.phrases || []), { id: `phrase-${Date.now()}`, debut: '', fin: '', mot: '' }] })} className="rounded-lg border border-[#0b3c5d]/20 bg-white px-2.5 py-2 text-xs font-semibold text-[#0b3c5d]"><Plus size={13} className="mr-1 inline" />Ajouter une phrase</button></div>
          {(definition.phrases || []).map((phrase: any, i: number) => <div key={phrase.id || i} className="relative grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-3 pr-10 sm:grid-cols-3">
            {field('Texte avant le trou', phrase.debut, value => updateDefinition({ phrases: definition.phrases.map((v: any, j: number) => j === i ? { ...v, debut: value } : v) }))}
            {field('Mot attendu', phrase.mot, value => updateDefinition({ phrases: definition.phrases.map((v: any, j: number) => j === i ? { ...v, mot: value } : v) }))}
            {field('Texte après le trou', phrase.fin, value => updateDefinition({ phrases: definition.phrases.map((v: any, j: number) => j === i ? { ...v, fin: value } : v) }))}
            <button type="button" onClick={() => updateDefinition({ phrases: definition.phrases.filter((_: any, j: number) => j !== i) })} className="absolute right-1 top-1 h-8 w-8 rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 size={14} /></button>
          </div>)}
        </section>
      </div>;
    }
    if (step.kind === 'complete_table') return <>
      <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex items-center justify-between gap-2"><h5 className="text-xs font-bold text-slate-700">Colonnes ({(data.columns || []).length})</h5>
          <button type="button" onClick={() => patchData(index, { columns: [...(data.columns || []), `Colonne ${(data.columns || []).length + 1}`], rows: (data.rows || []).map((row: any) => ({ ...row, cells: [...(row.cells || []), ''], given: [...(row.given || []), false] })) })} className="rounded-lg border border-[#0b3c5d]/20 bg-white px-2.5 py-2 text-xs font-semibold text-[#0b3c5d]"><Plus size={13} className="mr-1 inline" />Ajouter une colonne</button></div>
        {(data.columns || []).map((column: string, columnIndex: number) => <div key={columnIndex} className="flex gap-2"><input className={inputClass} value={column} onChange={e => patchData(index, { columns: data.columns.map((v: string, i: number) => i === columnIndex ? e.target.value : v) })} /><button type="button" aria-label={`Supprimer colonne ${columnIndex + 1}`} onClick={() => patchData(index, { columns: data.columns.filter((_: string, i: number) => i !== columnIndex), rows: (data.rows || []).map((row: any) => ({ ...row, cells: (row.cells || []).filter((_: string, i: number) => i !== columnIndex), given: (row.given || []).filter((_: boolean, i: number) => i !== columnIndex) })) })} className="h-10 w-10 shrink-0 rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 size={15} /></button></div>)}
      </section>
      <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex items-center justify-between"><h5 className="text-xs font-bold text-slate-700">Lignes du tableau</h5>
          <button type="button" onClick={() => patchData(index, { rows: [...(data.rows || []), { label: '', cells: (data.columns || []).map(() => ''), given: (data.columns || []).map(() => false) }] })} className="rounded-lg border border-[#0b3c5d]/20 bg-white px-2.5 py-2 text-xs font-semibold text-[#0b3c5d]"><Plus size={13} className="mr-1 inline" />Ajouter une ligne</button></div>
        {(data.rows || []).map((row: any, rowIndex: number) => <div key={rowIndex} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
          {field('Intitulé de ligne', row.label, value => patchData(index, { rows: data.rows.map((v: any, i: number) => i === rowIndex ? { ...v, label: value } : v) }))}
          {(data.columns || []).map((column: string, columnIndex: number) => <div key={columnIndex} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
            {field(`Réponse pour « ${column} »`, row.cells?.[columnIndex] || '', value => patchData(index, { rows: data.rows.map((v: any, i: number) => i === rowIndex ? { ...v, cells: (data.columns || []).map((_: any, j: number) => j === columnIndex ? value : (v.cells?.[j] || '')), given: (data.columns || []).map((_: any, j: number) => j === columnIndex ? v.given?.[j] === true : v.given?.[j] === true) } : v) }))}
            <label className="flex items-center gap-2 self-end pb-2 text-xs text-slate-600"><input type="checkbox" checked={row.given?.[columnIndex] === true} onChange={e => patchData(index, { rows: data.rows.map((v: any, i: number) => i === rowIndex ? { ...v, given: (data.columns || []).map((_: any, j: number) => j === columnIndex ? e.target.checked : v.given?.[j] === true) } : v) })} className="h-4 w-4 accent-[#0b3c5d]" />Déjà affichée</label>
          </div>)}
          <button type="button" onClick={() => patchData(index, { rows: data.rows.filter((_: any, i: number) => i !== rowIndex) })} className="text-xs font-semibold text-rose-700">Supprimer cette ligne</button>
        </div>)}
      </section>
      <p className="text-xs text-slate-500">Les cellules cochées « déjà affichée » sont visibles ; les autres sont à compléter par l’étudiant.</p>
    </>;
    if (step.kind === 'free_text') return <>
      {listEditor(index, 'accepted_answers', 'Réponses acceptées (facultatif)', '', (answer, i, update) => field(`Réponse ${i + 1}`, answer, update as any))}
      <p className="text-xs text-slate-500">Sans réponse attendue, toute réponse non vide sera acceptée. Pour une rédaction, laissez cette liste vide et ajoutez des critères dans « À retenir ».</p>
    </>;
    if (step.kind === 'reorder' || step.kind === 'order') return <>
      {listEditor(index, 'items', 'Éléments à remettre en ordre', { id: `item-${Date.now()}`, text: '', value: '' }, (item, i, update) => <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {field(`Texte affiché ${i + 1}`, item.text, value => update({ text: value, value: value }))}
        {field('Valeur attendue (facultatif)', item.value, value => update({ value }))}
      </div>)}
      {field('Ordre correct (séparer par des virgules)', Array.isArray(data.correct_order) ? data.correct_order.join(', ') : data.correct_order, value => patchData(index, { correct_order: value.split(',').map((v: string) => v.trim()).filter(Boolean) }))}
      <p className="text-xs text-slate-500">L’ordre correct doit reprendre les valeurs des éléments, dans l’ordre attendu.</p>
    </>;
    if (step.kind === 'highlight') return <>
      {field('Texte ou phrase à analyser', data.text, value => patchData(index, { text: value }), true)}
      {listEditor(index, 'targets', 'Mots / expressions à repérer', '', (target, i, update) => field(`Élément ${i + 1}`, target, update as any))}
    </>;
    if (step.kind === 'build_formula') return <>
      {listEditor(index, 'pieces', 'Éléments de la formule', '', (piece, i, update) => field(`Élément ${i + 1}`, piece, update as any))}
      {field('Formule attendue', data.correct_answer, value => patchData(index, { correct_answer: value }))}
      {listEditor(index, 'distractors', 'Propositions incorrectes', '', (item, i, update) => field(`Proposition ${i + 1}`, item, update as any))}
    </>;
    return <p className="text-xs text-slate-500">Ce type de question ne possède pas encore de formulaire dédié.</p>;
  };

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-sm font-bold text-slate-900">Constructeur de questionnaire</h4><p className="text-xs text-slate-500">Ajoutez des questions de formats différents dans le même questionnaire.</p></div>
      <span className="text-xs font-bold text-[#072a3f]">{steps.length} question{steps.length > 1 ? 's' : ''}</span></div>
    {steps.map((step, index) => <article key={step.id || index} className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h5 className="text-xs font-bold uppercase tracking-wide text-slate-500">Question {index + 1}</h5>
        <div className="flex gap-1.5">
          <button type="button" aria-label={`Monter question ${index + 1}`} disabled={index === 0} onClick={() => onChange({ ...content, steps: steps.map((s, i) => i === index - 1 ? steps[index] : i === index ? steps[index - 1] : s) })} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 disabled:opacity-30"><ArrowUp size={15} /></button>
          <button type="button" aria-label={`Descendre question ${index + 1}`} disabled={index === steps.length - 1} onClick={() => onChange({ ...content, steps: steps.map((s, i) => i === index + 1 ? steps[index] : i === index ? steps[index + 1] : s) })} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 disabled:opacity-30"><ArrowDown size={15} /></button>
          <button type="button" aria-label={`Supprimer question ${index + 1}`} onClick={() => onChange({ ...content, steps: steps.filter((_, i) => i !== index) })} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-rose-200 text-rose-700"><Trash2 size={15} /></button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block"><span className={labelClass}>Type de question</span><select className={inputClass} value={step.kind} onChange={e => patchStep(index, { kind: e.target.value, data: clone(questionDefaults[e.target.value] || {}) })}>{Object.entries(discoveryKindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <div className="sm:col-span-1">{field('Consigne / question', step.prompt, value => patchStep(index, { prompt: value }), true)}</div>
      </div>
      <div className="space-y-3 rounded-xl bg-slate-50 p-3">
        <h6 className="text-xs font-bold text-[#0b3c5d]">Contenu et corrigé</h6>
        {renderQuestionData(step, index)}
      </div>
      <AudioUploader
        scope="lessons"
        label="Audio MP3 de cette question (facultatif)"
        helperText="Laissez vide si la question porte sur le bloc écoute de la leçon."
        value={{
          url: step.data?.audio_url || '',
          title: step.data?.audio_title || '',
          filename: step.data?.audio_filename,
          max_plays: step.data?.audio_max_plays ?? null
        }}
        onChange={(next) => patchData(index, {
          audio_url: next.url || undefined,
          audio_title: next.title || undefined,
          audio_filename: next.filename,
          audio_max_plays: next.max_plays ?? null
        })}
        onRemove={() => patchData(index, {
          audio_url: undefined,
          audio_title: undefined,
          audio_filename: undefined,
          audio_max_plays: null
        })}
        showMaxPlaysField
        compact
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {field('Message si correct', step.ok, value => patchStep(index, { ok: value }))}
        {field('Message si incorrect', step.ko, value => patchStep(index, { ko: value }))}
        {field('À retenir / explication', step.insight, value => patchStep(index, { insight: value }), true)}
        <section className="space-y-2 sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2"><h5 className="text-xs font-bold text-slate-700">Indices progressifs ({(step.hints || []).length})</h5>
            <button type="button" onClick={() => patchStep(index, { hints: [...(step.hints || []), ''] })} className="rounded-lg border border-[#0b3c5d]/20 bg-white px-2.5 py-2 text-xs font-semibold text-[#0b3c5d]"><Plus size={13} className="mr-1 inline" />Ajouter un indice</button></div>
          {(step.hints || []).map((hint: string, hintIndex: number) => <div key={hintIndex} className="flex gap-2"><textarea rows={2} className={inputClass} value={hint} onChange={e => patchStep(index, { hints: step.hints.map((v: string, i: number) => i === hintIndex ? e.target.value : v) })} /><button type="button" onClick={() => patchStep(index, { hints: step.hints.filter((_: string, i: number) => i !== hintIndex) })} className="h-10 w-10 shrink-0 rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 size={15} /></button></div>)}
        </section>
      </div>
    </article>)}
    <button type="button" onClick={() => onChange({ ...content, steps: [...steps, newQuestion(steps.length)] })} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0b3c5d] px-4 py-2 text-sm font-bold text-white hover:bg-[#072a3f]"><Plus size={16} />Ajouter une question</button>
    {!steps.length && <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">Ce questionnaire est vide. Ajoutez votre première question.</p>}
  </section>;
};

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
            <div key={index} className="relative rounded-xl border border-slate-200 bg-white p-3 pr-12">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{humanize(label)} · {index + 1}</span>
                <button type="button" aria-label={`Supprimer ${humanize(label)} ${index + 1}`} onClick={() => updateBlock(blockIndex, { ...block, content: setAtPath(block.content, path, value.filter((_: any, i: number) => i !== index)) })} className="absolute right-1.5 top-1.5 inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"><Trash2 size={15} /></button>
              </div>
              {renderNode(item, [...path, index], String(index), depth + 1, blockIndex, block)}
            </div>
          ))}
        </section>
      );
    }
    if (value && typeof value === 'object') {
      const entries = Object.entries(value).filter(([key]) => {
        // Les réglages PDF (pdf, pdfLevel, pdfMarker) sont gérés dans « Structure du PDF », y compris dans les sous-sections.
        if (key === 'pdf' || key === 'pdfLevel' || key === 'pdfMarker') return false;
        return true;
      });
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
    const hasManualPdfOrder = draft.blocks.some(block => Number.isFinite(block.content?.pdf?.order));
    const added: LessonBlock = { type, content: clone(blockTemplates[type]), position: draft.blocks.length };
    const nextBlocks = [...draft.blocks, added];
    update({
      blocks: hasManualPdfOrder
        ? nextBlocks.map((block, order) => ({
            ...block,
            content: { ...block.content, pdf: { ...(block.content?.pdf || {}), order } }
          }))
        : nextBlocks
    });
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

      <LessonPdfStructureEditor draft={draft} onChange={onChange} />

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><h3 className="text-sm font-bold text-slate-900">Contenu pédagogique</h3><p className="text-xs text-slate-500">Chaque partie est un bloc indépendant que vous pouvez compléter et réorganiser.</p></div>
          <span className="text-xs font-bold text-[#072a3f]">{draft.blocks.length} partie{draft.blocks.length > 1 ? 's' : ''}</span>
        </div>
        {draft.blocks.map((block, index) => {
          return (
            <article key={block.id || index} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-3 sm:px-4">
                <div className="flex min-w-0 items-center gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e6f0f7] text-[#0b3c5d]"><Rows3 size={16} /></span><div className="min-w-0"><h4 className="truncate text-sm font-bold text-slate-900">{blockLabels[block.type] || humanize(block.type)}</h4><p className="text-[11px] text-slate-500">Partie {index + 1} · {block.type}</p></div></div>
                <div className="flex items-center gap-1.5">
                  <button type="button" disabled={index === 0} aria-label="Monter la partie" onClick={() => moveBlock(index, -1)} className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35"><ArrowUp size={15} /></button>
                  <button type="button" disabled={index === draft.blocks.length - 1} aria-label="Descendre la partie" onClick={() => moveBlock(index, 1)} className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35"><ArrowDown size={15} /></button>
                  <button type="button" aria-label="Dupliquer la partie" onClick={() => {
                    const cloned = clone(block);
                    if (cloned.content?.pdf && typeof cloned.content.pdf === 'object') {
                      const { order: _ignored, ...restPdf } = cloned.content.pdf;
                      cloned.content.pdf = restPdf;
                    }
                    update({ blocks: [...draft.blocks.slice(0, index + 1), { ...cloned, id: undefined }, ...draft.blocks.slice(index + 1)] });
                  }} className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"><Copy size={15} /></button>
                  <button type="button" aria-label="Supprimer la partie" onClick={() => update({ blocks: draft.blocks.filter((_, i) => i !== index).map((item, position) => ({ ...item, position })) })} className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"><Trash2 size={15} /></button>
                </div>
              </header>
              <div className="space-y-4 p-3 sm:p-4">
                {block.type === 'listening' ? (
                  <div className="space-y-3">
                    <AudioUploader
                      scope="lessons"
                      label="Fichier audio MP3 de la leçon"
                      helperText="Les questions de découverte liées à cet audio s’affichent ensemble sous le lecteur avec ce chronomètre commun (facultatif)."
                      value={{
                        url: block.content?.audio_url || '',
                        title: block.content?.title || '',
                        filename: block.content?.audio_filename,
                        max_plays: block.content?.max_plays ?? null,
                        time_limit_seconds: block.content?.time_limit_seconds ?? null
                      }}
                      onChange={(next) => updateBlock(index, {
                        ...block,
                        content: {
                          ...block.content,
                          audio_url: next.url,
                          title: next.title ?? block.content?.title ?? '',
                          audio_filename: next.filename,
                          max_plays: next.max_plays ?? null,
                          time_limit_seconds: next.time_limit_seconds ?? null
                        }
                      })}
                      onRemove={() => updateBlock(index, {
                        ...block,
                        content: { ...block.content, audio_url: '', audio_filename: undefined, time_limit_seconds: null }
                      })}
                      showMaxPlaysField
                      showTimeLimitField
                    />
                    <label className="block">
                      <span className={labelClass}>Consigne / description (facultatif)</span>
                      <textarea
                        rows={2}
                        className={inputClass}
                        value={block.content?.description || ''}
                        onChange={(e) => updateBlock(index, { ...block, content: { ...block.content, description: e.target.value } })}
                        placeholder="Ex. Écoutez deux fois le dialogue avant de répondre aux questions."
                      />
                    </label>
                    <label className="block">
                      <span className={labelClass}>Transcription affichable par l’élève (facultatif)</span>
                      <textarea
                        rows={3}
                        className={inputClass}
                        value={block.content?.transcript || ''}
                        onChange={(e) => updateBlock(index, { ...block, content: { ...block.content, transcript: e.target.value } })}
                        placeholder="Texte complet de l’enregistrement…"
                      />
                    </label>
                  </div>
                ) : block.type === 'rules_table' ? renderTableEditor(block, index) : block.type === 'discovery' ? <DiscoveryQuestionEditor content={block.content || { steps: [] }} onChange={next => updateBlock(index, { ...block, content: next })} /> : renderNode(block.content, [], 'Contenu', 0, index, block)}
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
