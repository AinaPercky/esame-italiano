import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  supabaseService,
  SupabaseNetworkError,
  isSupabaseNetworkError
} from '../services/supabaseService';

describe('résilience réseau et restauration de session Supabase', () => {
  it('identifie fidèlement les erreurs réseau sans les confondre avec les erreurs RLS ou RPC', () => {
    assert.equal(isSupabaseNetworkError(new TypeError('Failed to fetch')), true);
    assert.equal(isSupabaseNetworkError({ message: 'TypeError: Failed to fetch' }), true);
    assert.equal(isSupabaseNetworkError({ message: 'Load failed' }), true);
    assert.equal(isSupabaseNetworkError({ details: 'NetworkError when attempting to fetch resource.' }), true);
    assert.equal(isSupabaseNetworkError(new SupabaseNetworkError('Contexte du personnel indisponible : TypeError: Failed to fetch')), true);

    assert.equal(isSupabaseNetworkError({ code: '42501', message: 'new row violates row-level security policy' }), false);
    assert.equal(isSupabaseNetworkError({ code: 'PGRST202', message: 'Could not find the function public.get_current_staff_context' }), false);
    assert.equal(isSupabaseNetworkError({ message: 'Invalid login credentials' }), false);
    assert.equal(isSupabaseNetworkError(null), false);
    assert.equal(isSupabaseNetworkError(undefined), false);
  });

  it('réessaie getCurrentStaffContext après une coupure réseau transitoire puis réussit', async () => {
    const svc = supabaseService as unknown as {
      getClient: () => unknown;
      networkRetryDelaysMs: number[];
      getCurrentStaffContext: () => Promise<unknown>;
    };
    const originalGetClient = svc.getClient;
    const originalDelays = svc.networkRetryDelaysMs;
    let attempts = 0;

    svc.networkRetryDelaysMs = [0, 0];
    svc.getClient = () => ({
      rpc: async (fn: string) => {
        assert.equal(fn, 'get_current_staff_context');
        attempts += 1;
        if (attempts < 3) {
          return { data: null, error: { message: 'TypeError: Failed to fetch' } };
        }
        return {
          data: {
            user_id: 'admin-uuid-1',
            role: 'admin',
            classes: [{ id: 'c-1', name: 'A1' }]
          },
          error: null
        };
      }
    });

    try {
      const ctx = await svc.getCurrentStaffContext();
      assert.equal(attempts, 3);
      assert.deepEqual(ctx, {
        user_id: 'admin-uuid-1',
        role: 'admin',
        classes: [{ id: 'c-1', name: 'A1' }]
      });
    } finally {
      svc.getClient = originalGetClient;
      svc.networkRetryDelaysMs = originalDelays;
    }
  });

  it('lève SupabaseNetworkError si Failed to fetch persiste sur getCurrentStaffContext', async () => {
    const svc = supabaseService as unknown as {
      getClient: () => unknown;
      networkRetryDelaysMs: number[];
      getCurrentStaffContext: () => Promise<unknown>;
    };
    const originalGetClient = svc.getClient;
    const originalDelays = svc.networkRetryDelaysMs;
    let attempts = 0;

    svc.networkRetryDelaysMs = [0, 0];
    svc.getClient = () => ({
      rpc: async () => {
        attempts += 1;
        return { data: null, error: { message: 'TypeError: Failed to fetch' } };
      }
    });

    try {
      await assert.rejects(
        () => svc.getCurrentStaffContext(),
        (err: unknown) =>
          err instanceof SupabaseNetworkError &&
          isSupabaseNetworkError(err) &&
          err.message.includes('Contexte du personnel indisponible : TypeError: Failed to fetch')
      );
      assert.equal(attempts, 3);
    } finally {
      svc.getClient = originalGetClient;
      svc.networkRetryDelaysMs = originalDelays;
    }
  });

  it('ne déconnecte pas l’étudiant lors d’une erreur réseau sur getStudentForAuthEmail', async () => {
    const svc = supabaseService as unknown as {
      getClient: () => unknown;
      networkRetryDelaysMs: number[];
      getStudentForAuthEmail: (email: string) => Promise<unknown>;
    };
    const originalGetClient = svc.getClient;
    const originalDelays = svc.networkRetryDelaysMs;
    let signOutCalled = false;

    svc.networkRetryDelaysMs = [0, 0];
    svc.getClient = () => ({
      auth: {
        signOut: async () => {
          signOutCalled = true;
          return { error: null };
        }
      },
      from: () => ({
        select: () => ({
          ilike: () => ({
            maybeSingle: async () => ({
              data: null,
              error: { message: 'TypeError: Failed to fetch' }
            })
          })
        })
      })
    });

    try {
      await assert.rejects(
        () => svc.getStudentForAuthEmail('eleve@example.com'),
        (err: unknown) => err instanceof SupabaseNetworkError && isSupabaseNetworkError(err)
      );
      assert.equal(signOutCalled, false);
    } finally {
      svc.getClient = originalGetClient;
      svc.networkRetryDelaysMs = originalDelays;
    }
  });

  it('empêche App.tsx de réinitialiser ou déconnecter une session valide sur panne réseau', () => {
    const appPath = path.resolve(process.cwd(), 'src/App.tsx');
    const appSource = fs.readFileSync(appPath, 'utf8');

    assert.ok(appSource.includes('if (!initialDataReady || initialDataError)'));
    assert.ok(appSource.includes('if (isSupabaseNetworkError(error))'));
    assert.ok(appSource.includes('setSessionRestoreError('));
    assert.ok(appSource.includes('hydratedSessionUserIdRef'));
  });
});
