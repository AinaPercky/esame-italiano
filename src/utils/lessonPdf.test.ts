import test from 'node:test';
import assert from 'node:assert/strict';
import { Lesson } from '../types/lessons';
import { createLessonPdf, normalizePdfText, parsePdfRichParagraphs, stripPdfMarkers } from './lessonPdf';

const sampleLesson: Lesson = {
  id: 'pdf-test', slug: 'passato-prossimo', type: 'grammaire', level: 'A1', duration_min: 10,
  title_it: 'Il passato prossimo', title_fr: 'Le passé composé', objective: 'Former une phrase au passé composé.',
  status: 'published', method: 'inductive', sort_order: 0, access: 'free', created_at: '', updated_at: '',
  blocks: [
    { id: 'dialogue', type: 'dialogue', content: { lines: [{ it: 'Ieri ho studiato.', fr: 'Hier, j’ai étudié.' }] } },
    { id: 'discovery', type: 'discovery', content: { steps: [{ id: 'q1', kind: 'choose', prompt: 'Quelle forme ?', data: {} }] } },
    { id: 'rules', type: 'rules_table', content: { title: 'Choisir l’auxiliaire', label: 'Sujet', columns: ['Auxiliaire'], rows: [{ label: 'Io', cells: ['ho'] }] } },
    { id: 'module', type: 'module', content: { title: 'Exemples', blocks: [{ id: 'example', type: 'example_list', content: { examples: [{ it: 'Ho mangiato.', fr: 'J’ai mangé.' }] } }] } },
    { id: 'recap', type: 'recap', content: { bullets: ['Auxiliaire + participe passé'], model: { it: 'Sono partita.', fr: 'Je suis partie.' } } }
  ]
};

test('génère un PDF A4 non vide à partir des contenus de leçon et des modules', async () => {
  const doc = await createLessonPdf(sampleLesson, { logoDataUrl: null });
  const output = doc.output('arraybuffer');
  assert.ok(Math.abs(doc.internal.pageSize.getWidth() - 210) < 0.1);
  assert.ok(Math.abs(doc.internal.pageSize.getHeight() - 297) < 0.1);
  assert.ok(output.byteLength > 1000);
  assert.match(new TextDecoder().decode(output.slice(0, 8)), /^%PDF-/);
});

test('normalise les caractères invisibles et les flèches qui ne sont pas disponibles dans la police PDF intégrée', () => {
  assert.equal(normalizePdfText('partire → essere\u00a0\u200b'), 'partire devient essere');
});

test('intègre une image d’avatar et l’identité du profil dans le PDF', async () => {
  const sharp = (await import('sharp')).default;
  const image = await sharp({ create: { width: 48, height: 48, channels: 4, background: { r: 47, g: 163, b: 107, alpha: 1 } } }).png().toBuffer();
  const avatarDataUrl = `data:image/png;base64,${image.toString('base64')}`;
  const withoutPhoto = await createLessonPdf(sampleLesson, { logoDataUrl: null, displayName: 'Aina Percky' });
  const withPhoto = await createLessonPdf(sampleLesson, { logoDataUrl: null, avatarDataUrl, displayName: 'Aina Percky' });
  assert.ok(withPhoto.output('arraybuffer').byteLength > withoutPhoto.output('arraybuffer').byteLength + 20);
});

test('parsePdfRichParagraphs et stripPdfMarkers suppriment == / ++ et conservent les sauts de paragraphe', () => {
  assert.equal(stripPdfMarkers("C'==era== una ==bella== ++giornata++."), "C'era una bella giornata.");
  const paragraphs = parsePdfRichParagraphs("LA MIA INFANZIA\n\n==Era== una fredda mattina e C'==era== neve.");
  assert.equal(paragraphs.length, 3);
  assert.deepEqual(paragraphs[0], [{ text: 'LA MIA INFANZIA', highlight: 'none' }]);
  assert.deepEqual(paragraphs[1], []);
  assert.deepEqual(paragraphs[2], [
    { text: 'Era', highlight: 'yellow' },
    { text: " una fredda mattina e C'", highlight: 'none' },
    { text: 'era', highlight: 'yellow' },
    { text: ' neve.', highlight: 'none' }
  ]);
});

test('le PDF supprime les traductions françaises des exemples et surligne ==Era== sans afficher ==', async () => {
  const lessonWithHighlights: Lesson = {
    ...sampleLesson,
    id: 'pdf-imperfetto',
    slug: 'imperfetto-la-mia-infanzia',
    title_it: "L'imperfetto",
    title_fr: "L'imparfait",
    blocks: [
      { id: 'vocab', type: 'vocab_cards', content: { items: [{ it: 'la neve', fr: 'la neige' }] } },
      {
        id: 'rules',
        type: 'rule_cards',
        content: {
          cards: [{
            title: 'Actions contemporaines',
            text: 'Deux actions en même temps.',
            examples: [{
              it: 'Mentre mia nonna cucinava, io giocavo con gli animali.',
              fr: 'Pendant que ma grand-mère cuisinait, je jouais avec les animaux.'
            }]
          }]
        }
      },
      {
        id: 'texte',
        type: 'example_list',
        content: {
          examples: [{
            it: "LA MIA INFANZIA\n\n==Era== una fredda mattina invernale, le case ==erano== coperte di neve e C'==era== una maestra.",
            fr: "MON ENFANCE C'était un froid matin d'hiver, les maisons étaient couvertes de neige."
          }]
        }
      }
    ]
  };

  const doc = await createLessonPdf(lessonWithHighlights, { logoDataUrl: null });
  const pagesContent = (doc.internal.pages || []).filter(Boolean).join('\n');

  assert.doesNotMatch(pagesContent, /==/);
  assert.doesNotMatch(pagesContent, /MON ENFANCE/);
  assert.doesNotMatch(pagesContent, /grand-mère/);
  assert.match(pagesContent, /\(LA\)/);
  assert.match(pagesContent, /\(MIA\)/);
  assert.match(pagesContent, /\(INFANZIA\)/);
  assert.match(pagesContent, /\(Mentre\)/);
  assert.match(pagesContent, /\(Era\)/);
  assert.match(pagesContent, /\(erano\)/);
  assert.match(pagesContent, /la neige/);
  // Yellow highlight fill color (#fef08a -> 254/255, 240/255, 138/255 rounded by jsPDF to 1. 0.94 0.54 rg)
  assert.match(pagesContent, /(?:1\.|0\.996\d*)\s+0\.94\d*\s+0\.54\d*\s+rg/);
});
