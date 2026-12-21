import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { normalizeOralExamDurationSeconds } from '../utils/oralExamTiming';
import {
  ClassRoom,
  Exam,
  Student,
  ExamRubric,
  Evaluation,
  StudentOralExamSession,
  PassOrderItem,
  Quiz,
  QuizSubmission,
  QuizManualReview,
  QuizLaunch,
  QuizParticipant,
  QuizRetryGrant,
  normalizeQuizCategory
} from '../types';
import {
  AntiCheatSettings,
  DEFAULT_ANTI_CHEAT_SETTINGS,
  normalizeAntiCheatSettings,
  ANTI_CHEAT_SETTINGS_MIGRATION_WARNING
} from '../utils/antiCheatSettings';

export function cleanSupabaseUrl(url: string): string {
  if (!url) return '';
  return url.trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
}

/**
 * Génère un identifiant UUID v4 conforme PostgreSQL
 */
export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function isUUID(str: string): boolean {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str.trim());
}

/**
 * Garantit qu'un ID est au format UUID (sinon en génère un nouveau)
 */
export function ensureUUID(id?: string): string {
  if (id && isUUID(id)) return id;
  return generateUUID();
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export interface StaffContextClass {
  id: string;
  name: string;
}

export interface StaffContext {
  user_id: string;
  role: 'admin' | 'teacher';
  classes: StaffContextClass[];
}

export interface StaffDirectoryEntry {
  user_id: string;
  email: string;
  role: 'admin' | 'teacher';
  classes: StaffContextClass[];
}

export type AuthenticatedAccount =
  | { kind: 'staff'; id: string; email: string; avatar?: string; context: StaffContext }
  | { kind: 'student'; student: Student };

export interface ConnectionTestResult {
  success: boolean;
  message: string;
  details?: {
    classesCount?: number;
    studentsCount?: number;
    examsCount?: number;
    evaluationsCount?: number;
    quizzesCount?: number;
    quizSubmissionsCount?: number;
    tablesCreated?: boolean;
  };
}

export const QUIZ_SECURITY_MIGRATION_WARNING =
  'La migration SQL « Sécurité & correction serveur des quiz » n’est pas encore installée dans Supabase (fonctions RPC get_public_quiz_catalog / get_student_quiz_catalog absentes). Les autres données restent accessibles ; le professeur doit copier et exécuter cette migration dans Paramètres > Guide de configuration Supabase.';

export function isSupabaseMissingRpcError(
  error: { code?: string; message?: string } | null | undefined,
  rpcName?: string
): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const message = error.message || '';
  // 42883 couvre aussi les erreurs de type PostgreSQL (ex. uuid = text).
  // Ne le traiter comme une RPC absente que si le message désigne réellement une fonction.
  const isMissing =
    code === 'PGRST202' ||
    /could not find the function|function .* does not exist/i.test(message);
  if (!isMissing) return false;
  if (!rpcName) return true;
  return message.toLowerCase().includes(rpcName.toLowerCase());
}

export function isSupabaseMissingTableError(
  error: { code?: string; message?: string } | null | undefined,
  tableName?: string
): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const message = error.message || '';
  const isMissing =
    code === '42P01' ||
    code === 'PGRST205' ||
    /could not find the table|relation .* does not exist/i.test(message);
  if (!isMissing) return false;
  if (!tableName) return true;
  return message.toLowerCase().includes(tableName.toLowerCase());
}

export class SupabaseNetworkError extends Error {
  public readonly isNetworkError = true;

  constructor(message: string) {
    super(message);
    this.name = 'SupabaseNetworkError';
  }
}

export function isSupabaseNetworkError(error: unknown): boolean {
  if (!error) return false;
  if (error instanceof SupabaseNetworkError) return true;
  if (typeof error === 'object' && (error as { isNetworkError?: boolean }).isNetworkError === true) {
    return true;
  }
  const parts: string[] = [];
  if (typeof error === 'string') {
    parts.push(error);
  } else if (typeof error === 'object') {
    const record = error as { name?: unknown; message?: unknown; details?: unknown; cause?: unknown };
    if (typeof record.name === 'string') parts.push(record.name);
    if (typeof record.message === 'string') parts.push(record.message);
    if (typeof record.details === 'string') parts.push(record.details);
    if (record.cause && isSupabaseNetworkError(record.cause)) return true;
  }
  const text = parts.join(' ');
  return /failed to fetch|fetch failed|networkerror|network request failed|load failed|err_network|err_internet_disconnected|network connection was lost|internet connection appears to be offline/i.test(text);
}

class SupabaseService {
  private client: SupabaseClient | null = null;
  private currentConfig: SupabaseConfig = this.loadConfig();
  private quizWriteQueues = new Map<string, Promise<void>>();
  private lastImportedAuthKey: string | null = null;
  private quizSecurityWarning: string | null = null;
  private antiCheatSettings: AntiCheatSettings = { ...DEFAULT_ANTI_CHEAT_SETTINGS };
  private antiCheatMigrationWarning: string | null = null;
  private networkRetryDelaysMs: number[] = [250, 600];

  private async executeWithNetworkRetry<T extends { error: any }>(
    operation: () => PromiseLike<T>
  ): Promise<T> {
    const maxAttempts = 1 + this.networkRetryDelaysMs.length;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const result = await operation();
        if (!result?.error || !isSupabaseNetworkError(result.error) || attempt === maxAttempts - 1) {
          return result;
        }
      } catch (thrown) {
        if (!isSupabaseNetworkError(thrown) || attempt === maxAttempts - 1) {
          return { data: null, error: thrown } as unknown as T;
        }
      }
      const delayMs = this.networkRetryDelaysMs[attempt] ?? 0;
      if (delayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
    return operation();
  }

  public getLastImportedAuthKey(): string | null {
    return this.lastImportedAuthKey;
  }

  public getQuizSecurityWarning(): string | null {
    return this.quizSecurityWarning;
  }

  public getAntiCheatSettings(): AntiCheatSettings {
    return { ...this.antiCheatSettings };
  }

  public getAntiCheatMigrationWarning(): string | null {
    return this.antiCheatMigrationWarning;
  }

  public async fetchAntiCheatSettings(): Promise<AntiCheatSettings> {
    const client = this.getClient();
    if (!client) return { ...this.antiCheatSettings };

    try {
      const { data, error } = await client
        .from('app_settings')
        .select('id,anti_cheat_screenshot_enabled,anti_cheat_tab_switch_enabled,updated_at')
        .eq('id', 'global')
        .maybeSingle();

      if (error) {
        if (isSupabaseMissingTableError(error, 'app_settings')) {
          this.antiCheatMigrationWarning = ANTI_CHEAT_SETTINGS_MIGRATION_WARNING;
          return { ...this.antiCheatSettings };
        }
        console.warn('[Supabase] Chargement des paramètres anti-triche ignoré :', error.message);
        return { ...this.antiCheatSettings };
      }

      this.antiCheatMigrationWarning = null;
      this.antiCheatSettings = data
        ? normalizeAntiCheatSettings(data)
        : { ...DEFAULT_ANTI_CHEAT_SETTINGS };
      return { ...this.antiCheatSettings };
    } catch (error) {
      console.warn('[Supabase] Chargement des paramètres anti-triche indisponible :', error);
      return { ...this.antiCheatSettings };
    }
  }

  public async saveAntiCheatSettings(
    settings: Pick<AntiCheatSettings, 'screenshotProtectionEnabled' | 'tabSwitchProtectionEnabled'>
  ): Promise<AntiCheatSettings> {
    const client = this.getClient();
    if (!client) {
      throw new Error('Supabase n’est pas configuré.');
    }

    const screenshotEnabled = Boolean(settings.screenshotProtectionEnabled);
    const tabSwitchEnabled = Boolean(settings.tabSwitchProtectionEnabled);

    const { data: rpcData, error: rpcError } = await client.rpc('save_anti_cheat_settings', {
      p_screenshot_enabled: screenshotEnabled,
      p_tab_switch_enabled: tabSwitchEnabled
    });

    if (!rpcError) {
      this.antiCheatMigrationWarning = null;
      this.antiCheatSettings = normalizeAntiCheatSettings(rpcData ?? {
        anti_cheat_screenshot_enabled: screenshotEnabled,
        anti_cheat_tab_switch_enabled: tabSwitchEnabled,
        updated_at: new Date().toISOString()
      });
      return { ...this.antiCheatSettings };
    }

    if (!isSupabaseMissingRpcError(rpcError, 'save_anti_cheat_settings')) {
      throw new Error(rpcError.message || 'Impossible d’enregistrer les paramètres anti-triche.');
    }

    const { data: tableData, error: tableError } = await client
      .from('app_settings')
      .upsert(
        {
          id: 'global',
          anti_cheat_screenshot_enabled: screenshotEnabled,
          anti_cheat_tab_switch_enabled: tabSwitchEnabled,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'id' }
      )
      .select('id,anti_cheat_screenshot_enabled,anti_cheat_tab_switch_enabled,updated_at')
      .single();

    if (tableError) {
      if (isSupabaseMissingTableError(tableError, 'app_settings')) {
        this.antiCheatMigrationWarning = ANTI_CHEAT_SETTINGS_MIGRATION_WARNING;
        throw new Error('La table Supabase « app_settings » est absente. Copiez et exécutez la migration Anti-Triche dans le guide Supabase ci-dessous.');
      }
      throw new Error(tableError.message || 'Impossible d’enregistrer les paramètres anti-triche.');
    }

    this.antiCheatMigrationWarning = ANTI_CHEAT_SETTINGS_MIGRATION_WARNING;
    this.antiCheatSettings = normalizeAntiCheatSettings(tableData);
    return { ...this.antiCheatSettings };
  }

  public loadConfig(): SupabaseConfig {
    // Supabase est obligatoire : aucun fallback vers une configuration locale.
    // Les identifiants du projet sont fournis au build par l'hébergeur.
    const envUrl = (import.meta as any).env?.VITE_SUPABASE_URL || '';
    const envKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';
    return {
      url: cleanSupabaseUrl(envUrl),
      anonKey: envKey.trim()
    };
  }

  public saveConfig(config: SupabaseConfig): void {
    const cleanedUrl = cleanSupabaseUrl(config.url);
    const cleanedKey = config.anonKey.trim();
    const configChanged =
      cleanedUrl !== this.currentConfig.url || cleanedKey !== this.currentConfig.anonKey;
    this.currentConfig = {
      url: cleanedUrl,
      anonKey: cleanedKey
    };
    // Configuration temporaire pour le panneau de test uniquement.
    // Elle n'est jamais persistée dans le navigateur : le build reste la source
    // de configuration durable (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).
    if (configChanged) {
      this.client = null; // Réinitialise l'instance client uniquement si les identifiants changent
    }
  }

  public isConfigured(): boolean {
    const { url, anonKey } = this.currentConfig;
    return Boolean(
      url && 
      anonKey && 
      !url.includes('your-project') &&
      !url.includes('placeholder') &&
      url.startsWith('https://')
    );
  }

  public getClient(): SupabaseClient | null {
    if (!this.isConfigured()) return null;
    if (!this.client) {
      try {
        this.client = createClient(this.currentConfig.url, this.currentConfig.anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        });
      } catch (e) {
        console.error('Erreur initialisation client Supabase:', e);
        return null;
      }

    }
    return this.client;
  }

  public async getCurrentStaffContext(): Promise<StaffContext | null> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { data, error } = await this.executeWithNetworkRetry(() =>
      client.rpc('get_current_staff_context')
    );
    if (error) {
      if (isSupabaseMissingRpcError(error, 'get_current_staff_context')) return null;
      const errorMessage = error.message || String(error);
      const message = `Contexte du personnel indisponible : ${errorMessage}`;
      if (isSupabaseNetworkError(error)) {
        throw new SupabaseNetworkError(message);
      }
      throw new Error(message);
    }
    if (data === null) return null;
    if (typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Le contexte du personnel retourné par Supabase est invalide.');
    }
    const candidate = data as Record<string, unknown>;
    if (
      (candidate.role !== 'admin' && candidate.role !== 'teacher') ||
      typeof candidate.user_id !== 'string' ||
      !Array.isArray(candidate.classes)
    ) {
      throw new Error('Le contexte du personnel ne respecte pas le contrat attendu.');
    }
    const classes = candidate.classes.map(value => {
      if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value) ||
        typeof (value as Record<string, unknown>).id !== 'string' ||
        typeof (value as Record<string, unknown>).name !== 'string'
      ) {
        throw new Error('La liste des classes autorisées est invalide.');
      }
      const classroom = value as Record<string, string>;
      return { id: classroom.id, name: classroom.name };
    });
    return {
      user_id: candidate.user_id,
      role: candidate.role,
      classes
    };
  }

  public async getStaffDirectory(): Promise<StaffDirectoryEntry[]> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { data, error } = await client.rpc('admin_list_staff_directory');
    if (error) throw new Error(`Annuaire du personnel : ${error.message}`);
    if (!Array.isArray(data)) throw new Error('Le format de l’annuaire du personnel est invalide.');
    return data.map(value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('Une entrée de l’annuaire du personnel est invalide.');
      }
      const entry = value as Record<string, unknown>;
      if (
        typeof entry.user_id !== 'string' ||
        typeof entry.email !== 'string' ||
        (entry.role !== 'admin' && entry.role !== 'teacher') ||
        !Array.isArray(entry.classes)
      ) throw new Error('Une entrée de l’annuaire du personnel ne respecte pas le contrat attendu.');
      const classes = entry.classes.map(classValue => {
        if (
          !classValue ||
          typeof classValue !== 'object' ||
          Array.isArray(classValue) ||
          typeof (classValue as Record<string, unknown>).id !== 'string' ||
          typeof (classValue as Record<string, unknown>).name !== 'string'
        ) throw new Error('Une affectation de classe dans l’annuaire est invalide.');
        const classroom = classValue as Record<string, string>;
        return { id: classroom.id, name: classroom.name };
      });
      return {
        user_id: entry.user_id,
        email: entry.email,
        role: entry.role,
        classes
      };
    });
  }

  public async lookupAuthUserByEmail(email: string): Promise<{ user_id: string; email: string } | null> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { data, error } = await client.rpc('admin_lookup_auth_user_by_email', {
      p_email: email.trim().toLowerCase()
    });
    if (error) throw new Error(`Recherche du compte Auth : ${error.message}`);
    if (data === null) return null;
    if (
      typeof data !== 'object' ||
      Array.isArray(data) ||
      typeof (data as Record<string, unknown>).user_id !== 'string' ||
      typeof (data as Record<string, unknown>).email !== 'string'
    ) throw new Error('Le compte Auth retourné est invalide.');
    const account = data as Record<string, string>;
    return { user_id: account.user_id, email: account.email };
  }

  public async setStaffRole(userId: string, role: 'admin' | 'teacher'): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { error } = await client.rpc('admin_set_staff_role', {
      p_user_id: userId,
      p_role: role
    });
    if (error) throw new Error(`Attribution du rôle : ${error.message}`);
  }

  public async setTeacherClassAssignment(userId: string, classId: string, active: boolean): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { error } = await client.rpc('admin_set_teacher_class_assignment', {
      p_teacher_user_id: userId,
      p_class_id: classId,
      p_active: active
    });
    if (error) throw new Error(`Affectation de classe : ${error.message}`);
  }

  public async revokeTeacherRole(userId: string): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { error } = await client.rpc('admin_revoke_teacher_role', {
      p_user_id: userId
    });
    if (error) throw new Error(`Révocation du rôle professeur : ${error.message}`);
  }

  public async authenticateUser(email: string, password: string): Promise<AuthenticatedAccount> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await client.auth.signInWithPassword({
      email: normalizedEmail,
      password
    });
    if (error) {
      const details = error.message.toLowerCase();
      if (details.includes('email not confirmed')) {
        throw new Error('Cette adresse e-mail n’a pas encore été confirmée. Consultez le message envoyé par Supabase.');
      }
      if (details.includes('invalid login credentials')) {
        throw new Error('Compte Supabase Auth introuvable ou mot de passe incorrect.');
      }
      throw new Error(`Échec de connexion Supabase Auth : ${error.message}`);
    }
    if (!data.user || !data.session) throw new Error('Supabase n’a retourné aucun compte authentifié.');
    try {
      const context = await this.getCurrentStaffContext();
      if (context) {
        const profileAvatar = data.user.user_metadata?.avatar_url || data.user.user_metadata?.picture;
        return {
          kind: 'staff',
          id: data.user.id,
          email: data.user.email || normalizedEmail,
          avatar: typeof profileAvatar === 'string' ? profileAvatar : undefined,
          context
        };
      }
      return { kind: 'student', student: await this.loadStudentByEmail(normalizedEmail, client) };
    } catch (error) {
      await client.auth.signOut().catch(() => undefined);
      throw error;
    }
  }

  public async authenticateStudent(email: string, password: string): Promise<Student> {
    const account = await this.authenticateUser(email, password);
    if (account.kind !== 'student') {
      await this.signOutStudent();
      throw new Error('Ce compte appartient au personnel. Utilisez votre adresse e-mail professionnelle.');
    }
    return account.student;
  }

  public async authenticateAdmin(email: string, password: string): Promise<{ id: string; email: string; avatar?: string; context: StaffContext | null }> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase n’est pas configuré. Le compte professeur doit être créé dans Supabase Auth.');

    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await client.auth.signInWithPassword({ email: normalizedEmail, password });
    if (error) {
      if (error.message.toLowerCase().includes('invalid login credentials')) {
        throw new Error(`Compte professeur Supabase Auth introuvable ou mot de passe incorrect. Configurez un compte Auth pour ${normalizedEmail}.`);
      }
      if (error.message.toLowerCase().includes('email not confirmed')) {
        throw new Error('Confirmez d’abord l’adresse e-mail du compte professeur dans Supabase Auth.');
      }
      throw new Error(`Échec de connexion professeur Supabase Auth : ${error.message}`);
    }
    if (!data.user || !data.session) throw new Error('Supabase n’a retourné aucune session professeur.');
    if ((data.user.email || '').trim().toLowerCase() !== normalizedEmail) {
      await client.auth.signOut();
      throw new Error('L’adresse du compte Supabase Auth ne correspond pas au compte professeur attendu.');
    }
    let context: StaffContext | null;
    try {
      context = await this.getCurrentStaffContext();
    } catch (contextError) {
      await client.auth.signOut().catch(() => undefined);
      throw contextError;
    }
    if (context && context.role !== 'admin') {
      await client.auth.signOut();
      throw new Error('Ce compte ne possède pas le rôle administrateur.');
    }
    const profileAvatar = data.user.user_metadata?.avatar_url || data.user.user_metadata?.picture;
    return {
      id: data.user.id,
      email: data.user.email || normalizedEmail,
      avatar: typeof profileAvatar === 'string' ? profileAvatar : undefined,
      context
    };
  }

  public async getStudentForAuthEmail(email: string): Promise<Student> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    return this.loadStudentByEmail(email, client);
  }

  /** Recheck the roster entry for an already-authenticated student session. */
  public async isStudentRosterEntryActive(studentId: string): Promise<boolean> {
    const client = this.getClient();
    if (!client || !isUUID(studentId)) return true;
    const { data, error } = await client
      .from('students')
      .select('id')
      .eq('id', studentId)
      .maybeSingle();
    if (error) throw new Error(`Vérification de la fiche étudiant impossible : ${error.message}`);
    return Boolean(data);
  }

  private async loadStudentByEmail(email: string, client: SupabaseClient): Promise<Student> {
    let student: any = null;
    let studentError: any = null;
    const normalizedEmail = email.trim().toLowerCase();

    const res = await this.executeWithNetworkRetry(() =>
      client
        .from('students')
        .select('id, class_id, first_name, last_name, gender, email, student_number, avatar_url, validation_status, created_at, updated_at')
        .ilike('email', normalizedEmail.replace(/[\\%_]/g, '\\$&'))
        .maybeSingle()
    );

    if (res.error && (res.error.code === '42703' || res.error.message?.includes('validation_status'))) {
      const fallbackRes = await this.executeWithNetworkRetry(() =>
        client
          .from('students')
          .select('id, class_id, first_name, last_name, gender, email, student_number, avatar_url, created_at, updated_at')
          .ilike('email', normalizedEmail.replace(/[\\%_]/g, '\\$&'))
          .maybeSingle()
      );
      student = fallbackRes.data ? { ...fallbackRes.data, validation_status: 'approved' } : null;
      studentError = fallbackRes.error;
    } else {
      student = res.data;
      studentError = res.error;
    }

    if (studentError) {
      const errMsg = studentError instanceof Error ? studentError.message : (studentError.message || String(studentError));
      const message = `Impossible de charger la fiche élève depuis Supabase : ${errMsg}`;
      if (isSupabaseNetworkError(studentError)) {
        throw new SupabaseNetworkError(message);
      }
      await client.auth.signOut().catch(() => undefined);
      throw new Error(message);
    }
    if (!student) {
      await client.auth.signOut().catch(() => undefined);
      throw new Error('Aucune fiche élève ne correspond à ce compte dans Supabase. Contactez votre enseignant.');
    }
    if (student.validation_status === 'pending') {
      await client.auth.signOut().catch(() => undefined);
      throw new Error('Votre inscription est en attente de validation par le professeur dans la base de données. Vous pourrez vous connecter dès son approbation.');
    }
    if (student.validation_status === 'rejected') {
      await client.auth.signOut().catch(() => undefined);
      throw new Error('Votre inscription a été refusée par le professeur dans la base de données. Veuillez contacter l’enseignant pour plus d’informations.');
    }

    const { data: classroom, error: classError } = await this.executeWithNetworkRetry(() =>
      client
        .from('classes')
        .select('name')
        .eq('id', student.class_id)
        .maybeSingle()
    );
    if (classError) {
      const errMsg = classError.message || String(classError);
      const message = `Impossible de charger la classe de l’élève : ${errMsg}`;
      if (isSupabaseNetworkError(classError)) {
        throw new SupabaseNetworkError(message);
      }
      await client.auth.signOut().catch(() => undefined);
      throw new Error(message);
    }

    const { data: activeEnrollments, error: enrollmentError } = await this.executeWithNetworkRetry(() =>
      client
        .from('class_enrollments')
        .select('class_id')
        .eq('student_id', student.id)
        .eq('status', 'active')
    );
    if (enrollmentError) {
      const errMsg = enrollmentError.message || String(enrollmentError);
      const message = `Impossible de charger les inscriptions de l’élève : ${errMsg}`;
      if (isSupabaseNetworkError(enrollmentError)) {
        throw new SupabaseNetworkError(message);
      }
      await client.auth.signOut().catch(() => undefined);
      throw new Error(message);
    }
    return { ...student, class_name: classroom?.name, class_ids: (activeEnrollments || []).map(item => item.class_id) } as Student;
  }

  public async prepareStudentRegistration(params: {
    firstName: string;
    lastName: string;
    gender: 'homme' | 'femme';
    studentNumber: string;
    classId: string;
    email: string;
  }): Promise<{
    id: string;
    class_id: string;
    class_name?: string;
    first_name: string;
    last_name: string;
    gender: 'homme' | 'femme';
    student_number?: string | null;
    validation_status?: 'pending' | 'approved' | 'rejected';
  }> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { data, error } = await client.rpc('prepare_student_registration', {
      p_first_name: params.firstName,
      p_last_name: params.lastName,
      p_gender: params.gender,
      p_student_number: params.studentNumber || null,
      p_class_id: params.classId,
      p_email: params.email.trim().toLowerCase()
    });
    if (error) throw new Error(`Préparation de l’inscription impossible : ${error.message}`);
    if (!data?.id || !data?.class_id) throw new Error('Supabase n’a pas retourné de fiche élève valide.');
    return data;
  }

  public async updateOwnStudentProfile(student: Student): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { error } = await client.rpc('update_own_student_profile', {
      p_student_id: student.id,
      p_first_name: student.first_name,
      p_last_name: student.last_name,
      p_student_number: student.student_number || null,
      p_gender: student.gender || 'homme',
      p_avatar_url: student.avatar_url || null
    });
    if (error) throw new Error(`Mise à jour du profil étudiant impossible : ${error.message}`);
  }

  public async finalizeStudentRegistration(): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { error } = await client.rpc('finalize_student_registration');
    if (error) throw new Error(`Validation de l’inscription impossible : ${error.message}`);
  }

  public async getPublicOralReport(
    examId?: string,
    studentId?: string,
    lookup?: string
  ): Promise<{ student: Student; exam: Exam; evaluation: Evaluation } | null> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { data, error } = await client.rpc('get_public_oral_report', {
      p_exam_id: examId || null,
      p_student_id: studentId || null,
      p_lookup: lookup?.trim() || null
    });
    if (error) throw new Error(`Chargement du rapport oral impossible : ${error.message}`);
    if (!data?.student || !data?.exam || !data?.evaluation) return null;

    const student: Student = {
      ...data.student,
      email: '',
      created_at: '',
      updated_at: ''
    };
    const exam: Exam = {
      ...data.exam,
      rubrics: Array.isArray(data.rubrics) ? data.rubrics : []
    };
    const evaluation: Evaluation = {
      ...data.evaluation,
      total_score: Number(data.evaluation.total_score) || 0,
      details: Array.isArray(data.evaluation.details) ? data.evaluation.details : []
    };
    return { student, exam, evaluation };
  }

  public async getStudentOralExamSessions(): Promise<StudentOralExamSession[]> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { data, error } = await client.rpc('get_student_oral_exam_sessions');
    if (error) throw new Error(`Chargement des sessions orales impossible : ${error.message}`);
    if (!Array.isArray(data)) return [];

    return data
      .filter(item => item?.class?.id && item?.exam?.id && item?.evaluation?.id)
      .map(item => {
        const rubrics = Array.isArray(item.rubrics) ? item.rubrics : [];
        const exam: Exam = {
          ...item.exam,
          rubrics
        };
        const evaluation: Evaluation = {
          ...item.evaluation,
          total_score: Number(item.evaluation.total_score) || 0,
          max_score: Number(item.evaluation.max_score) || rubrics.reduce(
            (sum: number, rubric: ExamRubric) => sum + (Number(rubric.points) || 0),
            0
          ),
          details: Array.isArray(item.evaluation.details) ? item.evaluation.details : []
        };
        return {
          class: { id: String(item.class.id), name: String(item.class.name || 'Classe') },
          exam,
          evaluation
        };
      });
  }

  public async registerStudentAuth(email: string, password: string, studentId: string): Promise<boolean> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');

    const { data, error } = await client.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: { role: 'student', student_id: studentId }
      }
    });
    if (error) {
      throw new Error(error.message.toLowerCase().includes('already registered')
        ? 'Cette adresse possède déjà un compte. Connectez-vous avec votre mot de passe.'
        : `Inscription Supabase impossible : ${error.message}`);
    }
    if (!data.user) throw new Error('Supabase n’a pas créé le compte étudiant.');
    return data.session !== null;
  }

  public async signOutStudent(): Promise<void> {
    const client = this.getClient();
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) throw new Error(`Déconnexion Supabase impossible : ${error.message}`);
  }

  public async updateAuthenticatedUserPassword(password: string): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError || !user) throw new Error('Aucun compte Supabase Auth n’est connecté.');
    const { error } = await client.auth.updateUser({ password });
    if (error) throw new Error(`Modification du mot de passe Supabase impossible : ${error.message}`);
  }

  /**
   * Teste la connectivité réelle avec le projet Supabase
   */
  public async testConnection(overrideConfig?: SupabaseConfig): Promise<ConnectionTestResult> {
    const configToTest = overrideConfig || this.currentConfig;
    const url = cleanSupabaseUrl(configToTest.url);
    const key = configToTest.anonKey.trim();

    if (!url || !key) {
      return {
        success: false,
        message: "Veuillez renseigner l'URL de votre projet Supabase et votre clé API anon."
      };
    }

    if (url.includes('your-project-id') || !url.startsWith('https://') || !url.includes('.supabase.co')) {
      return {
        success: false,
        message: "L'URL renseignée est invalide. Elle doit ressembler à https://abcdefghijklm.supabase.co"
      };
    }

    try {
      const testClient = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false }
      });

      // Test 1: Vérification de l'accès à la table classes
      const { data: classesData, error: classesError, count: classesCount } = await testClient
        .from('classes')
        .select('*', { count: 'exact', head: false })
        .limit(5);

      if (classesError) {
        if (classesError.code === '42P01' || classesError.message?.toLowerCase().includes('does not exist') || classesError.message?.includes('relation "public.classes" does not exist')) {
          return {
            success: false,
            message: "Connexion établie avec succès à votre projet Supabase, mais les tables n'ont pas encore été créées dans la base de données. Veuillez copier et exécuter le script SQL fourni dans l'éditeur SQL de votre tableau de bord Supabase.",
            details: { tablesCreated: false }
          };
        }

        if (classesError.code === 'PGRST301' || classesError.message?.includes('JWT') || classesError.message?.includes('apikey')) {
          return {
            success: false,
            message: "Échec d'authentification : La clé API 'anon' fournie est invalide ou expirée."
          };
        }

        return {
          success: false,
          message: `Erreur retournée par Supabase : ${classesError.message} (code: ${classesError.code})`
        };
      }

      // Test 2: Compter les autres tables
      const { count: studentsCount } = await testClient.from('students').select('*', { count: 'exact', head: true });
      const { count: examsCount } = await testClient.from('exams').select('*', { count: 'exact', head: true });
      const { count: evalsCount } = await testClient.from('evaluations').select('*', { count: 'exact', head: true });
      // Les tables quiz ne sont volontairement plus lisibles directement avec la clé anon.
      // Vérifier le catalogue public via la RPC sécurisée plutôt que contourner les nouvelles RLS.
      const { data: publicQuizzes, error: quizzesError } = await testClient.rpc('get_public_quiz_catalog');
      const quizzesCount = Array.isArray(publicQuizzes) ? publicQuizzes.length : 0;
      if (quizzesError) {
        return {
          success: false,
          message: isSupabaseMissingRpcError(quizzesError)
            ? "La connexion Supabase fonctionne, mais la migration « Sécurité & correction serveur des quiz » (RPC get_public_quiz_catalog / get_student_quiz_catalog) n'a pas encore été exécutée dans Supabase SQL Editor. Copiez-la depuis le Guide de configuration Supabase ci-dessus et exécutez-la."
            : "La connexion Supabase fonctionne, mais la RPC sécurisée des quiz est absente ou inaccessible. Appliquez la migration de sécurité des quiz."
        };
      }

      return {
        success: true,
        message: `Connexion Supabase réussie. Catalogue public des quiz vérifié.`,
        details: {
          tablesCreated: true,
          classesCount: classesCount || 0,
          studentsCount: studentsCount || 0,
          examsCount: examsCount || 0,
          evaluationsCount: evalsCount || 0,
          quizzesCount: quizzesCount || 0,
        }
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Impossible de joindre le serveur Supabase : ${err.message || 'Vérifiez votre connexion internet et l\'URL.'}`
      };
    }
  }

  // =========================================================================
  // OPÉRATIONS CRUD DIRECTES EN TEMPS RÉEL (CLOUD PERSISTENCE)
  // =========================================================================

  // --- CLASSES ---
  public async saveClass(c: ClassRoom): Promise<void> {
    const client = this.getClient();
    if (!client || !isUUID(c.id)) return;
    try {
      await client.from('classes').upsert({
        id: c.id,
        name: c.name,
        enrollment_mode: c.enrollment_mode || 'approval',
        archived_at: c.archived_at || null,
        created_at: c.created_at || new Date().toISOString()
      }, { onConflict: 'id' });
    } catch (e) {
      console.error('Supabase saveClass error:', e);
    }
  }

  public async deleteClass(id: string): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('Archivage impossible : Supabase n’est pas configuré ou accessible.');
    if (!isUUID(id)) throw new Error('Archivage impossible : identifiant de classe invalide.');
    const { data, error } = await client.from('classes')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', id).is('archived_at', null).select('id').maybeSingle();
    if (error) throw new Error(`Archivage Supabase impossible : ${error.message}`);
    if (!data) throw new Error('Classe introuvable ou déjà archivée.');
  }

  // --- STUDENTS ---
  public async saveStudent(s: Student): Promise<void> {
    return this.saveStudents([s]);
  }

  public async assertStudentEmailAvailable(email: string, excludeStudentId?: string): Promise<void> {
    const client = this.getClient();
    if (!client) return;
    const normalizedEmail = email.trim().toLowerCase();
    let query = client
      .from('students')
      .select('id')
      .eq('email', normalizedEmail);
    if (excludeStudentId && isUUID(excludeStudentId)) {
      query = query.neq('id', excludeStudentId);
    }
    const { data, error } = await query.maybeSingle();
    if (error) throw new Error(`Vérification de l’e-mail dans Supabase impossible : ${error.message}`);
    if (data) throw new Error('Cette adresse e-mail est déjà utilisée par un autre élève.');
  }

  public async saveStudents(students: Student[]): Promise<void> {
    const client = this.getClient();
    if (!client) return;
    const payload = students
      .filter(student => isUUID(student.id) && isUUID(student.class_id))
      .map(student => ({
        id: student.id,
        class_id: student.class_id,
        first_name: student.first_name,
        last_name: student.last_name,
        gender: student.gender || 'homme',
        email: student.email.trim().toLowerCase(),
        student_number: student.student_number || null,
        avatar_url: student.avatar_url || null,
        validation_status: student.validation_status || 'approved',
        created_at: student.created_at || new Date().toISOString(),
        updated_at: student.updated_at || new Date().toISOString()
      }));
    if (payload.length === 0) return;

    let { error } = await client.from('students').upsert(payload, { onConflict: 'id' });
    if (error && (error.code === '42703' || error.message?.includes('validation_status'))) {
      const fallbackPayload = payload.map(({ validation_status, ...rest }) => rest);
      const res = await client.from('students').upsert(fallbackPayload, { onConflict: 'id' });
      error = res.error;
    }
    if (error) {
      if (error.code === '23505') {
        throw new Error('Cette adresse e-mail est déjà utilisée par un autre élève.');
      }
      throw new Error(`Enregistrement de l’élève dans Supabase impossible : ${error.message}`);
    }
  }

  /**
   * Met à jour directement le statut de validation de l'élève en ligne dans la base de données Supabase (sans local storage)
   */
  public async updateStudentValidationStatus(id: string, status: 'approved' | 'rejected' | 'pending'): Promise<void> {
    const client = this.getClient();
    if (!client) return;
    if (!isUUID(id)) return;

    const { error } = await client
      .from('students')
      .update({
        validation_status: status,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) {
      if (error.code === '42703' || error.message?.includes('validation_status')) {
        throw new Error("La colonne 'validation_status' n'existe pas encore dans la table Supabase 'students'. Veuillez copier et exécuter la migration SQL disponible dans les Paramètres.");
      }
      throw new Error(`Impossible de mettre à jour le statut dans la base de données Supabase : ${error.message}`);
    }
  }

  /**
   * Met à jour groupée directement le statut de validation des élèves en ligne dans Supabase (sans local storage)
   */
  public async bulkUpdateStudentValidationStatus(ids: string[], status: 'approved' | 'rejected' | 'pending'): Promise<void> {
    const client = this.getClient();
    if (!client) return;
    const validIds = ids.filter(id => isUUID(id));
    if (validIds.length === 0) return;

    const { error } = await client
      .from('students')
      .update({
        validation_status: status,
        updated_at: new Date().toISOString()
      })
      .in('id', validIds);

    if (error) {
      if (error.code === '42703' || error.message?.includes('validation_status')) {
        throw new Error("La colonne 'validation_status' n'existe pas encore dans la table Supabase 'students'. Veuillez copier et exécuter la migration SQL disponible dans les Paramètres.");
      }
      throw new Error(`Impossible de mettre à jour les statuts dans la base de données Supabase : ${error.message}`);
    }
  }

  /**
   * Récupère le statut de validation directement en ligne depuis la base de données Supabase
   */
  public async fetchStudentValidationStatus(emailOrId: string): Promise<'approved' | 'rejected' | 'pending' | null> {
    const client = this.getClient();
    if (!client) return null;
    const clean = emailOrId.trim().toLowerCase();

    let query = client.from('students').select('validation_status');
    if (isUUID(clean)) {
      query = query.eq('id', clean);
    } else {
      query = query.ilike('email', clean.replace(/[\\%_]/g, '\\$&'));
    }

    const { data, error } = await query.maybeSingle();
    if (error || !data) return null;
    return (data as any).validation_status || 'approved';
  }

  /**
   * Charge tous les élèves directement depuis la base de données Supabase en ligne
   */
  public async fetchStudentsDirect(): Promise<Student[]> {
    const client = this.getClient();
    if (!client) return [];
    const { data, error } = await client
      .from('students')
      .select('id, class_id, first_name, last_name, gender, email, student_number, avatar_url, validation_status, created_at, updated_at')
      .order('created_at', { ascending: false });
    const { data: activeEnrollments, error: enrollmentsError } = await client
      .from('class_enrollments')
      .select('student_id,class_id')
      .eq('status', 'active');
    if (enrollmentsError) throw new Error(`Erreur lors du chargement des inscriptions : ${enrollmentsError.message}`);
    const classIdsByStudent = new Map<string, string[]>();
    (activeEnrollments || []).forEach(item => {
      const ids = classIdsByStudent.get(item.student_id) || [];
      if (!ids.includes(item.class_id)) ids.push(item.class_id);
      classIdsByStudent.set(item.student_id, ids);
    });

    if (error) {
      if (error.code === '42703' || error.message?.includes('validation_status')) {
        const fallback = await client
          .from('students')
          .select('id, class_id, first_name, last_name, gender, email, student_number, avatar_url, created_at, updated_at')
          .order('created_at', { ascending: false });
        return (fallback.data || []).map(s => ({
          ...s,
          class_ids: classIdsByStudent.get(s.id) || [],
          validation_status: 'approved'
        })) as Student[];
      }
      throw new Error(`Erreur lors de la récupération des élèves depuis Supabase : ${error.message}`);
    }
    return (data || []).map(s => ({
      ...s,
      class_ids: classIdsByStudent.get(s.id) || [],
      gender: s.gender || 'homme',
      validation_status: s.validation_status || 'pending'
    })) as Student[];
  }

  public async deleteStudent(id: string): Promise<void> {
    const client = this.getClient();
    if (!client || !isUUID(id)) return;

    // 1. Nettoyer d'abord toutes les tables enfants liées à cet élève dans Supabase
    try {
      await Promise.allSettled([
        client.from('quiz_submissions').delete().eq('student_id', id),
        client.from('evaluations').delete().eq('student_id', id),
        client.from('exam_pass_order').delete().eq('student_id', id),
        client.from('student_accounts').delete().eq('student_id', id),
        client.from('lesson_progress').delete().eq('student_id', id)
      ]);
    } catch (cleanupErr) {
      console.warn('Supabase deleteStudent child records cleanup warning:', cleanupErr);
    }

    // 2. Supprimer la fiche élève principale
    const { error } = await client.from('students').delete().eq('id', id);
    if (error) throw new Error(`Suppression de l’élève impossible : ${error.message}`);

    // 3. Supprimer les fichiers avatars éventuels
    const { error: avatarError } = await client.storage
      .from('student-avatars')
      .remove([`avatars/${id}.jpg`, `avatars/${id}.png`, `avatars/${id}.webp`]);
    if (avatarError) console.warn('Supabase deleteStudent avatar cleanup warning:', avatarError);
  }

  public async saveStudentAvatar(studentId: string, imageDataUrl: string | null, updateOwnProfile = false): Promise<string | null> {
    const client = this.getClient();
    if (!client) throw new Error("Supabase n'est pas configuré.");
    if (!isUUID(studentId)) throw new Error("La fiche élève n'a pas d'identifiant Supabase valide.");

    const avatarStoragePaths = [`avatars/${studentId}.jpg`, `avatars/${studentId}.png`, `avatars/${studentId}.webp`];
    let obsoleteAvatarPaths: string[] = [];
    let avatarUrl: string | null = null;

    if (imageDataUrl) {
      if (imageDataUrl.startsWith('http://') || imageDataUrl.startsWith('https://')) {
        avatarUrl = imageDataUrl;
      } else if (imageDataUrl.startsWith('data:image/')) {
        try {
          const imageResponse = await fetch(imageDataUrl);
          if (imageResponse.ok) {
            const imageBlob = await imageResponse.blob();
            const imageExtension = imageBlob.type === 'image/webp' ? 'webp' : imageBlob.type === 'image/png' ? 'png' : 'jpg';
            const path = `avatars/${studentId}.${imageExtension}`;
            const { error: uploadError } = await client.storage
              .from('student-avatars')
              .upload(path, imageBlob, {
                cacheControl: '3600',
                contentType: imageBlob.type || 'image/jpeg',
                upsert: true
              });

            if (!uploadError) {
              const { data } = client.storage.from('student-avatars').getPublicUrl(path);
              avatarUrl = `${data.publicUrl}?v=${Date.now()}`;
              obsoleteAvatarPaths = avatarStoragePaths.filter(avatarPath => avatarPath !== path);
            } else {
              console.warn("Storage upload warning (utilisation directe de l'image):", uploadError.message);
              avatarUrl = imageDataUrl;
            }
          } else {
            avatarUrl = imageDataUrl;
          }
        } catch (err) {
          console.warn("Erreur upload storage, conservation de l'image:", err);
          avatarUrl = imageDataUrl;
        }
      } else {
        avatarUrl = imageDataUrl;
      }
    }

    if (updateOwnProfile) {
      const { error: updateError } = await client.rpc('update_own_student_avatar', {
        p_student_id: studentId,
        p_avatar_url: avatarUrl
      });
      if (updateError) {
        throw new Error(`Enregistrement de la photo sur la fiche élève impossible : ${updateError.message}`);
      }
    } else {
      const { data: updatedStudent, error: updateError } = await client
        .from('students')
        .update({ avatar_url: avatarUrl })
        .eq('id', studentId)
        .select('id')
        .maybeSingle();

      if (updateError) {
        throw new Error(`Enregistrement de la photo sur la fiche élève impossible : ${updateError.message}`);
      }
      if (!updatedStudent) {
        throw new Error("Aucune fiche élève correspondante n'a été trouvée dans Supabase.");
      }
    }

    const pathsToRemove = imageDataUrl ? obsoleteAvatarPaths : avatarStoragePaths;
    if (pathsToRemove.length > 0) {
      const { error: removeError } = await client.storage
        .from('student-avatars')
        .remove(pathsToRemove);
      if (removeError) {
        console.error('Supabase removeStudentAvatar error:', removeError);
      }
    }

    return avatarUrl;
  }

  // --- EXAMS & RUBRICS ---
  public async saveExam(exam: Exam, rubrics?: ExamRubric[]): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase n’est pas configuré : examen non enregistré.');
    const classIds = Array.from(new Set((exam.class_ids?.length ? exam.class_ids : [exam.class_id]).filter(isUUID)));
    if (!isUUID(exam.id) || (!exam.is_global && classIds.length === 0)) throw new Error('Identifiants de l’examen invalides.');
    try {
      const primaryClassId = classIds[0] || exam.class_id;
      if (!isUUID(primaryClassId)) throw new Error('Un examen oral doit conserver une classe principale valide.');
      const payload = {
        id: exam.id,
        class_id: primaryClassId,
        is_global: Boolean(exam.is_global),
        title: exam.title,
        level: exam.level ?? null,
        description: exam.description || null,
        exam_date: exam.exam_date || new Date().toISOString().split('T')[0],
        duration_seconds: normalizeOralExamDurationSeconds(exam.duration_seconds),
        status: exam.status || 'in_progress',
        created_at: exam.created_at || new Date().toISOString()
      };
      const rubricPayload = rubrics === undefined ? null : rubrics.map((rubric, idx) => ({
        id: rubric.id,
        title: rubric.title,
        question: rubric.question,
        example_sentence: rubric.example_sentence,
        points: Number(rubric.points) || 1,
        position: Number(rubric.position) || idx + 1
      }));
      const { error } = await client.rpc('save_oral_exam_with_classes', {
        p_exam: payload,
        p_class_ids: classIds,
        p_rubrics: rubricPayload
      });
      if (error) throw new Error(`Enregistrement atomique de l’examen impossible : ${error.message}`);
    } catch (e) {
      console.error('Supabase saveExam error:', e);
      throw e instanceof Error ? e : new Error('Enregistrement de l’examen impossible.');
    }
  }

  public async deleteExam(id: string): Promise<void> {
    const client = this.getClient();
    if (!client || !isUUID(id)) return;
    try {
      await client.from('exams').delete().eq('id', id);
    } catch (e) {
      console.error('Supabase deleteExam error:', e);
    }
  }

  public async saveRubrics(rubrics: ExamRubric[], targetExamId?: string): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase n’est pas configuré : grille non enregistrée.');
    if (rubrics.length === 0 && !targetExamId) throw new Error('Identifiant de l’examen requis pour enregistrer une grille vide.');

    const examId = targetExamId || rubrics[0]?.exam_id;
    if (!examId || !isUUID(examId)) throw new Error('Identifiant de l’examen invalide.');
    if (rubrics.some(r => r.exam_id !== examId)) throw new Error('Les rubriques doivent appartenir au même examen.');

    const validRubrics = rubrics.map((r, idx) => {
      if (!isUUID(r.id)) throw new Error(`Identifiant invalide pour la rubrique ${idx + 1}.`);
      return {
        id: r.id,
        exam_id: examId,
        title: r.title,
        question: r.question,
        example_sentence: r.example_sentence,
        points: Number(r.points) || 1,
        position: Number(r.position) || idx + 1
      };
    });

    const { error } = await client.rpc('save_oral_exam_rubrics', {
      p_exam_id: examId,
      p_rubrics: validRubrics.map(rubric => ({
        id: rubric.id,
        title: rubric.title,
        question: rubric.question,
        example_sentence: rubric.example_sentence,
        points: rubric.points,
        position: rubric.position
      }))
    });
    if (error) throw new Error(`Enregistrement des rubriques impossible : ${error.message}`);
  }

  // --- EVALUATIONS & DETAILS ---
  public async saveEvaluation(ev: Evaluation): Promise<void> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase n’est pas configuré : évaluation non enregistrée.');
    if (!isUUID(ev.id) || !isUUID(ev.exam_id) || !isUUID(ev.student_id)) {
      throw new Error('Identifiants invalides : évaluation non enregistrée.');
    }

    // Always validate against the authoritative rubric set stored in Supabase.
    const { data: rubricRows, error: rubricError } = await client
      .from('exam_rubrics')
      .select('id,points')
      .eq('exam_id', ev.exam_id);
    if (rubricError) throw new Error(`Vérification de la grille impossible : ${rubricError.message}`);
    const persistedRubrics = (rubricRows || []) as Array<{ id: string; points: number }>;
    if (persistedRubrics.length === 0) {
      throw new Error('Cette session ne possède aucun critère enregistré. Enregistrez sa grille d’évaluation avant de noter les élèves.');
    }

    const details = ev.details || [];
    if (details.length !== persistedRubrics.length) {
      throw new Error(`Évaluation incomplète : ${persistedRubrics.length} critères attendus, ${details.length} reçus. Aucun résultat n’a été validé.`);
    }

    const rubricPoints = new Map(persistedRubrics.map(rubric => [rubric.id, Number(rubric.points)]));
    const seenRubrics = new Set<string>();
    const detailsPayload = details.map((detail, index) => {
      if (!isUUID(detail.rubric_id) || !rubricPoints.has(detail.rubric_id)) {
        throw new Error(`Critère ${index + 1} inconnu ou invalide : évaluation non enregistrée.`);
      }
      if (seenRubrics.has(detail.rubric_id)) {
        throw new Error('Un même critère apparaît plusieurs fois dans cette évaluation.');
      }
      seenRubrics.add(detail.rubric_id);

      const maxPoints = rubricPoints.get(detail.rubric_id)!;
      const awardedPoints = Number(detail.awarded_points);
      const errorNote = (detail.error_note || '').trim();
      if (!Number.isFinite(maxPoints) || maxPoints <= 0 ||
          !Number.isFinite(awardedPoints) || awardedPoints < 0 || awardedPoints > maxPoints) {
        throw new Error('Barème ou points attribués invalides : évaluation non enregistrée.');
      }
      if ((detail.is_validated && (errorNote.length > 0 || Math.abs(awardedPoints - maxPoints) > 0.001)) ||
          (!detail.is_validated && awardedPoints !== 0)) {
        throw new Error('Incohérence entre validation du critère, remarque et points attribués.');
      }
      return {
        evaluation_id: ev.id,
        rubric_id: detail.rubric_id,
        is_validated: Boolean(detail.is_validated),
        awarded_points: awardedPoints,
        error_note: errorNote || null
      };
    });

    const calculatedTotal = detailsPayload.reduce((sum, detail) => sum + detail.awarded_points, 0);
    if (!Number.isFinite(Number(ev.total_score)) || Math.abs(calculatedTotal - Number(ev.total_score)) > 0.001) {
      throw new Error(`Note incohérente : la somme des critères (${calculatedTotal}) ne correspond pas au total (${ev.total_score}).`);
    }

    const evaluationHeader = {
      id: ev.id,
      exam_id: ev.exam_id,
      student_id: ev.student_id,
      total_score: calculatedTotal,
      max_duration_seconds: ev.max_duration_seconds || 180,
      duration_used_seconds: ev.duration_used_seconds || 0,
      timer_status: ev.timer_status || 'stopped_manually',
      created_at: ev.created_at || new Date().toISOString(),
      updated_at: ev.updated_at || new Date().toISOString()
    };

    // Stage 1: mark as draft. If any later request fails, this evaluation cannot
    // appear as a completed session with missing/inconsistent criterion details.
    const { data: headerRows, error: headerError } = await client.from('evaluations').upsert({
      ...evaluationHeader,
      status: 'draft'
    }, { onConflict: 'id' }).select('id');
    if (headerError) throw new Error(`Enregistrement de la note impossible : ${headerError.message}`);
    if (!headerRows || headerRows.length !== 1) {
      throw new Error('La note n’a pas été créée ou mise à jour dans Supabase (droits insuffisants ou ligne inaccessible).');
    }

    // Stage 2: persist every criterion, including zero-point criteria.
    const { data: savedDetails, error: detailsError } = await client
      .from('evaluation_details')
      .upsert(detailsPayload, { onConflict: 'evaluation_id,rubric_id' })
      .select('rubric_id');
    if (detailsError) {
      throw new Error(`Enregistrement des critères impossible. L’évaluation reste en brouillon : ${detailsError.message}`);
    }
    if (!savedDetails || savedDetails.length !== detailsPayload.length) {
      throw new Error('Tous les critères n’ont pas été confirmés par Supabase. L’évaluation reste en brouillon.');
    }

    // Stage 3: only expose the result to student reports after all details are saved.
    const { data: completedRows, error: completionError } = await client
      .from('evaluations')
      .update({ ...evaluationHeader, status: 'completed' })
      .eq('id', ev.id)
      .select('id');
    if (completionError) {
      throw new Error(`Les critères sont enregistrés, mais la validation finale a échoué. L’évaluation reste en brouillon : ${completionError.message}`);
    }
    if (!completedRows || completedRows.length !== 1) {
      throw new Error('Les critères sont enregistrés, mais Supabase n’a pas confirmé la validation finale. Vérifiez les droits UPDATE/SELECT sur evaluations.');
    }
  }

  public async deleteEvaluation(id: string): Promise<void> {
    const client = this.getClient();
    if (!client || !isUUID(id)) return;
    try {
      await client.from('evaluations').delete().eq('id', id);
    } catch (e) {
      console.error('Supabase deleteEvaluation error:', e);
    }
  }

  public async deleteEvaluationByExamAndStudent(examId: string, studentId: string): Promise<void> {
    const client = this.getClient();
    if (!client || !isUUID(examId) || !isUUID(studentId)) return;
    try {
      await client.from('evaluations').delete().eq('exam_id', examId).eq('student_id', studentId);
    } catch (e) {
      console.error('Supabase deleteEvaluationByExamAndStudent error:', e);
    }
  }

  // --- PASS ORDER ---
  public async savePassOrder(passOrder: PassOrderItem[]): Promise<void> {
    const client = this.getClient();
    if (!client || passOrder.length === 0) return;
    try {
      const validItems = passOrder
        .filter(po => isUUID(po.id) && isUUID(po.exam_id) && isUUID(po.student_id))
        .map(po => ({
          id: po.id,
          exam_id: po.exam_id,
          student_id: po.student_id,
          position: po.position,
          status: po.status || 'waiting',
          created_at: po.created_at || new Date().toISOString()
        }));

      if (validItems.length > 0) {
        await client.from('exam_pass_order').upsert(validItems, { onConflict: 'id' });
      }
    } catch (e) {
      console.error('Supabase savePassOrder error:', e);
    }
  }

  public async saveQuiz(quiz: Quiz): Promise<void> {
    const client = this.getClient();
    if (!client) {
      throw new Error('Impossible d’enregistrer le quiz : la connexion Supabase est indisponible ou non configurée. Vérifiez la configuration et votre session.');
    }

    const previousWrite = this.quizWriteQueues.get(quiz.id) || Promise.resolve();
    const write = previousWrite.catch(() => undefined).then(async () => {
      if (client.auth && typeof client.auth.getSession === 'function') {
        const { data: sessionData, error: sessionError } = await client.auth.getSession();
        let activeSession = sessionData?.session ?? null;
        if (!activeSession?.access_token && typeof client.auth.refreshSession === 'function') {
          const { data: refreshed } = await client.auth.refreshSession();
          activeSession = refreshed?.session ?? null;
        }
        if (sessionError || !activeSession?.access_token) {
          throw new Error(
            `Quiz « ${quiz.title} » : votre session administrateur/professeur Supabase a expiré ou est absente. Reconnectez-vous puis réessayez.`
          );
        }
      }

      const normalizedClassIds = Array.isArray(quiz.class_ids)
        ? Array.from(new Set(quiz.class_ids.map(id => String(id || '').trim()).filter(Boolean)))
        : [];
      const primaryClassId = String(quiz.class_id || normalizedClassIds[0] || '').trim();
      const effectiveClassIds = normalizedClassIds.length > 0
        ? (primaryClassId && !normalizedClassIds.includes(primaryClassId)
            ? [primaryClassId, ...normalizedClassIds]
            : normalizedClassIds)
        : (primaryClassId ? [primaryClassId] : []);

      // public_id est UUID dans Supabase. Certains anciens seeds contiennent
      // encore un slug (ex. "eco-italia-2026") : ne l'envoyez jamais dans une
      // colonne UUID, sinon tout le bootstrap cloud est interrompu.
      const publicId = quiz.public_id && isUUID(quiz.public_id)
        ? quiz.public_id
        : (quiz.is_public ? generateUUID() : null);
      const quizPayload = {
        id: quiz.id,
        public_id: publicId,
        is_public: Boolean(quiz.is_public),
        attendance_mode: quiz.attendance_mode || (quiz.is_public ? 'legacy' : 'strict_presence'),
        class_id: primaryClassId,
        class_ids: effectiveClassIds,
        category: quiz.category || 'Autre',
        level: quiz.level ?? null,
        title: quiz.title,
        description: quiz.description || null,
        created_at: quiz.created_at || new Date().toISOString(),
        duration_minutes: quiz.duration_minutes || 10,
        status: quiz.status || 'draft',
        launched_at: quiz.launched_at || null,
        expires_at: quiz.expires_at || null,
        questions: quiz.questions || [],
        total_points: Number(quiz.total_points) || 20
      };

      const { error: rpcError } = await client.rpc('save_quiz_definition', {
        p_quiz: quizPayload
      });
      if (!rpcError) return;

      if (!isSupabaseMissingRpcError(rpcError, 'save_quiz_definition')) {
        throw new Error(`Quiz « ${quiz.title} » : ${rpcError.message}`);
      }

      let { error } = await client.from('quizzes').upsert(quizPayload, { onConflict: 'id' });

      // Les anciennes bases peuvent ne pas encore avoir reçu la migration category.
      // Réessayer sans cette colonne permet au moins de persister class_ids et les
      // autres modifications du quiz pendant que la migration SQL est appliquée.
      if (error && /category/i.test(error.message) && /schema cache|column/i.test(error.message)) {
        console.warn(
          `La colonne quizzes.category manque dans Supabase. Les autres changements de « ${quiz.title} » sont sauvegardés; exécutez la migration Quiz dans Paramètres pour activer la persistance des catégories.`
        );
        const legacyPayload = { ...quizPayload };
        Reflect.deleteProperty(legacyPayload, 'category');
        ({ error } = await client.from('quizzes').upsert(legacyPayload, { onConflict: 'id' }));
      }

      if (error) {
        if (error.code === '42501' || /row-level security policy/i.test(error.message)) {
          throw new Error(
            `Quiz « ${quiz.title} » : ${error.message}. Exécutez la migration SQL « 20261209090000_fix_admin_quiz_creation_rls.sql » dans Supabase SQL Editor et vérifiez que votre session administrateur est active.`
          );
        }
        throw new Error(`Quiz « ${quiz.title} » : ${error.message}`);
      }
    });

    this.quizWriteQueues.set(quiz.id, write);
    try {
      await write;
    } finally {
      if (this.quizWriteQueues.get(quiz.id) === write) {
        this.quizWriteQueues.delete(quiz.id);
      }
    }
  }

  public async fetchPublicQuiz(publicIdOrId: string): Promise<Quiz | null> {
    const client = this.getClient();
    if (!client) throw new Error("Supabase n'est pas encore configuré.");
    const clean = (publicIdOrId || '').trim();
    if (!clean) return null;
    const { data, error } = await client.rpc('get_public_quiz', { p_public_id: clean });
    if (error) {
      if (isSupabaseMissingRpcError(error)) {
        throw new Error('La migration « Sécurité & correction serveur des quiz » (RPC get_public_quiz) doit être exécutée dans Supabase SQL Editor par le professeur.');
      }
      throw new Error(`Chargement sécurisé du quiz public : ${error.message}`);
    }
    if (!data || typeof data !== 'object') return null;
    const q: any = data;
    return {
      id: q.id,
      public_id: q.public_id || undefined,
      is_public: true,
      attendance_mode: q.attendance_mode || 'legacy',
      class_id: q.class_id,
      class_ids: q.class_ids || (q.class_id ? [q.class_id] : undefined),
      category: normalizeQuizCategory(q.category),
      level: q.level ?? null,
      title: q.title,
      description: q.description || undefined,
      created_at: q.created_at,
      duration_minutes: Number(q.duration_minutes) || 10,
      status: q.status,
      launched_at: q.launched_at || undefined,
      expires_at: q.expires_at || undefined,
      questions: Array.isArray(q.questions) ? q.questions : [],
      total_points: Number(q.total_points) || 20
    };
  }

  public async deleteQuiz(id: string): Promise<void> {
    const client = this.getClient();
    if (!client) return;

    const { error } = await client.from('quizzes').delete().eq('id', id);
    if (error) throw new Error(`Suppression du quiz : ${error.message}`);
  }

  public async saveQuizSubmission(submission: QuizSubmission): Promise<void> {
    const client = this.getClient();
    if (!client) return;

    const { error } = await client.from('quiz_submissions').upsert({
      id: submission.id,
      quiz_id: submission.quiz_id,
      quiz_title: submission.quiz_title,
      student_id: submission.student_id,
      student_name: submission.student_name,
      student_number: submission.student_number || null,
      class_id: submission.class_id,
      class_name: submission.class_name || null,
      started_at: submission.started_at,
      submitted_at: submission.submitted_at || null,
      answers: submission.answers || {},
      questions_snapshot: submission.questions_snapshot || null,
      score: Number(submission.score) || 0,
      max_score: Number(submission.max_score) || 20,
      score_20: Number(submission.score_20) || 0,
      status: submission.status,
      feedback: submission.feedback || {},
      date: submission.date,
      attempt_number: submission.attempt_number || 1,
      is_counted: submission.is_counted !== false
    }, { onConflict: 'quiz_id,student_id,attempt_number' });

    if (error) throw new Error(`Résultat du quiz « ${submission.quiz_title} » : ${error.message}`);
  }

  public async reviewQuizSubmission(
    submissionId: string,
    questionScores: Record<string, number>,
    questionComments: Record<string, string>,
    generalComment: string
  ): Promise<QuizSubmission> {
    const client = this.getClient();
    if (!client) throw new Error('La connexion Supabase est indisponible.');
    const { data, error } = await client.rpc('review_quiz_submission', {
      p_submission_id: submissionId,
      p_question_scores: questionScores,
      p_question_comments: questionComments,
      p_general_comment: generalComment
    });
    if (error) {
      if (isSupabaseMissingRpcError(error, 'review_quiz_submission')) {
        throw new Error('La migration « Correction manuelle des quiz » doit être appliquée dans Supabase avant de corriger une copie.');
      }
      throw new Error(`Enregistrement de la correction manuelle impossible : ${error.message}`);
    }
    if (!data || typeof data !== 'object') throw new Error('Le serveur n’a retourné aucune copie corrigée.');
    return {
      id: data.id,
      quiz_id: data.quiz_id,
      quiz_title: data.quiz_title,
      student_id: data.student_id,
      student_name: data.student_name,
      student_number: data.student_number,
      class_id: data.class_id,
      class_name: data.class_name,
      started_at: data.started_at,
      submitted_at: data.submitted_at,
      answers: data.answers || {},
      questions_snapshot: Array.isArray(data.questions_snapshot) ? data.questions_snapshot : null,
      score: Number(data.score) || 0,
      max_score: Number(data.max_score) || 20,
      score_20: Number(data.score_20) || 0,
      status: data.status,
      feedback: data.feedback || {},
      date: data.date,
      attempt_number: Number(data.attempt_number) || 1,
      launch_id: data.launch_id || undefined,
      attendance_status: data.attendance_status || 'unknown',
      retry_grant_id: data.retry_grant_id || undefined,
      is_counted: data.is_counted !== false,
      manual_review: (data.manual_review || null) as QuizManualReview | null
    };
  }

  public async launchQuizAtomically(quizId: string): Promise<boolean> {
    const client = this.getClient();
    if (!client) {
      if (this.isConfigured()) throw new Error('Le client Supabase est indisponible; le quiz n’a pas été relancé.');
      return false;
    }

    const { error } = await client.rpc('launch_quiz_and_clear_missed', { p_quiz_id: quizId });
    if (error) throw new Error(`Relance du quiz : ${error.message}`);
    return true;
  }

  public async launchQuizWithPresence(quizId: string): Promise<{ quiz: Quiz; launch: QuizLaunch }> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase est requis pour lancer un quiz avec présence.');
    const { data, error } = await client.rpc('launch_quiz_with_presence', { p_quiz_id: quizId });
    if (error) throw new Error(`Lancement avec présence : ${error.message}`);
    return { quiz: data.quiz as Quiz, launch: data.launch as QuizLaunch };
  }

  public async confirmQuizPresence(launchId: string): Promise<QuizParticipant> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase est requis pour confirmer la présence.');
    const { data, error } = await client.rpc('confirm_quiz_presence', { p_launch_id: launchId });
    if (error) throw new Error(`Confirmation de présence : ${error.message}`);
    return data as QuizParticipant;
  }

  public async getStudentActiveLaunch(quizId: string): Promise<{ launch: QuizLaunch; participant: QuizParticipant } | null> {
    const client = this.getClient();
    if (!client) return null;
    const { data, error } = await client.rpc('get_student_active_launch', { p_quiz_id: quizId });
    if (error) throw new Error(`Lecture de la présence : ${error.message}`);
    return data?.launch && data?.participant ? { launch: data.launch as QuizLaunch, participant: data.participant as QuizParticipant } : null;
  }

  public async getQuizLiveParticipants(quizId: string): Promise<QuizParticipant[]> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase est requis pour consulter les présences en direct.');
    const { data: launch, error: launchError } = await client
      .from('quiz_launches')
      .select('id')
      .eq('quiz_id', quizId)
      .eq('status', 'launched')
      .order('launched_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (launchError) throw new Error(`Lecture du lancement actif : ${launchError.message}`);
    if (!launch) return [];
    const { data, error } = await client
      .from('quiz_participants')
      .select('*')
      .eq('launch_id', launch.id);
    if (error) throw new Error(`Lecture des présences élèves : ${error.message}`);
    return (data || []) as QuizParticipant[];
  }

  public async grantQuizRetry(quizId: string, studentId: string, reason: string, launchId?: string): Promise<number> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase est requis pour accorder une seconde chance.');
    if (!quizId.trim() || !studentId.trim() || !reason.trim()) {
      throw new Error('Quiz, élève et motif sont obligatoires pour accorder une seconde chance.');
    }

    // La RPC individuelle est prioritaire : elle lie l'autorisation au lancement
    // courant et met immédiatement le participant en retry_authorized.
    // L'ancienne RPC JSONB ne met à jour que la table des autorisations et peut
    // donc annoncer un succès sans débloquer l'élève dans un quiz strict.
    const individual = await client.rpc('grant_quiz_retry', {
      p_quiz_id: quizId,
      p_student_id: studentId,
      p_reason: reason.trim(),
      p_launch_id: launchId || null
    });

    if (!individual.error) {
      const data = individual.data as { id?: string; granted?: number; count?: number; already_granted?: boolean } | null;
      // The RPC may return an existing grant for idempotency. Its id does not
      // mean a new retry was issued: only the explicit granted count does.
      if (data?.granted !== undefined) return Number(data.granted);
      return data?.id ? 1 : Number(data?.count ?? 0);
    }

    const isMissingIndividualRpc =
      individual.error.code === 'PGRST202' ||
      individual.error.code === '42883' ||
      /function .*grant_quiz_retry.*not found|could not find the function/i.test(individual.error.message);

    if (!isMissingIndividualRpc) {
      throw new Error(`Seconde chance individuelle : ${individual.error.message}`);
    }

    // En suivi live, ne jamais retomber silencieusement sur l'ancienne RPC :
    // elle ne reçoit pas launch_id et ne peut pas débloquer le participant courant.
    if (launchId) {
      throw new Error(
        'La RPC individuelle de seconde chance est absente de Supabase. ' +
        'Le quiz en direct n’a pas été modifié; vérifiez que la migration de présence individuelle est installée.'
      );
    }

    // Compatibilité uniquement pour les anciens quiz hors lancement live.
    const legacy = await client.rpc('grant_quiz_retry', {
      p_quiz_id: quizId,
      p_student_ids: [studentId],
      p_reason: reason.trim(),
      p_max_attempts: 1
    });
    if (legacy.error) throw new Error(`Seconde chance (compatibilité) : ${legacy.error.message}`);

    const data = legacy.data as { granted?: number; count?: number } | null;
    return Number(data?.granted ?? data?.count ?? 0);
  }

  public async grantQuizRetryForClass(quizId: string, classId: string, reason: string, maxAttempts = 1): Promise<number> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase est requis pour accorder une seconde chance à une classe.');
    const { data, error } = await client.rpc('grant_quiz_retry_for_class', {
      p_quiz_id: quizId,
      p_class_id: classId,
      p_reason: reason,
      p_max_attempts: maxAttempts
    });
    if (error) throw new Error(`Seconde chance pour la classe : ${error.message}`);
    if (typeof data === 'number') return data;
    return Number(data?.granted ?? data?.count ?? 0);
  }

  public async closeQuizWithPresence(quizId: string): Promise<QuizSubmission[] | null> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase est requis pour clôturer un quiz avec présence.');
    const { data, error } = await client.rpc('close_quiz_with_presence', { p_quiz_id: quizId });
    if (error) throw new Error(`Clôture avec présence : ${error.message}`);
    return Array.isArray(data?.submissions) ? data.submissions as QuizSubmission[] : [];
  }

  public async closeQuizAtomically(quizId: string): Promise<QuizSubmission[] | null> {
    const client = this.getClient();
    if (!client) {
      if (this.isConfigured()) throw new Error('Le client Supabase est indisponible; le quiz n’a pas été clôturé.');
      return null;
    }

    const { data, error } = await client.rpc('close_quiz_and_mark_missed', { p_quiz_id: quizId });
    if (error) throw new Error(`Clôture transactionnelle du quiz : ${error.message}`);

    const rows = Array.isArray(data?.submissions) ? data.submissions : [];
    return rows.map((row: any): QuizSubmission => ({
      id: row.id,
      quiz_id: row.quiz_id,
      quiz_title: row.quiz_title,
      student_id: row.student_id,
      student_name: row.student_name,
      student_number: row.student_number || null,
      class_id: row.class_id,
      class_name: row.class_name || undefined,
      started_at: row.started_at,
      submitted_at: row.submitted_at || undefined,
      answers: row.answers || {},
      score: Number(row.score) || 0,
      max_score: Number(row.max_score) || 20,
      score_20: Number(row.score_20) || 0,
      status: row.status,
      feedback: row.feedback || {},
      date: row.date
    }));
  }

  public async submitQuizSubmissionAtomically(submission: QuizSubmission): Promise<QuizSubmission | null> {
    const client = this.getClient();
    if (!client) {
      if (this.isConfigured()) throw new Error('Le client Supabase est indisponible; le résultat n’a pas été enregistré.');
      return null;
    }

    const { data, error } = await client.rpc('submit_quiz_submission', {
      p_submission: {
        id: submission.id, quiz_id: submission.quiz_id, quiz_title: submission.quiz_title,
        student_id: submission.student_id, student_name: submission.student_name,
        student_number: submission.student_number || null, class_id: submission.class_id,
        class_name: submission.class_name || null, started_at: submission.started_at,
        submitted_at: submission.submitted_at || null, answers: submission.answers || {},
        questions_snapshot: submission.questions_snapshot || null,
        status: submission.status, date: submission.date,
        retry_grant_id: submission.retry_grant_id || null
      }
    });
    if (error) throw new Error(`Résultat du quiz « ${submission.quiz_title} » : ${error.message}`);
    if (!data) throw new Error('Le serveur n’a retourné aucun résultat après la soumission.');

    return {
      ...submission,
      id: data.id,
      score: Number(data.score) || 0,
      max_score: Number(data.max_score) || 20,
      score_20: Number(data.score_20) || 0,
      status: data.status,
      feedback: data.feedback || {},
      submitted_at: data.submitted_at || submission.submitted_at,
      attempt_number: Number(data.attempt_number) || submission.attempt_number,
      is_counted: data.is_counted !== false
    };
  }

  public async evaluateQuizQuestion(quizId: string, questionId: string, answer: string): Promise<{
    correct: boolean; points: number; maxPoints: number; expected: string; studentAnswer: string; explanation?: string;
  }> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase est requis pour corriger une réponse.');
    const { data, error } = await client.rpc('evaluate_quiz_question', {
      p_quiz_id: quizId, p_question_id: questionId, p_answer: answer
    });
    if (error) {
      if (isSupabaseMissingRpcError(error)) {
        throw new Error('Correction serveur indisponible : la migration « Sécurité & correction serveur des quiz » (RPC evaluate_quiz_question) doit être appliquée dans Supabase.');
      }
      throw new Error(`Correction serveur du quiz : ${error.message}`);
    }
    return data as { correct: boolean; points: number; maxPoints: number; expected: string; studentAnswer: string };
  }

  public async evaluateQuizLaunchQuestion(launchId: string, questionId: string, answer: string): Promise<{
    correct: boolean; points: number; maxPoints: number; expected: string; studentAnswer: string; explanation?: string;
  }> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase est requis pour corriger une réponse.');
    const { data, error } = await client.rpc('evaluate_quiz_launch_question', {
      p_launch_id: launchId, p_question_id: questionId, p_answer: answer
    });
    if (error) throw new Error(`Correction du lancement du quiz : ${error.message}`);
    return data as { correct: boolean; points: number; maxPoints: number; expected: string; studentAnswer: string; explanation?: string };
  }

  public async evaluatePublicQuizAnswers(publicId: string, answers: Record<string, string>): Promise<{
    rawScore: number;
    maxScore: number;
    feedback: Record<string, { correct: boolean; points: number; maxPoints: number; expected: string; studentAnswer: string; explanation?: string }>;
  }> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase est requis pour corriger le quiz.');
    const { data, error } = await client.rpc('evaluate_public_quiz_answers', {
      p_public_id: publicId,
      p_answers: answers || {}
    });
    if (error) {
      if (isSupabaseMissingRpcError(error, 'evaluate_public_quiz_answers')) {
        throw new Error('Correction groupée indisponible : appliquez la migration « Soumission groupée des quiz et exercices ».');
      }
      throw new Error(`Correction serveur du quiz public : ${error.message}`);
    }
    if (!data || typeof data !== 'object') throw new Error('Le serveur n’a retourné aucun résultat de correction.');
    return {
      rawScore: Number(data.rawScore) || 0,
      maxScore: Number(data.maxScore) || 0,
      feedback: data.feedback && typeof data.feedback === 'object' ? data.feedback : {}
    };
  }

  public async evaluatePublicQuizQuestion(publicId: string, questionId: string, answer: string): Promise<{
    correct: boolean; points: number; maxPoints: number; expected: string; studentAnswer: string;
  }> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase est requis pour corriger une réponse.');
    const { data, error } = await client.rpc('evaluate_public_quiz_question', {
      p_public_id: publicId, p_question_id: questionId, p_answer: answer
    });
    if (error) {
      if (isSupabaseMissingRpcError(error)) {
        throw new Error('Correction serveur indisponible : la migration « Sécurité & correction serveur des quiz » (RPC evaluate_public_quiz_question) doit être appliquée dans Supabase.');
      }
      throw new Error(`Correction serveur du quiz public : ${error.message}`);
    }
    return data as { correct: boolean; points: number; maxPoints: number; expected: string; studentAnswer: string };
  }

  public async submitQuizPresenceSubmission(submission: QuizSubmission): Promise<QuizSubmission> {
    const client = this.getClient();
    if (!client) throw new Error('Supabase est requis pour soumettre ce quiz.');
    if (!submission.launch_id) throw new Error('Identifiant du lancement manquant pour cette soumission.');
    const { data, error } = await client.rpc('submit_quiz_presence_submission_for_launch', {
      p_submission: {
        id: submission.id, quiz_id: submission.quiz_id, launch_id: submission.launch_id, student_name: submission.student_name,
        student_number: submission.student_number || null, class_id: submission.class_id,
        class_name: submission.class_name || null, started_at: submission.started_at,
        answers: submission.answers || {}, status: submission.status
      }
    });
    if (error) throw new Error(`Résultat du quiz « ${submission.quiz_title} » : ${error.message}`);
    return {
      ...submission,
      score: Number(data?.score) || 0,
      max_score: Number(data?.max_score) || submission.max_score,
      score_20: Number(data?.score_20) || 0,
      status: data?.status || submission.status,
      feedback: data?.feedback || {},
      submitted_at: data?.submitted_at || submission.submitted_at,
      attempt_number: Number(data?.attempt_number) || submission.attempt_number,
      is_counted: data?.is_counted !== false
    };
  }

  public async syncQuizData(quizzes: Quiz[] = [], submissions: QuizSubmission[] = []): Promise<void> {
    for (const quiz of quizzes) {
      await this.saveQuiz(quiz);
    }
    for (const submission of submissions) {
      await this.saveQuizSubmission(submission);
    }
  }

  /**
   * Synchronise (exporte) les données locales vers Supabase PostgreSQL
   */
  public async syncLocalToSupabase(localState: {
    classes: ClassRoom[];
    students: Student[];
    exams: Exam[];
    evaluations: Evaluation[];
    passOrder: PassOrderItem[];
    quizzes?: Quiz[];
    quizSubmissions?: QuizSubmission[];
  }): Promise<{ success: boolean; message: string }> {
    const client = this.getClient();
    if (!client) {
      return {
        success: false,
        message: "Supabase n'est pas encore configuré. Renseignez d'abord l'URL et la clé."
      };
    }

    try {
      // 1. Classes
      if (localState.classes.length > 0) {
        const classesPayload = localState.classes
          .filter(c => isUUID(c.id))
          .map(c => ({
            id: c.id,
            name: c.name,
            created_at: c.created_at || new Date().toISOString()
          }));
        if (classesPayload.length > 0) {
          const { error: errClasses } = await client.from('classes').upsert(classesPayload, { onConflict: 'id' });
          if (errClasses) throw new Error(`Classes: ${errClasses.message}`);
        }
      }

      // 2. Students
      if (localState.students.length > 0) {
        const studentsPayload = localState.students
          .filter(s => isUUID(s.id) && isUUID(s.class_id))
          .map(s => ({
            id: s.id,
            class_id: s.class_id,
            first_name: s.first_name,
            last_name: s.last_name,
            email: s.email.trim().toLowerCase(),
            student_number: s.student_number || null,
            avatar_url: s.avatar_url || null,
            validation_status: s.validation_status || 'approved',
            created_at: s.created_at || new Date().toISOString(),
            updated_at: s.updated_at || new Date().toISOString()
          }));
        if (studentsPayload.length > 0) {
          let { error: errStudents } = await client.from('students').upsert(studentsPayload, { onConflict: 'id' });
          if (errStudents && (errStudents.code === '42703' || errStudents.message?.includes('validation_status'))) {
            const fallbackPayload = studentsPayload.map(({ validation_status, ...rest }) => rest);
            const fallbackRes = await client.from('students').upsert(fallbackPayload, { onConflict: 'id' });
            errStudents = fallbackRes.error;
          }
          if (errStudents) throw new Error(`Élèves: ${errStudents.message}`);
        }
      }

      // 3. Exams & Rubrics
      if (localState.exams.length > 0) {
        const examsPayload = localState.exams
          .filter(e => isUUID(e.id) && isUUID(e.class_id))
          .map(e => ({
            id: e.id,
            class_id: e.class_id,
            title: e.title,
            description: e.description || null,
            exam_date: e.exam_date || new Date().toISOString().split('T')[0],
            duration_seconds: normalizeOralExamDurationSeconds(e.duration_seconds),
            status: e.status || 'in_progress',
            created_at: e.created_at || new Date().toISOString()
          }));
        if (examsPayload.length > 0) {
          const { error: errExams } = await client.from('exams').upsert(examsPayload, { onConflict: 'id' });
          if (errExams) throw new Error(`Examens: ${errExams.message}`);
        }

        const allRubrics: any[] = [];
        localState.exams.forEach(e => {
          if (e.rubrics && e.rubrics.length > 0) {
            e.rubrics.forEach(r => {
              if (isUUID(r.id) && isUUID(e.id)) {
                allRubrics.push({
                  id: r.id,
                  exam_id: e.id,
                  title: r.title,
                  question: r.question,
                  example_sentence: r.example_sentence,
                  points: Number(r.points) || 1,
                  position: r.position
                });
              }
            });
          }
        });

        if (allRubrics.length > 0) {
          const { error: errRubrics } = await client.from('exam_rubrics').upsert(allRubrics, { onConflict: 'id' });
          if (errRubrics) throw new Error(`Rubriques: ${errRubrics.message}`);
        }
      }

      // 4. Evaluations & Details
      if (localState.evaluations.length > 0) {
        const evalsPayload = localState.evaluations
          .filter(ev => isUUID(ev.id) && isUUID(ev.exam_id) && isUUID(ev.student_id))
          .map(ev => ({
            id: ev.id,
            exam_id: ev.exam_id,
            student_id: ev.student_id,
            total_score: ev.total_score,
            status: ev.status || 'completed',
            max_duration_seconds: ev.max_duration_seconds || 180,
            duration_used_seconds: ev.duration_used_seconds || 0,
            timer_status: ev.timer_status || 'stopped_manually',
            created_at: ev.created_at || new Date().toISOString(),
            updated_at: ev.updated_at || new Date().toISOString()
          }));

        if (evalsPayload.length > 0) {
          const { error: errEvals } = await client.from('evaluations').upsert(evalsPayload, { onConflict: 'id' });
          if (errEvals) throw new Error(`Évaluations: ${errEvals.message}`);
        }

        const allDetails: any[] = [];
        localState.evaluations.forEach(ev => {
          if (ev.details && ev.details.length > 0 && isUUID(ev.id)) {
            ev.details.forEach(d => {
              if (isUUID(d.rubric_id)) {
                allDetails.push({
                  evaluation_id: ev.id,
                  rubric_id: d.rubric_id,
                  is_validated: Boolean(d.is_validated),
                  awarded_points: Number(d.awarded_points) || 0,
                  error_note: d.error_note || null
                });
              }
            });
          }
        });

        if (allDetails.length > 0) {
          const { error: errDetails } = await client.from('evaluation_details').upsert(allDetails, { 
            onConflict: 'evaluation_id,rubric_id' 
          });
          if (errDetails) throw new Error(`Détails d'évaluations: ${errDetails.message}`);
        }
      }

      // 5. Pass Order
      if (localState.passOrder.length > 0) {
        const poPayload = localState.passOrder
          .filter(po => isUUID(po.id) && isUUID(po.exam_id) && isUUID(po.student_id))
          .map(po => ({
            id: po.id,
            exam_id: po.exam_id,
            student_id: po.student_id,
            position: po.position,
            status: po.status || 'waiting',
            created_at: po.created_at || new Date().toISOString()
          }));
        if (poPayload.length > 0) {
          const { error: errPO } = await client.from('exam_pass_order').upsert(poPayload, { onConflict: 'id' });
          if (errPO) throw new Error(`Ordre de passage: ${errPO.message}`);
        }
      }

      await this.syncQuizData(localState.quizzes, localState.quizSubmissions);

      return {
        success: true,
        message: `Synchronisation réussie : données sauvegardées dans Supabase.`
      };
    } catch (e: any) {
      return {
        success: false,
        message: `Erreur lors de la synchronisation Supabase : ${e.message}`
      };
    }
  }

  private static readonly QUIZ_SUBMISSIONS_PUBLIC_COLUMNS =
    'id,quiz_id,quiz_title,student_id,student_name,student_number,class_id,class_name,started_at,submitted_at,answers,score,max_score,score_20,status,feedback,date,attempt_number,launch_id,attendance_status,retry_grant_id,is_counted';

  private isStatementTimeoutError(error: any): boolean {
    if (!error) return false;
    return (
      error.code === '57014' ||
      /canceling statement due to statement timeout|statement timeout/i.test(String(error.message || ''))
    );
  }

  private async fetchQuizSubmissionsPaginated(
    client: SupabaseClient,
    initialPageSize = 150
  ): Promise<{ data: any[]; error: any }> {
    const rows: any[] = [];
    let offset = 0;
    let pageSize = initialPageSize;

    while (true) {
      const { data, error } = await client
        .from('quiz_submissions')
        .select(SupabaseService.QUIZ_SUBMISSIONS_PUBLIC_COLUMNS)
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (error) {
        if (this.isStatementTimeoutError(error) && pageSize > 25) {
          pageSize = Math.max(25, Math.floor(pageSize / 3));
          console.warn(`[Supabase] Timeout sur quiz_submissions (offset ${offset}), nouvelle tentative par lots de ${pageSize}.`);
          continue;
        }
        if (this.isStatementTimeoutError(error) && rows.length > 0) {
          console.warn(`[Supabase] Chargement partiel de quiz_submissions (${rows.length} résultats) suite à un timeout.`);
          return { data: rows, error: null };
        }
        return { data: rows, error };
      }

      const page = Array.isArray(data) ? data : [];
      rows.push(...page);
      if (page.length < pageSize) break;
      offset += page.length;
    }

    return { data: rows, error: null };
  }

  private async fetchTeacherQuizSubmissionsPageRpc(
    client: SupabaseClient,
    pageSize = 75
  ): Promise<{ data: any[]; error: any }> {
    const rows: any[] = [];
    let offset = 0;

    while (true) {
      const { data, error } = await client.rpc('get_teacher_quiz_submissions_page', {
        p_limit: pageSize,
        p_offset: offset
      });
      if (error) return { data: rows, error };
      const page = Array.isArray(data) ? data : [];
      rows.push(...page);
      if (page.length < pageSize) break;
      offset += page.length;
    }

    return { data: rows, error: null };
  }

  private async fetchTeacherQuizSubmissions(
    client: SupabaseClient
  ): Promise<{ data: any[]; error: any }> {
    const directRpc = await client.rpc('get_teacher_quiz_submissions');
    if (!directRpc.error) {
      return { data: Array.isArray(directRpc.data) ? directRpc.data : [], error: null };
    }

    if (!this.isStatementTimeoutError(directRpc.error)) {
      return { data: [], error: directRpc.error };
    }

    console.warn(
      '[Supabase] get_teacher_quiz_submissions a expiré (statement timeout), tentative de chargement paginé.'
    );

    const pagedRpc = await this.fetchTeacherQuizSubmissionsPageRpc(client, 75);
    if (!pagedRpc.error) {
      return pagedRpc;
    }

    if (!isSupabaseMissingRpcError(pagedRpc.error)) {
      console.warn('[Supabase] RPC paginée indisponible ou expirée :', pagedRpc.error.message);
    }

    // Repli allégé : colonnes publiques triées par clé primaire (sans le gros JSONB questions_snapshot)
    // pour éviter de bloquer le démarrage de l'application.
    console.warn(
      '[Supabase] Bascule vers le chargement allégé paginé de quiz_submissions (sans questions_snapshot).'
    );
    const lightweight = await this.fetchQuizSubmissionsPaginated(client, 150);
    if (lightweight.error && this.isStatementTimeoutError(lightweight.error)) {
      console.warn(
        '[Supabase] Impossible de charger quiz_submissions avant le timeout :',
        lightweight.error.message
      );
      return { data: lightweight.data || [], error: null };
    }
    return lightweight;
  }

  private async fetchStudentQuizSubmissions(
    client: SupabaseClient
  ): Promise<{ data: any[]; error: any }> {
    const res = await client
      .from('quiz_submissions')
      .select(SupabaseService.QUIZ_SUBMISSIONS_PUBLIC_COLUMNS);
    if (!res.error) {
      return { data: Array.isArray(res.data) ? res.data : [], error: null };
    }
    if (!this.isStatementTimeoutError(res.error)) {
      return { data: [], error: res.error };
    }
    console.warn('[Supabase] Timeout sur les résultats quiz élève, bascule vers le chargement paginé.');
    const paged = await this.fetchQuizSubmissionsPaginated(client, 100);
    if (paged.error && this.isStatementTimeoutError(paged.error)) {
      return { data: paged.data || [], error: null };
    }
    return paged;
  }

  /**
   * Importe les données depuis Supabase vers l'application locale
   */
  public async importFromSupabase(): Promise<{
    success: boolean;
    message: string;
    state?: {
      classes: ClassRoom[];
      students: Student[];
      exams: Exam[];
      evaluations: Evaluation[];
      passOrder: PassOrderItem[];
      quizzes: Quiz[];
      quizSubmissions: QuizSubmission[];
      antiCheatSettings?: AntiCheatSettings;
    };
  }> {
    const client = this.getClient();
    if (!client) {
      return {
        success: false,
        message: "Supabase n'est pas encore configuré."
      };
    }

    try {
      this.quizSecurityWarning = null;
      this.antiCheatMigrationWarning = null;
      const { data: authData } = await client.auth.getUser();
      const targetAuthKey = authData.user?.id || 'anon';
      const isAuthenticated = Boolean(authData.user);
      let isTeacher = false;
      let missingQuizSecurityRpc = false;
      if (isAuthenticated) {
        const { data, error } = await client.rpc('quiz_is_teacher');
        if (error) {
          if (isSupabaseMissingRpcError(error)) {
            missingQuizSecurityRpc = true;
            console.warn('[Supabase] RPC quiz_is_teacher absente du cache de schéma :', error.message);
          } else {
            throw new Error(`Vérification du rôle quiz : ${error.message}`);
          }
        } else {
          isTeacher = Boolean(data);
        }
      }
      // Ne jamais contourner la RLS sur la table brute quizzes lorsque !isTeacher.
      const quizzesRequest = missingQuizSecurityRpc
        ? Promise.resolve({ data: [], error: null })
        : isTeacher
          ? client.from('quizzes').select('id,public_id,is_public,attendance_mode,class_id,class_ids,category,level,title,description,created_at,duration_minutes,status,launched_at,expires_at,questions,total_points')
          : isAuthenticated
            ? client.rpc('get_student_quiz_catalog')
            : client.rpc('get_public_quiz_catalog');
      const emptyRequest = Promise.resolve({ data: [], error: null });
      const emptyRows = emptyRequest;
      const isStudentSession = isAuthenticated && !isTeacher;
      const classesRequest = client.from('classes').select('id,name,enrollment_mode,archived_at,created_at');
      // Anonymous clients must not query private school tables at all.
      // RLS remains the second line of defense for authenticated student requests.
      const studentsRequest = isTeacher
        ? client.from('students').select('id,class_id,first_name,last_name,gender,email,student_number,avatar_url,validation_status,created_at,updated_at')
        : isAuthenticated
          ? client.from('students').select('id,class_id,first_name,last_name,gender,email,student_number,avatar_url,validation_status,created_at,updated_at')
          : emptyRows;
      const examsRequest = isStudentSession ? emptyRows : isAuthenticated ? client.from('exams').select('id,class_id,is_global,title,description,level,exam_date,duration_seconds,status,created_at') : emptyRows;
      const oralExamClassesRequest = isStudentSession ? emptyRows : isAuthenticated ? client.from('oral_exam_classes').select('exam_id,class_id') : emptyRows;
      const rubricsRequest = isStudentSession ? emptyRows : isAuthenticated ? client.from('exam_rubrics').select('id,exam_id,title,question,example_sentence,points,position') : emptyRows;
      const evaluationsRequest = isStudentSession ? emptyRows : isAuthenticated ? client.from('evaluations').select('id,exam_id,student_id,total_score,status,max_duration_seconds,duration_used_seconds,timer_status,created_at,updated_at') : emptyRows;
      const detailsRequest = isStudentSession ? emptyRows : isAuthenticated ? client.from('evaluation_details').select('evaluation_id,rubric_id,is_validated,awarded_points,error_note') : emptyRows;
      const passOrderRequest = isStudentSession ? emptyRows : isAuthenticated ? client.from('exam_pass_order').select('id,exam_id,student_id,position,status,created_at') : emptyRows;
      const quizSubmissionsRequest = isTeacher
        ? this.fetchTeacherQuizSubmissions(client)
        : isAuthenticated
          ? this.fetchStudentQuizSubmissions(client)
          : emptyRequest;
      // The student roster RPC exposes only classmate names and identifiers,
      // never e-mail addresses or private profile fields.
      const classRosterRequest = isAuthenticated && !isTeacher
        ? client.rpc('get_student_class_roster')
        : emptyRequest;
      // Les élèves ne peuvent lire que leurs copies complètes via RLS.
      // Cette RPC ne renvoie que les notes de référence et métadonnées publiques
      // des élèves actifs de leurs propres classes (jamais les réponses/corrections).
      const classLeaderboardRequest = isAuthenticated && !isTeacher
        ? client.rpc('get_class_quiz_leaderboard')
        : Promise.resolve({ data: [], error: null });
      // class_enrollments est volontairement inaccessible au rôle anon.
      // Seul le professeur authentifié peut lire toutes les inscriptions (RLS).
      const enrollmentsRequest = isTeacher
        ? client.from('class_enrollments').select('student_id,class_id,status')
        : Promise.resolve({ data: [], error: null });
      const appSettingsRequest = client
        .from('app_settings')
        .select('id,anti_cheat_screenshot_enabled,anti_cheat_tab_switch_enabled,updated_at')
        .eq('id', 'global')
        .maybeSingle();
      const [
        { data: classesData, error: errC },
        { data: studentsData, error: errS },
        { data: examsData, error: errE },
        { data: oralExamClassesData, error: errOEC },
        { data: rubricsData, error: errR },
        { data: evalsData, error: errEv },
        { data: detailsData, error: errD },
        { data: passOrderData, error: errPO },
        { data: quizzesData, error: errQ },
        { data: quizSubmissionsData, error: errQS },
        { data: classLeaderboardData, error: errClassLeaderboard },
        { data: enrollmentsData, error: errEnrollments },
        { data: classRosterData, error: errClassRoster },
        { data: appSettingsData, error: errAppSettings }
      ] = await Promise.all([
        classesRequest,
        studentsRequest,
        examsRequest,
        oralExamClassesRequest,
        rubricsRequest,
        evaluationsRequest,
        detailsRequest,
        passOrderRequest,
        quizzesRequest,
        quizSubmissionsRequest,
        classLeaderboardRequest,
        enrollmentsRequest,
        classRosterRequest,
        appSettingsRequest
      ]);

      let safeClassesData = classesData;
      if (errC) {
        const isAnonClassesPermissionError =
          !isAuthenticated &&
          (errC.code === '42501' || /permission denied/i.test(errC.message || ''));
        if (isAnonClassesPermissionError) {
          console.warn('[Supabase] Liste publique des classes indisponible avant connexion :', errC.message);
          safeClassesData = [];
        } else {
          throw new Error(`Classes: ${errC.message}`);
        }
      }
      if (errS) throw new Error(`Students: ${errS.message}`);
      if (errE) throw new Error(`Exams: ${errE.message}`);
      if (errOEC) throw new Error(`Affectations des examens oraux: ${errOEC.message}`);
      if (errR) throw new Error(`Grilles d’examen: ${errR.message}`);
      if (errEv) throw new Error(`Évaluations: ${errEv.message}`);
      if (errD) throw new Error(`Détails d’évaluation: ${errD.message}`);
      if (errPO) throw new Error(`Ordre de passage: ${errPO.message}`);
      const noStudentContextError = (error: any) =>
        /Aucune fiche étudiant|Profil étudiant approuvé introuvable|Session étudiant authentifiée requise|réservée aux comptes étudiants|réservée aux élèves/i
          .test(error?.message || '');

      if (errClassLeaderboard) {
        if (isSupabaseMissingRpcError(errClassLeaderboard) || noStudentContextError(errClassLeaderboard)) {
          console.warn('[Supabase] Classement de classe agrégé indisponible :', errClassLeaderboard.message);
        } else {
          throw new Error(`Classement de classe : ${errClassLeaderboard.message}`);
        }
      }
      if (errClassRoster) {
        if (isSupabaseMissingRpcError(errClassRoster) || noStudentContextError(errClassRoster)) {
          console.warn('[Supabase] Répertoire de classe agrégé indisponible :', errClassRoster.message);
        } else {
          throw new Error(`Répertoire de classe : ${errClassRoster.message}`);
        }
      }

      let safeQuizzesData = quizzesData;
      if (errQ) {
        if (!isTeacher && (isSupabaseMissingRpcError(errQ) || noStudentContextError(errQ))) {
          missingQuizSecurityRpc = isSupabaseMissingRpcError(errQ);
          safeQuizzesData = [];
          console.warn('[Supabase] Catalogue quiz indisponible pour cette session :', errQ.message);
        } else {
          throw new Error(`Quiz (migration requise si la table est absente) : ${errQ.message}`);
        }
      }
      if (missingQuizSecurityRpc) {
        this.quizSecurityWarning = QUIZ_SECURITY_MIGRATION_WARNING;
      }

      if (errQS) throw new Error(`Résultats des quiz (migration requise si la table est absente) : ${errQS.message}`);
      if (errEnrollments) throw new Error(`Inscriptions aux classes : ${errEnrollments.message}`);

      const classes: ClassRoom[] = (safeClassesData || []).map(c => ({
        id: c.id,
        name: c.name,
        enrollment_mode: c.enrollment_mode || 'approval',
        archived_at: c.archived_at || null,
        created_at: c.created_at
      }));

      const activeClassIdsByStudent = new Map<string, string[]>();
      (enrollmentsData || []).filter(item => item.status === 'active').forEach(item => {
        const ids = activeClassIdsByStudent.get(item.student_id) || [];
        if (!ids.includes(item.class_id)) ids.push(item.class_id);
        activeClassIdsByStudent.set(item.student_id, ids);
      });

      const rosterStudents: Student[] = (classRosterData || []).map((s: any) => ({
        id: s.id,
        class_id: s.class_id,
        class_ids: Array.isArray(s.class_ids) ? s.class_ids : (s.class_id ? [s.class_id] : []),
        first_name: s.first_name,
        last_name: s.last_name,
        gender: s.gender || 'homme',
        // E-mail intentionally omitted for classmates; the authenticated
        // student's own row below supplies their own e-mail address.
        email: '',
        student_number: s.student_number || null,
        avatar_url: s.avatar_url || null,
        validation_status: s.validation_status || 'approved',
        created_at: s.created_at,
        updated_at: s.updated_at
      }));
      const rosterById = new Map(rosterStudents.map(student => [student.id, student]));
      const mappedStudents: Student[] = (studentsData || []).map(s => ({
        id: s.id,
        class_id: s.class_id,
        class_ids: activeClassIdsByStudent.get(s.id) || rosterById.get(s.id)?.class_ids || (s.class_id ? [s.class_id] : []),
        first_name: s.first_name,
        last_name: s.last_name,
        gender: s.gender || 'homme',
        email: s.email,
        student_number: s.student_number,
        avatar_url: s.avatar_url || null,
        validation_status: s.validation_status || 'pending',
        created_at: s.created_at,
        updated_at: s.updated_at
      }));
      const studentsById = new Map<string, Student>();
      rosterStudents.forEach(student => studentsById.set(student.id, student));
      mappedStudents.forEach(student => studentsById.set(student.id, student));
      const students: Student[] = Array.from(studentsById.values());

      const rubricsList: ExamRubric[] = (rubricsData || []).map(r => ({
        id: r.id,
        exam_id: r.exam_id,
        title: r.title,
        question: r.question,
        example_sentence: r.example_sentence,
        points: Number(r.points) || 1,
        position: r.position
      }));

      const examClassIds = new Map<string, string[]>();
      (oralExamClassesData || []).forEach((row: any) => {
        const ids = examClassIds.get(row.exam_id) || [];
        ids.push(row.class_id);
        examClassIds.set(row.exam_id, ids);
      });
      const exams: Exam[] = (examsData || []).map(e => ({
        id: e.id,
        class_id: e.class_id,
        class_ids: e.is_global ? [] : (examClassIds.get(e.id) || [e.class_id]),
        is_global: Boolean(e.is_global),
        title: e.title,
        description: e.description,
        level: e.level ?? null,
        exam_date: e.exam_date,
        duration_seconds: Number(e.duration_seconds) || 180,
        status: e.status,
        created_at: e.created_at,
        rubrics: rubricsList.filter(r => r.exam_id === e.id)
      }));

      const evaluations: Evaluation[] = (evalsData || []).map(ev => {
        const details = (detailsData || [])
          .filter(d => d.evaluation_id === ev.id)
          .map(d => ({
            rubric_id: d.rubric_id,
            is_validated: Boolean(d.is_validated),
            awarded_points: Number(d.awarded_points) || 0,
            error_note: d.error_note || undefined
          }));

        return {
          id: ev.id,
          exam_id: ev.exam_id,
          student_id: ev.student_id,
          total_score: Number(ev.total_score) || 0,
          status: ev.status,
          max_duration_seconds: ev.max_duration_seconds || 180,
          duration_used_seconds: ev.duration_used_seconds || 0,
          timer_status: ev.timer_status,
          created_at: ev.created_at,
          updated_at: ev.updated_at,
          details
        };
      });

      const passOrder: PassOrderItem[] = (passOrderData || []).map(po => ({
        id: po.id,
        exam_id: po.exam_id,
        student_id: po.student_id,
        position: po.position,
        status: po.status,
        created_at: po.created_at
      }));

      const quizzes: Quiz[] = (safeQuizzesData || []).map((q: any) => ({
        id: q.id,
        public_id: q.public_id || undefined,
        is_public: Boolean(q.is_public),
        attendance_mode: q.attendance_mode || (q.is_public ? 'legacy' : 'strict_presence'),
        class_id: q.class_id,
        class_ids: q.class_ids || (q.class_id ? [q.class_id] : undefined),
        category: normalizeQuizCategory(q.category),
        level: q.level ?? null,
        title: q.title,
        description: q.description || undefined,
        created_at: q.created_at,
        duration_minutes: Number(q.duration_minutes) || 10,
        status: q.status,
        launched_at: q.launched_at || undefined,
        expires_at: q.expires_at || undefined,
        questions: Array.isArray(q.questions) ? q.questions : [],
        total_points: Number(q.total_points) || 20
      }));

      const existingStudentIds = new Set(students.map(s => s.id));
      // Priorité aux copies complètes de l'élève connecté; les lignes RPC
      // agrégées complètent uniquement les résultats des autres camarades.
      const submissionsById = new Map<string, any>();
      (classLeaderboardData || []).forEach((row: any) => submissionsById.set(row.id, row));
      (quizSubmissionsData || []).forEach((row: any) => submissionsById.set(row.id, row));
      const mergedSubmissionsData = Array.from(submissionsById.values());
      const activeSubmissionsData = mergedSubmissionsData.filter(s => existingStudentIds.has(s.student_id));

      // Nettoyer en arrière-plan les soumissions orphelines d'élèves déjà supprimés dans Supabase
      const orphanedStudentIds = Array.from(new Set(
        (quizSubmissionsData || [])
          .filter((s: any) => !existingStudentIds.has(s.student_id))
          .map((s: any) => s.student_id)
      ));
      if (isTeacher && orphanedStudentIds.length > 0) {
        void (async () => {
          try {
            await client.from('quiz_submissions').delete().in('student_id', orphanedStudentIds);
            console.log(`[Supabase] Nettoyage : ${orphanedStudentIds.length} soumission(s) d'élève(s) supprimé(s) purgée(s).`);
          } catch (err) {
            console.warn('[Supabase] Nettoyage soumissions orphelines ignoré :', err);
          }
        })();
      }

      const quizSubmissions: QuizSubmission[] = activeSubmissionsData.map(s => ({
        id: s.id,
        quiz_id: s.quiz_id,
        quiz_title: s.quiz_title,
        student_id: s.student_id,
        student_name: s.student_name,
        student_number: s.student_number,
        class_id: s.class_id,
        class_name: s.class_name || undefined,
        started_at: s.started_at,
        submitted_at: s.submitted_at || undefined,
        answers: s.answers || {},
        questions_snapshot: Array.isArray(s.questions_snapshot) ? s.questions_snapshot : null,
        manual_review: s.manual_review || null,
        score: Number(s.score) || 0,
        max_score: Number(s.max_score) || 20,
        score_20: Number(s.score_20) || 0,
        status: s.status,
        feedback: s.feedback || {},
        date: s.date,
        attempt_number: Number(s.attempt_number) || 1,
        launch_id: s.launch_id || undefined,
        attendance_status: s.attendance_status || 'unknown',
        retry_grant_id: s.retry_grant_id || undefined,
        // Important: false is meaningful. Do not omit it or every attempt
        // will be treated as a counted result by the leaderboard.
        is_counted: s.is_counted !== false
      }));

      if (errAppSettings) {
        if (isSupabaseMissingTableError(errAppSettings, 'app_settings')) {
          this.antiCheatMigrationWarning = ANTI_CHEAT_SETTINGS_MIGRATION_WARNING;
        } else {
          console.warn('[Supabase] Chargement des paramètres anti-triche ignoré :', errAppSettings.message);
        }
        this.antiCheatSettings = { ...DEFAULT_ANTI_CHEAT_SETTINGS };
      } else {
        this.antiCheatMigrationWarning = null;
        this.antiCheatSettings = appSettingsData
          ? normalizeAntiCheatSettings(appSettingsData)
          : { ...DEFAULT_ANTI_CHEAT_SETTINGS };
      }

      this.lastImportedAuthKey = targetAuthKey;
      return {
        success: true,
        message: `Import Supabase réussi : ${classes.length} classes, ${students.length} profils visibles, ${exams.length} examens, ${quizzes.length} quiz et ${quizSubmissions.length} résultats récupérés.${isTeacher ? '' : isAuthenticated ? ' Les données élèves sont limitées au profil et aux classes autorisées.' : ' Aucune donnée scolaire privée n’a été chargée.'}`,
        state: {
          classes,
          students,
          exams,
          evaluations,
          passOrder,
          quizzes,
          quizSubmissions,
          antiCheatSettings: { ...this.antiCheatSettings }
        }
      };
    } catch (e: any) {
      return {
        success: false,
        message: `Erreur lors de l'import Supabase : ${e.message}`
      };
    }
  }
}

export const supabaseService = new SupabaseService();
