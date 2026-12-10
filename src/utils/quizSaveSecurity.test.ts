import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { supabaseService } from '../services/supabaseService';
import type { Quiz } from '../types';

function makeSampleQuiz(overrides: Partial<Quiz> = {}): Quiz {
  return {
    id: 'quiz-test-1',
    is_public: false,
    attendance_mode: 'strict_presence',
    class_id: '10000000-0000-0000-0000-000000000001',
    class_ids: ['10000000-0000-0000-0000-000000000001'],
    category: 'Vocabulaire',
    level: 'B1',
    title: 'Verbi riflessivi – Vocabolario medio',
    description: '',
    created_at: '2026-12-09T10:00:00.000Z',
    duration_minutes: 10,
    status: 'draft',
    questions: [],
    total_points: 20,
    ...overrides
  };
}

describe('sauvegarde sécurisée des quiz et réconciliation RLS admin', () => {
  it('préserve l’instance client (et la session Auth active) quand saveConfig reçoit la même configuration', () => {
    const svc = supabaseService as unknown as {
      client: unknown;
      currentConfig: { url: string; anonKey: string };
      saveConfig: (config: { url: string; anonKey: string }) => void;
    };

    const previousConfig = { ...svc.currentConfig };
    const previousClient = svc.client;
    const sentinelClient = { tag: 'active-client-session' };

    try {
      svc.saveConfig({ url: 'https://example.supabase.co/', anonKey: 'anon-key-1' });
      svc.client = sentinelClient;

      // Mêmes identifiants (avec espaces / slash final) : ne doit pas réinitialiser le client.
      svc.saveConfig({ url: 'https://example.supabase.co/rest/v1/', anonKey: ' anon-key-1 ' });
      assert.equal(svc.client, sentinelClient);

      // Identifiants modifiés : doit réinitialiser le client.
      svc.saveConfig({ url: 'https://other.supabase.co', anonKey: 'anon-key-1' });
      assert.equal(svc.client, null);
    } finally {
      svc.currentConfig = previousConfig;
      svc.client = previousClient;
    }
  });

  it('refuse la sauvegarde si la session Supabase Auth est absente même après refreshSession', async () => {
    const svc = supabaseService as unknown as {
      getClient: () => unknown;
      saveQuiz: (quiz: Quiz) => Promise<void>;
    };
    const originalGetClient = svc.getClient;
    let refreshCalled = false;
    let rpcCalled = false;

    svc.getClient = () => ({
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
        refreshSession: async () => {
          refreshCalled = true;
          return { data: { session: null }, error: null };
        }
      },
      rpc: async () => {
        rpcCalled = true;
        return { data: null, error: null };
      }
    });

    try {
      await assert.rejects(
        () => svc.saveQuiz(makeSampleQuiz()),
        /session administrateur\/professeur Supabase a expiré ou est absente/
      );
      assert.equal(refreshCalled, true);
      assert.equal(rpcCalled, false);
    } finally {
      svc.getClient = originalGetClient;
    }
  });

  it('enregistre via la RPC save_quiz_definition avec class_ids normalisé sans fallback inutile', async () => {
    const svc = supabaseService as unknown as {
      getClient: () => unknown;
      saveQuiz: (quiz: Quiz) => Promise<void>;
    };
    const originalGetClient = svc.getClient;
    const rpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];
    let fromCalled = false;

    svc.getClient = () => ({
      auth: {
        getSession: async () => ({
          data: { session: { access_token: 'jwt-token-admin' } },
          error: null
        })
      },
      rpc: async (fn: string, params: Record<string, unknown>) => {
        rpcCalls.push({ fn, params });
        return { data: { id: 'quiz-test-1' }, error: null };
      },
      from: () => {
        fromCalled = true;
        throw new Error('Ne doit pas appeler from() quand save_quiz_definition réussit.');
      }
    });

    try {
      // Un tableau class_ids vide doit retomber sur [class_id] au lieu d'envoyer [].
      await svc.saveQuiz(makeSampleQuiz({ class_ids: [] }));
      assert.equal(fromCalled, false);
      assert.equal(rpcCalls.length, 1);
      assert.equal(rpcCalls[0].fn, 'save_quiz_definition');
      const payload = rpcCalls[0].params.p_quiz as { class_id: string; class_ids: string[] };
      assert.equal(payload.class_id, '10000000-0000-0000-0000-000000000001');
      assert.deepEqual(payload.class_ids, ['10000000-0000-0000-0000-000000000001']);
    } finally {
      svc.getClient = originalGetClient;
    }
  });

  it('bascule sur upsert uniquement si save_quiz_definition est absente (PGRST202) et guide en cas de RLS', async () => {
    const svc = supabaseService as unknown as {
      getClient: () => unknown;
      saveQuiz: (quiz: Quiz) => Promise<void>;
    };
    const originalGetClient = svc.getClient;
    let upsertCalled = false;

    svc.getClient = () => ({
      auth: {
        getSession: async () => ({
          data: { session: { access_token: 'jwt-token-admin' } },
          error: null
        })
      },
      rpc: async () => ({
        data: null,
        error: {
          code: 'PGRST202',
          message: 'Could not find the function public.save_quiz_definition(p_quiz) in the schema cache'
        }
      }),
      from: () => ({
        upsert: async () => {
          upsertCalled = true;
          return {
            error: {
              code: '42501',
              message: 'new row violates row-level security policy for table "quizzes"'
            }
          };
        }
      })
    });

    try {
      await assert.rejects(
        () => svc.saveQuiz(makeSampleQuiz()),
        /20261209090000_fix_admin_quiz_creation_rls\.sql/
      );
      assert.equal(upsertCalled, true);
    } finally {
      svc.getClient = originalGetClient;
    }
  });

  it('fournit une migration SQL idempotente qui réconcilie RLS, trigger retry élève et save_quiz_definition', () => {
    const migrationPath = path.resolve(
      process.cwd(),
      'supabase/migrations/20261209090000_fix_admin_quiz_creation_rls.sql'
    );
    const sql = fs.readFileSync(migrationPath, 'utf8');

    const requiredSnippets = [
      'CREATE OR REPLACE FUNCTION private.is_admin()',
      'CREATE OR REPLACE FUNCTION private.is_staff()',
      'CREATE OR REPLACE FUNCTION private.can_manage_quiz_classes(',
      'CREATE OR REPLACE FUNCTION private.can_manage_quiz(p_quiz_id text)',
      'CREATE OR REPLACE FUNCTION public.quiz_is_teacher()',
      'CREATE OR REPLACE FUNCTION private.guard_quiz_resource_write()',
      "IF TG_TABLE_NAME = 'quiz_retry_grants' THEN",
      'CREATE POLICY quiz_teacher_manage_scoped ON public.quizzes',
      'CREATE TRIGGER quiz_scope_write_guard',
      'CREATE OR REPLACE FUNCTION public.save_quiz_definition(p_quiz jsonb)',
      'IF auth.uid() IS NULL OR NOT private.is_staff() THEN',
      'IF FOUND AND NOT private.can_manage_quiz(v_id) THEN',
      'IF NOT private.can_manage_quiz_classes(v_raw_class_id, v_class_ids) THEN',
      'REVOKE ALL ON FUNCTION public.save_quiz_definition(jsonb) FROM PUBLIC, anon;',
      'GRANT EXECUTE ON FUNCTION public.save_quiz_definition(jsonb) TO authenticated;',
      "NOTIFY pgrst, 'reload schema';"
    ];

    for (const snippet of requiredSnippets) {
      assert.ok(sql.includes(snippet), `Migration incomplète, extrait manquant : ${snippet}`);
    }
  });
});
