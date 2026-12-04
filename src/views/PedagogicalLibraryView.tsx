import React, { useEffect, useMemo, useState } from 'react';
import { Search, LibraryBig, BookOpen, ClipboardList, GraduationCap, RefreshCw, ArrowUpDown, ExternalLink } from 'lucide-react';
import { dataService } from '../services/dataService';
import { exerciseService } from '../services/exerciseService';
import { lessonsService } from '../services/lessonsService';
import type { Quiz, ExerciseDefinition } from '../types';
import type { Lesson } from '../types/lessons';

type AssetFormat = 'quiz' | 'exercise' | 'lesson';
type CatalogItem = {
  sourceType: AssetFormat;
  sourceId: string;
  title: string;
  description: string;
  level: string | null;
  category: string | null;
  status: string;
  updatedAt: string | null;
  searchText: string;
};

type LoadState = 'loading' | 'ready' | 'partial' | 'error';

const normalize = (value: unknown) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('fr')
  .trim();

const statusLabel: Record<string, string> = {
  draft: 'Brouillon',
  launched: 'Lancé',
  closed: 'Clôturé',
  published: 'Publié',
  archived: 'Archivé'
};

function fromQuiz(item: Quiz): CatalogItem {
  const title = item.title || 'Quiz sans titre';
  const description = item.description || '';
  const category = item.category || null;
  const status = item.status || 'unknown';
  return {
    sourceType: 'quiz', sourceId: String(item.id), title, description,
    level: item.level || null, category, status,
    updatedAt: item.launched_at || item.created_at || null,
    searchText: normalize([title, description, category, item.level, status, 'quiz'].join(' '))
  };
}

function fromExercise(item: ExerciseDefinition): CatalogItem {
  const title = item.title || 'Exercice sans titre';
  const description = item.description || '';
  const category = item.category || null;
  const status = item.status || 'unknown';
  return {
    sourceType: 'exercise', sourceId: String(item.id), title, description,
    level: item.level || null, category, status,
    updatedAt: item.updated_at || item.created_at || null,
    searchText: normalize([title, description, category, item.level, status, 'exercice'].join(' '))
  };
}

function fromLesson(item: Lesson): CatalogItem {
  const title = item.title_fr || item.title_it || 'Leçon sans titre';
  const description = item.objective || '';
  const category = item.type || null;
  const status = item.status || 'unknown';
  return {
    sourceType: 'lesson', sourceId: String(item.id), title, description,
    level: item.level || null, category, status,
    updatedAt: item.updated_at || item.created_at || null,
    searchText: normalize([title, item.title_it, description, category, item.level, status, 'lecon'].join(' '))
  };
}

const formatLabels: Record<AssetFormat, string> = {
  quiz: 'Quiz', exercise: 'Exercice', lesson: 'Leçon'
};

const formatIcons: Record<AssetFormat, React.ComponentType<{ className?: string }>> = {
  quiz: ClipboardList, exercise: BookOpen, lesson: GraduationCap
};

export const PedagogicalLibraryView: React.FC<{ onOpenModule: (tab: string) => void }> = ({ onOpenModule }) => {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState<'all' | AssetFormat>('all');
  const [level, setLevel] = useState('all');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState<'updated' | 'title'>('updated');
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [errors, setErrors] = useState<string[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 12;

  useEffect(() => { setPage(1); }, [query, format, level, status, category, sort]);

  useEffect(() => {
    let active = true;
    setLoadState('loading');
    setErrors([]);
    Promise.allSettled([
      Promise.resolve().then(() => dataService.getQuizzes()),
      exerciseService.listTeacherExercises(),
      lessonsService.list()
    ]).then(results => {
      if (!active) return;
      const next: CatalogItem[] = [];
      const failures: string[] = [];
      const labels = ['Quiz', 'Exercices', 'Leçons'];
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          failures.push(labels[index] + ' : ' + (result.reason instanceof Error ? result.reason.message : 'chargement impossible'));
          return;
        }
        if (index === 0) next.push(...(result.value as Quiz[]).map(fromQuiz));
        if (index === 1) next.push(...(result.value as ExerciseDefinition[]).map(fromExercise));
        if (index === 2) next.push(...(result.value as Lesson[]).map(fromLesson));
      });
      setItems(next);
      setErrors(failures);
      setLoadState(failures.length === 3 ? 'error' : failures.length ? 'partial' : 'ready');
    });
    return () => { active = false; };
  }, [refreshKey]);

  const categories = useMemo(() => Array.from(new Set(
    items.filter(item => format === 'all' || item.sourceType === format)
      .map(item => item.category).filter((value): value is string => Boolean(value))
  )).sort((a, b) => a.localeCompare(b, 'fr')), [items, format]);

  const filtered = useMemo(() => {
    const normalizedQuery = normalize(query);
    const result = items.filter(item =>
      (!normalizedQuery || item.searchText.includes(normalizedQuery)) &&
      (format === 'all' || item.sourceType === format) &&
      (level === 'all' || item.level === level) &&
      (status === 'all' || item.status === status) &&
      (category === 'all' || item.category === category)
    );
    return result.sort((a, b) => sort === 'title'
      ? a.title.localeCompare(b.title, 'fr')
      : (b.updatedAt || '').localeCompare(a.updatedAt || '') || a.title.localeCompare(b.title, 'fr'));
  }, [items, query, format, level, status, category, sort]);

  const availableLevels = useMemo(() => Array.from(new Set(items.map(item => item.level).filter((value): value is string => Boolean(value)))).sort(), [items]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visibleItems = filtered.slice((page - 1) * pageSize, page * pageSize);
  const availableStatuses = useMemo(() => Array.from(new Set(items.map(item => item.status))).sort(), [items]);

  const resetFilters = () => {
    setQuery(''); setFormat('all'); setLevel('all'); setStatus('all'); setCategory('all'); setPage(1);
  };

  return (
    <section className="mx-auto w-full max-w-6xl space-y-5">
      <header className="rounded-2xl border border-[#d8e6ee] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-[#e6f0f7] p-3 text-[#0b3c5d]"><LibraryBig className="h-6 w-6" /></div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#2fa36b]">Studio pédagogique</p>
              <h1 className="mt-1 text-xl font-bold text-[#072a3f] sm:text-2xl">Bibliothèque pédagogique</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">Retrouvez les quiz, exercices et leçons dans un catalogue unique. Les ressources restent gérées dans leurs espaces d’origine.</p>
            </div>
          </div>
          <button type="button" onClick={() => setRefreshKey(value => value + 1)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#d8e6ee] px-3 text-sm font-semibold text-[#0b3c5d] hover:bg-[#f3f8fb]">
            <RefreshCw className="h-4 w-4" /> Actualiser
          </button>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
          {(['quiz', 'exercise', 'lesson'] as AssetFormat[]).map(type => {
            const Icon = formatIcons[type];
            const count = items.filter(item => item.sourceType === type).length;
            return <button key={type} type="button" onClick={() => setFormat(format === type ? 'all' : type)} className={`rounded-xl border p-3 text-left transition-colors ${format === type ? 'border-[#0b3c5d] bg-[#e6f0f7]' : 'border-[#e2edf3] bg-[#f8fbfd] hover:bg-[#f1f7fa]'}`}>
              <Icon className="mb-2 h-4 w-4 text-[#2fa36b]" />
              <div className="text-lg font-bold tabular-nums text-[#072a3f]">{count}</div>
              <div className="text-xs font-medium text-slate-600">{formatLabels[type]}{count > 1 ? 's' : ''}</div>
            </button>;
          })}
        </div>
      </header>

      {loadState === 'loading' && <div className="rounded-xl border border-[#d8e6ee] bg-white p-5 text-sm text-slate-600" role="status">Chargement du catalogue…</div>}
      {errors.length > 0 && <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="alert">
        <p className="font-semibold">{loadState === 'error' ? 'Le catalogue n’a pas pu être chargé.' : 'Certaines ressources ne sont pas disponibles.'}</p>
        <ul className="mt-2 list-disc pl-5">{errors.map(error => <li key={error}>{error}</li>)}</ul>
        <p className="mt-2">Les résultats affichés sont partiels et ne représentent pas l’ensemble de la bibliothèque.</p>
      </div>}

      <div className="rounded-2xl border border-[#d8e6ee] bg-white p-4 shadow-sm sm:p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Rechercher un titre, un objectif, une catégorie…" className="min-h-11 w-full rounded-xl border border-[#d8e6ee] bg-[#fbfdfe] pl-10 pr-3 text-sm text-[#072a3f] outline-none focus:border-[#0b3c5d] focus:ring-2 focus:ring-[#0b3c5d]/10" />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
          <select aria-label="Format" value={format} onChange={event => { setFormat(event.target.value as 'all' | AssetFormat); setCategory('all'); }} className="min-h-10 rounded-lg border border-[#d8e6ee] bg-white px-2 text-sm">
            <option value="all">Tous les formats</option><option value="quiz">Quiz</option><option value="exercise">Exercices</option><option value="lesson">Leçons</option>
          </select>
          <select aria-label="Niveau CECRL" value={level} onChange={event => setLevel(event.target.value)} className="min-h-10 rounded-lg border border-[#d8e6ee] bg-white px-2 text-sm">
            <option value="all">Tous les niveaux</option>{availableLevels.map(value => <option key={value} value={value!}>{value}</option>)}
          </select>
          <select aria-label="Statut" value={status} onChange={event => setStatus(event.target.value)} className="min-h-10 rounded-lg border border-[#d8e6ee] bg-white px-2 text-sm">
            <option value="all">Tous les statuts</option>{availableStatuses.map(value => <option key={value} value={value}>{statusLabel[value] || value}</option>)}
          </select>
          <select aria-label="Catégorie" value={category} onChange={event => setCategory(event.target.value)} className="min-h-10 rounded-lg border border-[#d8e6ee] bg-white px-2 text-sm">
            <option value="all">Toutes les catégories</option>{categories.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">{filtered.length} ressource(s) affichée(s) sur {items.length} chargée(s)</p>
          <div className="flex items-center gap-3">
            <button type="button" onClick={resetFilters} className="text-xs font-semibold text-[#0b3c5d] hover:underline">Réinitialiser</button>
            <button type="button" onClick={() => setSort(value => value === 'updated' ? 'title' : 'updated')} className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-[#0b3c5d]">
              <ArrowUpDown className="h-3.5 w-3.5" /> {sort === 'updated' ? 'Plus récentes' : 'Titre A–Z'}
            </button>
          </div>
        </div>
      </div>

      {loadState !== 'loading' && filtered.length === 0 && <div className="rounded-2xl border border-dashed border-[#cbdce6] bg-white p-10 text-center">
        <LibraryBig className="mx-auto h-8 w-8 text-slate-300" />
        <p className="mt-3 font-semibold text-[#072a3f]">Aucune ressource trouvée</p>
        <p className="mt-1 text-sm text-slate-500">Modifiez votre recherche ou réinitialisez les filtres.</p>
      </div>}

      <div className="grid gap-3 md:grid-cols-2">
        {visibleItems.map(item => {
          const Icon = formatIcons[item.sourceType];
          return <article key={item.sourceType + ':' + item.sourceId} className="rounded-2xl border border-[#d8e6ee] bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="rounded-lg bg-[#f1f7fa] p-2 text-[#0b3c5d]"><Icon className="h-5 w-5" /></div>
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#2fa36b]">{formatLabels[item.sourceType]}</span>
                  <h2 className="mt-0.5 break-words font-semibold text-[#072a3f]">{item.title}</h2>
                  {item.description && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.description}</p>}
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">{statusLabel[item.status] || item.status}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-600">
              {item.level && <span className="rounded-md bg-[#e6f0f7] px-2 py-1 font-semibold text-[#0b3c5d]">{item.level}</span>}
              {item.category && <span className="rounded-md bg-slate-100 px-2 py-1">{item.category}</span>}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="font-mono text-[10px] text-slate-400" title="Identifiant source conservé">{item.sourceId.slice(0, 12)}{item.sourceId.length > 12 ? '…' : ''}</span>
              <button type="button" onClick={() => onOpenModule(item.sourceType === 'quiz' ? 'quizzes' : item.sourceType === 'exercise' ? 'exercises' : 'lessons')} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#072a3f] px-3 text-xs font-semibold text-white hover:bg-[#0b3c5d]">
                Ouvrir le module <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>;
        })}
      </div>
      {filtered.length > pageSize && <div className="flex items-center justify-between rounded-xl border border-[#d8e6ee] bg-white px-4 py-3">
        <span className="text-xs text-slate-500">Page {page} sur {pageCount}</span>
        <div className="flex gap-2">
          <button type="button" disabled={page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))} className="min-h-9 rounded-lg border border-[#d8e6ee] px-3 text-xs font-semibold disabled:opacity-40">Précédent</button>
          <button type="button" disabled={page >= pageCount} onClick={() => setPage(value => Math.min(pageCount, value + 1))} className="min-h-9 rounded-lg border border-[#d8e6ee] px-3 text-xs font-semibold disabled:opacity-40">Suivant</button>
        </div>
      </div>}
    </section>
  );
};
