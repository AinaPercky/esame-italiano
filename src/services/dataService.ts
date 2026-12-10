import { logGradingDiagnostic } from '../utils/gradingDiagnostics';
import { 
  ClassRoom, 
  Student, 
  Exam, 
  ExamRubric, 
  Evaluation, 
  PassOrderItem, 
  ExamStatistics,
  Quiz,
  QuizCategory,
  QuizQuestion,
  QuizSubmission,
  DailyGrade
} from '../types';
import { supabaseService, generateUUID, isUUID } from './supabaseService';
import { authService } from './authService';
import { isValidEmail, normalizeEmail } from '../utils/email';
import { normalizeFirstName, normalizeLastName } from '../utils/personName';
import { formatCorrectReorderAnswer, formatReorderAnswer } from '../utils/quizReorder';
import { isQuestionAnswerCorrect, formatTextAnswerForDisplay, formatCorrectTextAnswerForDisplay, calculateQuestionPointsEarned, getQuestionExpectedAnswers } from '../utils/quizAnswerMatcher';
import { getQuestionTimeSeconds } from '../utils/quizTiming';
import { parseVerbesTrousAnswers } from '../utils/verbesTrous';
import { formatCorrectMotsTrousForDisplay, formatMotsTrousAnswerForDisplay } from '../utils/motsTrous';
import { canSubmitQuizAttempt } from '../utils/quizRetryAvailability';
import { normalizeOralExamDurationSeconds } from '../utils/oralExamTiming';
import { isCountedQuizSubmission, markBestQuizAttempt } from '../utils/quizBestAttempt';
import {
  AntiCheatSettings,
  DEFAULT_ANTI_CHEAT_SETTINGS,
  normalizeAntiCheatSettings
} from '../utils/antiCheatSettings';

interface AppState {
  classes: ClassRoom[];
  students: Student[];
  exams: Exam[];
  rubrics: ExamRubric[];
  evaluations: Evaluation[];
  passOrder: PassOrderItem[];
  quizzes: Quiz[];
  quizSubmissions: QuizSubmission[];
  antiCheatSettings: AntiCheatSettings;
}

type Subscriber = () => void;
const subscribers = new Set<Subscriber>();

function notifySubscribers() {
  subscribers.forEach(cb => {
    try {
      cb();
    } catch (e) {
      console.error('Subscriber notify error:', e);
    }
  });
}

/**
 * Nettoyage et cohérence stricte des données :
 * - Aucune évaluation orpheline (sans élève ou sans examen existant)
 * - Aucun ordre de passage orphelin
 * - Tous les élèves rattachés à une classe existante
 */
function sanitizeState(appState: AppState): AppState {
  const classIds = new Set(appState.classes.map(c => c.id));
  const legacyStudentIds = new Set(
    appState.students.filter(student => !isValidEmail(student.email || '')).map(student => student.id)
  );
  const validStudents = appState.students
    .filter(s => classIds.has(s.class_id) && isValidEmail(s.email || ''))
    .map(s => {
      let num = s.student_number || '';
      if (num.toUpperCase().startsWith('STU-')) {
        num = num.replace(/^STU-0*/i, '');
      }
      return {
        ...s,
        first_name: normalizeFirstName(s.first_name),
        last_name: normalizeLastName(s.last_name),
        email: normalizeEmail(s.email),
        student_number: num || '1'
      };
    });
  const studentIds = new Set(validStudents.map(s => s.id));

  const validExams = appState.exams.filter(e => e.is_global || (e.class_ids?.length ? e.class_ids.some(id => classIds.has(id)) : classIds.has(e.class_id)));
  const examIds = new Set(validExams.map(e => e.id));

  const validRubrics = appState.rubrics.filter(r => examIds.has(r.exam_id));
  const validEvaluations = appState.evaluations.filter(ev => 
    studentIds.has(ev.student_id) && examIds.has(ev.exam_id)
  );
  const validPassOrder = appState.passOrder.filter(po => 
    studentIds.has(po.student_id) && examIds.has(po.exam_id)
  );

  const validQuizzes = (appState.quizzes || []).filter(q => classIds.has(q.class_id));
  // Ne conserver que les soumissions d'élèves actuellement enregistrés dans l'effectif
  const validSubmissions = (appState.quizSubmissions || []).filter(submission => {
    if (legacyStudentIds.has(submission.student_id)) return false;
    if (studentIds.size > 0 && !studentIds.has(submission.student_id)) return false;
    return true;
  });

  return {
    classes: appState.classes,
    students: validStudents,
    exams: validExams,
    rubrics: validRubrics,
    evaluations: validEvaluations,
    passOrder: validPassOrder,
    quizzes: validQuizzes,
    quizSubmissions: validSubmissions,
    antiCheatSettings: normalizeAntiCheatSettings(appState.antiCheatSettings)
  };
}

function loadInitialState(): AppState {
  // Aucun jeu de données de démonstration n'est utilisé comme solution de repli.
  // L'état est rempli exclusivement après un chargement réussi depuis Supabase.
  return {
    classes: [],
    students: [],
    exams: [],
    rubrics: [],
    evaluations: [],
    passOrder: [],
    quizzes: [],
    quizSubmissions: [],
    antiCheatSettings: { ...DEFAULT_ANTI_CHEAT_SETTINGS }
  };
}

let state: AppState = loadInitialState();

function persistState() {
  state = sanitizeState(state);
}

export const dataService = {
  subscribe(callback: Subscriber): () => void {
    subscribers.add(callback);
    return () => {
      subscribers.delete(callback);
    };
  },

  getRawState(): AppState {
    return { ...state };
  },

  setImportedState(newState: {
    classes: ClassRoom[];
    students: Student[];
    exams: Exam[];
    evaluations: Evaluation[];
    passOrder: PassOrderItem[];
    quizzes?: Quiz[];
    quizSubmissions?: QuizSubmission[];
    antiCheatSettings?: AntiCheatSettings;
  }) {
    const rubrics: ExamRubric[] = [];
    newState.exams.forEach(e => {
      if (e.rubrics && e.rubrics.length > 0) {
        rubrics.push(...e.rubrics);
      }
    });

    state = sanitizeState({
      classes: newState.classes,
      students: newState.students,
      exams: newState.exams,
      rubrics: rubrics.length > 0 ? rubrics : state.rubrics,
      evaluations: newState.evaluations,
      passOrder: newState.passOrder,
      quizzes: newState.quizzes ?? state.quizzes ?? [],
      quizSubmissions: newState.quizSubmissions ?? state.quizSubmissions ?? [],
      antiCheatSettings: normalizeAntiCheatSettings(newState.antiCheatSettings ?? state.antiCheatSettings)
    });

    persistState();
    notifySubscribers();
    return state;
  },

  /**
   * Synchronisation initiale avec Supabase Cloud au démarrage
   */
  async initFromCloud(): Promise<boolean> {
    if (!supabaseService.isConfigured()) {
      throw new Error('Supabase est obligatoire. Configurez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans les variables d’environnement de déploiement.');
    }
    const res = await supabaseService.importFromSupabase();
    if (!res.success || !res.state) {
      throw new Error(res.message || 'Le chargement des données depuis Supabase a échoué.');
    }
    this.setImportedState(res.state);
    authService.synchronizeStudentAccountsWithRoster(res.state.students, res.state.classes);
    return true;
  },

  getQuizSecurityWarning(): string | null {
    return supabaseService.getQuizSecurityWarning();
  },

  getAntiCheatSettings(): AntiCheatSettings {
    return normalizeAntiCheatSettings(state.antiCheatSettings);
  },

  getAntiCheatMigrationWarning(): string | null {
    return supabaseService.getAntiCheatMigrationWarning();
  },

  async refreshAntiCheatSettings(): Promise<AntiCheatSettings> {
    const fresh = await supabaseService.fetchAntiCheatSettings();
    state = {
      ...state,
      antiCheatSettings: normalizeAntiCheatSettings(fresh)
    };
    persistState();
    notifySubscribers();
    return state.antiCheatSettings;
  },

  async updateAntiCheatSettings(
    settings: Pick<AntiCheatSettings, 'screenshotProtectionEnabled' | 'tabSwitchProtectionEnabled'>
  ): Promise<AntiCheatSettings> {
    const saved = await supabaseService.saveAntiCheatSettings(settings);
    state = {
      ...state,
      antiCheatSettings: normalizeAntiCheatSettings(saved)
    };
    persistState();
    notifySubscribers();
    return state.antiCheatSettings;
  },

  // Recharger les données cloud; aucune réinitialisation locale de démonstration.
  async resetToDefault() {
    const res = await supabaseService.importFromSupabase();
    if (!res.success || !res.state) {
      throw new Error(res.message || 'Impossible de recharger les données Supabase.');
    }
    this.setImportedState(res.state);
    return state;
  },

  // =========================================================================
  // CLASSES
  // =========================================================================
  getClasses(): ClassRoom[] {
    return state.classes.map(c => {
      const studentCount = state.students.filter(s => s.class_ids ? s.class_ids.includes(c.id) : s.class_id === c.id).length;
      const examCount = state.exams.filter(e => e.is_global || (e.class_ids?.length ? e.class_ids.includes(c.id) : e.class_id === c.id)).length;
      return { enrollment_mode: 'approval', ...c, student_count: studentCount, exam_count: examCount };
    });
  },

  createClass(name: string, enrollmentMode: 'direct' | 'approval' = 'approval'): ClassRoom {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Le nom de la classe est requis');
    const newClass: ClassRoom = {
      id: generateUUID(),
      name: trimmed,
      enrollment_mode: enrollmentMode,
      created_at: new Date().toISOString()
    };
    state.classes.push(newClass);
    persistState();
    notifySubscribers();

    // Persistance Cloud Supabase
    supabaseService.saveClass(newClass).catch(err => console.error('Cloud createClass error:', err));
    return newClass;
  },

  updateClass(id: string, name: string, enrollmentMode?: 'direct' | 'approval'): ClassRoom {
    const idx = state.classes.findIndex(c => c.id === id);
    if (idx === -1) throw new Error('Classe introuvable');
    state.classes[idx].name = name.trim();
    if (enrollmentMode) state.classes[idx].enrollment_mode = enrollmentMode;
    persistState();
    notifySubscribers();

    // Persistance Cloud Supabase
    supabaseService.saveClass(state.classes[idx]).catch(err => console.error('Cloud updateClass error:', err));
    return state.classes[idx];
  },

  async deleteClass(id: string): Promise<void> {
    // L'action historique « supprimer » devient un archivage non destructif.
    await supabaseService.deleteClass(id);
    const idx = state.classes.findIndex(item => item.id === id);
    if (idx !== -1) state.classes[idx] = { ...state.classes[idx], archived_at: new Date().toISOString() };
    persistState();
    notifySubscribers();
  },

  // =========================================================================
  // STUDENTS
  // =========================================================================
  getStudents(classId?: string, search?: string): Student[] {
    let list = [...state.students];
    if (classId) {
      list = list.filter(s => s.class_ids ? s.class_ids.includes(classId) : s.class_id === classId);
    }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(s => 
        s.first_name.toLowerCase().includes(q) ||
        s.last_name.toLowerCase().includes(q) ||
        s.email.includes(q) ||
        (s.student_number && s.student_number.toLowerCase().includes(q))
      );
    }
    return list.map(s => {
      const cls = state.classes.find(c => c.id === s.class_id);
      return { ...s, class_name: cls ? cls.name : 'Inconnue' };
    });
  },

  getStudentById(id: string): (Student & { evaluations: Evaluation[] }) | null {
    const student = state.students.find(s => s.id === id);
    if (!student) return null;
    const cls = state.classes.find(c => c.id === student.class_id);
    const evals = this.getEvaluations(undefined, undefined, id);
    return {
      ...student,
      class_name: cls ? cls.name : 'Inconnue',
      evaluations: evals
    };
  },

  getStudentByEmail(email: string): Student | null {
    const normalizedEmail = normalizeEmail(email);
    return state.students.find(student => normalizeEmail(student.email) === normalizedEmail) || null;
  },

  async createStudent(
    firstName: string,
    lastName: string,
    classId: string,
    email: string,
    studentNumber?: string,
    id?: string,
    avatarUrl?: string | null,
    gender: Student['gender'] = 'homme'
  ): Promise<Student> {
    const normalizedFirstName = normalizeFirstName(firstName);
    const normalizedLastName = normalizeLastName(lastName);
    if (!normalizedFirstName || !normalizedLastName || !classId) {
      throw new Error('Prénom, nom et classe sont obligatoires');
    }
    const normalizedEmail = normalizeEmail(email);
    if (!isValidEmail(normalizedEmail)) throw new Error('Une adresse e-mail valide est obligatoire.');
    if (state.students.some(student => normalizeEmail(student.email) === normalizedEmail)) {
      throw new Error('Cette adresse e-mail est déjà utilisée par un autre élève.');
    }
    const studentId = id || generateUUID();
    await supabaseService.assertStudentEmailAvailable(normalizedEmail, studentId);
    const newStudent: Student = {
      id: studentId,
      class_id: classId,
      class_ids: [classId],
      first_name: normalizedFirstName,
      last_name: normalizedLastName,
      gender,
      email: normalizedEmail,
      student_number: studentNumber?.trim() || null,
      avatar_url: avatarUrl || null,
      avatar: avatarUrl || undefined,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      validation_status: 'pending' // Nouveaux inscrits en attente de validation
    };
    await supabaseService.saveStudent(newStudent);
    state.students.push(newStudent);
    persistState();
    notifySubscribers();
    return newStudent;
  },

  async updateStudent(id: string, updates: Partial<Student>): Promise<Student> {
    const idx = state.students.findIndex(s => s.id === id);
    if (idx === -1) throw new Error('Élève introuvable');
    const normalizedEmail = normalizeEmail(updates.email ?? state.students[idx].email);
    if (!isValidEmail(normalizedEmail)) throw new Error('Une adresse e-mail valide est obligatoire.');
    if (state.students.some(student => student.id !== id && normalizeEmail(student.email) === normalizedEmail)) {
      throw new Error('Cette adresse e-mail est déjà utilisée par un autre élève.');
    }
    const updatedStudent = {
      ...state.students[idx],
      ...updates,
      class_ids: updates.class_id && updates.class_id !== state.students[idx].class_id
        ? Array.from(new Set([...(state.students[idx].class_ids || [state.students[idx].class_id]), updates.class_id]))
        : state.students[idx].class_ids,
      first_name: normalizeFirstName(updates.first_name ?? state.students[idx].first_name),
      last_name: normalizeLastName(updates.last_name ?? state.students[idx].last_name),
      email: normalizedEmail,
      updated_at: new Date().toISOString()
    };
    const currentUser = authService.getCurrentUser();
    if (currentUser?.role === 'student' && currentUser.student_id === id) {
      // Student self-service is restricted to editable profile fields in a dedicated RPC.
      await supabaseService.updateOwnStudentProfile(updatedStudent);
    } else {
      await supabaseService.assertStudentEmailAvailable(normalizedEmail, id);
      await supabaseService.saveStudent(updatedStudent);
    }
    state.students[idx] = updatedStudent;
    persistState();
    notifySubscribers();
    return updatedStudent;
  },

  async updateStudentValidationStatus(id: string, status: 'approved' | 'rejected' | 'pending'): Promise<Student> {
    const idx = state.students.findIndex(s => s.id === id);
    if (idx === -1) throw new Error('Élève introuvable');

    // 1. Mise à jour prioritaire en ligne directement dans la table Supabase
    if (supabaseService.isConfigured()) {
      await supabaseService.updateStudentValidationStatus(id, status);
    }

    const updatedStudent: Student = {
      ...state.students[idx],
      validation_status: status,
      updated_at: new Date().toISOString()
    };
    state.students[idx] = updatedStudent;
    persistState();
    notifySubscribers();
    return updatedStudent;
  },

  async bulkUpdateStudentValidationStatus(ids: string[], status: 'approved' | 'rejected' | 'pending'): Promise<number> {
    // 1. Mise à jour groupée en ligne directement dans Supabase
    if (supabaseService.isConfigured()) {
      await supabaseService.bulkUpdateStudentValidationStatus(ids, status);
    }

    let count = 0;
    for (const id of ids) {
      const idx = state.students.findIndex(s => s.id === id);
      if (idx !== -1) {
        state.students[idx] = {
          ...state.students[idx],
          validation_status: status,
          updated_at: new Date().toISOString()
        };
        count++;
      }
    }
    persistState();
    notifySubscribers();
    return count;
  },

  /**
   * Récupère la liste des élèves directement depuis la base Supabase en ligne
   */
  async syncStudentsFromCloud(): Promise<Student[]> {
    if (!supabaseService.isConfigured()) return state.students;
    try {
      const cloudStudents = await supabaseService.fetchStudentsDirect();
      // Une réponse vide est significative : elle doit remplacer l'état affiché,
      // et non laisser des données seed/locales à l'écran.
      state.students = cloudStudents;
      persistState();
      notifySubscribers();
      return state.students;
    } catch (err) {
      console.warn('Sync students from cloud error:', err);
      return state.students;
    }
  },

  async deleteStudent(id: string): Promise<void> {
    // Ne retirer les données locales qu’après réussite de la suppression cloud.
    await supabaseService.deleteStudent(id);
    state.students = state.students.filter(student => student.id !== id);
    authService.synchronizeStudentAccountsWithRoster(state.students, state.classes);
    state.evaluations = state.evaluations.filter(evaluation => evaluation.student_id !== id);
    state.passOrder = state.passOrder.filter(item => item.student_id !== id);
    state.quizSubmissions = (state.quizSubmissions || []).filter(submission => submission.student_id !== id);
    persistState();
    notifySubscribers();
  },

  async importStudents(rawList: Array<Record<string, any>>, defaultClassId?: string) {
    const imported: Student[] = [];
    const duplicates: Array<{ line: number; student: string }> = [];
    const errors: Array<{ line: number; reason: string }> = [];
    const seenEmails = new Set(state.students.map(student => normalizeEmail(student.email)));

    rawList.forEach((item, idx) => {
      const lineNum = idx + 1;
      const firstName = normalizeFirstName((item.prenom || item.first_name || item.Prenom || '').toString());
      const lastName = normalizeLastName((item.nom || item.last_name || item.Nom || '').toString());
      const email = normalizeEmail((item.email || item.courriel || item['e-mail'] || item.Email || '').toString());
      const studentNum = (item.numero || item.student_number || item.id || '').trim();

      let targetClassId = item.class_id || defaultClassId;
      if (!targetClassId && (item.classe || item.class_name)) {
        const cName = (item.classe || item.class_name).toLowerCase().trim();
        const foundClass = state.classes.find(c => 
          c.name.toLowerCase() === cName || c.name.toLowerCase().includes(cName)
        );
        if (foundClass) targetClassId = foundClass.id;
      }

      if (!firstName || !lastName) {
        errors.push({ line: lineNum, reason: 'Nom ou prénom manquant' });
        return;
      }

      if (!isValidEmail(email)) {
        errors.push({ line: lineNum, reason: 'Adresse e-mail manquante ou invalide' });
        return;
      }

      if (!targetClassId) {
        errors.push({ line: lineNum, reason: 'Classe non spécifiée ou introuvable' });
        return;
      }

      if (seenEmails.has(email)) {
        duplicates.push({ line: lineNum, student: email });
        return;
      }
      seenEmails.add(email);

      const newStudent: Student = {
        id: generateUUID(),
        class_id: targetClassId,
        first_name: firstName,
        last_name: lastName,
        email,
        student_number: studentNum || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        validation_status: 'pending' // Nouveaux inscrits en attente de validation par défaut
      };

      imported.push(newStudent);
    });

    await Promise.all(imported.map(student =>
      supabaseService.assertStudentEmailAvailable(student.email, student.id)
    ));
    await supabaseService.saveStudents(imported);
    state.students.push(...imported);
    persistState();
    notifySubscribers();

    return {
      total: rawList.length,
      importedCount: imported.length,
      duplicatesCount: duplicates.length,
      errorsCount: errors.length,
      imported,
      duplicates,
      errors
    };
  },

  // =========================================================================
  // EXAMS & RUBRICS
  // =========================================================================
  getExams(classId?: string): Exam[] {
    let list = [...state.exams];
    if (classId) {
      list = list.filter(e => e.is_global || (e.class_ids?.length ? e.class_ids.includes(classId) : e.class_id === classId));
    }
    return list.map(e => {
      const assignedNames = e.is_global ? ['Toutes les classes'] : (e.class_ids?.length ? e.class_ids : [e.class_id])
        .map(id => state.classes.find(c => c.id === id)?.name).filter(Boolean);
      const cls = state.classes.find(c => c.id === e.class_id);
      const rubrics = state.rubrics.filter(r => r.exam_id === e.id);
      const maxScore = rubrics.reduce((s, r) => s + (Number(r.points) || 1), 0);
      const evals = state.evaluations.filter(ev => ev.exam_id === e.id);
      return {
        ...e,
        class_name: e.is_global ? 'Toutes les classes' : (assignedNames.join(', ') || (cls ? cls.name : 'Inconnue')),
        rubrics,
        rubric_count: rubrics.length,
        max_score: maxScore,
        evaluations_count: evals.length
      };
    });
  },

  getExamById(id: string): Exam | null {
    const exam = state.exams.find(e => e.id === id);
    if (!exam) return null;
    const cls = state.classes.find(c => c.id === exam.class_id);
    const assignedNames = exam.is_global ? ['Toutes les classes'] : (exam.class_ids?.length ? exam.class_ids : [exam.class_id])
      .map(classId => state.classes.find(item => item.id === classId)?.name).filter(Boolean);
    const rubrics = state.rubrics
      .filter(r => r.exam_id === id)
      .sort((a, b) => a.position - b.position);
    const maxScore = rubrics.reduce((s, r) => s + (Number(r.points) || 1), 0);
    const evals = state.evaluations.filter(ev => ev.exam_id === id);

    return {
      ...exam,
      class_name: exam.is_global ? 'Toutes les classes' : (assignedNames.join(', ') || (cls ? cls.name : 'Inconnue')),
      rubrics,
      rubric_count: rubrics.length,
      max_score: maxScore,
      evaluations_count: evals.length
    };
  },

  async createExam(title: string, classId: string, description: string = '', examDate?: string, _legacyUseZebuTemplate = false, level?: Exam['level'], durationSeconds: number = 180, classIds: string[] = [classId], isGlobal = false): Promise<Exam> {
    const normalizedClassIds = Array.from(new Set(classIds.filter(id => state.classes.some(cls => cls.id === id))));
    if (!title.trim() || (!isGlobal && normalizedClassIds.length === 0)) throw new Error('Titre et au moins une classe obligatoires');
    const newExam: Exam = {
      id: generateUUID(),
      class_id: normalizedClassIds[0] || classId,
      class_ids: isGlobal ? [] : normalizedClassIds,
      is_global: isGlobal,
      title: title.trim(),
      description: description.trim(),
      level: level || null,
      exam_date: examDate || new Date().toISOString().split('T')[0],
      duration_seconds: normalizeOralExamDurationSeconds(durationSeconds),
      status: 'in_progress',
      created_at: new Date().toISOString()
    };

    // Un examen est volontairement créé sans grille implicite : les rubriques
    // sont définies explicitement par l'enseignant pour chaque sujet.
    await supabaseService.saveExam(newExam);
    state.exams.push(newExam);
    persistState();
    notifySubscribers();

    return this.getExamById(newExam.id)!;
  },

  async updateExam(id: string, updates: Partial<Exam>): Promise<Exam> {
    const idx = state.exams.findIndex(e => e.id === id);
    if (idx === -1) throw new Error('Examen introuvable');
    const updatedExam = { ...state.exams[idx], ...updates };
    if (updates.class_ids !== undefined) updatedExam.class_ids = Array.from(new Set(updates.class_ids));
    await supabaseService.saveExam(updatedExam);
    state.exams[idx] = updatedExam;
    persistState();
    notifySubscribers();
    return this.getExamById(id)!;
  },

  deleteExam(id: string) {
    state.exams = state.exams.filter(e => e.id !== id);
    state.rubrics = state.rubrics.filter(r => r.exam_id !== id);
    state.evaluations = state.evaluations.filter(ev => ev.exam_id !== id);
    state.passOrder = state.passOrder.filter(po => po.exam_id !== id);
    persistState();
    notifySubscribers();

    // Persistance Cloud Supabase
    supabaseService.deleteExam(id).catch(err => console.error('Cloud deleteExam error:', err));
  },

  async updateExamRubrics(examId: string, rubrics: Array<Partial<ExamRubric> & Pick<ExamRubric, 'title' | 'question' | 'example_sentence' | 'points'>>): Promise<ExamRubric[]> {
    if (!state.exams.some(exam => exam.id === examId)) throw new Error('Examen introuvable');

    const newRubrics: ExamRubric[] = rubrics.map((rubric, idx) => ({
      id: rubric.id && isUUID(rubric.id) ? rubric.id : generateUUID(),
      exam_id: examId,
      title: rubric.title.trim(),
      question: rubric.question.trim(),
      example_sentence: rubric.example_sentence.trim(),
      points: Number(rubric.points) || 1,
      position: Number(rubric.position) || idx + 1
    }));

    // La base est mise à jour avant l'état local : un échec cloud ne doit pas
    // être présenté comme une sauvegarde réussie.
    await supabaseService.saveRubrics(newRubrics, examId);
    state.rubrics = state.rubrics.filter(r => r.exam_id !== examId);
    state.rubrics.push(...newRubrics);
    persistState();
    notifySubscribers();
    return newRubrics;
  },

  // =========================================================================
  // EVALUATIONS
  // =========================================================================
  getEvaluations(examId?: string, classId?: string, studentId?: string): Evaluation[] {
    let list = [...state.evaluations];
    if (examId) list = list.filter(e => e.exam_id === examId);
    if (studentId) list = list.filter(e => e.student_id === studentId);

    const validList = list.filter(ev => state.students.some(s => s.id === ev.student_id));

    const enriched = validList.map(ev => {
      const student = state.students.find(s => s.id === ev.student_id)!;
      const exam = state.exams.find(e => e.id === ev.exam_id);
      const cls = exam ? state.classes.find(c => c.id === exam.class_id) : null;
      const rubrics = state.rubrics.filter(r => r.exam_id === ev.exam_id);
      const maxScore = rubrics.reduce((s, r) => s + (Number(r.points) || 1), 0);
      const validatedCount = ev.details ? ev.details.filter(d => d.is_validated).length : 0;

      return {
        ...ev,
        student_name: `${student.first_name} ${student.last_name}`,
        student_number: student.student_number || null,
        exam_title: exam ? exam.title : 'Examen inconnu',
        exam_date: exam ? exam.exam_date : '',
        class_name: cls ? cls.name : 'Inconnue',
        class_id: cls ? cls.id : undefined,
        max_score: maxScore,
        percentage: maxScore > 0 ? Math.round((ev.total_score / maxScore) * 100) : 0,
        validated_rubrics_count: validatedCount,
        total_rubrics_count: rubrics.length,
        max_duration_seconds: ev.max_duration_seconds || 180,
        duration_used_seconds: ev.duration_used_seconds !== undefined ? ev.duration_used_seconds : 0,
        timer_status: ev.timer_status || 'not_timed'
      };
    });

    if (classId) {
      return enriched.filter(e => e.class_id === classId);
    }
    return enriched;
  },

  async saveEvaluation(
    examId: string,
    studentId: string,
    validatedMap: Record<string, boolean>,
    timing?: { duration_used_seconds?: number; max_duration_seconds?: number; timer_status?: 'completed' | 'stopped_manually' | 'not_timed' },
    errorNotesMap?: Record<string, string>
  ): Promise<Evaluation> {
    const exam = state.exams.find(e => e.id === examId);
    if (!exam) throw new Error('Examen introuvable');
    const student = state.students.find(s => s.id === studentId);
    if (!student) throw new Error('Élève introuvable');

    const rubrics = state.rubrics.filter(r => r.exam_id === examId);
    if (rubrics.length === 0) {
      throw new Error('Aucun critère n’est configuré pour cet examen. Ajoutez et enregistrez la grille avant de noter un élève.');
    }

    let totalScore = 0;
    const details = rubrics.map(r => {
      const errorNote = errorNotesMap ? (errorNotesMap[r.id] || '').trim() : '';
      const hasError = errorNote.length > 0;
      const isValidated = hasError ? false : Boolean(validatedMap[r.id]);
      const pts = isValidated ? (Number(r.points) || 1) : 0;
      totalScore += pts;
      return {
        rubric_id: r.id,
        is_validated: isValidated,
        awarded_points: pts,
        error_note: hasError ? errorNote : undefined
      };
    });

    const now = new Date().toISOString();
    const existingIndex = state.evaluations.findIndex(
      e => e.exam_id === examId && e.student_id === studentId
    );
    const previous = existingIndex !== -1 ? state.evaluations[existingIndex] : undefined;
    const savedEval: Evaluation = {
      ...(previous || {}),
      id: previous && isUUID(previous.id) ? previous.id : generateUUID(),
      exam_id: examId,
      student_id: studentId,
      total_score: totalScore,
      status: 'completed',
      created_at: previous?.created_at || now,
      updated_at: now,
      details,
      max_duration_seconds: timing?.max_duration_seconds ?? previous?.max_duration_seconds ?? 180,
      duration_used_seconds: timing?.duration_used_seconds ?? previous?.duration_used_seconds ?? 0,
      timer_status: timing?.timer_status ?? previous?.timer_status ?? 'stopped_manually'
    };

    // Cloud persistence is mandatory and awaited. Do not update local state or
    // show a success state until the header AND every criterion are confirmed.
    await supabaseService.saveEvaluation(savedEval);

    if (existingIndex !== -1) {
      state.evaluations[existingIndex] = savedEval;
    } else {
      state.evaluations.push(savedEval);
    }

    const passOrderIdx = state.passOrder.findIndex(
      po => po.exam_id === examId && po.student_id === studentId
    );
    if (passOrderIdx !== -1) {
      state.passOrder[passOrderIdx] = { ...state.passOrder[passOrderIdx], status: 'completed' };
    }

    persistState();
    notifySubscribers();

    // Pass-order persistence is secondary; it must not invalidate a successfully
    // saved evaluation, but its failure remains visible in diagnostics.
    void supabaseService.savePassOrder(state.passOrder).catch(err => {
      console.error('Cloud savePassOrder error:', err);
    });

    return savedEval;
  },

  deleteEvaluation(id: string) {
    state.evaluations = state.evaluations.filter(e => e.id !== id);
    persistState();
    notifySubscribers();

    // Persistance Cloud Supabase
    supabaseService.deleteEvaluation(id).catch(err => console.error('Cloud deleteEvaluation error:', err));
  },

  // =========================================================================
  // PASS ORDER
  // =========================================================================
  getPassOrder(examId: string): PassOrderItem[] {
    const exam = state.exams.find(e => e.id === examId);
    if (!exam) return [];

    const classStudents = state.students.filter(s => s.class_ids ? s.class_ids.includes(exam.class_id) : s.class_id === exam.class_id);
    const classStudentIds = new Set(classStudents.map(s => s.id));

    let existingOrders = state.passOrder
      .filter(po => po.exam_id === examId && classStudentIds.has(po.student_id))
      .sort((a, b) => a.position - b.position);

    const orderedStudentIds = new Set(existingOrders.map(po => po.student_id));
    let hasChanges = false;

    classStudents.forEach((student) => {
      if (!orderedStudentIds.has(student.id)) {
        hasChanges = true;
        const isEval = state.evaluations.some(ev => ev.exam_id === examId && ev.student_id === student.id);
        const item: PassOrderItem = {
          id: generateUUID(),
          exam_id: examId,
          student_id: student.id,
          position: existingOrders.length + 1,
          status: isEval ? 'completed' : 'waiting'
        };
        existingOrders.push(item);
        orderedStudentIds.add(student.id);
      }
    });

    existingOrders.forEach((item, idx) => {
      if (item.position !== idx + 1) {
        item.position = idx + 1;
        hasChanges = true;
      }
      const evalObj = state.evaluations.find(ev => ev.exam_id === examId && ev.student_id === item.student_id);
      if (evalObj && item.status !== 'completed' && item.status !== 'absent') {
        item.status = 'completed';
        hasChanges = true;
      }
    });

    if (hasChanges || existingOrders.length !== state.passOrder.filter(po => po.exam_id === examId).length) {
      state.passOrder = [
        ...state.passOrder.filter(po => po.exam_id !== examId),
        ...existingOrders
      ];
      persistState();
      supabaseService.savePassOrder(state.passOrder).catch(console.error);
    }

    return existingOrders.map(po => {
      const student = state.students.find(s => s.id === po.student_id);
      const evalObj = state.evaluations.find(ev => ev.exam_id === examId && ev.student_id === po.student_id);
      return {
        ...po,
        student_name: student ? `${student.first_name} ${student.last_name}` : 'Élève',
        student_number: student?.student_number || null,
        is_evaluated: Boolean(evalObj),
        evaluation_score: evalObj ? evalObj.total_score : null
      };
    });
  },

  randomizePassOrder(examId: string): PassOrderItem[] {
    const exam = state.exams.find(e => e.id === examId);
    if (!exam) throw new Error('Examen introuvable');

    const classStudents = state.students.filter(s => s.class_ids ? s.class_ids.includes(exam.class_id) : s.class_id === exam.class_id);
    if (classStudents.length === 0) throw new Error('Aucun élève dans cette classe');

    // Fisher-Yates
    const shuffled = [...classStudents];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const previousOrders = [...state.passOrder.filter(po => po.exam_id === examId)];
    state.passOrder = state.passOrder.filter(po => po.exam_id !== examId);

    const newOrder: PassOrderItem[] = shuffled.map((student, idx) => {
      const evalObj = state.evaluations.find(ev => ev.exam_id === examId && ev.student_id === student.id);
      const prevPo = previousOrders.find(po => po.student_id === student.id);
      const item: PassOrderItem = {
        id: generateUUID(),
        exam_id: examId,
        student_id: student.id,
        position: idx + 1,
        status: evalObj ? 'completed' : (prevPo?.status === 'absent' ? 'absent' : 'waiting')
      };
      state.passOrder.push(item);
      return item;
    });

    persistState();
    notifySubscribers();

    supabaseService.savePassOrder(state.passOrder).catch(console.error);
    return this.getPassOrder(examId);
  },

  resetPassOrderToOriginal(examId: string): PassOrderItem[] {
    const exam = state.exams.find(e => e.id === examId);
    if (!exam) throw new Error('Examen introuvable');

    const classStudents = state.students.filter(s => s.class_ids ? s.class_ids.includes(exam.class_id) : s.class_id === exam.class_id);
    if (classStudents.length === 0) throw new Error('Aucun élève dans cette classe');

    // Réinitialiser selon l'ordre d'origine de la liste des élèves :
    // 1. Matricule numérique (ETU-001, ETU-002, 1, 2, etc.)
    // 2. Date de création (created_at) ou index dans la liste des élèves
    const sorted = [...classStudents].sort((a, b) => {
      if (a.student_number && b.student_number) {
        const numA = parseInt(a.student_number.replace(/\D/g, ''), 10);
        const numB = parseInt(b.student_number.replace(/\D/g, ''), 10);
        if (!isNaN(numA) && !isNaN(numB) && numA !== numB) {
          return numA - numB;
        }
        const cmp = a.student_number.localeCompare(b.student_number, undefined, { numeric: true });
        if (cmp !== 0) return cmp;
      }
      if (a.created_at && b.created_at && a.created_at !== b.created_at) {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      return state.students.indexOf(a) - state.students.indexOf(b);
    });

    const previousOrders = [...state.passOrder.filter(po => po.exam_id === examId)];
    state.passOrder = state.passOrder.filter(po => po.exam_id !== examId);

    const newOrder: PassOrderItem[] = sorted.map((student, idx) => {
      const evalObj = state.evaluations.find(ev => ev.exam_id === examId && ev.student_id === student.id);
      const prevPo = previousOrders.find(po => po.student_id === student.id);
      const item: PassOrderItem = {
        id: generateUUID(),
        exam_id: examId,
        student_id: student.id,
        position: idx + 1,
        status: evalObj ? 'completed' : (prevPo?.status === 'absent' ? 'absent' : 'waiting')
      };
      state.passOrder.push(item);
      return item;
    });

    persistState();
    notifySubscribers();

    supabaseService.savePassOrder(state.passOrder).catch(console.error);
    return this.getPassOrder(examId);
  },

  resetPassOrderToAlphabetical(examId: string): PassOrderItem[] {
    const exam = state.exams.find(e => e.id === examId);
    if (!exam) throw new Error('Examen introuvable');

    const classStudents = state.students.filter(s => s.class_ids ? s.class_ids.includes(exam.class_id) : s.class_id === exam.class_id);
    if (classStudents.length === 0) throw new Error('Aucun élève dans cette classe');

    // Tri alphabétique par Nom de famille puis Prénom
    const sorted = [...classStudents].sort((a, b) => {
      const cmp = a.last_name.localeCompare(b.last_name, 'fr', { sensitivity: 'base' });
      if (cmp !== 0) return cmp;
      return a.first_name.localeCompare(b.first_name, 'fr', { sensitivity: 'base' });
    });

    const previousOrders = [...state.passOrder.filter(po => po.exam_id === examId)];
    state.passOrder = state.passOrder.filter(po => po.exam_id !== examId);

    const newOrder: PassOrderItem[] = sorted.map((student, idx) => {
      const evalObj = state.evaluations.find(ev => ev.exam_id === examId && ev.student_id === student.id);
      const prevPo = previousOrders.find(po => po.student_id === student.id);
      const item: PassOrderItem = {
        id: generateUUID(),
        exam_id: examId,
        student_id: student.id,
        position: idx + 1,
        status: evalObj ? 'completed' : (prevPo?.status === 'absent' ? 'absent' : 'waiting')
      };
      state.passOrder.push(item);
      return item;
    });

    persistState();
    notifySubscribers();

    supabaseService.savePassOrder(state.passOrder).catch(console.error);
    return this.getPassOrder(examId);
  },

  resetStudentPassStatus(examId: string, studentId: string): void {
    const idx = state.passOrder.findIndex(po => po.exam_id === examId && po.student_id === studentId);
    if (idx !== -1) {
      state.passOrder[idx].status = 'waiting';
      // Supprimer l'évaluation existante pour cet élève afin de permettre une réévaluation propre
      state.evaluations = state.evaluations.filter(ev => !(ev.exam_id === examId && ev.student_id === studentId));
      persistState();
      notifySubscribers();
      supabaseService.savePassOrder(state.passOrder).catch(console.error);
      supabaseService.deleteEvaluationByExamAndStudent(examId, studentId).catch(console.error);
    }
  },

  updatePassOrderStatus(examId: string, studentId: string, status: 'waiting' | 'current' | 'completed' | 'absent') {
    const idx = state.passOrder.findIndex(po => po.exam_id === examId && po.student_id === studentId);
    if (idx !== -1) {
      state.passOrder[idx].status = status;
      if (status === 'waiting') {
        // En cas de réinitialisation en attente, supprimer l'ancienne note pour permettre de recommencer
        state.evaluations = state.evaluations.filter(ev => !(ev.exam_id === examId && ev.student_id === studentId));
      }
      persistState();
      notifySubscribers();
      supabaseService.savePassOrder(state.passOrder).catch(console.error);
      if (status === 'waiting') {
        supabaseService.deleteEvaluationByExamAndStudent(examId, studentId).catch(console.error);
      }
    }
  },

  resetAllPassOrderStatus(examId: string, clearEvaluations: boolean = true): PassOrderItem[] {
    state.passOrder.forEach(po => {
      if (po.exam_id === examId) {
        po.status = 'waiting';
      }
    });

    if (clearEvaluations) {
      const removedEvals = state.evaluations.filter(ev => ev.exam_id === examId);
      state.evaluations = state.evaluations.filter(ev => ev.exam_id !== examId);
      removedEvals.forEach(ev => {
        supabaseService.deleteEvaluation(ev.id).catch(console.error);
      });
    }

    persistState();
    notifySubscribers();
    supabaseService.savePassOrder(state.passOrder).catch(console.error);
    return this.getPassOrder(examId);
  },

  // =========================================================================
  // STATISTICS
  // =========================================================================
  getStatistics(examId: string): ExamStatistics | null {
    const exam = state.exams.find(e => e.id === examId);
    if (!exam) return null;

    const rubrics = state.rubrics
      .filter(r => r.exam_id === examId)
      .sort((a, b) => a.position - b.position);

    const maxScore = rubrics.reduce((s, r) => s + (Number(r.points) || 1), 0);
    const classStudents = state.students.filter(s => s.class_ids ? s.class_ids.includes(exam.class_id) : s.class_id === exam.class_id);
    const classStudentIds = new Set(classStudents.map(s => s.id));
    const totalStudents = classStudents.length;

    const evaluations = state.evaluations.filter(ev => 
      ev.exam_id === examId && classStudentIds.has(ev.student_id)
    );
    const evaluatedCount = Math.min(totalStudents, evaluations.length);
    const unevaluatedCount = Math.max(0, totalStudents - evaluatedCount);

    let classAverage = 0;
    let minScore = 0;
    let maxObtainedScore = 0;
    let successRate = 0;

    if (evaluatedCount > 0) {
      const scores = evaluations.map(e => Number(e.total_score));
      const totalPoints = scores.reduce((sum, s) => sum + s, 0);
      classAverage = Number((totalPoints / evaluatedCount).toFixed(2));
      minScore = Math.min(...scores);
      maxObtainedScore = Math.max(...scores);

      const passThreshold = maxScore * 0.5;
      const passedCount = scores.filter(s => s >= passThreshold).length;
      successRate = Number(((passedCount / evaluatedCount) * 100).toFixed(1));
    }

    const distribution = [
      { label: '0 - 2 pts', count: 0 },
      { label: '3 - 4 pts', count: 0 },
      { label: '5 - 6 pts', count: 0 },
      { label: '7 - 8 pts', count: 0 },
      { label: '9 - 10 pts', count: 0 }
    ];

    evaluations.forEach(ev => {
      const s = Number(ev.total_score);
      if (s <= 2) distribution[0].count++;
      else if (s <= 4) distribution[1].count++;
      else if (s <= 6) distribution[2].count++;
      else if (s <= 8) distribution[3].count++;
      else distribution[4].count++;
    });

    const scoreFreqMap: Record<number, number> = {};
    for (let i = 0; i <= maxScore; i++) scoreFreqMap[i] = 0;
    evaluations.forEach(ev => {
      const s = Math.round(Number(ev.total_score));
      if (scoreFreqMap[s] !== undefined) scoreFreqMap[s]++;
    });

    const rubricPerformance = rubrics.map(r => {
      let validated = 0;
      evaluations.forEach(ev => {
        const d = ev.details.find(det => det.rubric_id === r.id);
        if (d && d.is_validated) validated++;
      });
      const pct = evaluatedCount > 0 ? Number(((validated / evaluatedCount) * 100).toFixed(1)) : 0;
      return {
        rubric_id: r.id,
        position: r.position,
        title: r.title,
        question: r.question,
        validated_count: validated,
        success_rate: pct
      };
    });

    const classExams = state.exams.filter(e => e.class_id === exam.class_id);
    const comparisons = classExams.map(ex => {
      const evals = state.evaluations.filter(ev => ev.exam_id === ex.id);
      const avg = evals.length > 0 
        ? Number((evals.reduce((sum, e) => sum + Number(e.total_score), 0) / evals.length).toFixed(2))
        : 0;
      return {
        exam_id: ex.id,
        title: ex.title,
        date: ex.exam_date,
        evaluated_count: evals.length,
        average_score: avg
      };
    });

    return {
      exam_id: examId,
      exam_title: exam.title,
      max_score: maxScore,
      indicators: {
        total_students: totalStudents,
        evaluated_students: evaluatedCount,
        unevaluated_students: unevaluatedCount,
        class_average: classAverage,
        min_score: minScore,
        max_score: maxObtainedScore,
        success_rate: successRate
      },
      charts: {
        distribution,
        score_frequency: Object.keys(scoreFreqMap).map(k => ({ score: Number(k), count: scoreFreqMap[Number(k)] })),
        rubric_performance: rubricPerformance,
        class_exams_comparison: comparisons
      }
    };
  },

  // =========================================================================
  // QUIZZES & ÉVALUATIONS JOURNALIÈRES (ESAME)
  // =========================================================================

  getQuizzes(classId?: string | string[]): Quiz[] {
    this.checkAndApplyExpiredQuizzes();
    let list = state.quizzes || [];
    if (classId !== undefined) {
      const requestedClassIds = Array.isArray(classId) ? classId : [classId];
      list = requestedClassIds.length === 0 ? [] : list.filter(q => {
        const classIds = q.class_ids || [q.class_id];
        return requestedClassIds.some(id => classIds.includes(id));
      });
    }
    return list.map(q => {
      // For display, show the first class name (or we could show all)
      const classIds = q.class_ids || [q.class_id];
      const firstClassId = classIds[0];
      const cls = state.classes.find(c => c.id === firstClassId);
      return {
        ...q,
        class_name: cls ? cls.name : 'Classe'
      };
    });
  },

  getQuizById(id: string): Quiz | null {
    this.checkAndApplyExpiredQuizzes();
    let q = (state.quizzes || []).find(x => x.id === id);
    if (!q) {
      if (id === 'quiz_verbes_trous_demo' || id.includes('verbes_trous')) {
        q = {
          id: 'quiz_verbes_trous_demo',
          title: 'Esercizio 6 – Verbi riflessivi e presente indicativo',
          description: 'Banque de verbes et conjugaison',
          category: 'Conjugaison',
          class_id: state.classes?.[0]?.id || 'class-1',
          class_ids: [state.classes?.[0]?.id || 'class-1'],
          class_name: state.classes?.[0]?.name || 'Club-Espresso',
          created_at: new Date().toISOString(),
          duration_minutes: 5,
          status: 'launched',
          launched_at: new Date().toISOString(),
          questions: [
            {
              id: 'vt-demo-1',
              type: 'verbes_trous',
              question: 'Esercizio 6 – Verbi riflessivi e presente',
              points: 15,
              points_par_phrase: 3,
              verbes_trous: {
                titre: 'Esercizio 6 – Verbi riflessivi e presente indicativo',
                consigne: 'Choisissez le verbe qui convient dans la banque, puis conjuguez-le au présent de l’indicatif.',
                points_par_phrase: 3,
                banque: ['divertirsi', 'chiamarsi', 'dire', 'addormentarsi', 'bere'],
                phrases: [
                  { id: 1, debut: 'Quando sono molto stanco, io ', fin: ' subito.', verbe: 'addormentarsi', reponses: ['mi addormento'] },
                  { id: 2, debut: 'Le mie amiche ', fin: ' sempre molto alle feste.', verbe: 'divertirsi', reponses: ['si divertono'] },
                  { id: 3, debut: 'Voi due ', fin: ' Esposito, vero?', verbe: 'chiamarsi', reponses: ['vi chiamate'] },
                  { id: 4, debut: 'Noi ', fin: ' troppo caffè la mattina.', verbe: 'bere', reponses: ['beviamo'] },
                  { id: 5, debut: 'Tu non ', fin: ' mai la verità!', verbe: 'dire', reponses: ['dici'] }
                ]
              },
              correct_answer: ''
            }
          ],
          total_points: 15
        };
        if (!state.quizzes) state.quizzes = [];
        state.quizzes.push(q);
      } else if (id === 'quiz_mots_trous_demo' || id.includes('mots_trous')) {
        q = {
          id: 'quiz_mots_trous_demo',
          title: 'Démo – Mots à trous avec banque',
          description: 'Glisser-déposer de mots depuis une banque',
          category: 'Vocabulaire',
          class_id: state.classes?.[0]?.id || 'class-1',
          class_ids: [state.classes?.[0]?.id || 'class-1'],
          class_name: state.classes?.[0]?.name || 'Club-Espresso',
          created_at: new Date().toISOString(),
          duration_minutes: 5,
          status: 'launched',
          launched_at: new Date().toISOString(),
          questions: [
            {
              id: 'mt-demo-1',
              type: 'mots_trous',
              question: 'Démo – Mots à trous avec banque',
              points: 3,
              time_limit_seconds: 32,
              mots_trous: {
                titre: 'Al bar in Italia',
                consigne: 'Glissez-déposez chaque mot dans le trou de la phrase qui lui correspond.',
                points_par_phrase: 1,
                banque: ['caffè', 'cornetto', 'succo', 'tè'],
                phrases: [
                  { id: 1, debut: 'La mattina bevo un ', fin: ' caldo.', mot: 'caffè' },
                  { id: 2, debut: 'Mangio un ', fin: ' alla crema.', mot: 'cornetto' },
                  { id: 3, debut: 'Preferisco un ', fin: " d'arancia.", mot: 'succo' }
                ]
              },
              correct_answer: ''
            }
          ],
          total_points: 3
        };
        if (!state.quizzes) state.quizzes = [];
        state.quizzes.push(q);
      } else {
        return null;
      }
    }
    // For display, show the first class name (or we could show all)
    const classIds = q.class_ids || [q.class_id];
    const firstClassId = classIds[0];
    const cls = state.classes.find(c => c.id === firstClassId);
    return {
      ...q,
      class_name: cls ? cls.name : 'Classe'
    };
  },

  getPublicQuiz(publicIdOrId: string): Quiz | null {
    this.checkAndApplyExpiredQuizzes();
    const clean = (publicIdOrId || '').trim();
    if (!clean) return null;

    // Chercher par public_id exact ou id exact parmi les quiz explicitement publics
    let q = (state.quizzes || []).find(x => 
      (x.public_id === clean || x.id === clean) && Boolean(x.is_public)
    );

    // Si non trouvé avec is_public strict, chercher par ID/public_id exact (au cas où l'état synchro met du temps)
    if (!q) {
      q = (state.quizzes || []).find(x => x.public_id === clean || x.id === clean);
    }

    if (!q) return null;

    const classIds = q.class_ids || [q.class_id];
    const firstClassId = classIds[0];
    const cls = state.classes.find(c => c.id === firstClassId);
    return {
      ...q,
      is_public: true,
      class_name: cls ? cls.name : 'Classe'
    };
  },

  async createQuiz(data: {
    title: string;
    description?: string;
    category?: QuizCategory;
    level?: Quiz['level'];
    class_id: string;
    class_ids?: string[];
    duration_minutes: number;
    questions: QuizQuestion[];
    is_public?: boolean;
  }): Promise<Quiz> {
    const normalizedQuestions = (data.questions || []).map(question => {
      const expectedAnswers = getQuestionExpectedAnswers(question);
      let pts = Number(question.points) || 1;
      if (question.type === 'text' && expectedAnswers.length > 1 && pts <= 1) {
        pts = expectedAnswers.length;
      }
      return {
        ...question,
        points: pts,
        time_limit_seconds: getQuestionTimeSeconds(question)
      };
    });
    const totalTimeSeconds = normalizedQuestions.reduce((total, question) => total + getQuestionTimeSeconds(question), 0);
    const totalPoints = normalizedQuestions.reduce((acc, curr) => acc + (Number(curr.points) || 0), 0) || 20;
    const cls = state.classes.find(c => c.id === data.class_id);

    // Handle class_ids for backward compatibility
    const finalClassIds = data.class_ids || [data.class_id];

    const newQuiz: Quiz = {
      id: generateUUID(),
      public_id: data.is_public ? generateUUID() : undefined,
      is_public: data.is_public ?? false,
      category: data.category || 'Autre',
      level: data.level || null,
      title: data.title.trim(),
      description: data.description?.trim(),
      class_id: data.class_id, // Keep for backward compatibility (first class)
      class_ids: finalClassIds,
      class_name: cls ? cls.name : 'Classe',
      created_at: new Date().toISOString(),
      duration_minutes: normalizedQuestions.length
        ? Math.max(1, Math.ceil(totalTimeSeconds / 60))
        : Number(data.duration_minutes) || 10,
      status: 'draft',
      attendance_mode: data.is_public ? 'legacy' : 'strict_presence',
      presence_window_seconds: 10,
      questions: normalizedQuestions,
      total_points: totalPoints
    };

    // Persist first: a quiz is not considered created until Supabase confirms it.
    // This also preserves the server-side class/role checks; no optimistic local
    // success is shown when the authenticated write is rejected.
    await supabaseService.saveQuiz(newQuiz);
    if (!state.quizzes) state.quizzes = [];
    state.quizzes.unshift(newQuiz);
    persistState();
    notifySubscribers();
    return newQuiz;
  },

  async updateQuiz(id: string, updates: Partial<Quiz>): Promise<Quiz> {
    if (!state.quizzes) state.quizzes = [];
    const idx = state.quizzes.findIndex(q => q.id === id);
    if (idx === -1) throw new Error('Quiz introuvable');

    const normalizedUpdates: Partial<Quiz> = { ...updates };
    // Handle public_id generation when is_public is set to true.
    if (normalizedUpdates.is_public === true && (!state.quizzes[idx].public_id || state.quizzes[idx].public_id === '')) {
      normalizedUpdates.public_id = generateUUID();
    }
    // Handle public_id removal when is_public is set to false.
    if (normalizedUpdates.is_public === false) {
      normalizedUpdates.public_id = undefined;
    }

    // Handle class_ids updates for backward compatibility.
    if (normalizedUpdates.class_ids !== undefined) {
      if (normalizedUpdates.class_ids.length > 0) {
        normalizedUpdates.class_id = normalizedUpdates.class_ids[0];
        const firstClass = state.classes.find(c => c.id === normalizedUpdates.class_ids?.[0]);
        if (firstClass) normalizedUpdates.class_name = firstClass.name;
      } else {
        normalizedUpdates.class_id = '';
        normalizedUpdates.class_name = '';
      }
    }

    const normalizedQuestions = normalizedUpdates.questions?.map(question => {
      const expectedAnswers = getQuestionExpectedAnswers(question);
      let pts = Number(question.points) || 1;
      if (question.type === 'text' && expectedAnswers.length > 1 && pts <= 1) {
        pts = expectedAnswers.length;
      }
      return {
        ...question,
        points: pts,
        time_limit_seconds: getQuestionTimeSeconds(question)
      };
    });
    const totalTimeSeconds = normalizedQuestions?.reduce((total, question) => total + getQuestionTimeSeconds(question), 0) || 0;
    const totalPoints = normalizedQuestions
      ? normalizedQuestions.reduce((acc, curr) => acc + (Number(curr.points) || 0), 0)
      : state.quizzes[idx].total_points;

    state.quizzes[idx] = {
      ...state.quizzes[idx],
      ...normalizedUpdates,
      ...(normalizedQuestions ? {
        questions: normalizedQuestions,
        duration_minutes: Math.max(1, Math.ceil(totalTimeSeconds / 60))
      } : {}),
      total_points: totalPoints || state.quizzes[idx].total_points
    };

    const updatedQuiz = state.quizzes[idx];
    // Do not mutate the in-memory catalogue until the server accepts the write.
    // Restore the previous value if Supabase rejects the update.
    state.quizzes[idx] = { ...state.quizzes[idx], ...normalizedUpdates };
    const candidate = {
      ...state.quizzes[idx],
      ...(normalizedQuestions ? {
        questions: normalizedQuestions,
        duration_minutes: Math.max(1, Math.ceil(totalTimeSeconds / 60))
      } : {}),
      total_points: totalPoints || state.quizzes[idx].total_points
    };
    state.quizzes[idx] = updatedQuiz;
    await supabaseService.saveQuiz(candidate);
    state.quizzes[idx] = candidate;
    persistState();
    notifySubscribers();
    return candidate;
  },

  deleteQuiz(id: string): void {
    if (!state.quizzes) return;
    supabaseService.deleteQuiz(id).catch(err => console.error('Cloud deleteQuiz error:', err));
    state.quizzes = state.quizzes.filter(q => q.id !== id);
    if (state.quizSubmissions) {
      state.quizSubmissions = state.quizSubmissions.filter(sub => sub.quiz_id !== id);
    }
    persistState();
    notifySubscribers();
  },

  /**
   * Lance le quiz pour les classes ciblées.
   * Tous les quiz restent accessibles jusqu'à leur clôture manuelle.
   */
  async launchQuiz(id: string): Promise<Quiz> {
    const idx = (state.quizzes || []).findIndex(q => q.id === id);
    if (idx === -1) throw new Error('Quiz introuvable');

    const quizBeforeLaunch = state.quizzes[idx];
    // A launch must never proceed with a quiz that failed to persist.
    await supabaseService.saveQuiz(quizBeforeLaunch);
    // Les nouveaux quiz privés utilisent le parcours présence strict. Les quiz
    // historiques/publics restent sur le RPC legacy sans réinterprétation.
    if (quizBeforeLaunch.attendance_mode === 'strict_presence' && !quizBeforeLaunch.is_public) {
      await supabaseService.launchQuizWithPresence(id);
    } else {
      await supabaseService.launchQuizAtomically(id);
    }

    // Le service local reflète le même état que la transaction distante.
    if (state.quizSubmissions && quizBeforeLaunch.attendance_mode !== 'strict_presence') {
      state.quizSubmissions = state.quizSubmissions.filter(sub => !(sub.quiz_id === id && sub.status === 'missed'));
    }

    const now = new Date();

    state.quizzes[idx] = {
      ...state.quizzes[idx],
      status: 'launched',
      launched_at: now.toISOString(),
      expires_at: undefined
    };

    persistState();
    notifySubscribers();
    return state.quizzes[idx];
  },

  async closeQuiz(id: string): Promise<Quiz> {
    const idx = (state.quizzes || []).findIndex(q => q.id === id);
    if (idx === -1) throw new Error('Quiz introuvable');

    const quizToClose = state.quizzes[idx];
    if (supabaseService.isConfigured()) {
      try {
        await supabaseService.saveQuiz(quizToClose);
      } catch (err) {
        console.error('Auto-save quiz before close error:', err);
      }
    }

    const authoritativeSubmissions = quizToClose.attendance_mode === 'strict_presence' && !quizToClose.is_public
      ? await supabaseService.closeQuizWithPresence(id)
      : await supabaseService.closeQuizAtomically(id);

    state.quizzes[idx] = {
      ...state.quizzes[idx],
      status: 'closed'
    };

    if (authoritativeSubmissions) {
      state.quizSubmissions = [
        ...authoritativeSubmissions,
        ...(state.quizSubmissions || []).filter(sub => sub.quiz_id !== id)
      ];
    } else {
      // Mode local sans Supabase.
      this.applyZeroForMissedStudents(state.quizzes[idx]);
    }

    persistState();
    notifySubscribers();
    return state.quizzes[idx];
  },

  /** Les anciennes échéances sont ignorées : seul closeQuiz clôt un quiz lancé. */
  checkAndApplyExpiredQuizzes(): void {
    // Conservée pour compatibilité avec les appelants existants; aucun quiz
    // ne s'expire automatiquement, que le quiz soit public ou privé.
  },

  applyZeroForMissedStudents(quiz: Quiz): void {
    if (!state.quizSubmissions) state.quizSubmissions = [];

    // Get all class IDs for this quiz (supporting both class_ids array and backward compatibility)
    const classIds = quiz.class_ids || [quiz.class_id];

    // Get all students who belong to any of the quiz's classes
    const classStudents = state.students.filter(s => classIds.includes(s.class_id));
    const existingStudentIds = new Set(
      state.quizSubmissions.filter(sub => sub.quiz_id === quiz.id).map(sub => sub.student_id)
    );

    const now = new Date().toISOString();
    const today = now.split('T')[0];

    classStudents.forEach(st => {
      if (!existingStudentIds.has(st.id)) {
        // À la clôture, l'élève qui n'a pas composé reçoit la note de 0 / 20.
        const studentClass = state.classes.find(c => c.id === st.class_id);
        const zeroSubmission: QuizSubmission = {
          id: `sub_missed_${quiz.id}_${st.id}`,
          quiz_id: quiz.id,
          quiz_title: quiz.title,
          student_id: st.id,
          student_name: `${st.first_name} ${st.last_name}`,
          student_number: st.student_number || '1',
          class_id: st.class_id,
          class_name: studentClass ? studentClass.name : 'Classe inconnue',
          started_at: quiz.launched_at || now,
          submitted_at: now,
          answers: {},
          score: 0,
          max_score: quiz.total_points || 20,
          score_20: 0,
          status: 'missed',
          date: today,
          feedback: {}
        };
        state.quizSubmissions.push(zeroSubmission);
        supabaseService.saveQuizSubmission(zeroSubmission)
          .catch(err => console.error('Cloud save missed quiz submission error:', err));
      }
    });
  },

  /**
   * Soumission et correction automatique d'un quiz
   */
  async submitQuiz(
    quizId: string,
    studentId: string,
    studentName: string,
    studentNumber: string | null | undefined,
    classId: string,
    answers: Record<string, string>,
    isTimeout = false,
    retryGrantId?: string,
    allowAuthorizedRetry = false,
    launchId?: string
  ): Promise<QuizSubmission> {
    const quiz = this.getQuizById(quizId);
    if (!quiz) throw new Error('Quiz introuvable');

    if (!state.quizSubmissions) state.quizSubmissions = [];

    // Vérifier si l'élève appartient à l'une des classes du quiz
    const classIds = quiz.class_ids || [quiz.class_id];
    const student = state.students.find(s => s.id === studentId);
    if (!student) {
      throw new Error('Élève introuvable');
    }

    // Vérifier si l'élève appartient à au moins une des classes du quiz
    const isStudentInQuizClass = classIds.some(classId => student.class_id === classId);
    if (!isStudentInQuizClass) {
      throw new Error('Vous n\'êtes pas autorisé à passer ce quiz car vous n\'êtes pas inscrit dans une des classes concernées.');
    }

    // Vérifier si l'élève a déjà soumis ce quiz
    const existingIdx = state.quizSubmissions.findIndex(s => {
      return s.quiz_id === quizId && Boolean(studentId) && s.student_id === studentId;
    });

    if (!canSubmitQuizAttempt(existingIdx !== -1, Boolean(retryGrantId), allowAuthorizedRetry)) {
      throw new Error("Vous avez déjà soumis ce quiz et il est définitivement verrouillé.");
    }

    let rawScore = 0;
    const feedback: Record<string, { correct: boolean; points: number; maxPoints: number; expected: string; studentAnswer: string; explanation?: string }> = {};

    quiz.questions.forEach(q => {
      const studentAns = (answers[q.id] || '').trim();
      const pointsInfo = calculateQuestionPointsEarned(q, studentAns);
      const awarded = pointsInfo.awardedPoints;
      rawScore += awarded;
      feedback[q.id] = {
        correct: pointsInfo.isFullyCorrect,
        points: awarded,
        maxPoints: pointsInfo.maxPoints,
        explanation: q.explanation,
        expected: q.type === 'reorder'
          ? formatCorrectReorderAnswer(q)
          : q.type === 'text'
          ? formatCorrectTextAnswerForDisplay(q)
          : q.type === 'verbes_trous' && q.verbes_trous
          ? q.verbes_trous.phrases.map((phrase) => (phrase.verbe || '') + ' → ' + (phrase.reponses || []).join(' / ')).join(' · ')
          : q.type === 'mots_trous' && q.mots_trous
          ? formatCorrectMotsTrousForDisplay(q.mots_trous)
          : (q.correct_answer || ''),
        studentAnswer: q.type === 'reorder'
          ? formatReorderAnswer(q, studentAns)
          : q.type === 'text'
          ? formatTextAnswerForDisplay(q, studentAns)
          : q.type === 'verbes_trous' && q.verbes_trous
          ? q.verbes_trous.phrases.map((phrase) => { const response = parseVerbesTrousAnswers(studentAns)[String(phrase.id)]; return (response?.verbe_choisi || '—') + ' → ' + (response?.texte_saisi || '—'); }).join(' · ')
          : q.type === 'mots_trous' && q.mots_trous
          ? formatMotsTrousAnswerForDisplay(q.mots_trous, studentAns)
          : studentAns
      };
    });

    const maxScore = quiz.total_points || 20;
    // Une expiration clôt le quiz, mais ne doit pas annuler les points déjà gagnés.
    // Les questions restées vides sont déjà notées zéro par la correction question par question.
    const finalScore = rawScore;
    const score20 = maxScore > 0 ? Number(((rawScore / maxScore) * 20).toFixed(1)) : 0;
    const now = new Date().toISOString();
    const today = now.split('T')[0];

    // Déterminer la classe de l'élève pour l'enregistrement dans la soumission
    const studentClass = state.classes.find(c => c.id === student.class_id);

    const submission: QuizSubmission = {
      id: generateUUID(),
      quiz_id: quizId,
      quiz_title: quiz.title,
      student_id: studentId,
      student_name: studentName,
      student_number: studentNumber || '1',
      class_id: student.class_id,
      class_name: studentClass ? studentClass.name : 'Classe inconnue',
      started_at: now,
      submitted_at: now,
      answers,
      questions_snapshot: JSON.parse(JSON.stringify(quiz.questions || [])),
      launch_id: launchId,
      score: finalScore,
      max_score: maxScore,
      score_20: score20,
      status: isTimeout ? 'timeout' : 'completed',
      feedback,
      date: today,
      attempt_number: existingIdx === -1 ? 1 : Math.max(...state.quizSubmissions.filter(s => s.quiz_id === quizId && s.student_id === studentId).map(s => s.attempt_number || 1), 0) + 1,
      retry_grant_id: retryGrantId,
      attendance_status: existingIdx !== -1 ? (state.quizSubmissions[existingIdx].attendance_status || 'present') : 'present',
      is_counted: true
    };

    // En cloud, la remise verrouille la même ligne quiz que la clôture.
    // Une seule des deux opérations gagne la course; une note réelle ne peut
    // pas être remplacée par un résultat manqué.
    const usesPresenceSubmission = (quiz.attendance_mode === 'strict_presence' && !quiz.is_public) || allowAuthorizedRetry;
    if (usesPresenceSubmission && !launchId && supabaseService.isConfigured()) {
      throw new Error('Le lancement du quiz n’est pas identifié. Rechargez le quiz avant de soumettre.');
    }
    const serverSubmission = usesPresenceSubmission
      ? await supabaseService.submitQuizPresenceSubmission(submission)
      : await supabaseService.submitQuizSubmissionAtomically(submission);
    logGradingDiagnostic({
      module: 'quiz',
      quizId,
      studentId,
      submittedAnswers: answers,
      gradingResult: serverSubmission || submission
    });

    if (serverSubmission) {
      // L'état local reflète la note et le statut de meilleure tentative calculés par PostgreSQL.
      Object.assign(submission, serverSubmission);
    } else {
      await supabaseService.saveQuizSubmission(submission);
    }

    // Réconcilier l'état local avec la note de référence renvoyée par le serveur.
    // L'historique des tentatives est conservé, une seule est comptabilisée.
    const sameStudentAttempts = [
      ...state.quizSubmissions.filter(s => s.quiz_id === quizId && s.student_id === studentId && s.id !== submission.id),
      submission
    ];
    const reconciledAttempts = markBestQuizAttempt(sameStudentAttempts);
    reconciledAttempts.forEach(attempt => {
      const stored = state.quizSubmissions.find(s => s.id === attempt.id);
      if (stored) stored.is_counted = attempt.is_counted;
      if (attempt.id === submission.id) submission.is_counted = attempt.is_counted;
    });

    if (existingIdx !== -1 && (retryGrantId || allowAuthorizedRetry)) {
      state.quizSubmissions.unshift(submission);
    } else if (existingIdx !== -1) {
      state.quizSubmissions[existingIdx] = submission;
    } else {
      state.quizSubmissions.unshift(submission);
    }

    persistState();
    notifySubscribers();
    return submission;
  },

  async reviewQuizSubmission(
    submissionId: string,
    questionScores: Record<string, number>,
    questionComments: Record<string, string>,
    generalComment: string
  ): Promise<QuizSubmission> {
    const existing = (state.quizSubmissions || []).find(item => item.id === submissionId);
    if (!existing) throw new Error('Copie introuvable dans les résultats chargés.');
    // La base valide le rôle professeur, les identifiants de questions et les plafonds.
    const reviewed = await supabaseService.reviewQuizSubmission(
      submissionId,
      questionScores,
      questionComments,
      generalComment
    );
    const sameStudentAttempts = (state.quizSubmissions || []).filter(item =>
      item.quiz_id === reviewed.quiz_id && item.student_id === reviewed.student_id
    );
    const updatedAttempts = sameStudentAttempts.map(item => item.id === reviewed.id ? reviewed : item);
    markBestQuizAttempt(updatedAttempts).forEach(attempt => {
      const stored = state.quizSubmissions.find(item => item.id === attempt.id);
      if (stored) stored.is_counted = attempt.is_counted;
      if (attempt.id === reviewed.id) reviewed.is_counted = attempt.is_counted;
    });
    const index = state.quizSubmissions.findIndex(item => item.id === reviewed.id);
    if (index >= 0) state.quizSubmissions[index] = reviewed;
    persistState();
    notifySubscribers();
    return reviewed;
  },

  getQuizSubmissions(quizId?: string): QuizSubmission[] {
    this.checkAndApplyExpiredQuizzes();
    let list = state.quizSubmissions || [];
    if (quizId) {
      list = list.filter(s => s.quiz_id === quizId);
    }
    return list;
  },

  getStudentSubmissions(studentId: string, _studentName?: string, _studentNumber?: string, classId?: string): QuizSubmission[] {
    this.checkAndApplyExpiredQuizzes();
    const studentExists = (state.students || []).some(s => s.id === studentId);
    if (!studentExists && (state.students || []).length > 0) return [];
    const cleanId = (studentId || '').toLowerCase();

    return (state.quizSubmissions || []).filter(s => {
      const sId = (s.student_id || '').toLowerCase();
      if (classId && s.class_id !== classId) return false;
      return Boolean(cleanId && sId === cleanId);
    });
  },

  /**
   * Calcule la note journalière en pondérant chaque quiz selon son barème.
   * Filtre strictement pour n'inclure que les élèves actifs non supprimés.
   */
  getDailyGrades(classId?: string, targetDate?: string): DailyGrade[] {
    this.checkAndApplyExpiredQuizzes();
    const activeStudentIds = new Set((state.students || []).map(s => s.id));
    let submissions = (state.quizSubmissions || []).filter(s => {
      if (activeStudentIds.size > 0 && !activeStudentIds.has(s.student_id)) return false;
      return true;
    });

    if (classId) {
      submissions = submissions.filter(s => s.class_id === classId);
    }
    if (targetDate) {
      submissions = submissions.filter(s => s.date === targetDate);
    }

    // Grouper par student_id + date
    const groups: Record<string, QuizSubmission[]> = {};
    submissions.forEach(sub => {
      const key = `${sub.student_id}_${sub.date}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(sub);
    });

    const result: DailyGrade[] = [];
    Object.keys(groups).forEach(key => {
      const grouped = groups[key];
      const bestByQuiz = new Map<string, QuizSubmission>();
      grouped.forEach(sub => {
        if (!isCountedQuizSubmission(sub)) return;
        const current = bestByQuiz.get(sub.quiz_id);
        if (!current || sub.score_20 > current.score_20 || (sub.score_20 === current.score_20 && (sub.attempt_number || 1) > (current.attempt_number || 1))) bestByQuiz.set(sub.quiz_id, sub);
      });
      const subs = [...bestByQuiz.values()];
      if (subs.length === 0) return;
      const first = subs[0];
      const totalScore = subs.reduce((acc, curr) => acc + curr.score, 0);
      const totalPossible = subs.reduce((acc, curr) => acc + curr.max_score, 0);
      const avg = totalPossible > 0 ? Number(((totalScore / totalPossible) * 20).toFixed(2)) : 0;

      result.push({
        student_id: first.student_id,
        student_name: first.student_name,
        student_number: first.student_number,
        class_id: first.class_id,
        class_name: first.class_name,
        date: first.date,
        quizzes_count: subs.length,
        average_score_20: avg,
        submissions: subs
      });
    });

    return result.sort((a, b) => b.date.localeCompare(a.date));
  },

  getStudentDailyGrades(studentId: string): DailyGrade[] {
    this.checkAndApplyExpiredQuizzes();
    const studentExists = (state.students || []).some(s => s.id === studentId);
    if (!studentExists && (state.students || []).length > 0) return [];
    const submissions = (state.quizSubmissions || []).filter(s => s.student_id === studentId);

    const groups: Record<string, QuizSubmission[]> = {};
    submissions.forEach(sub => {
      if (!groups[sub.date]) groups[sub.date] = [];
      groups[sub.date].push(sub);
    });

    const result: DailyGrade[] = [];
    Object.keys(groups).forEach(date => {
      const grouped = groups[date];
      const bestByQuiz = new Map<string, QuizSubmission>();
      grouped.forEach(sub => {
        if (!isCountedQuizSubmission(sub)) return;
        const current = bestByQuiz.get(sub.quiz_id);
        if (!current || sub.score_20 > current.score_20 || (sub.score_20 === current.score_20 && (sub.attempt_number || 1) > (current.attempt_number || 1))) bestByQuiz.set(sub.quiz_id, sub);
      });
      const subs = [...bestByQuiz.values()];
      if (subs.length === 0) return;
      const first = subs[0];
      const totalScore = subs.reduce((acc, curr) => acc + curr.score, 0);
      const totalPossible = subs.reduce((acc, curr) => acc + curr.max_score, 0);
      const avg = totalPossible > 0 ? Number(((totalScore / totalPossible) * 20).toFixed(2)) : 0;

      result.push({
        student_id: studentId,
        student_name: first.student_name,
        student_number: first.student_number,
        class_id: first.class_id,
        class_name: first.class_name,
        date,
        quizzes_count: subs.length,
        average_score_20: avg,
        submissions: subs
      });
    });

    return result.sort((a, b) => b.date.localeCompare(a.date));
  }
};
