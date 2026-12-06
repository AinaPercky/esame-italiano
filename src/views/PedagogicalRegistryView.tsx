import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, ClipboardList, Edit3, GraduationCap, Loader2, Plus, RefreshCw, Search, Tags, X } from 'lucide-react';
import { dataService } from '../services/dataService';
import { exerciseService } from '../services/exerciseService';
import { lessonsService } from '../services/lessonsService';
import type { Quiz, ExerciseDefinition, ClassRoom } from '../types';
import type { Lesson } from '../types/lessons';
import {
  pedagogicalRegistryService,
  type RegistryCatalogResponse,
  type RegistryCatalogFilters,
  type RegistryEditorOptions,
  type RegistryFamily,
  type RegistryFormat,
  type RegistryStatus,
  type SaveRegistryFamilyInput
} from '../services/pedagogicalRegistryService';

type SourceOption = { id: string; title: string };
type FormState = {
  resourceId: string | null;
  title: string;
  languageCode: string;
  domainCode: string;
  topicId: string;
  cefrLevel: string;
  difficultyCode: string;
  objectiveCode: string;
  status: RegistryStatus;
  quizIds: string[];
  exerciseIds: string[];
  lessonIds: string[];
  tagSlugs: string[];
  competencyIds: string[];
};

const emptyForm: FormState = {
  resourceId: null, title: '', languageCode: '', domainCode: '', topicId: '',
  cefrLevel: '', difficultyCode: '', objectiveCode: '',
  status: 'draft', quizIds: [], exerciseIds: [], lessonIds: [], tagSlugs: [], competencyIds: []
};

const formatLabel: Record<RegistryFormat, string> = {
  quiz: 'Quiz', exercise: 'Exercices', lesson: 'Leçons'
};
const statusLabel: Record<RegistryStatus, string> = {
  draft: 'Brouillon', active: 'Actif', archived: 'Archivé'
};

function sourceOptions(quizzes: Quiz[], exercises: ExerciseDefinition[], lessons: Lesson[]) {
  return {
    quizzes: quizzes.map(item => ({ id: String(item.id), title: item.title || 'Quiz sans titre' })),
    exercises: exercises.map(item => ({ id: String(item.id), title: item.title || 'Exercice sans titre' })),
    lessons: lessons.map(item => ({ id: String(item.id), title: item.title_fr || item.title_it || 'Leçon sans titre' }))
  };
}

function selectedValues(event: React.ChangeEvent<HTMLSelectElement>): string[] {
  return Array.from(event.target.selectedOptions).map(option => option.value);
}

export const PedagogicalRegistryView: React.FC<{ classes: ClassRoom[]; isAdmin: boolean }> = ({ classes, isAdmin }) => {
  const [catalog, setCatalog] = useState<RegistryCatalogResponse | null>(null);
  const [options, setOptions] = useState<RegistryEditorOptions | null>(null);
  const [sources, setSources] = useState<{ quizzes: SourceOption[]; exercises: SourceOption[]; lessons: SourceOption[] }>({
    quizzes: [], exercises: [], lessons: []
  });
  const [sourceWarning, setSourceWarning] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [format, setFormat] = useState<'all' | RegistryFormat>('all');
  const [status, setStatus] = useState<'all' | RegistryStatus>('all');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [domainFilter, setDomainFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [objectiveFilter, setObjectiveFilter] = useState('all');
  const [topicFilter, setTopicFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [form, setForm] = useState<FormState | null>(null);
  const [topicManagerOpen, setTopicManagerOpen] = useState(false);
  const [topicSaving, setTopicSaving] = useState(false);
  const [topicDraft, setTopicDraft] = useState({ topicId: '', languageCode: 'it', domainCode: 'GRAM', topicCode: '', label: '' });
  const [topicError, setTopicError] = useState('');
  const [topicMessage, setTopicMessage] = useState('');
  const pageSize = 12;

  useEffect(() => {
    let active = true;
    setError('');
    Promise.allSettled([
      pedagogicalRegistryService.getEditorOptions(),
      Promise.resolve().then(() => dataService.getQuizzes()),
      exerciseService.listTeacherExercises(),
      lessonsService.list()
    ]).then(results => {
      if (!active) return;
      const [optionResult, quizResult, exerciseResult, lessonResult] = results;
      if (optionResult.status === 'fulfilled') {
        setOptions(optionResult.value);
        setForm(current => current ? current : {
          ...emptyForm,
          languageCode: optionResult.value.languages.some(item => item.code === 'it') ? 'it' : optionResult.value.languages[0]?.code || '',
          domainCode: optionResult.value.domains.some(item => item.code === 'GRAM') ? 'GRAM' : optionResult.value.domains[0]?.code || '',
          topicId: optionResult.value.topics.find(item => item.language_code === 'it' && item.domain_code === 'GRAM')?.id || ''
        });
      } else {
        setError(optionResult.reason instanceof Error ? optionResult.reason.message : 'Référentiels du registre indisponibles.');
      }
      const failures: string[] = [];
      const quizzes = quizResult.status === 'fulfilled' ? quizResult.value as Quiz[] : (failures.push('quiz'), []);
      const exercises = exerciseResult.status === 'fulfilled' ? exerciseResult.value as ExerciseDefinition[] : (failures.push('exercices'), []);
      const lessons = lessonResult.status === 'fulfilled' ? lessonResult.value as Lesson[] : (failures.push('leçons'), []);
      setSources(sourceOptions(quizzes, exercises, lessons));
      setSourceWarning(failures.length ? 'Certaines listes de ressources n’ont pas pu être chargées : ' + failures.join(', ') + '. Les liaisons existantes restent visibles ; vérifiez les ressources avant de les remplacer.' : '');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const filters: RegistryCatalogFilters = {
      ...(search ? { search } : {}),
      ...(format !== 'all' ? { format } : {}),
      ...(status !== 'all' ? { status } : {}),
      ...(languageFilter !== 'all' ? { language: languageFilter } : {}),
      ...(domainFilter !== 'all' ? { domain: domainFilter } : {}),
      ...(levelFilter !== 'all' ? { level: levelFilter } : {}),
      ...(difficultyFilter !== 'all' ? { difficulty: difficultyFilter } : {}),
      ...(objectiveFilter !== 'all' ? { objective: objectiveFilter } : {}),
      ...(topicFilter !== 'all' ? { topic: topicFilter } : {}),
      ...(tagFilter !== 'all' ? { tag: tagFilter } : {}),
      ...(classFilter !== 'all' ? { class_id: classFilter } : {}),
      sort: 'updated_desc'
    };
    pedagogicalRegistryService.list(page, pageSize, filters).then(result => {
      if (active) {
        setCatalog(result);
        setError('');
      }
    }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : 'Impossible de charger le registre pédagogique.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [page, search, format, status, languageFilter, domainFilter, levelFilter, difficultyFilter, objectiveFilter, topicFilter, tagFilter, classFilter, refreshKey]);

  const filteredTopics = useMemo(() => (options?.topics || []).filter(topic =>
    topic.language_code === form?.languageCode && topic.domain_code === form?.domainCode
  ), [options, form?.languageCode, form?.domainCode]);


  const startCreate = () => {
    if (!options) return;
    setMessage('');
    setError('');
    const languageCode = options.languages.some(item => item.code === 'it') ? 'it' : options.languages[0]?.code || '';
    const domainCode = options.domains.some(item => item.code === 'GRAM') ? 'GRAM' : options.domains[0]?.code || '';
    const topicId = options.topics.find(item => item.language_code === languageCode && item.domain_code === domainCode)?.id || '';
    setForm({ ...emptyForm, languageCode, domainCode, topicId });
  };

  const startEdit = (family: RegistryFamily) => {
    setMessage('');
    setError('');
    setForm({
      resourceId: family.id,
      title: family.title,
      languageCode: family.language_code,
      domainCode: family.domain_code,
      topicId: options?.topics.find(topic => topic.code === family.topic_code && topic.language_code === family.language_code && topic.domain_code === family.domain_code)?.id || '',
      cefrLevel: family.cefr_level || '',
      difficultyCode: family.difficulty_code || '',
      objectiveCode: family.objective_code || '',
      status: family.status,
      quizIds: family.resource_links.filter(link => link.format === 'quiz').map(link => link.id),
      exerciseIds: family.resource_links.filter(link => link.format === 'exercise').map(link => link.id),
      lessonIds: family.resource_links.filter(link => link.format === 'lesson').map(link => link.id),
      tagSlugs: family.tags.map(tag => tag.slug),
      competencyIds: family.competencies.map(competency => competency.id)
    });
  };

  const updateForm = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(current => current ? { ...current, [key]: value } : current);
  };

  const editTopic = (topic: RegistryEditorOptions['topics'][number]) => {
    setTopicDraft({
      topicId: topic.id,
      languageCode: topic.language_code,
      domainCode: topic.domain_code,
      topicCode: topic.code,
      label: topic.label
    });
    setTopicError('');
    setTopicMessage('');
  };

  const handleTopicSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setTopicSaving(true);
    setTopicError('');
    setTopicMessage('');
    try {
      const topicId = await pedagogicalRegistryService.saveTopic({
        topicId: topicDraft.topicId || null,
        languageCode: topicDraft.languageCode,
        domainCode: topicDraft.domainCode,
        topicCode: topicDraft.topicCode.trim().toUpperCase(),
        label: topicDraft.label.trim()
      });
      const nextOptions = await pedagogicalRegistryService.getEditorOptions();
      setOptions(nextOptions);
      setForm(current => current && (
        current.topicId === topicDraft.topicId ||
        (!topicDraft.topicId && !current.topicId && current.languageCode === topicDraft.languageCode && current.domainCode === topicDraft.domainCode)
      ) ? { ...current, topicId } : current);
      setTopicDraft(current => ({ ...current, topicId, topicCode: current.topicCode.trim().toUpperCase() }));
      setTopicMessage(topicDraft.topicId ? 'Libellé du thème mis à jour.' : 'Thème ajouté au référentiel.');
    } catch (cause) {
      setTopicError(cause instanceof Error ? cause.message : 'Enregistrement du thème impossible.');
    } finally {
      setTopicSaving(false);
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const input: SaveRegistryFamilyInput = {
        resourceId: form.resourceId,
        title: form.title.trim(),
        languageCode: form.languageCode,
        domainCode: form.domainCode,
        topicId: form.topicId,
        cefrLevel: form.cefrLevel || null,
        difficultyCode: form.difficultyCode || null,
        objectiveCode: form.objectiveCode || null,
        status: form.status,
        links: {
          quiz_ids: form.quizIds,
          exercise_ids: form.exerciseIds,
          lesson_ids: form.lessonIds
        },
        tagSlugs: form.tagSlugs,
        competencyIds: form.competencyIds
      };
      await pedagogicalRegistryService.save(input);
      setForm(null);
      setMessage('Famille pédagogique enregistrée.');
      setRefreshKey(value => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil((catalog?.total || 0) / pageSize));
  const selectedLinkCount = (form?.quizIds.length || 0) + (form?.exerciseIds.length || 0) + (form?.lessonIds.length || 0);

  return (
    <section className="mx-auto w-full max-w-6xl space-y-5">
      <header className="flex flex-col gap-3 rounded-2xl border border-[#d8e6ee] bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#2fa36b]">Studio pédagogique</p>
          <h1 className="mt-1 text-xl font-bold text-[#072a3f] sm:text-2xl">Registre pédagogique</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">Organisez les quiz, exercices et leçons par familles pédagogiques sans modifier leurs contenus d’origine.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setRefreshKey(value => value + 1)} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#d8e6ee] px-3 text-sm font-semibold text-[#0b3c5d] disabled:opacity-50">
            <RefreshCw className="h-4 w-4" /> Actualiser
          </button>
          {isAdmin && <button type="button" onClick={() => { setTopicError(''); setTopicMessage(''); setTopicDraft({ topicId: '', languageCode: 'it', domainCode: 'GRAM', topicCode: '', label: '' }); setTopicManagerOpen(true); }} disabled={!options} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#d8e6ee] px-3 text-sm font-semibold text-[#0b3c5d] disabled:opacity-50">
            <Tags className="h-4 w-4" /> Gérer les thèmes
          </button>}
          <button type="button" onClick={startCreate} disabled={!options || options.topics.length === 0} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#072a3f] px-4 text-sm font-bold text-white hover:bg-[#0b3c5d] disabled:opacity-50">
            <Plus className="h-4 w-4" /> Nouvelle famille
          </button>
        </div>
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
      {message && <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="h-4 w-4" />{message}</div>}
      {sourceWarning && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{sourceWarning}</div>}

      <div className="grid gap-2 rounded-2xl border border-[#d8e6ee] bg-white p-3 sm:grid-cols-2 lg:grid-cols-4">
        <form onSubmit={event => { event.preventDefault(); setPage(1); setSearch(searchDraft.trim()); }} className="flex gap-2 sm:col-span-2 lg:col-span-4">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={searchDraft} onChange={event => setSearchDraft(event.target.value)} placeholder="Code, titre, thème ou tag" aria-label="Recherche du registre" className="min-h-11 w-full rounded-xl border border-[#d8e6ee] pl-9 pr-3 text-sm outline-none focus:border-[#0b3c5d]" />
          </div>
          <button type="submit" className="min-h-11 rounded-xl bg-[#e6f0f7] px-3 text-sm font-semibold text-[#0b3c5d]">Chercher</button>
        </form>
        <select aria-label="Filtrer par format" value={format} onChange={event => { setFormat(event.target.value as 'all' | RegistryFormat); setPage(1); }} className="min-h-11 rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
          <option value="all">Tous les formats</option><option value="quiz">Quiz</option><option value="exercise">Exercices</option><option value="lesson">Leçons</option>
        </select>
        <select aria-label="Filtrer par statut" value={status} onChange={event => { setStatus(event.target.value as 'all' | RegistryStatus); setPage(1); }} className="min-h-11 rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
          <option value="all">Tous les statuts</option><option value="draft">Brouillons</option><option value="active">Actifs</option><option value="archived">Archivés</option>
        </select>
        <select aria-label="Filtrer par langue" value={languageFilter} onChange={event => { setLanguageFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
          <option value="all">Toutes les langues</option>{(options?.languages || []).map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
        </select>
        <select aria-label="Filtrer par domaine" value={domainFilter} onChange={event => { setDomainFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
          <option value="all">Tous les domaines</option>{(options?.domains || []).map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
        </select>
        <select aria-label="Filtrer par niveau CECRL" value={levelFilter} onChange={event => { setLevelFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
          <option value="all">Tous les niveaux</option>{['A1','A2','B1','B2','C1','C2'].map(item => <option key={item}>{item}</option>)}
        </select>
        <select aria-label="Filtrer par difficulté" value={difficultyFilter} onChange={event => { setDifficultyFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
          <option value="all">Toutes les difficultés</option>{(options?.difficulties || []).map(item => <option key={item.code} value={item.code}>{item.code} · {item.label}</option>)}
        </select>
        <select aria-label="Filtrer par objectif" value={objectiveFilter} onChange={event => { setObjectiveFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
          <option value="all">Tous les objectifs</option>{(options?.objectives || []).map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
        </select>
        <select aria-label="Filtrer par thème" value={topicFilter} onChange={event => { setTopicFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
          <option value="all">Tous les thèmes</option>{(options?.topics || []).map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
        </select>
        <select aria-label="Filtrer par tag" value={tagFilter} onChange={event => { setTagFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
          <option value="all">Tous les tags</option>{(options?.tags || []).map(item => <option key={item.slug} value={item.slug}>{item.label}</option>)}
        </select>
        <select aria-label="Filtrer par classe" value={classFilter} onChange={event => { setClassFilter(event.target.value); setPage(1); }} className="min-h-11 rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
          <option value="all">Toutes les classes</option>{classes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <p className="flex items-center justify-center px-2 text-xs text-slate-500">{catalog?.total ?? 0} famille(s)</p>
      </div>

      {loading && <div role="status" className="rounded-xl border border-[#d8e6ee] bg-white p-5 text-sm text-slate-600">Chargement du registre…</div>}
      {!loading && catalog?.items.length === 0 && <div className="rounded-2xl border border-dashed border-[#cbdce6] bg-white p-10 text-center">
        <Tags className="mx-auto h-8 w-8 text-slate-300" />
        <p className="mt-3 font-semibold text-[#072a3f]">Aucune famille dans ce résultat</p>
        <p className="mt-1 text-sm text-slate-500">Créez une famille ou modifiez les filtres.</p>
      </div>}

      <div className="grid gap-3 md:grid-cols-2">
        {(catalog?.items || []).map(family => (
          <article key={family.id} className="rounded-2xl border border-[#d8e6ee] bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-bold tracking-wide text-[#2fa36b]">{family.resource_code}</p>
                <h2 className="mt-1 break-words font-semibold text-[#072a3f]">{family.title}</h2>
                <p className="mt-1 text-xs text-slate-500">{family.topic_label} · {family.domain_code} · {family.language_code.toUpperCase()}</p>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">{statusLabel[family.status]}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
              {family.cefr_level && <span className="rounded-md bg-[#e6f0f7] px-2 py-1 font-semibold text-[#0b3c5d]">{family.cefr_level}</span>}
              {family.difficulty_code && <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-700">{family.difficulty_code}</span>}
              {(Object.entries(family.formats) as [RegistryFormat, number][]).map(([key, count]) => (
                <span key={key} className="inline-flex items-center gap-1 rounded-md bg-[#f7fafc] px-2 py-1 text-slate-600">
                  {key === 'quiz' ? <ClipboardList className="h-3 w-3" /> : key === 'exercise' ? <BookOpen className="h-3 w-3" /> : <GraduationCap className="h-3 w-3" />}
                  {count} {formatLabel[key]}
                </span>
              ))}
            </div>
            {family.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{family.tags.map(tag => <span key={tag.slug} className="rounded-full bg-slate-100 px-2 py-1 text-[10px] text-slate-600">{tag.label}</span>)}</div>}
            {family.competencies.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Compétences secondaires">
              {family.competencies.map(competency => <span key={competency.id} title={competency.code} className={`rounded-full px-2 py-1 text-[10px] font-medium ${competency.is_active ? 'bg-[#e6f0f7] text-[#0b3c5d]' : 'bg-amber-50 text-amber-800'}`}>
                {competency.label}{!competency.is_active ? ' · inactive' : ''}
              </span>)}
            </div>}
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <span className="text-[10px] text-slate-400">{family.resource_links.length} ressource(s) liée(s)</span>
              <button type="button" onClick={() => startEdit(family)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#d8e6ee] px-3 text-xs font-semibold text-[#0b3c5d] hover:bg-[#f3f8fb]">
                <Edit3 className="h-3.5 w-3.5" /> Modifier
              </button>
            </div>
          </article>
        ))}
      </div>

      {catalog && catalog.total > pageSize && <div className="flex items-center justify-between rounded-xl border border-[#d8e6ee] bg-white px-4 py-3">
        <span className="text-xs text-slate-500">Page {page} sur {totalPages}</span>
        <div className="flex gap-2">
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(value => Math.max(1, value - 1))} className="min-h-10 rounded-lg border border-[#d8e6ee] px-3 text-sm font-semibold disabled:opacity-40">Précédent</button>
          <button type="button" disabled={page >= totalPages || loading} onClick={() => setPage(value => Math.min(totalPages, value + 1))} className="min-h-10 rounded-lg border border-[#d8e6ee] px-3 text-sm font-semibold disabled:opacity-40">Suivant</button>
        </div>
      </div>}

      {topicManagerOpen && options && isAdmin && (
        <div className="fixed inset-0 z-[85] flex items-end justify-center bg-slate-950/45 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="registry-topics-title">
          <section className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
            <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
              <div>
                <h2 id="registry-topics-title" className="font-bold text-[#072a3f]">Référentiel des thèmes</h2>
                <p className="text-[11px] text-slate-500">Les codes et rattachements sont immuables ; seul le libellé peut être corrigé.</p>
              </div>
              <button type="button" onClick={() => setTopicManagerOpen(false)} aria-label="Fermer la gestion des thèmes" className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </header>
            <div className="min-h-0 space-y-4 overflow-y-auto p-4 sm:p-5">
              {topicError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{topicError}</p>}
              {topicMessage && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{topicMessage}</p>}
              <form onSubmit={handleTopicSave} className="space-y-3 rounded-xl border border-[#d8e6ee] p-3">
                <h3 className="text-sm font-bold text-[#072a3f]">{topicDraft.topicId ? 'Corriger un libellé' : 'Ajouter un thème'}</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-700">Langue</span>
                    <select required disabled={Boolean(topicDraft.topicId)} value={topicDraft.languageCode} onChange={event => setTopicDraft(current => ({ ...current, languageCode: event.target.value }))} className="min-h-11 w-full rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
                      <option value="">Choisir</option>{options.languages.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-700">Domaine</span>
                    <select required disabled={Boolean(topicDraft.topicId)} value={topicDraft.domainCode} onChange={event => setTopicDraft(current => ({ ...current, domainCode: event.target.value }))} className="min-h-11 w-full rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
                      <option value="">Choisir</option>{options.domains.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-700">Code du thème</span>
                    <input required disabled={Boolean(topicDraft.topicId)} minLength={2} maxLength={16} pattern="[A-Za-z0-9]{2,16}" value={topicDraft.topicCode} onChange={event => setTopicDraft(current => ({ ...current, topicCode: event.target.value.toUpperCase() }))} placeholder="CODCOI" className="min-h-11 w-full rounded-xl border border-[#d8e6ee] px-3 text-sm uppercase" />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-700">Libellé du thème</span>
                    <input required maxLength={120} value={topicDraft.label} onChange={event => setTopicDraft(current => ({ ...current, label: event.target.value }))} placeholder="Pronoms COD et COI" className="min-h-11 w-full rounded-xl border border-[#d8e6ee] px-3 text-sm" />
                  </label>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  {topicDraft.topicId && <button type="button" onClick={() => setTopicDraft(current => ({ ...current, topicId: '', topicCode: '', label: '' }))} className="min-h-10 rounded-lg border border-[#d8e6ee] px-3 text-xs font-semibold text-[#0b3c5d]">Nouveau thème</button>}
                  <button type="submit" disabled={topicSaving} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#072a3f] px-4 text-xs font-bold text-white disabled:opacity-50">
                    {topicSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    {topicDraft.topicId ? 'Enregistrer le libellé' : 'Ajouter le thème'}
                  </button>
                </div>
              </form>
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#072a3f]">Thèmes enregistrés ({options.topics.length})</h3>
                {options.topics.length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Aucun thème n’est encore défini. Ajoutez uniquement des thèmes validés pédagogiquement.</p> : options.topics.map(topic => (
                  <div key={topic.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#072a3f]">{topic.label}</p>
                      <p className="text-[10px] text-slate-500">{topic.code} · {topic.language_code.toUpperCase()} · {topic.domain_code}</p>
                    </div>
                    <button type="button" onClick={() => editTopic(topic)} className="min-h-9 shrink-0 rounded-lg border border-[#d8e6ee] px-3 text-[11px] font-semibold text-[#0b3c5d]">Modifier</button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {form && options && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/45 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="registry-editor-title">
          <form onSubmit={handleSave} className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90dvh] sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
              <div>
                <h2 id="registry-editor-title" className="font-bold text-[#072a3f]">{form.resourceId ? 'Modifier une famille' : 'Créer une famille'}</h2>
                <p className="text-[11px] text-slate-500">Les ressources sources et leurs historiques restent inchangés.</p>
              </div>
              <button type="button" onClick={() => setForm(null)} aria-label="Fermer l’éditeur" className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Titre de la famille *</span>
                  <input required value={form.title} onChange={event => updateForm('title', event.target.value)} className="min-h-11 w-full rounded-xl border border-[#d8e6ee] px-3 text-sm outline-none focus:border-[#0b3c5d]" />
                </label>
                <label>
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Langue *</span>
                  <select required value={form.languageCode} onChange={event => {
                    const languageCode = event.target.value;
                    const nextTopic = options.topics.find(topic => topic.language_code === languageCode && topic.domain_code === form.domainCode);
                    setForm(current => current ? { ...current, languageCode, topicId: nextTopic?.id || '' } : current);
                  }} className="min-h-11 w-full rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
                    {options.languages.map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Domaine *</span>
                  <select required value={form.domainCode} onChange={event => {
                    const domainCode = event.target.value;
                    const nextTopic = options.topics.find(topic => topic.language_code === form.languageCode && topic.domain_code === domainCode);
                    setForm(current => current ? { ...current, domainCode, topicId: nextTopic?.id || '' } : current);
                  }} className="min-h-11 w-full rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
                    {options.domains.map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
                  </select>
                </label>
                <label className="sm:col-span-2">
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Thème *</span>
                  <select required value={form.topicId} onChange={event => updateForm('topicId', event.target.value)} className="min-h-11 w-full rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
                    <option value="">Sélectionner un thème</option>
                    {filteredTopics.map(topic => <option key={topic.id} value={topic.id}>{topic.label} ({topic.code})</option>)}
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Niveau CECRL</span>
                  <select value={form.cefrLevel} onChange={event => updateForm('cefrLevel', event.target.value)} className="min-h-11 w-full rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
                    <option value="">Non renseigné</option>{['A1','A2','B1','B2','C1','C2'].map(level => <option key={level}>{level}</option>)}
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Difficulté</span>
                  <select value={form.difficultyCode} onChange={event => updateForm('difficultyCode', event.target.value)} className="min-h-11 w-full rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
                    <option value="">Non renseignée</option>{options.difficulties.map(item => <option key={item.code} value={item.code}>{item.code} · {item.label}</option>)}
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Objectif</span>
                  <select value={form.objectiveCode} onChange={event => updateForm('objectiveCode', event.target.value)} className="min-h-11 w-full rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
                    <option value="">Non renseigné</option>{options.objectives.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-xs font-semibold text-slate-700">Statut</span>
                  <select value={form.status} onChange={event => updateForm('status', event.target.value as RegistryStatus)} className="min-h-11 w-full rounded-xl border border-[#d8e6ee] bg-white px-2 text-sm">
                    <option value="draft">Brouillon</option><option value="active">Actif</option><option value="archived">Archivé</option>
                  </select>
                </label>
              </div>

              <section className="space-y-3 border-t border-slate-100 pt-4">
                <div>
                  <h3 className="text-sm font-bold text-[#072a3f]">Ressources liées</h3>
                  <p className="mt-1 text-xs text-slate-500">Sélectionnez les ressources déjà existantes et autorisées. Le serveur vérifiera toutes les classes ciblées.</p>
                </div>
                {([
                  ['quizIds','Quiz',sources.quizzes,ClipboardList],
                  ['exerciseIds','Exercices',sources.exercises,BookOpen],
                  ['lessonIds','Leçons',sources.lessons,GraduationCap]
                ] as const).map(([key,label,items,Icon]) => (
                  <label key={key} className="block">
                    <span className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-700"><Icon className="h-4 w-4 text-[#0b3c5d]" />{label}</span>
                    <select multiple value={form[key]} onChange={event => updateForm(key, selectedValues(event))} className="min-h-28 w-full rounded-xl border border-[#d8e6ee] bg-white p-2 text-sm">
                      {items.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                      {form[key].filter(id => !items.some(item => item.id === id)).map(id => <option key={id} value={id}>{'Ressource liée · ' + id}</option>)}
                    </select>
                    <span className="mt-1 block text-[10px] text-slate-400">Maintenez Ctrl (ordinateur) ou utilisez la sélection multiple disponible sur votre appareil.</span>
                  </label>
                ))}
                <p className="text-xs font-semibold text-[#0b3c5d]">{selectedLinkCount} ressource(s) sélectionnée(s)</p>
              </section>

              <section className="space-y-3 border-t border-slate-100 pt-4">
                <div>
                  <h3 className="text-sm font-bold text-[#072a3f]">Compétences secondaires</h3>
                  <p className="mt-1 text-xs text-slate-500">Sélectionnez plusieurs compétences réutilisables. Le thème principal reste défini séparément.</p>
                </div>
                {options.competencies.length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Aucune compétence n’est encore disponible dans le référentiel.</p> : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {options.competencies.map(competency => {
                      const selected = form.competencyIds.includes(competency.id);
                      return <label key={competency.id} className={`flex min-h-11 items-start gap-2 rounded-lg border px-3 py-2 text-xs ${selected ? 'border-[#0b3c5d] bg-[#f3f8fb]' : 'border-slate-100'} `}>
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={!competency.is_active && !selected}
                          onChange={event => updateForm('competencyIds', event.target.checked
                            ? [...form.competencyIds, competency.id]
                            : form.competencyIds.filter(id => id !== competency.id))}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0b3c5d]"
                        />
                        <span className="min-w-0">
                          <span className="block font-semibold text-[#072a3f]">{competency.label}</span>
                          <span className="mt-0.5 block font-mono text-[10px] text-slate-500">{competency.code}</span>
                          {competency.description && <span className="mt-1 block text-[10px] text-slate-500">{competency.description}</span>}
                          {!competency.is_active && <span className="mt-1 block text-[10px] font-semibold text-amber-800">Inactive — affectation existante conservée uniquement</span>}
                        </span>
                      </label>;
                    })}
                  </div>
                )}
                <p className="text-[11px] text-slate-500">{form.competencyIds.length} compétence(s) sélectionnée(s)</p>
              </section>

              <section className="space-y-2 border-t border-slate-100 pt-4">
                <h3 className="text-sm font-bold text-[#072a3f]">Tags</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {options.tags.map(tag => (
                    <label key={tag.slug} className="flex min-h-10 items-center gap-2 rounded-lg border border-slate-100 px-3 text-xs text-slate-700">
                      <input type="checkbox" checked={form.tagSlugs.includes(tag.slug)} onChange={event => updateForm('tagSlugs', event.target.checked ? [...form.tagSlugs, tag.slug] : form.tagSlugs.filter(slug => slug !== tag.slug))} className="h-4 w-4 rounded border-slate-300 text-[#0b3c5d]" />
                      {tag.label}
                    </label>
                  ))}
                </div>
              </section>
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-[#f8fbfd] p-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-[10px] text-slate-500">Code de famille généré automatiquement et immuable.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setForm(null)} disabled={saving} className="min-h-11 flex-1 rounded-xl border border-[#d8e6ee] px-4 text-sm font-semibold text-slate-600 sm:flex-none">Annuler</button>
                <button type="submit" disabled={saving || !form.title.trim() || !form.topicId} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#072a3f] px-4 text-sm font-bold text-white disabled:opacity-50 sm:flex-none">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Enregistrer
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
