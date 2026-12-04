import type { Quiz, ExerciseDefinition } from '../types';
import type { Lesson } from '../types/lessons';

export type AssetFormat = 'quiz' | 'exercise' | 'lesson';
export type LibraryTargetTab = 'quizzes' | 'exercises' | 'lessons';

export function getLibraryTargetTab(sourceType: AssetFormat): LibraryTargetTab {
  switch (sourceType) {
    case 'quiz': return 'quizzes';
    case 'exercise': return 'exercises';
    case 'lesson': return 'lessons';
  }
}
export type CatalogItem = {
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

export type CatalogFilters = {
  query?: string;
  format?: 'all' | AssetFormat;
  level?: string;
  status?: string;
  category?: string;
  quality?: 'all' | 'incomplete';
  sort?: 'updated' | 'title';
};

export const normalizeCatalogText = (value: unknown): string => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('fr')
  .trim();

export function fromQuiz(item: Quiz): CatalogItem {
  const title = item.title || 'Quiz sans titre';
  const description = item.description || '';
  const category = item.category || null;
  const status = item.status || 'unknown';
  return {
    sourceType: 'quiz', sourceId: String(item.id), title, description,
    level: item.level || null, category, status,
    updatedAt: item.launched_at || item.created_at || null,
    searchText: normalizeCatalogText([title, description, category, item.level, status, 'quiz'].join(' '))
  };
}

export function fromExercise(item: ExerciseDefinition): CatalogItem {
  const title = item.title || 'Exercice sans titre';
  const description = item.description || '';
  const category = item.category || null;
  const status = item.status || 'unknown';
  return {
    sourceType: 'exercise', sourceId: String(item.id), title, description,
    level: item.level || null, category, status,
    updatedAt: item.updated_at || item.created_at || null,
    searchText: normalizeCatalogText([title, description, category, item.level, status, 'exercice'].join(' '))
  };
}

export function fromLesson(item: Lesson): CatalogItem {
  const title = item.title_fr || item.title_it || 'Leçon sans titre';
  const description = item.objective || '';
  const category = item.type || null;
  const status = item.status || 'unknown';
  return {
    sourceType: 'lesson', sourceId: String(item.id), title, description,
    level: item.level || null, category, status,
    updatedAt: item.updated_at || item.created_at || null,
    searchText: normalizeCatalogText([title, item.title_it, description, category, item.level, status, 'lecon'].join(' '))
  };
}

export function isCatalogItemIncomplete(item: CatalogItem): boolean {
  return !item.level || !item.category || !item.title.trim() || item.title.endsWith('sans titre');
}

export function filterAndSortCatalog(items: CatalogItem[], filters: CatalogFilters = {}): CatalogItem[] {
  const query = normalizeCatalogText(filters.query);
  const format = filters.format || 'all';
  const level = filters.level || 'all';
  const status = filters.status || 'all';
  const category = filters.category || 'all';
  const quality = filters.quality || 'all';
  const sort = filters.sort || 'updated';

  return items.filter(item =>
    (!query || item.searchText.includes(query)) &&
    (format === 'all' || item.sourceType === format) &&
    (level === 'all' || item.level === level) &&
    (status === 'all' || item.status === status) &&
    (category === 'all' || item.category === category) &&
    (quality === 'all' || isCatalogItemIncomplete(item))
  ).sort((a, b) => sort === 'title'
    ? a.title.localeCompare(b.title, 'fr') || a.sourceType.localeCompare(b.sourceType)
    : (b.updatedAt || '').localeCompare(a.updatedAt || '') || a.title.localeCompare(b.title, 'fr') || a.sourceType.localeCompare(b.sourceType));
}

export function paginateCatalog<T>(items: T[], page: number, pageSize: number): { items: T[]; page: number; pageCount: number } {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const pageCount = Math.max(1, Math.ceil(items.length / safePageSize));
  const safePage = Math.min(pageCount, Math.max(1, Math.floor(page)));
  return {
    items: items.slice((safePage - 1) * safePageSize, safePage * safePageSize),
    page: safePage,
    pageCount
  };
}
