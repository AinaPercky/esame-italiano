import test from 'node:test';
import assert from 'node:assert/strict';
import { Lesson } from '../types/lessons';
import { collectTocEntries, computeMindMapPageLayout, createLessonPdf, formatPdfListPrefix, normalizePdfText, parsePdfRichParagraphs, stripPdfMarkers } from './lessonPdf';
import { addSubtitleToBlocks, moveRuleCardsToSection } from './lessonPdfStructure';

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

test('numérote les modules et leurs sous-sections à partir de la hiérarchie réelle', async () => {
  const hierarchicalLesson: Lesson = {
    ...sampleLesson,
    id: 'pdf-hierarchy',
    blocks: [
      { id: 'vocab', type: 'vocab_cards', content: { title: 'Vocabulaire essentiel', items: [{ it: 'la posta', fr: 'la poste' }] } },
      {
        id: 'ne',
        type: 'module',
        content: {
          title: 'Il pronome NE',
          blocks: [
            { id: 'ne-quantity', type: 'example_list', content: { title: 'Quantité ou nombre : ne', examples: [{ it: 'Ne ho due.' }] } },
            { id: 'ne-total', type: 'example_list', content: { title: 'Totalité : lo, la, li, le', examples: [{ it: 'Li conosco tutti.' }] } }
          ]
        }
      },
      {
        id: 'ci',
        type: 'module',
        content: {
          title: 'Le pronom ci',
          blocks: [
            { id: 'ci-place', type: 'example_list', content: { title: 'ci = qui, in questo posto', examples: [{ it: 'Ci vado.' }] } },
            { id: 'ci-thing', type: 'example_list', content: { title: 'ci = a questa cosa', examples: [{ it: 'Ci penso io.' }] } }
          ]
        }
      },
      { id: 'recap', type: 'recap', content: { bullets: ['Ne indique une quantité.'] } }
    ]
  };

  assert.deepEqual(collectTocEntries(hierarchicalLesson.blocks), [
    '1. Vocabulaire essentiel',
    '2. Il pronome NE',
    '2.1 Quantité ou nombre : ne',
    '2.2 Totalité : lo, la, li, le',
    '3. Le pronom ci',
    '3.1 ci = qui, in questo posto',
    '3.2 ci = a questa cosa',
    'À retenir'
  ]);

  const doc = await createLessonPdf(hierarchicalLesson, { logoDataUrl: null });
  const pagesContent = (doc.internal.pages || []).filter(Boolean).join('\n');
  assert.match(pagesContent, /\(2\.1 Quantité ou nombre : ne\)/);
  assert.match(pagesContent, /\(2\.2 Totalité : lo, la, li, le\)/);
  assert.match(pagesContent, /\(3\.1 ci = qui, in questo posto\)/);
  assert.match(pagesContent, /\(3\.2 ci = a questa cosa\)/);
  assert.doesNotMatch(pagesContent, /\(3\.1 Quantité ou nombre/);
  assert.doesNotMatch(pagesContent, /\(4\.1 Le pronom ci/);
  assert.doesNotMatch(pagesContent, /\(4\.5/);
});

test('garde le sommaire aligné avec les règles sans titre et les récapitulatifs imbriqués', async () => {
  const lesson: Lesson = {
    ...sampleLesson,
    id: 'pdf-numbering-edge-cases',
    blocks: [
      {
        id: 'rules',
        type: 'rule_cards',
        content: {
          title: '   ',
          cards: [
            { title: '1. Première règle', text: 'Explication.' },
            { title: '2) Deuxième règle', text: 'Autre explication.' }
          ]
        }
      },
      {
        id: 'module',
        type: 'module',
        content: {
          title: 'Module imbriqué',
          blocks: [
            { id: 'steps', type: 'steps_text', content: { title: 'Étapes', steps: [{ title: '1. Première étape', it: 'Prima fase.' }, { title: '2) Deuxième étape', it: 'Seconda fase.' }] } },
            { id: 'examples', type: 'example_list', content: { title: 'Exemples', examples: [{ it: 'Ne ho due.' }] } },
            { id: 'recap-nested', type: 'recap', content: { bullets: ['Récapitulatif du module.'] } }
          ]
        }
      }
    ]
  };

  assert.deepEqual(collectTocEntries(lesson.blocks), [
    '1. Règles d’emploi',
    '1.1 Première règle',
    '1.2 Deuxième règle',
    '2. Module imbriqué',
    '2.1 Étapes',
    '2.2 Exemples',
    'À retenir'
  ]);

  const doc = await createLessonPdf(lesson, { logoDataUrl: null });
  const pagesContent = (doc.internal.pages || []).filter(Boolean).join('\n');
  assert.match(pagesContent, /\(1\. Règles d/);
  assert.match(pagesContent, /emploi\) Tj/);
  assert.match(pagesContent, /\(1\.1 Première règle\)/);
  assert.match(pagesContent, /\(1\.2 Deuxième règle\)/);
  assert.match(pagesContent, /\(Première\) Tj/);
  assert.match(pagesContent, /\(étape\) Tj/);
  assert.equal((pagesContent.match(/\(1\.\) Tj/g) || []).length, 1);
  assert.equal((pagesContent.match(/\(2\.\) Tj/g) || []).length, 1);
  assert.doesNotMatch(pagesContent, /\(2\) Tj/);
  assert.match(pagesContent, /\(2\.2 Exemples\)/);
  assert.match(pagesContent, /\(Récapitulatif\) Tj/);
  assert.match(pagesContent, /\(du\) Tj/);
  assert.match(pagesContent, /\(module\.\) Tj/);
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
  // Yellow highlight fill color (#FFE58A -> 255/255, 229/255, 138/255 rounded by jsPDF to 1. 0.9 0.54 rg)
  assert.match(pagesContent, /(?:1\.|0\.996\d*)\s+0\.9\d*\s+0\.54\d*\s+rg/);
  // Mini-sommaire replaces the old intro sentence
  assert.match(pagesContent, /SOMMAIRE DE LA FICHE/);
  assert.doesNotMatch(pagesContent, /Cette fiche rassemble/);
});

test('affiche le mini-sommaire, les flèches vectorielles, les terminaisons de conjugaison, le vocabulaire sur 2 paires et la carte mentale titrée', async () => {
  const longVocab = Array.from({ length: 16 }, (_, index) => ({
    it: `mestiere ${index + 1}`,
    fr: `métier ${index + 1}`,
    category: index < 8 ? 'Santé' : 'Artisanat'
  }));
  const fullLesson: Lesson = {
    ...sampleLesson,
    id: 'pdf-design-full',
    title_it: 'Imperfetto e mestieri',
    title_fr: 'Imparfait et métiers',
    blocks: [
      { id: 'vocab', type: 'vocab_cards', content: { title: 'Les métiers', items: longVocab } },
      {
        id: 'conj',
        type: 'rules_table',
        content: {
          title: 'Conjugaison de parlare',
          label: 'Pronom',
          columns: ['Radical + terminaison', 'Terminaison'],
          rows: [
            { label: 'Io', cells: ['parlavo', '-avo'] },
            { label: 'Tu', cells: ['parlavi', '-avi'] },
            { label: 'Lui / Lei', cells: ['parlava', '-ava'] },
            { label: 'Noi', cells: ['parlavamo', '-avamo'] }
          ]
        }
      },
      { id: 'tip', type: 'tip', content: { text: 'partire → essere dans les temps composés.' } },
      { id: 'recap', type: 'recap', content: { bullets: ['Observer le sujet'], model: { it: 'Da bambino parlavo molto.' } } }
    ]
  };

  const doc = await createLessonPdf(fullLesson, { logoDataUrl: null });
  const pagesContent = (doc.internal.pages || []).filter(Boolean).join('\n');

  assert.match(pagesContent, /SOMMAIRE DE LA FICHE/);
  assert.match(pagesContent, /EXEMPLE MODÈLE/);
  assert.doesNotMatch(pagesContent, /\(FORMULE\)/);
  assert.doesNotMatch(pagesContent, /devient/);
  // Theme headers in 4-column vocab table
  assert.match(pagesContent, /SANTÉ/);
  assert.match(pagesContent, /ARTISANAT/);
  // Conjugation stem & ending rendered in PerckyLingua blue (#2B6CB0 -> 0.169 0.424 0.69 rg)
  assert.match(pagesContent, /0\.169\s+0\.424\s+0\.69\s+rg/);
  assert.match(pagesContent, /\(parl\)/);
  assert.match(pagesContent, /\(avo\)/);
});

test('computeMindMapPageLayout maximise l’espace de la carte mentale et adapte l’orientation à l’image', () => {
  const landscape = computeMindMapPageLayout(1600, 900);
  assert.equal(landscape.orientation, 'landscape');
  assert.equal(landscape.pageWidth, 297);
  assert.equal(landscape.pageHeight, 210);
  assert.equal(landscape.maxWidth, 285);
  assert.equal(landscape.maxHeight, 198);
  assert.ok(landscape.imageWidth >= 285);

  const portrait = computeMindMapPageLayout(900, 1400);
  assert.equal(portrait.orientation, 'portrait');
  assert.equal(portrait.pageWidth, 210);
  assert.equal(portrait.pageHeight, 297);
  assert.equal(portrait.maxWidth, 198);
  assert.equal(portrait.maxHeight, 285);
  assert.ok(portrait.imageHeight >= 284);
});

test('les exemples utilisent une tabulation sans barre verticale bleue ni excès de couleur', async () => {
  const examplesOnlyLesson: Lesson = {
    ...sampleLesson,
    id: 'pdf-sober-examples',
    blocks: [
      {
        id: 'kv',
        type: 'key_value_list',
        content: {
          title: 'Catégories',
          rows: [{ key: 'La routine', it: 'svegliarsi, alzarsi' }]
        }
      },
      {
        id: 'ex',
        type: 'example_list',
        content: {
          title: 'Exemples d’utilisation',
          examples: [{ it: 'Mi sveglio alle sette.', fr: 'Je me réveille à sept heures.' }]
        }
      }
    ]
  };

  const doc = await createLessonPdf(examplesOnlyLesson, { logoDataUrl: null });
  const pagesContent = (doc.internal.pages || []).filter(Boolean).join('\n');
  const bodyContent = pagesContent.slice(pagesContent.indexOf('(1. Catégories)'));

  // Aucune barre ni texte bleu vif (#2B6CB0 -> 0.169 0.424 0.69) sur les exemples
  assert.doesNotMatch(bodyContent, /0\.169\s+0\.424\s+0\.69\s+(?:rg|RG)/);
  assert.doesNotMatch(bodyContent, /0\.17\s+0\.42\s+0\.69\s+(?:rg|RG)/);
  // Le titre reste aligné à gauche (MARGIN=20mm -> ~56.69pt) tandis que l'exemple est tabulé (MARGIN+7=27mm -> ~76.54pt)
  assert.match(pagesContent, /56\.69\d*\s+[\d.]+\s+Td\s*\n\s*\(1\. Catégories\)/);
  assert.match(pagesContent, /76\.53\d*\s+[\d.]+\s+Td\s*\n\s*\(Mi\)/);
});

test('l’en-tête répété d’un tableau sur la page 2 démarre sous le trait d’en-tête sans chevauchement', async () => {
  const manyVocab = Array.from({ length: 80 }, (_, index) => ({
    it: `vocabolo italiano ${index + 1}`,
    fr: `mot français ${index + 1}`
  }));
  const longLesson: Lesson = {
    ...sampleLesson,
    id: 'pdf-long-table',
    blocks: [
      { id: 'vocab', type: 'vocab_cards', content: { title: 'Vocabulaire long', items: manyVocab } }
    ]
  };

  const doc = await createLessonPdf(longLesson, { logoDataUrl: null });
  assert.ok(doc.getNumberOfPages() >= 2);
  const page2Stream = (doc.internal.pages[2] as unknown as string[]).join('\n');
  // Le trait d'en-tête est à y=16.5mm (~795.12pt depuis le bas).
  // L'en-tête navy du tableau sur la page 2 doit démarrer à TOP_CONTENT=26mm (~768.19pt), jamais au-dessus de 795pt.
  const navyHeaderRectMatch = page2Stream.match(/0\.04\d*\s+0\.16\d*\s+0\.26\d*\s+rg\s*\n\s*[\d.]+\s+([\d.]+)\s+[\d.]+\s+-[\d.]+\s+re/);
  assert.ok(navyHeaderRectMatch, 'Rectangle d’en-tête navy introuvable sur la page 2');
  const headerRectTopPt = Number(navyHeaderRectMatch[1]);
  assert.ok(headerRectTopPt < 780, `L’en-tête du tableau (${headerRectTopPt}pt) ne doit pas chevaucher la ligne d’en-tête à ~795pt`);
});

test('respecte les titres PDF personnalisés, masqués et l’ordre manuel', () => {
  const entries = collectTocEntries([
    { id: 'second', type: 'example_list', content: { title: 'Exemples', pdf: { order: 2, title: 'Illustrations', numbering: 'custom', customNumber: 'B.1' }, examples: [] } },
    { id: 'first', type: 'formula', content: { title: 'Formule', pdf: { order: 1, title: 'Construction', numbering: 'none' }, formulas: [] } },
    { id: 'hidden', type: 'rules_table', content: { title: 'Tableau caché', pdf: { order: 3, includeHeading: false }, columns: [], rows: [] } }
  ]);
  assert.deepEqual(entries, ['Construction', 'B.1 Illustrations']);
});

test('les sous-sections de cartes de règles acceptent une numérotation personnalisée', () => {
  const entries = collectTocEntries([
    { id: 'rules', type: 'rule_cards', content: { title: 'Règles', cards: [
      { title: 'Première règle', pdf: { numbering: 'custom', customNumber: 'A)' } },
      { title: 'Deuxième règle', pdf: { numbering: 'none' } }
    ] } }
  ]);
  assert.deepEqual(entries, ['1. Règles', 'A) Première règle', 'Deuxième règle']);
});

test('formate les marqueurs des listes multiniveaux', () => {
  assert.equal(formatPdfListPrefix(0, 'number'), '1.');
  assert.equal(formatPdfListPrefix(1, 'letter'), 'b)');
  assert.equal(formatPdfListPrefix(0, 'bullet'), '•');
  assert.equal(formatPdfListPrefix(0, 'none'), '');
});

test('un titre masqué ne consomme pas de numéro de section', () => {
  const entries = collectTocEntries([
    { id: 'hidden', type: 'formula', content: { title: 'Masqué', pdf: { includeHeading: false } } },
    { id: 'visible', type: 'example_list', content: { title: 'Visible' } }
  ]);
  assert.deepEqual(entries, ['1. Visible']);
});

test('les sous-titres imbriqués via pdf.level produisent 1., 1.1, 1.1.1 dans le sommaire et le PDF', async () => {
  const lessonWithNestedSubtitles: Lesson = {
    ...sampleLesson,
    id: 'pdf-nested-subtitles',
    blocks: [
      { id: 't1', type: 'vocab_cards', content: { title: 'Base lexicale', pdf: { order: 0, level: 0 }, items: [{ it: 'casa', fr: 'maison' }] } },
      { id: 't1-1', type: 'formula', content: { title: 'Structure dérivée', pdf: { order: 1, level: 1 }, formulas: [] } },
      { id: 't1-1-1', type: 'example_list', content: { title: 'Application précise', pdf: { order: 2, level: 2 }, examples: [{ it: 'A casa mia.' }] } }
    ]
  };

  assert.deepEqual(collectTocEntries(lessonWithNestedSubtitles.blocks), [
    '1. Base lexicale',
    '1.1 Structure dérivée',
    '1.1.1 Application précise'
  ]);

  const doc = await createLessonPdf(lessonWithNestedSubtitles, { logoDataUrl: null });
  const pagesContent = (doc.internal.pages || []).filter(Boolean).join('\n');
  assert.match(pagesContent, /\(1\.1 Structure dérivée\)/);
  assert.match(pagesContent, /\(1\.1\.1 Application précise\)/);
});

test('collectTocEntries et createLessonPdf restent synchronisés après déplacement de cartes rule_cards dans un sous-titre', async () => {
  const baseBlocks: Lesson['blocks'] = [
    { id: 's1', type: 'module', content: { title: 'Intro', blocks: [], pdf: { order: 0, level: 0 } } },
    { id: 's2', type: 'module', content: { title: 'Il pronome NE', blocks: [], pdf: { order: 1, level: 0 } } },
    {
      id: 'ci',
      type: 'rule_cards',
      content: {
        title: 'Il pronome CI',
        pdf: { order: 2, level: 0 },
        cards: [
          { title: 'Le pronom CI', text: 'Présentation', examples: [{ it: 'Ci vado.' }] },
          { title: 'ci = qui, in questo posto', text: 'Lieu', examples: [{ it: 'Ci abito.' }] },
          { title: 'ci = a questa cosa', text: 'Chose', examples: [{ it: 'Ci credo.' }] }
        ]
      }
    }
  ];

  // Avant déplacement : le sous-titre suit 3.3 -> 3.4
  const withSubtitle = addSubtitleToBlocks(baseBlocks, [2], 'ci-regles', "Règles d'emploi");
  assert.deepEqual(collectTocEntries(withSubtitle), [
    '1. Intro',
    '2. Il pronome NE',
    '3. Il pronome CI',
    '3.1 Le pronom CI',
    '3.2 ci = qui, in questo posto',
    '3.3 ci = a questa cosa',
    "3.4 Règles d'emploi"
  ]);

  // Après déplacement : 3.1 + 3.2 -> 3.2.1, 3.2.2 sans titre dupliqué
  const movedBlocks = moveRuleCardsToSection(withSubtitle, [2], [1, 2], [3], idx => `moved-${idx}`);
  assert.deepEqual(collectTocEntries(movedBlocks), [
    '1. Intro',
    '2. Il pronome NE',
    '3. Il pronome CI',
    '3.1 Le pronom CI',
    "3.2 Règles d'emploi",
    '3.2.1 ci = qui, in questo posto',
    '3.2.2 ci = a questa cosa'
  ]);

  const doc = await createLessonPdf(
    { ...sampleLesson, id: 'pdf-ci-sync', blocks: movedBlocks },
    { logoDataUrl: null }
  );
  const pagesContent = (doc.internal.pages || []).filter(Boolean).join('\n');
  assert.match(pagesContent, /\(3\.2 Règles d'emploi\)/);
  assert.match(pagesContent, /\(3\.2\.1 ci = qui, in questo posto\)/);
  assert.match(pagesContent, /\(Ci\)/);
  assert.match(pagesContent, /\(abito\.\)/);
  // Aucun doublon de titre (1 dans le sommaire + 1 dans le corps = 2 occurrences maximum)
  assert.equal((pagesContent.match(/\(3\.2\.1 ci = qui, in questo posto\)/g) || []).length, 2);
});

test('createLessonPdf place toujours À retenir après toutes les sections, même si recap est imbriqué ou placé en premier', async () => {
  const reorderedLesson: Lesson = {
    ...sampleLesson,
    id: 'pdf-recap-always-last',
    blocks: [
      { id: 'recap-top', type: 'recap', content: { bullets: ['Synthèse finale.'], pdf: { order: 0 } } },
      {
        id: 'sec-1',
        type: 'module',
        content: {
          title: 'Première section',
          pdf: { order: 1, level: 0 },
          blocks: [
            { id: 'recap-inner', type: 'recap', content: { bullets: ['Note finale imbriquée.'], pdf: { order: 0 } } },
            { id: 'ex-1', type: 'example_list', content: { title: 'Exemples 1', examples: [{ it: 'Uno.' }], pdf: { order: 1 } } }
          ]
        }
      },
      {
        id: 'sec-2',
        type: 'module',
        content: {
          title: 'Dernière section ajoutée',
          pdf: { order: 2, level: 0 },
          blocks: [
            { id: 'ex-2', type: 'example_list', content: { title: 'Exemples 2', examples: [{ it: 'Due.' }], pdf: { order: 0 } } }
          ]
        }
      }
    ]
  };

  assert.deepEqual(collectTocEntries(reorderedLesson.blocks), [
    '1. Première section',
    '1.1 Exemples 1',
    '2. Dernière section ajoutée',
    '2.1 Exemples 2',
    'À retenir'
  ]);

  const doc = await createLessonPdf(reorderedLesson, { logoDataUrl: null });
  const pagesContent = (doc.internal.pages || []).filter(Boolean).join('\n');
  const lastSectionIdx = pagesContent.lastIndexOf('(2.1 Exemples 2)');
  const recapTopIdx = pagesContent.indexOf('(Synthèse)');
  const recapInnerIdx = pagesContent.indexOf('(imbriquée.)');
  assert.ok(lastSectionIdx >= 0);
  assert.ok(recapTopIdx > lastSectionIdx, 'Le bloc recap racine doit apparaître après la dernière section');
  assert.ok(recapInnerIdx > lastSectionIdx, 'Le bloc recap imbriqué doit apparaître après la dernière section');
});
