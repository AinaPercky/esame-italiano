#!/usr/bin/env node
/**
 * Read-only audit for exported PerckyLingua pedagogical metadata.
 * Input JSON shape: { quizzes: [], exercises: [], lessons: [] }.
 * This script never connects to Supabase and never writes to a database.
 */
import { readFile, writeFile } from 'node:fs/promises';

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const CATEGORIES = [
  'Vocabulaire', 'Grammaire', 'Thème', 'Conjugaison',
  'Fonctions du langage', 'Compréhension écrite', 'Compréhension orale',
  'Expression écrite', 'Expression orale', 'Culture et civilisation italiennes',
  'Orthographe et prononciation', 'Autre',
];
const STATUS = {
  quizzes: ['draft', 'launched', 'closed'],
  exercises: ['draft', 'published', 'archived'],
};

const present = value => value !== undefined && value !== null && String(value).trim() !== '';
const canonical = value => String(value ?? '').trim().toLocaleLowerCase('fr-FR');
const issue = (severity, code, resourceType, resource, message) => ({
  severity, code, resource_type: resourceType,
  resource_id: resource?.id ?? null,
  title: resource?.title ?? resource?.title_it ?? null,
  message,
});

export function auditMetadata(input) {
  const issues = [];
  const collections = {
    quizzes: Array.isArray(input?.quizzes) ? input.quizzes : [],
    exercises: Array.isArray(input?.exercises) ? input.exercises : [],
    lessons: Array.isArray(input?.lessons) ? input.lessons : [],
  };

  for (const type of Object.keys(collections)) {
    for (const resource of collections[type]) {
      const label = type === 'lessons' ? (resource.title_it || resource.title_fr || resource.slug) : resource.title;
      if (!present(resource.id)) issues.push(issue('error', 'MISSING_ID', type, resource, 'Identifiant absent.'));
      if (!present(label)) issues.push(issue('warning', 'MISSING_TITLE', type, resource, 'Titre absent.'));
      if (!present(resource.level)) {
        issues.push(issue('warning', 'MISSING_LEVEL', type, resource, 'Niveau CECRL absent.'));
      } else if (!CEFR_LEVELS.includes(String(resource.level).trim().toUpperCase())) {
        issues.push(issue('error', 'INVALID_LEVEL', type, resource, `Niveau non reconnu : ${resource.level}.`));
      }

      if (type !== 'lessons') {
        if (!present(resource.category)) {
          issues.push(issue('warning', 'MISSING_CATEGORY', type, resource, 'Catégorie absente.'));
        } else if (!CATEGORIES.some(category => canonical(category) === canonical(resource.category))) {
          issues.push(issue('warning', 'NON_CANONICAL_CATEGORY', type, resource, `Catégorie hors référentiel : ${resource.category}.`));
        }
        if (present(resource.status) && !STATUS[type].includes(resource.status)) {
          issues.push(issue('error', 'INVALID_STATUS', type, resource, `Statut non reconnu : ${resource.status}.`));
        }
      } else {
        if (!present(resource.type)) issues.push(issue('warning', 'MISSING_LESSON_TYPE', type, resource, 'Type de leçon absent.'));
      }

      if (type === 'quizzes') {
        if (!Array.isArray(resource.questions)) {
          issues.push(issue('error', 'INVALID_QUESTIONS', type, resource, 'Le champ questions doit être un tableau.'));
        } else {
          resource.questions.forEach((question, index) => {
            if (!present(question?.competency) || !present(question?.skill_code)) {
              issues.push(issue('warning', 'QUESTION_DIAGNOSTIC_METADATA_INCOMPLETE', type, resource,
                `Question ${index + 1} (${question?.id ?? 'sans ID'}) : competency ou skill_code absent.`));
            }
          });
        }
      }
    }
  }

  // Duplicate titles are reported for human review only; records are never merged or deduplicated.
  for (const [type, resources] of Object.entries(collections)) {
    const byTitle = new Map();
    for (const resource of resources) {
      const title = canonical(resource.title ?? resource.title_it ?? resource.title_fr);
      if (!title) continue;
      const group = byTitle.get(title) ?? [];
      group.push(resource);
      byTitle.set(title, group);
    }
    for (const group of byTitle.values()) {
      if (group.length > 1) {
        issues.push(issue('info', 'DUPLICATE_TITLE_REVIEW', type, group[0],
          `Titre partagé par ${group.length} ressources distinctes (IDs : ${group.map(item => item.id ?? 'absent').join(', ')}). Vérification humaine requise ; aucune fusion automatique.`));
      }
    }
  }

  const counts = Object.fromEntries(Object.entries(collections).map(([type, resources]) => [type, {
    total: resources.length,
    missing_level: resources.filter(item => !present(item.level)).length,
    missing_category: type === 'lessons' ? 0 : resources.filter(item => !present(item.category)).length,
    questions: type === 'quizzes' ? resources.reduce((sum, quiz) => sum + (Array.isArray(quiz.questions) ? quiz.questions.length : 0), 0) : undefined,
  }]));
  return {
    generated_at: new Date().toISOString(),
    mode: 'read-only-export-audit',
    counts,
    issue_counts: {
      error: issues.filter(item => item.severity === 'error').length,
      warning: issues.filter(item => item.severity === 'warning').length,
      info: issues.filter(item => item.severity === 'info').length,
    },
    issues,
  };
}

export function renderMarkdown(report) {
  const lines = [
    '# Rapport d’audit des métadonnées pédagogiques',
    '',
    `Généré le : ${report.generated_at}`,
    '',
    '> Audit d’un export JSON local. Aucune connexion ni écriture Supabase.`,
    '',
    '## Volumétrie',
    '',
    '| Ressource | Total | Niveau absent | Catégorie absente | Questions |',
    '|---|---:|---:|---:|---:|',
  ];
  for (const [type, values] of Object.entries(report.counts)) {
    lines.push(`| ${type} | ${values.total} | ${values.missing_level} | ${values.missing_category} | ${values.questions ?? '—'} |`);
  }
  lines.push('', '## Synthèse', '',
    `- Erreurs : ${report.issue_counts.error}`,
    `- Avertissements : ${report.issue_counts.warning}`,
    `- Informations : ${report.issue_counts.info}`,
    '', '## Anomalies', '');
  if (!report.issues.length) lines.push('Aucune anomalie détectée.');
  for (const item of report.issues) {
    lines.push(`- **[${item.severity.toUpperCase()} / ${item.code}]** ${item.resource_type} — ${item.title ?? item.resource_id ?? 'Ressource sans titre'} : ${item.message}`);
  }
  lines.push('', 'Les titres identiques sont signalés uniquement pour revue humaine. Les ressources ne sont jamais fusionnées automatiquement.', '');
  return lines.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const inputPath = args.find(arg => !arg.startsWith('--'));
  if (!inputPath || !args.includes('--json') && !args.includes('--markdown')) {
    console.error('Usage: node scripts/audit-pedagogical-metadata.mjs <export.json> --json [--out report.json]');
    console.error('   or: node scripts/audit-pedagogical-metadata.mjs <export.json> --markdown [--out report.md]');
    process.exitCode = 2;
    return;
  }
  const outputIndex = args.indexOf('--out');
  const outputPath = outputIndex >= 0 ? args[outputIndex + 1] : null;
  const input = JSON.parse(await readFile(inputPath, 'utf8'));
  const report = auditMetadata(input);
  const content = args.includes('--markdown') ? renderMarkdown(report) : JSON.stringify(report, null, 2);
  if (outputPath) await writeFile(outputPath, content + '\n', 'utf8');
  else process.stdout.write(content + '\n');
  if (report.issue_counts.error > 0) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
