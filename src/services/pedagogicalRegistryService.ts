import { supabaseService } from './supabaseService';

export type RegistryFormat = 'quiz' | 'exercise' | 'lesson';
export type RegistryStatus = 'draft' | 'active' | 'archived';

export interface RegistryResourceLink { format: RegistryFormat; id: string; }
export interface RegistryTag { slug: string; label: string; }
export interface RegistryCompetency {
  id: string;
  code: string;
  label: string;
  description: string | null;
  is_active: boolean;
  position?: number;
}

export interface RegistryFamily {
  id: string;
  resource_code: string;
  title: string;
  language_code: string;
  domain_code: string;
  topic_code: string;
  topic_label: string;
  cefr_level: string | null;
  difficulty_code: string | null;
  objective_code: string | null;
  status: RegistryStatus;
  created_at: string;
  updated_at: string;
  tags: RegistryTag[];
  competencies: RegistryCompetency[];
  formats: Partial<Record<RegistryFormat, number>>;
  resource_links: RegistryResourceLink[];
}

export interface RegistryCatalogResponse {
  items: RegistryFamily[];
  total: number;
  page: number;
  page_size: number;
  has_more: boolean;
}

export interface RegistryCatalogFilters {
  search?: string;
  language?: string;
  domain?: string;
  level?: string;
  difficulty?: string;
  objective?: string;
  topic?: string;
  format?: RegistryFormat;
  tag?: string;
  status?: RegistryStatus;
  class_id?: string;
  sort?: 'updated_desc' | 'created_desc' | 'title_asc' | 'code_asc';
}

export interface RegistryOption { code: string; label: string; }
export interface RegistryTopicOption {
  id: string; code: string; label: string; language_code: string; domain_code: string;
}
export interface RegistryTagOption { slug: string; label: string; }
export interface RegistryDifficultyOption {
  code: string; label: string; description: string; position: number;
}
export interface RegistryEditorOptions {
  languages: RegistryOption[];
  domains: RegistryOption[];
  topics: RegistryTopicOption[];
  difficulties: RegistryDifficultyOption[];
  objectives: RegistryOption[];
  tags: RegistryTagOption[];
  competencies: RegistryCompetency[];
}

export interface SaveRegistryFamilyInput {
  resourceId?: string | null;
  title: string;
  languageCode: string;
  domainCode: string;
  topicId: string;
  cefrLevel: string | null;
  difficultyCode: string | null;
  objectiveCode: string | null;
  status: RegistryStatus;
  links?: { quiz_ids: string[]; exercise_ids: string[]; lesson_ids: string[] } | null;
  tagSlugs?: string[] | null;
  competencyIds?: string[] | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function parseFamily(value: unknown): RegistryFamily {
  if (!isRecord(value)) throw new Error('Une famille du registre est invalide.');
  const links = Array.isArray(value.resource_links) ? value.resource_links : [];
  const tags = Array.isArray(value.tags) ? value.tags : [];
  const competencies = Array.isArray(value.competencies) ? value.competencies : [];
  if (
    typeof value.id !== 'string' || typeof value.resource_code !== 'string' ||
    typeof value.title !== 'string' || typeof value.language_code !== 'string' ||
    typeof value.domain_code !== 'string' || typeof value.topic_code !== 'string' ||
    typeof value.topic_label !== 'string' ||
    !['draft', 'active', 'archived'].includes(String(value.status))
  ) throw new Error('Les métadonnées d’une famille du registre sont invalides.');

  const parsedLinks = links.map(link => {
    if (!isRecord(link) || !['quiz', 'exercise', 'lesson'].includes(String(link.format)) || typeof link.id !== 'string') {
      throw new Error('Une liaison de ressource du registre est invalide.');
    }
    return { format: link.format as RegistryFormat, id: link.id };
  });
  const parsedTags = tags.map(tag => {
    if (!isRecord(tag) || typeof tag.slug !== 'string' || typeof tag.label !== 'string') {
      throw new Error('Un tag du registre est invalide.');
    }
    return { slug: tag.slug, label: tag.label };
  });
  const parsedCompetencies = competencies.map(item => {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.code !== 'string' ||
      typeof item.label !== 'string' || typeof item.is_active !== 'boolean') {
      throw new Error('Une compétence associée à une famille est invalide.');
    }
    return {
      id: item.id,
      code: item.code,
      label: item.label,
      description: typeof item.description === 'string' ? item.description : null,
      is_active: item.is_active,
      ...(typeof item.position === 'number' ? { position: item.position } : {})
    };
  });
  const formats: Partial<Record<RegistryFormat, number>> = {};
  if (isRecord(value.formats)) {
    (['quiz', 'exercise', 'lesson'] as RegistryFormat[]).forEach(format => {
      const count = value.formats && (value.formats as Record<string, unknown>)[format];
      if (typeof count === 'number' && Number.isFinite(count)) formats[format] = count;
    });
  }

  return {
    id: value.id,
    resource_code: value.resource_code,
    title: value.title,
    language_code: value.language_code,
    domain_code: value.domain_code,
    topic_code: value.topic_code,
    topic_label: value.topic_label,
    cefr_level: typeof value.cefr_level === 'string' ? value.cefr_level : null,
    difficulty_code: typeof value.difficulty_code === 'string' ? value.difficulty_code : null,
    objective_code: typeof value.objective_code === 'string' ? value.objective_code : null,
    status: value.status as RegistryStatus,
    created_at: typeof value.created_at === 'string' ? value.created_at : '',
    updated_at: typeof value.updated_at === 'string' ? value.updated_at : '',
    tags: parsedTags,
    competencies: parsedCompetencies,
    formats,
    resource_links: parsedLinks
  };
}

export function parseRegistryCatalog(value: unknown): RegistryCatalogResponse {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw new Error('Le catalogue du registre retourné par Supabase est invalide.');
  }
  const total = Number(value.total);
  const page = Number(value.page);
  const pageSize = Number(value.page_size);
  if (![total, page, pageSize].every(Number.isFinite)) {
    throw new Error('Les informations de pagination du registre sont invalides.');
  }
  return {
    items: value.items.map(parseFamily),
    total,
    page,
    page_size: pageSize,
    has_more: value.has_more === true
  };
}

function parseOptions<T>(value: unknown, required: string[]): T[] {
  if (!Array.isArray(value)) throw new Error('Les options du registre sont invalides.');
  return value.map(item => {
    if (!isRecord(item) || required.some(key => typeof item[key] !== 'string')) {
      throw new Error('Une option du registre est invalide.');
    }
    return item as T;
  });
}

export function parseRegistryEditorOptions(value: unknown): RegistryEditorOptions {
  if (!isRecord(value)) throw new Error('Les référentiels du registre sont invalides.');
  const languages = parseOptions<RegistryOption>(value.languages, ['code', 'label']);
  const domains = parseOptions<RegistryOption>(value.domains, ['code', 'label']);
  const topics = parseOptions<RegistryTopicOption>(value.topics, ['id', 'code', 'label', 'language_code', 'domain_code']);
  const objectives = parseOptions<RegistryOption>(value.objectives, ['code', 'label']);
  const tags = parseOptions<RegistryTagOption>(value.tags, ['slug', 'label']);
  if (!Array.isArray(value.difficulties)) throw new Error('Les difficultés du registre sont invalides.');
  const difficulties = value.difficulties.map(item => {
    if (!isRecord(item) || typeof item.code !== 'string' || typeof item.label !== 'string' ||
      typeof item.description !== 'string' || typeof item.position !== 'number') {
      throw new Error('Une difficulté du registre est invalide.');
    }
    return item as unknown as RegistryDifficultyOption;
  });
  return { languages, domains, topics, difficulties, objectives, tags, competencies: [] };
}

function parseCompetencyOptions(value: unknown): RegistryCompetency[] {
  if (!Array.isArray(value)) throw new Error('Le référentiel des compétences est invalide.');
  return value.map(item => {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.code !== 'string' ||
      typeof item.label !== 'string' || typeof item.is_active !== 'boolean') {
      throw new Error('Une compétence du référentiel est invalide.');
    }
    return {
      id: item.id,
      code: item.code,
      label: item.label,
      description: typeof item.description === 'string' ? item.description : null,
      is_active: item.is_active
    };
  });
}

function parseCompetencyMap(value: unknown): Map<string, RegistryCompetency[]> {
  if (!Array.isArray(value)) throw new Error('La carte des compétences du registre est invalide.');
  const result = new Map<string, RegistryCompetency[]>();
  value.forEach(row => {
    if (!isRecord(row) || typeof row.resource_id !== 'string') {
      throw new Error('Une association de compétences est invalide.');
    }
    const rawCompetencies = row.competencies;
    if (!Array.isArray(rawCompetencies)) {
      throw new Error('La liste des compétences associées est invalide.');
    }
    const parsed = parseCompetencyOptions(rawCompetencies).map((item, index) => {
      const rawCompetency = rawCompetencies[index];
      return {
        ...item,
        position: isRecord(rawCompetency) && typeof rawCompetency.position === 'number'
          ? rawCompetency.position : index + 1
      };
    });
    result.set(row.resource_id, parsed);
  });
  return result;
}

export const pedagogicalRegistryService = {
  async list(page = 1, pageSize = 20, filters: RegistryCatalogFilters = {}): Promise<RegistryCatalogResponse> {
    const client = supabaseService.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { data, error } = await client.rpc('get_pedagogical_resource_catalog', {
      p_page: page, p_page_size: pageSize, p_filters: filters
    });
    if (error) throw new Error('Catalogue pédagogique : ' + error.message);
    const catalog = parseRegistryCatalog(data);
    if (catalog.items.length === 0) return catalog;
    const { data: competencyMapData, error: competencyMapError } = await client.rpc(
      'get_pedagogical_resource_competency_map',
      { p_resource_ids: catalog.items.map(item => item.id) }
    );
    if (competencyMapError) throw new Error('Compétences des familles : ' + competencyMapError.message);
    const competencyMap = parseCompetencyMap(competencyMapData);
    return {
      ...catalog,
      items: catalog.items.map(item => ({
        ...item,
        competencies: competencyMap.get(item.id) || []
      }))
    };
  },

  async getEditorOptions(): Promise<RegistryEditorOptions> {
    const client = supabaseService.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const [baseResult, competencyResult] = await Promise.all([
      client.rpc('get_pedagogical_registry_options'),
      client.rpc('get_pedagogical_competency_options')
    ]);
    if (baseResult.error) throw new Error('Référentiels pédagogiques : ' + baseResult.error.message);
    if (competencyResult.error) throw new Error('Référentiel des compétences : ' + competencyResult.error.message);
    return {
      ...parseRegistryEditorOptions(baseResult.data),
      competencies: parseCompetencyOptions(competencyResult.data)
    };
  },

  async saveTopic(input: { topicId?: string | null; languageCode: string; domainCode: string; topicCode: string; label: string }): Promise<string> {
    const client = supabaseService.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { data, error } = await client.rpc('admin_save_pedagogical_topic', {
      p_topic_id: input.topicId ?? null,
      p_language_code: input.languageCode,
      p_domain_code: input.domainCode,
      p_topic_code: input.topicCode,
      p_label: input.label
    });
    if (error) throw new Error('Gestion des thèmes : ' + error.message);
    if (typeof data !== 'string') throw new Error('Supabase n’a pas retourné l’identifiant du thème.');
    return data;
  },

  async save(input: SaveRegistryFamilyInput): Promise<string> {
    const client = supabaseService.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { data, error } = await client.rpc('save_pedagogical_resource_v2', {
      p_resource_id: input.resourceId ?? null,
      p_title: input.title,
      p_language_code: input.languageCode,
      p_domain_code: input.domainCode,
      p_topic_id: input.topicId,
      p_cefr_level: input.cefrLevel,
      p_difficulty_code: input.difficultyCode,
      p_objective_code: input.objectiveCode,
      p_status: input.status,
      p_links: input.links ?? null,
      p_tag_slugs: input.tagSlugs ?? null,
      p_competency_ids: input.competencyIds ?? null
    });
    if (error) throw new Error('Enregistrement de la famille pédagogique : ' + error.message);
    if (typeof data !== 'string') throw new Error('Supabase n’a pas retourné l’identifiant de la famille.');
    return data;
  }
};
