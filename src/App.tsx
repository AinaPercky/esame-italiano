/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './views/DashboardView';
import { ClassesView } from './views/ClassesView';
import { StudentsView } from './views/StudentsView';
import { ClassEnrollmentsView } from './views/ClassEnrollmentsView';
import { ExamsView } from './views/ExamsView';
import { WrittenExamsView } from './views/WrittenExamsView';
import { OralEvaluationView } from './views/OralEvaluationView';
import { PassOrderView } from './views/PassOrderView';
import { ResultsView } from './views/ResultsView';
import { QRCodePortalView } from './views/QRCodePortalView';
import { SettingsView } from './views/SettingsView';
import { StaffManagementView } from './views/StaffManagementView';
import { LoginView } from './views/LoginView';
import { StudentPublicReportView } from './views/StudentPublicReportView';
import { QuizzesAdminView } from './views/QuizzesAdminView';
import { ExercisesAdminView } from './views/ExercisesAdminView';
import { PublicQuizView } from './views/PublicQuizView';
import { StudentSpaceView } from './views/StudentSpaceView';
import { StudentPasswordRecovery } from './components/StudentPasswordRecovery';
import { LessonsAdminView } from './views/LessonsAdminView';
import { PedagogicalLibraryView } from './views/PedagogicalLibraryView';
import { PedagogicalRegistryView } from './views/PedagogicalRegistryView';
import { getLibraryTargetTab } from './utils/pedagogicalLibrary';
import { MobileBottomNav } from './components/MobileBottomNav';
import { dataService } from './services/dataService';
import { authService, AuthUser } from './services/authService';
import { supabaseService, isSupabaseNetworkError } from './services/supabaseService';
import { ClassRoom, Exam, Student, Evaluation } from './types';

let initialCloudSyncPromise: Promise<boolean> | null = null;

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [initialDataReady, setInitialDataReady] = useState<boolean>(false);
  const [initialDataError, setInitialDataError] = useState<string | null>(null);
  const [sessionRestoreError, setSessionRestoreError] = useState<string | null>(null);
  const [sessionRetryNonce, setSessionRetryNonce] = useState<number>(0);
  const hydratedSessionUserIdRef = useRef<string | null>(null);
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [isPublicMode, setIsPublicMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view');
    return view === 'student' || view === 'student-portal' || view === 'portal' || view === 'public-quiz' || view === 'password-recovery';
  });

  // Public quiz state
  const [publicQuizId, setPublicQuizId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('id') || null;
  });
  
  // App data state
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);

  // Navigation context state
  const [activeExamId, setActiveExamId] = useState<string | undefined>(undefined);
  const [activeStudentId, setActiveStudentId] = useState<string | undefined>(undefined);
  const [selectedClassIdForStudents, setSelectedClassIdForStudents] = useState<string | undefined>(undefined);
  const [librarySelection, setLibrarySelection] = useState<{ sourceType: 'quiz' | 'exercise' | 'lesson'; sourceId: string } | null>(null);

  const handleTopLevelTabSelect = (tab: string) => {
    setLibrarySelection(null);
    setCurrentTab(tab);
  };

  const handleOpenLibraryResource = (selection: { sourceType: 'quiz' | 'exercise' | 'lesson'; sourceId: string }) => {
    setLibrarySelection(selection);
    setCurrentTab(getLibraryTargetTab(selection.sourceType));
  };

  const reloadData = () => {
    const loadedClasses = dataService.getClasses();
    const loadedExams = dataService.getExams();
    const loadedStudents = dataService.getStudents();
    const loadedEvaluations = dataService.getEvaluations();

    setClasses(loadedClasses);
    setExams(loadedExams);
    setStudents(loadedStudents);
    setEvaluations(loadedEvaluations);
  };

  useEffect(() => {
    // Abonnement aux changements d'authentification
    const unsubAuth = authService.subscribe(() => {
      setCurrentUser(authService.getCurrentUser());
    });
    return unsubAuth;
  }, []);

  useEffect(() => {
    if (currentUser?.role !== 'admin' && (currentTab === 'settings' || currentTab === 'staff')) {
      setCurrentTab('dashboard');
    }
  }, [currentUser?.role, currentTab]);

  useEffect(() => {
    // L'interface ne doit jamais démarrer sur des seeds ou un cache local.
    const unsubscribe = dataService.subscribe(() => {
      reloadData();
    });

    if (!initialCloudSyncPromise) initialCloudSyncPromise = dataService.initFromCloud();
    initialCloudSyncPromise.then(synced => {
      if (!synced) throw new Error('Les données Supabase n’ont pas été chargées.');
      reloadData();
    }).catch(err => {
      if (isSupabaseNetworkError(err)) {
        console.warn('Initial Supabase sync unavailable (network):', err);
      } else {
        console.error('Initial Supabase sync failed:', err);
      }
      setInitialDataError(err instanceof Error ? err.message : 'Connexion Supabase impossible.');
    }).finally(() => setInitialDataReady(true));

    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!initialDataReady || initialDataError) {
      if (initialDataError) setAuthLoading(false);
      return;
    }

    const client = supabaseService.getClient();
    if (!client) {
      hydratedSessionUserIdRef.current = null;
      setSessionRestoreError(null);
      setSession(null);
      setCurrentUser(null);
      setAuthLoading(false);
      return;
    }

    let isMounted = true;
    let requestId = 0;

    const applySession = async (nextSession: Session | null) => {
      const currentRequestId = ++requestId;
      setSession(nextSession);

      if (!nextSession) {
        hydratedSessionUserIdRef.current = null;
        setSessionRestoreError(null);
        authService.clearCurrentUser();
        setCurrentUser(null);
        setAuthLoading(false);
        return;
      }

      const hasActiveUserForSession =
        Boolean(authService.getCurrentUser()) &&
        hydratedSessionUserIdRef.current === nextSession.user.id;

      if (!hasActiveUserForSession) {
        setAuthLoading(true);
      }
      setSessionRestoreError(null);

      try {
        const user = await authService.restoreFromSupabaseSession(nextSession);
        if (isMounted && currentRequestId === requestId) {
          hydratedSessionUserIdRef.current = nextSession.user.id;
          setSessionRestoreError(null);
          setCurrentUser(user);
        }
      } catch (error) {
        if (isSupabaseNetworkError(error)) {
          console.warn('Restauration de la session Supabase différée (réseau indisponible) :', error);
          if (isMounted && currentRequestId === requestId && !hasActiveUserForSession) {
            setSessionRestoreError(
              error instanceof Error
                ? error.message
                : 'Impossible de joindre Supabase pour vérifier votre session.'
            );
          }
          return;
        }
        console.error('Impossible de restaurer le profil de la session Supabase :', error);
        if (isMounted && currentRequestId === requestId) {
          hydratedSessionUserIdRef.current = null;
          setSessionRestoreError(null);
          setCurrentUser(null);
          setSession(null);
        }
        await client.auth.signOut().catch(signOutError => {
          console.warn('Impossible de fermer la session Supabase invalide :', signOutError);
        });
      } finally {
        if (isMounted && currentRequestId === requestId) setAuthLoading(false);
      }
    };

    const { data: { subscription } } = client.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'INITIAL_SESSION') return;
      if (event === 'TOKEN_REFRESHED' && nextSession) {
        if (isMounted) setSession(nextSession);
        return;
      }
      if (!nextSession) {
        void applySession(null);
        return;
      }
      const hasActiveUserForSession =
        Boolean(authService.getCurrentUser()) &&
        hydratedSessionUserIdRef.current === nextSession.user.id;
      if (isMounted) {
        setSession(nextSession);
        if (!hasActiveUserForSession) {
          setAuthLoading(true);
        }
      }
      window.setTimeout(() => {
        if (isMounted) void applySession(nextSession);
      }, 0);
    });

    client.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      return applySession(data.session);
    }).catch(error => {
      if (isSupabaseNetworkError(error)) {
        console.warn('Récupération de la session Supabase différée (réseau indisponible) :', error);
        if (isMounted) {
          setSessionRestoreError(
            error instanceof Error
              ? error.message
              : 'Impossible de joindre Supabase pour vérifier votre session.'
          );
          setAuthLoading(false);
        }
        return;
      }
      console.error('Impossible de récupérer la session Supabase au démarrage :', error);
      if (isMounted) {
        hydratedSessionUserIdRef.current = null;
        setSessionRestoreError(null);
        authService.clearCurrentUser();
        setSession(null);
        setCurrentUser(null);
        setAuthLoading(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [initialDataReady, initialDataError, sessionRetryNonce]);

  useEffect(() => {
    if (!initialDataReady || initialDataError || authLoading || sessionRestoreError) return;
    const targetAuthKey = session?.user?.id || 'anon';
    if (supabaseService.getLastImportedAuthKey() === targetAuthKey) return;

    let cancelled = false;
    dataService.initFromCloud()
      .then(() => {
        if (!cancelled) reloadData();
      })
      .catch(error => {
        console.warn('Rechargement Supabase après changement de session ignoré :', error);
      });

    return () => {
      cancelled = true;
    };
  }, [initialDataReady, initialDataError, authLoading, sessionRestoreError, session?.user?.id]);

  // 1. Si l'élève a scanné le Code QR -> Afficher la Fiche Officielle en lecture seule
  const urlParams = new URLSearchParams(window.location.search);
  const studentViewExamId = urlParams.get('exam') || '';
  const studentViewStudentId = urlParams.get('student') || '';
  const publicQuizViewId = urlParams.get('id') || '';

  if (!initialDataReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="text-center text-slate-600">
          <p className="font-semibold">Connexion à Supabase…</p>
          <p className="mt-2 text-sm">Chargement des données de l’application.</p>
        </div>
      </div>
    );
  }

  if (initialDataError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-xl rounded-2xl bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">Connexion Supabase requise</h1>
          <p className="mt-3 text-sm text-slate-600">{initialDataError}</p>
          <p className="mt-2 text-sm text-slate-600">Aucune donnée locale ou de démonstration ne sera affichée à la place de la base de données.</p>
          <button className="mt-5 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white" onClick={() => window.location.reload()}>
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  if (isPublicMode) {
    // Public password recovery form, accessible through a shareable direct link.
    if (urlParams.get('view') === 'password-recovery') {
      return (
        <main className="min-h-screen bg-slate-50 px-4 py-8 sm:py-12">
          <div className="mx-auto w-full max-w-lg">
            <div className="mb-6 text-center">
              <img src="/percky-lingua-logo.webp" alt="PerckyLingua" className="mx-auto mb-3 h-14 w-auto" />
              <h1 className="text-xl font-bold text-slate-900">Récupération du mot de passe</h1>
              <p className="mt-1 text-sm text-slate-600">Procédure sécurisée avec validation par l’administrateur.</p>
            </div>
            <div className="rounded-2xl bg-white p-4 shadow-sm sm:p-6">
              <StudentPasswordRecovery mode="public" />
            </div>
            <p className="mt-5 text-center text-xs text-slate-500">PerckyLingua • Lingua e Cultura Italiana</p>
          </div>
        </main>
      );
    }

    // Public quiz view (with or without a specific quiz id)
    if (urlParams.get('view') === 'public-quiz') {
      return (
        <PublicQuizView
          quizId={publicQuizViewId || null}
          onBackToApp={() => {
            setIsPublicMode(false);
            window.history.replaceState({}, '', window.location.pathname);
          }}
        />
      );
    }

    // Student public report view (QR code scan)
    return (
      <StudentPublicReportView
        examId={studentViewExamId || undefined}
        studentId={studentViewStudentId || undefined}
        onBackToApp={() => {
          setIsPublicMode(false);
          window.history.replaceState({}, '', window.location.pathname);
        }}
      />
    );
  }

  const handleLogout = async () => {
    setAuthLoading(true);
    setSessionRestoreError(null);
    hydratedSessionUserIdRef.current = null;
    await authService.logout();
    setSession(null);
    setCurrentUser(null);
    setAuthLoading(false);
  };

  if (sessionRestoreError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-xl rounded-2xl bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">Connexion Supabase interrompue</h1>
          <p className="mt-3 text-sm text-slate-600">{sessionRestoreError}</p>
          <p className="mt-2 text-sm text-slate-600">Votre session est conservée. Vérifiez votre connexion internet puis réessayez.</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white"
              onClick={() => {
                setSessionRestoreError(null);
                setAuthLoading(true);
                setSessionRetryNonce(n => n + 1);
              }}
            >
              Réessayer
            </button>
            <button
              type="button"
              className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700"
              onClick={() => {
                void handleLogout();
              }}
            >
              Se déconnecter
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Attendre la vérification de session avant de protéger les vues privées.
  if (authLoading) {
    return (
      <div className="min-h-svh flex items-center justify-center bg-slate-50 px-4 text-sm font-medium text-slate-600" role="status">
        Vérification de la session…
      </div>
    );
  }

  // La session Supabase est la source de vérité pour l'accès aux vues privées.
  if (!session) {
    return <LoginView onLoginSuccess={() => setCurrentUser(authService.getCurrentUser())} />;
  }

  if (!currentUser) {
    return (
      <div className="min-h-svh flex items-center justify-center bg-slate-50 px-4 text-sm font-medium text-slate-600" role="status">
        Chargement du profil…
      </div>
    );
  }

  // 3. Si l'utilisateur est un Étudiant -> Afficher son Espace Étudiant dédié
  if (currentUser.role === 'student') {
    return <StudentSpaceView currentUser={currentUser} onLogout={handleLogout} />;
  }

  // Le contexte du personnel sert uniquement à filtrer l'interface.
  // Les autorisations réelles restent appliquées par les politiques RLS et les RPC.
  const isAdmin = currentUser.role === 'admin';
  const managedClassIds = new Set(currentUser.managed_class_ids || []);
  const scopedClasses = isAdmin
    ? classes
    : classes.filter(classroom => managedClassIds.has(classroom.id));
  const scopedStudents = isAdmin
    ? students
    : students.filter(student => {
        const studentClassIds = student.class_ids?.length
          ? student.class_ids
          : [student.class_id];
        return studentClassIds.some(classId => managedClassIds.has(classId));
      });
  const scopedExams = isAdmin
    ? exams
    : exams.filter(exam => {
        if (exam.is_global) return false;
        const examClassIds = exam.class_ids?.length ? exam.class_ids : [exam.class_id];
        return examClassIds.length > 0 && examClassIds.every(classId => managedClassIds.has(classId));
      });
  const scopedEvaluations = isAdmin
    ? evaluations
    : evaluations.filter(evaluation =>
        scopedExams.some(exam => exam.id === evaluation.exam_id) &&
        scopedStudents.some(student => student.id === evaluation.student_id)
      );
  const visibleSelectedClassId = scopedClasses.some(classroom => classroom.id === selectedClassIdForStudents)
    ? selectedClassIdForStudents
    : undefined;

  // Handlers for switching views with preloaded state
  const handleQuickEvaluate = (examId?: string) => {
    if (examId) setActiveExamId(examId);
    setCurrentTab('evaluation');
  };

  const handleSelectExamForEvaluation = (examId: string) => {
    setActiveExamId(examId);
    setCurrentTab('evaluation');
  };

  const handleSelectPassOrder = (examId?: string) => {
    if (examId) setActiveExamId(examId);
    setCurrentTab('pass-order');
  };

  const handleEvaluateStudent = (examId: string, studentId: string) => {
    setActiveExamId(examId);
    setActiveStudentId(studentId);
    setCurrentTab('evaluation');
  };

  const handleViewStudentSheet = (studentId: string) => {
    setActiveStudentId(studentId);
    setCurrentTab('results');
  };

  const handleSelectClassStudents = (classId: string) => {
    if (!scopedClasses.some(classroom => classroom.id === classId)) return;
    setSelectedClassIdForStudents(classId);
    setCurrentTab('students');
  };

  // Progression de la session actuelle synchronisée avec les élèves réels de la classe de l'examen
  const activeExam = scopedExams.find(e => e.id === activeExamId) || scopedExams[0];
  const sessionClass = activeExam ? scopedClasses.find(c => c.id === activeExam.class_id) : null;
  const activeExamClassIds = activeExam?.class_ids?.length ? activeExam.class_ids : (activeExam ? [activeExam.class_id] : []);
  const sessionClassStudents = activeExam
    ? scopedStudents.filter(student =>
        (student.class_ids?.length ? student.class_ids : [student.class_id])
          .some(classId => activeExamClassIds.includes(classId))
      )
    : scopedStudents;
  const sessionEvaluations = activeExam
    ? scopedEvaluations.filter(e => e.exam_id === activeExam.id && sessionClassStudents.some(s => s.id === e.student_id))
    : scopedEvaluations.filter(e => scopedStudents.some(s => s.id === e.student_id));

  const totalStudents = sessionClassStudents.length;
  const evaluatedCount = Math.min(totalStudents, sessionEvaluations.length);
  const sessionLabel = activeExam ? `${activeExam.title} (${sessionClass?.name || 'Classe'})` : undefined;
  const pendingStudentsCount = scopedStudents.filter(s => s.validation_status === 'pending').length;

  return (
    <div className="teacher-space min-h-screen flex flex-col text-slate-900">
      {/* Top Bar Contract (3 zones) */}
      <Header
        currentTab={currentTab}
        onSelectTab={handleTopLevelTabSelect}
        onQuickEvaluate={() => handleQuickEvaluate(activeExamId || scopedExams[0]?.id)}
        currentUser={currentUser}
        onLogout={handleLogout}
        pendingStudentsCount={pendingStudentsCount}
      />

      <div className="flex-1 flex flex-col md:flex-row max-w-7xl w-full mx-auto">
        {/* Sidebar Lateral Menu (8 Pages) */}
        <Sidebar
          currentTab={currentTab}
          onSelectTab={(tab) => {
            setLibrarySelection(null);
            setCurrentTab(tab);
            if (tab !== 'results') setActiveStudentId(undefined);
          }}
          stats={{
            evaluatedCount,
            totalStudents,
            sessionLabel
          }}
          currentUser={currentUser}
          onLogout={handleLogout}
          pendingStudentsCount={pendingStudentsCount}
        />

        {/* Main Content Area */}
        <main className="min-w-0 flex-1 overflow-x-clip p-3 pb-24 sm:p-6 lg:p-8 lg:pb-8">
          {currentTab === 'dashboard' && (
            <DashboardView
              exams={scopedExams}
              classes={scopedClasses}
              students={scopedStudents}
              onRefresh={reloadData}
              onNavigateToEvaluation={handleQuickEvaluate}
              onNavigateToPassOrder={handleSelectPassOrder}
              onNavigateToResults={() => setCurrentTab('results')}
              onSelectTab={setCurrentTab}
            />
          )}

          {currentTab === 'library' && <PedagogicalLibraryView onOpenResource={handleOpenLibraryResource} />}
          {currentTab === 'registry' && <PedagogicalRegistryView classes={scopedClasses} isAdmin={isAdmin} />}

          {currentTab === 'quizzes' && (
            <QuizzesAdminView
              classes={scopedClasses}
              students={scopedStudents}
              onRefresh={reloadData}
              initialQuizId={librarySelection?.sourceType === 'quiz' ? librarySelection.sourceId : null}
            />
          )}

          {currentTab === 'exercises' && <ExercisesAdminView classes={scopedClasses} initialExerciseId={librarySelection?.sourceType === 'exercise' ? librarySelection.sourceId : null} />}

          {currentTab === 'lessons' && (
            <LessonsAdminView currentUser={currentUser} initialLessonId={librarySelection?.sourceType === 'lesson' ? librarySelection.sourceId : null} />
          )}

          {currentTab === 'classes' && (
            <ClassesView
              classes={scopedClasses}
              isAdmin={isAdmin}
              onCreateClass={(name, enrollmentMode) => {
                dataService.createClass(name, enrollmentMode);
                reloadData();
              }}
              onUpdateClass={(id, name, enrollmentMode) => {
                dataService.updateClass(id, name, enrollmentMode);
                reloadData();
              }}
              onDeleteClass={async (id) => {
                await dataService.deleteClass(id);
                reloadData();
              }}
              onSelectClassStudents={handleSelectClassStudents}
            />
          )}

          {currentTab === 'enrollments' && (
            <ClassEnrollmentsView classes={scopedClasses} students={scopedStudents} currentUserId={currentUser.id} />
          )}

          {currentTab === 'students' && (
            <StudentsView
              students={scopedStudents}
              classes={scopedClasses}
              selectedClassId={visibleSelectedClassId}
              onRefresh={reloadData}
              onViewStudentSheet={handleViewStudentSheet}
            />
          )}

          {currentTab === 'written-exams' && <WrittenExamsView classes={scopedClasses} />}

          {currentTab === 'exams' && (
            <ExamsView
              exams={scopedExams}
              classes={scopedClasses}
              onRefresh={reloadData}
              onSelectExamForEvaluation={handleSelectExamForEvaluation}
              onSelectExamForPassOrder={handleSelectPassOrder}
              isAdmin={isAdmin}
            />
          )}

          {currentTab === 'evaluation' && (
            <OralEvaluationView
              classes={scopedClasses}
              exams={scopedExams}
              students={scopedStudents}
              initialExamId={activeExamId || scopedExams[0]?.id}
              initialStudentId={activeStudentId}
              onEvaluationSaved={reloadData}
              onNavigateToPassOrder={(exId) => {
                setActiveExamId(exId);
                setCurrentTab('pass-order');
              }}
            />
          )}

          {currentTab === 'pass-order' && (
            <PassOrderView
              classes={scopedClasses}
              exams={scopedExams}
              selectedExamId={activeExamId || scopedExams[0]?.id}
              onEvaluateStudent={handleEvaluateStudent}
            />
          )}

          {currentTab === 'results' && (
            <ResultsView
              evaluations={scopedEvaluations}
              classes={scopedClasses}
              exams={scopedExams}
              students={scopedStudents}
              initialStudentSheetId={activeStudentId}
              onEditEvaluation={(exId, stId) => {
                handleEvaluateStudent(exId, stId);
              }}
              onCloseStudentSheetModal={() => setActiveStudentId(undefined)}
            />
          )}

          {currentTab === 'qrcode' && (
            <QRCodePortalView
              classes={scopedClasses}
              exams={scopedExams}
              students={scopedStudents}
              initialExamId={activeExamId || scopedExams[0]?.id}
              initialStudentId={activeStudentId}
              onNavigateToEvaluation={handleEvaluateStudent}
            />
          )}

          {isAdmin && currentTab === 'staff' && <StaffManagementView classes={classes} />}

          {isAdmin && currentTab === 'settings' && (
            <SettingsView
              onResetData={reloadData}
              currentUser={currentUser}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Section Touch & Responsive) */}
      <MobileBottomNav currentTab={currentTab} onSelectTab={handleTopLevelTabSelect} />
    </div>
  );
}
