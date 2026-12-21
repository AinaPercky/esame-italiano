import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { LessonDraft } from '../../types/lessons';
import {
  addSubtitleToBlocks,
  buildPdfStructureTree,
  computeMultiLevelSteps,
  createHeadingFromReference,
  flattenPdfStructureTree,
  moveRuleCardsToSection,
  orderedCourseEntries,
  pinRecapBlocksLast,
  resolveHeadingCreationParent
} from '../../utils/lessonPdfStructure';
import { LessonPdfStructureEditor } from './LessonPdfStructureEditor';
import { LessonVisualEditor } from './LessonVisualEditor';

const sampleDraft: LessonDraft = {
  slug: 'imperfetto-structure-test',
  type: 'grammaire',
  level: 'A2',
  duration_min: 20,
  title_it: "L'imperfetto",
  title_fr: "L'imparfait",
  objective: 'Organiser les titres et listes multiniveaux.',
  status: 'draft',
  method: 'inductive',
  sort_order: 1,
  access: 'free',
  quiz_ref: null,
  blocks: [
    {
      id: 'sec-1',
      type: 'module',
      content: {
        title: 'Formation générale',
        pdf: { order: 0, numbering: 'auto', includeHeading: true },
        blocks: [
          {
            id: 'steps-1',
            type: 'steps_text',
            content: {
              title: 'Étapes de conjugaison',
              pdf: { order: 0, numbering: 'auto', includeHeading: true },
              steps: [
                { id: 's1', title: '1. Observer le verbe', it: 'Guardare il verbo.', fr: '', pdfLevel: 0, pdfMarker: 'number' },
                { id: 's2', title: 'Identifier le radical', it: 'parlare → parl-', fr: '', pdfLevel: 1, pdfMarker: 'letter' },
                { id: 's3', title: 'Choisir la terminaison', it: '-avo, -evo, -ivo', fr: '', pdfLevel: 1, pdfMarker: 'letter' },
                { id: 's4', title: 'Vérifier les irréguliers', it: 'essere, fare, dire', fr: '', pdfLevel: 0, pdfMarker: 'number' },
                { id: 's5', title: 'Note sur bere', it: 'bevevo', fr: '', pdfLevel: 1, pdfMarker: 'bullet' }
              ]
            }
          }
        ]
      }
    },
    {
      id: 'sec-hidden',
      type: 'formula',
      content: {
        title: 'Formule masquée',
        pdf: { order: 1, includeHeading: false },
        formulas: []
      }
    },
    {
      id: 'sec-2',
      type: 'example_list',
      content: {
        title: 'Exemples choisis',
        pdf: { order: 2, numbering: 'custom', customNumber: 'A.2', includeHeading: true },
        examples: [{ it: 'Da piccolo giocavo.', fr: 'Petit, je jouais.' }]
      }
    }
  ]
};

test('computeMultiLevelSteps calcule les préfixes hiérarchiques exacts sur 4 niveaux', () => {
  const computed = computeMultiLevelSteps([
    { title: '1. Prima fase', pdfLevel: 0, pdfMarker: 'number' },
    { title: 'Osservare gli esempi', pdfLevel: 1, pdfMarker: 'letter' },
    { title: 'Individuare il verbo', pdfLevel: 1, pdfMarker: 'letter' },
    { title: 'Dettaglio extra', pdfLevel: 5, pdfMarker: 'bullet' },
    { title: 'Seconda fase', pdfLevel: 0, pdfMarker: 'number' },
    { title: 'Applicare la regola', pdfLevel: 1, pdfMarker: 'letter' },
    { title: 'Nota libera', pdfLevel: -2, pdfMarker: 'none' }
  ]);

  assert.deepEqual(
    computed.map(item => ({ level: item.level, prefix: item.prefix, title: item.titleText })),
    [
      { level: 0, prefix: '1.', title: 'Prima fase' },
      { level: 1, prefix: 'a)', title: 'Osservare gli esempi' },
      { level: 1, prefix: 'b)', title: 'Individuare il verbo' },
      { level: 3, prefix: '•', title: 'Dettaglio extra' },
      { level: 0, prefix: '2.', title: 'Seconda fase' },
      { level: 1, prefix: 'a)', title: 'Applicare la regola' },
      { level: 0, prefix: '', title: 'Nota libera' }
    ]
  );
});

test('buildPdfStructureTree respecte l’ordre manuel, la numérotation personnalisée et les titres masqués', () => {
  const tree = buildPdfStructureTree(sampleDraft.blocks);
  assert.equal(tree.length, 3);
  assert.equal(tree[0].computedNumberLabel, '1.');
  assert.equal(tree[0].computedHeading, '1. Formation générale');
  assert.equal(tree[0].children[0].computedNumberLabel, '1.1');
  assert.equal(tree[0].children[0].computedHeading, '1.1 Étapes de conjugaison');
  assert.equal(tree[1].isVisible, false);
  assert.equal(tree[1].computedNumberLabel, 'Masqué');
  assert.equal(tree[2].computedNumberLabel, 'A.2');
  assert.equal(tree[2].computedHeading, 'A.2 Exemples choisis');
});

test('LessonPdfStructureEditor rend une interface mobile tactile avec numérotation réelle et liste multiniveau', () => {
  const html = renderToStaticMarkup(
    <LessonPdfStructureEditor draft={sampleDraft} onChange={() => {}} />
  );

  // En-tête, onglets et actions mobiles >= 44px
  assert.match(html, /Structure du PDF/);
  assert.match(html, /Édition/);
  assert.match(html, /Aperçu sommaire/);
  assert.match(html, /Ajouter un titre/);
  assert.match(html, /Réorganiser/);
  assert.match(html, /min-h-11/);

  // Numérotation réelle affichée au lieu des indices bruts
  assert.match(html, />1\.<\/span>/);
  assert.match(html, />1\.1<\/span>/);
  assert.match(html, />A\.2<\/span>/);

  // Liste multiniveau auto-dépliée avec aperçus de marqueurs et contrôles tactiles
  assert.match(html, /Liste à plusieurs niveaux/);
  assert.match(html, />a\)<\/span>/);
  assert.match(html, />b\)<\/span>/);
  assert.match(html, />2\.<\/span>/);
  assert.match(html, />•<\/span>/);
  assert.match(html, /Sous-élément/);
  assert.match(html, /Réduire l’indentation/);
  assert.match(html, /Augmenter l’indentation/);

  // Pas d'anciens encadrés imbriqués épais border-l-2
  assert.doesNotMatch(html, /border-l-2/);
});

test('LessonVisualEditor ne laisse pas fuiter les métadonnées PDF brutes dans Contenu pédagogique', () => {
  const html = renderToStaticMarkup(
    <LessonVisualEditor draft={sampleDraft} onChange={() => {}} />
  );

  assert.doesNotMatch(html, /Pdf Level/i);
  assert.doesNotMatch(html, /Pdf Marker/i);
  assert.doesNotMatch(html, /Include Heading/i);
  assert.doesNotMatch(html, /rounded-full bg-\[#e6f0f7\]/);
});

test('gère l’imbrication des sous-titres sur tous types de blocs et sur les cartes de règles', () => {
  const nestedDraft: LessonDraft = {
    ...sampleDraft,
    blocks: [
      {
        id: 'tbl',
        type: 'rules_table',
        content: { title: 'Tableau de base', pdf: { order: 0, level: 0 }, columns: ['A'], rows: [] }
      },
      {
        id: 'frm',
        type: 'formula',
        content: { title: 'Formule dérivée', pdf: { order: 1, level: 1 }, formulas: [] }
      },
      {
        id: 'ex',
        type: 'example_list',
        content: { title: 'Cas particulier', pdf: { order: 2, level: 2 }, examples: [] }
      },
      {
        id: 'rc',
        type: 'rule_cards',
        content: {
          title: 'Emplois',
          pdf: { order: 3, level: 0 },
          cards: [
            { title: 'Règle générale', text: '...', pdf: { level: 0 } },
            { title: 'Sous-règle imbriquée', text: '...', pdf: { level: 1 } }
          ]
        }
      }
    ]
  };

  const tree = buildPdfStructureTree(nestedDraft.blocks);
  assert.equal(tree[0].computedNumberLabel, '1.');
  assert.equal(tree[1].computedNumberLabel, '1.1');
  assert.equal(tree[1].depth, 1);
  assert.equal(tree[1].canIndent, false);
  assert.equal(tree[1].canOutdent, true);
  assert.equal(tree[2].computedNumberLabel, '1.1.1');
  assert.equal(tree[2].depth, 2);
  assert.equal(tree[3].computedNumberLabel, '2.');
  assert.equal(tree[3].canIndent, true);
  assert.equal(tree[3].ruleCards[0].computedNumberLabel, '2.1');
  assert.equal(tree[3].ruleCards[1].computedNumberLabel, '2.1.1');

  const html = renderToStaticMarkup(
    <LessonPdfStructureEditor draft={nestedDraft} onChange={() => {}} />
  );
  assert.match(html, />1\.1<\/span>/);
  assert.match(html, />1\.1\.1<\/span>/);
  assert.match(html, /Niveau d’imbrication du titre/);
  assert.match(html, /Rattacher sous un titre parent/);
  assert.match(html, /Ajouter un sous-titre/);
});

test('addSubtitleToBlocks ajoute un nouveau sous-titre sous un module ou un bloc standard', () => {
  const withSubUnderTable = addSubtitleToBlocks(
    [
      { id: 't1', type: 'rules_table', content: { title: 'Tableau de base', columns: ['A'], rows: [] } },
      { id: 't2', type: 'example_list', content: { title: 'Exemples', examples: [] } }
    ],
    [0],
    'new-sub-1',
    'Remarque importante'
  );
  const tree1 = buildPdfStructureTree(withSubUnderTable);
  assert.equal(tree1.length, 3);
  assert.equal(tree1[0].computedNumberLabel, '1.');
  assert.equal(tree1[1].computedNumberLabel, '1.1');
  assert.equal(tree1[1].titleText, 'Remarque importante');
  assert.equal(tree1[2].computedNumberLabel, '2.');

  // Ajouter un sous-titre imbriqué sous un sous-titre (1.1 -> 1.1.1)
  const withNestedSub = addSubtitleToBlocks(withSubUnderTable, [1], 'new-sub-2', 'Précision');
  const tree2 = buildPdfStructureTree(withNestedSub);
  assert.equal(tree2[1].children[0].computedNumberLabel, '1.1.1');
  assert.equal(tree2[1].children[0].titleText, 'Précision');
});

test('createHeadingFromReference permet de créer un titre, sous-titre ou sous-sous-titre depuis n’importe quel niveau', () => {
  const initialBlocks: LessonDraft['blocks'] = [
    { id: 't1', type: 'module', content: { title: 'Formation', blocks: [], pdf: { order: 0, level: 0 } } },
    { id: 't2', type: 'example_list', content: { title: 'Exemples', examples: [], pdf: { order: 1, level: 0 } } }
  ];

  // Depuis un titre sans sous-titre : sous-sous-titre bloqué avec un message explicite
  const blockedPlan = resolveHeadingCreationParent(initialBlocks, 't1', 2);
  assert.ok(blockedPlan.reason);

  // 1. Créer un sous-titre (1.1) sous le titre 1.
  const withSub = createHeadingFromReference(initialBlocks, 't1', 1, 'sub-1', 'Base');
  // 2. Créer un sous-sous-titre (1.1.1) depuis 1.1
  const withSubSub = createHeadingFromReference(withSub, 'sub-1', 2, 'subsub-1', 'Détail');
  // 3. Créer un autre sous-sous-titre (1.1.2) depuis 1.1.1
  const withSubSub2 = createHeadingFromReference(withSubSub, 'subsub-1', 2, 'subsub-2', 'Exception');
  // 4. Créer un autre sous-titre (1.2) depuis 1.1.2
  const withSub2 = createHeadingFromReference(withSubSub2, 'subsub-2', 1, 'sub-2', 'Suite');
  // 5. Créer un nouveau titre principal (2.) depuis 1.2 (placé entre 1. Formation et Exemples)
  const withNewTitle = createHeadingFromReference(withSub2, 'sub-2', 0, 't-new', 'Approfondissement');

  const flat = flattenPdfStructureTree(buildPdfStructureTree(withNewTitle));
  assert.deepEqual(
    flat.map(node => `${node.computedNumberLabel} ${node.titleText}`),
    [
      '1. Formation',
      '1.1 Base',
      '1.1.1 Détail',
      '1.1.2 Exception',
      '1.2 Suite',
      '2. Approfondissement',
      '3. Exemples'
    ]
  );

  // Vérification de la section UI dédiée
  const html = renderToStaticMarkup(
    <LessonPdfStructureEditor draft={{ ...sampleDraft, blocks: withNewTitle }} onChange={() => {}} />
  );
  assert.match(html, /Créer à partir d’un élément/);
  assert.match(html, /Point de départ/);
  assert.match(html, /Intitulé du nouvel élément/);
  assert.match(html, /Créer un titre/);
  assert.match(html, /Créer un sous-titre/);
  assert.match(html, /Créer un sous-sous-titre/);
});

test('synchronise la numérotation entre un bloc rule_cards et un sous-titre ajouté, puis déplace des règles en sous-sous-titres', () => {
  const blocks: LessonDraft['blocks'] = [
    { id: 'intro', type: 'module', content: { title: 'Rappels', blocks: [], pdf: { order: 0, level: 0 } } },
    { id: 'ne', type: 'module', content: { title: 'Il pronome NE', blocks: [], pdf: { order: 1, level: 0 } } },
    {
      id: 'ci',
      type: 'rule_cards',
      content: {
        title: 'Il pronome CI',
        pdf: { order: 2, level: 0 },
        cards: [
          { title: 'Le pronom CI', text: 'Intro CI', examples: [{ it: 'Ci vado.', fr: "J'y vais." }] },
          { title: 'ci = qui, in questo posto', text: 'Lieu', examples: [{ it: 'Ci resto.', fr: "J'y reste." }] },
          { title: 'ci = a questa cosa', text: 'Objet indirect', examples: [{ it: 'Ci penso.', fr: "J'y pense." }] },
          { title: 'ci vuole / ci vogliono', text: 'Temps nécessaire', examples: [{ it: 'Ci vuole tempo.', fr: 'Il faut du temps.' }] },
          { title: 'Ci avec l’infinitif et l’impératif', text: 'Enclise', examples: [{ it: 'Vacci!', fr: 'Vas-y !' }] }
        ]
      }
    }
  ];

  // Avant déplacement : ajouter un sous-titre sous "3. Il pronome CI" -> numéroté 3.6 (pas 3.1 !)
  const withSub = addSubtitleToBlocks(blocks, [2], 'ci-regles', "Règles d'emploi");
  const treeBefore = buildPdfStructureTree(withSub);
  assert.equal(treeBefore[2].computedNumberLabel, '3.');
  assert.deepEqual(
    treeBefore[2].ruleCards.map(c => c.computedNumberLabel),
    ['3.1', '3.2', '3.3', '3.4', '3.5']
  );
  assert.equal(treeBefore[3].computedNumberLabel, '3.6');
  assert.equal(treeBefore[3].computedHeading, "3.6 Règles d'emploi");

  // Déplacer les 4 règles [1, 2, 3, 4] dans "Règles d'emploi" (index 3)
  const moved = moveRuleCardsToSection(
    withSub,
    [2],
    [1, 2, 3, 4],
    [3],
    idx => `ci-moved-${idx}`
  );
  const treeAfter = buildPdfStructureTree(moved);
  const flatAfter = flattenPdfStructureTree(treeAfter);

  assert.equal(treeAfter[2].computedNumberLabel, '3.');
  assert.deepEqual(
    treeAfter[2].ruleCards.map(c => c.computedHeading),
    ['3.1 Le pronom CI']
  );
  assert.deepEqual(
    flatAfter.slice(3).map(n => n.computedHeading),
    [
      "3.2 Règles d'emploi",
      '3.2.1 ci = qui, in questo posto',
      '3.2.2 ci = a questa cosa',
      '3.2.3 ci vuole / ci vogliono',
      '3.2.4 Ci avec l’infinitif et l’impératif'
    ]
  );

  // Vérifier qu'aucun contenu ni exemple n'a été perdu et qu'il n'y a pas de doublon de titre PDF
  const movedModule = moved[3];
  assert.equal(movedModule.type, 'module');
  const firstMovedBlock = movedModule.content.blocks[0];
  assert.equal(firstMovedBlock.type, 'rule_cards');
  assert.equal(firstMovedBlock.content.cards[0].text, 'Lieu');
  assert.equal(firstMovedBlock.content.cards[0].examples[0].it, 'Ci resto.');
  assert.equal(firstMovedBlock.content.cards[0].pdf.includeHeading, false);
});

test('garde toujours À retenir (recap) et la carte mentale en fin de leçon après toute modification de structure', () => {
  const blocksWithEarlyRecap: LessonDraft['blocks'] = [
    { id: 'recap-early', type: 'recap', content: { bullets: ['Essentiel à retenir.'], pdf: { order: 0 } } },
    { id: 'm1', type: 'module', content: { title: 'Section 1', blocks: [], pdf: { order: 1, level: 0 } } },
    { id: 'm2', type: 'module', content: { title: 'Section 2', blocks: [], pdf: { order: 2, level: 0 } } }
  ];

  // Même avec pdf.order: 0, recap passe strictement en dernier
  assert.deepEqual(
    orderedCourseEntries(blocksWithEarlyRecap).map(entry => entry.block.id),
    ['m1', 'm2', 'recap-early']
  );

  // pinRecapBlocksLast normalise aussi l'ordre enregistré
  const pinned = pinRecapBlocksLast(blocksWithEarlyRecap);
  assert.equal(pinned[pinned.length - 1].id, 'recap-early');

  // Ajouter un titre racine ou créer un titre depuis m2 ne place jamais le nouveau titre après recap
  const afterAddRoot = addSubtitleToBlocks(blocksWithEarlyRecap, [], 'm3', 'Section 3');
  assert.equal(afterAddRoot[afterAddRoot.length - 1].id, 'recap-early');
  assert.deepEqual(
    orderedCourseEntries(afterAddRoot).map(entry => entry.block.id),
    ['m1', 'm2', 'm3', 'recap-early']
  );

  const afterCreateFromRef = createHeadingFromReference(afterAddRoot, 'm3', 0, 'm4', 'Section 4');
  assert.equal(afterCreateFromRef[afterCreateFromRef.length - 1].id, 'recap-early');
  assert.deepEqual(
    orderedCourseEntries(afterCreateFromRef).map(entry => entry.block.id),
    ['m1', 'm2', 'm3', 'm4', 'recap-early']
  );

  // L'éditeur affiche clairement À retenir et Carte mentale comme éléments verrouillés à la fin
  const html = renderToStaticMarkup(
    <LessonPdfStructureEditor
      draft={{ ...sampleDraft, mind_map_url: 'https://example.com/mindmap.png', blocks: afterCreateFromRef }}
      onChange={() => {}}
    />
  );
  assert.match(html, /À retenir · Carte mentale/);
  assert.match(html, /Toujours placés à la fin du document/);
});
