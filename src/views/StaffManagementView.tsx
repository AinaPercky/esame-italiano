import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Search, ShieldCheck, UserPlus, UserRoundCog, UserX } from 'lucide-react';
import type { ClassRoom } from '../types';
import { supabaseService, type StaffDirectoryEntry } from '../services/supabaseService';

interface Props {
  classes: ClassRoom[];
}

interface AuthAccount {
  user_id: string;
  email: string;
}

export const StaffManagementView: React.FC<Props> = ({ classes }) => {
  const [directory, setDirectory] = useState<StaffDirectoryEntry[]>([]);
  const [email, setEmail] = useState('');
  const [lookupResult, setLookupResult] = useState<AuthAccount | null>(null);
  const [lookupDone, setLookupDone] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmRevoke, setConfirmRevoke] = useState<StaffDirectoryEntry | null>(null);

  const activeClasses = useMemo(
    () => classes.filter(classroom => !classroom.archived_at),
    [classes]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setDirectory(await supabaseService.getStaffDirectory());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossible de charger les comptes du personnel.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleLookup = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setLookupResult(null);
    setLookupDone(false);
    if (!email.trim()) {
      setError('Saisissez l’adresse e-mail du compte Supabase Auth.');
      return;
    }
    setSaving(true);
    try {
      const result = await supabaseService.lookupAuthUserByEmail(email);
      setLookupResult(result);
      setLookupDone(true);
      if (!result) setMessage('Aucun compte Supabase Auth ne correspond à cette adresse. Créez d’abord le compte dans Supabase Auth.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Recherche du compte impossible.');
    } finally {
      setSaving(false);
    }
  };

  const activateTeacher = async () => {
    if (!lookupResult) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await supabaseService.setStaffRole(lookupResult.user_id, 'teacher');
      setMessage(`Le rôle professeur a été attribué à ${lookupResult.email}.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Attribution du rôle impossible.');
    } finally {
      setSaving(false);
    }
  };

  const toggleClass = async (teacher: StaffDirectoryEntry, classId: string, active: boolean) => {
    const key = `${teacher.user_id}:${classId}`;
    setSavingKey(key);
    setError('');
    setMessage('');
    try {
      await supabaseService.setTeacherClassAssignment(teacher.user_id, classId, active);
      setMessage(active ? 'Classe attribuée au professeur.' : 'Affectation de classe révoquée.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Modification de l’affectation impossible.');
    } finally {
      setSavingKey(null);
    }
  };

  const revokeTeacher = async () => {
    if (!confirmRevoke) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await supabaseService.revokeTeacherRole(confirmRevoke.user_id);
      setMessage(`Le rôle professeur de ${confirmRevoke.email} a été révoqué, ainsi que ses affectations actives.`);
      setConfirmRevoke(null);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Révocation du rôle impossible.');
    } finally {
      setSaving(false);
    }
  };

  const isStaff = lookupResult
    ? directory.some(entry => entry.user_id === lookupResult.user_id)
    : false;
  const isLegacyAdmin = lookupResult?.email.toLowerCase() === 'ainapercky@gmail.com';

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#2fa36b]">Administration</p>
          <h2 className="font-display text-2xl font-extrabold text-[#072a3f]">Personnel et affectations</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Attribuez le rôle professeur à un compte Auth existant, puis limitez ses accès aux classes choisies.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#d8e6ee] bg-white px-4 text-sm font-semibold text-[#0b3c5d] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </header>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <section className="rounded-2xl border border-[#d8e6ee] bg-white p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-[#0b3c5d]" />
          <h3 className="font-bold text-[#072a3f]">Ajouter un professeur</h3>
        </div>
        <p className="mb-4 text-xs leading-relaxed text-slate-500">
          Le compte doit déjà exister dans Supabase Auth. Cette interface ne crée aucun compte et ne manipule aucun mot de passe.
        </p>
        <form onSubmit={handleLookup} className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <input
            type="email"
            value={email}
            onChange={event => {
              setEmail(event.target.value);
              setLookupResult(null);
              setLookupDone(false);
            }}
            required
            placeholder="professeur@exemple.com"
            aria-label="Adresse e-mail du compte Supabase Auth"
            className="min-h-11 min-w-0 rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-[#0b3c5d] focus:ring-2 focus:ring-[#0b3c5d]/10"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#072a3f] px-4 text-sm font-bold text-white hover:bg-[#0b3c5d] disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Rechercher le compte
          </button>
        </form>

        {lookupDone && lookupResult && (
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#d8e6ee] bg-[#f7fafc] p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#072a3f]">{lookupResult.email}</p>
              <p className="mt-0.5 break-all font-mono text-[10px] text-slate-500">{lookupResult.user_id}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                {isStaff ? 'Ce compte possède déjà un rôle du personnel.' : 'Compte Auth trouvé, aucun rôle du personnel attribué.'}
              </p>
            </div>
            {!isStaff && !isLegacyAdmin && (
              <button
                type="button"
                onClick={() => void activateTeacher()}
                disabled={saving}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#2fa36b] px-3 text-xs font-bold text-white disabled:opacity-50"
              >
                <UserRoundCog className="h-4 w-4" />
                Activer le rôle professeur
              </button>
            )}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-[#072a3f]">Comptes du personnel</h3>
            <p className="text-xs text-slate-500">{directory.length} compte(s) avec un rôle administrateur ou professeur</p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border bg-white p-8 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Chargement de l’annuaire…
          </div>
        ) : directory.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-white p-6 text-sm text-slate-500">Aucun compte du personnel.</p>
        ) : (
          directory.map(entry => {
            const assignedIds = new Set(entry.classes.map(classroom => classroom.id));
            return (
              <article key={entry.user_id} className="rounded-2xl border border-[#d8e6ee] bg-white p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e6f0f7] text-[#0b3c5d]">
                      {entry.role === 'admin' ? <ShieldCheck className="h-5 w-5" /> : <UserRoundCog className="h-5 w-5" />}
                    </span>
                    <div className="min-w-0">
                      <p className="break-all text-sm font-bold text-[#072a3f]">{entry.email}</p>
                      <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        {entry.role === 'admin' ? 'Administrateur · accès global' : 'Professeur'}
                      </p>
                    </div>
                  </div>
                  {entry.role === 'teacher' && (
                    <button
                      type="button"
                      onClick={() => setConfirmRevoke(entry)}
                      className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <UserX className="h-3.5 w-3.5" />
                      Révoquer le rôle
                    </button>
                  )}
                </div>

                {entry.role === 'teacher' && (
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-[#072a3f]">Classes attribuées</h4>
                      <span className="rounded-full bg-[#e6f0f7] px-2.5 py-1 text-[10px] font-bold text-[#0b3c5d]">
                        {entry.classes.length} classe(s)
                      </span>
                    </div>
                    {activeClasses.length ? (
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {activeClasses.map(classroom => {
                          const checked = assignedIds.has(classroom.id);
                          const key = `${entry.user_id}:${classroom.id}`;
                          return (
                            <label key={classroom.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={savingKey === key}
                                onChange={event => void toggleClass(entry, classroom.id, event.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-[#0b3c5d] focus:ring-[#0b3c5d]"
                              />
                              <span className="min-w-0 flex-1 truncate">{classroom.name}</span>
                              {savingKey === key && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0b3c5d]" />}
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Aucune classe active disponible.</p>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      {confirmRevoke && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="revoke-teacher-title">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h3 id="revoke-teacher-title" className="text-base font-bold text-[#072a3f]">Révoquer le rôle professeur ?</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Le compte {confirmRevoke.email} perdra immédiatement son rôle professeur et toutes ses affectations actives. Les ressources, tentatives, notes et historiques restent conservés.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setConfirmRevoke(null)} disabled={saving} className="min-h-10 rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">Annuler</button>
              <button type="button" onClick={() => void revokeTeacher()} disabled={saving} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 text-sm font-bold text-white disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserX className="h-4 w-4" />}
                Confirmer la révocation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
