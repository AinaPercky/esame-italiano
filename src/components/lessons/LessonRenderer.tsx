import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, Download, GripVertical, Lightbulb, LockKeyhole, MessageCircle, RotateCcw, Sparkles, Volume2, X } from 'lucide-react';
import { Lesson, LessonBlock, LessonProgress, DiscoveryStep } from '../../types/lessons';
import { cleanLessonSpeechText } from '../../utils/lessonSpeech';
import { buildLessonOrderItems, buildLessonQuizChoices, getLessonExpectedOrder, isLessonFillBlanksCorrect, isLessonFreeTextCorrect, isLessonOrderCorrect, isLessonQuizChoiceCorrect, LessonOrderItem, LessonQuizChoice, moveLessonOrderItem, normalizeLessonAnswer, normalizeLessonText } from '../../utils/lessonQuiz';
import { isGuidedQuizComplete } from '../../utils/lessonProgress';
import { buildScreens, getFirstDiscoveryScreenIndex, getFirstLessonScreenIndex, lessonScreenSegment, LessonScreen } from '../../utils/lessonScreens';
import { downloadLessonPdf } from '../../utils/lessonPdf';
import { MotsTrousQuestion } from '../motsTrous/MotsTrousQuestion';
import { isReusableMotsTrousBank, noterMotsTrous, MotsTrousDefinition } from '../../utils/motsTrous';
import {
  buildDialogueSegments,
  DialogueEmphasisMark,
  DialogueHighlightMark,
  DialogueToken,
  normalizeDialogueColor
} from '../../utils/lessonDialogueText';
import { AudioPlayer } from '../audio/AudioPlayer';
import {
  GroupedListeningPanel,
  GroupedQcmOptions,
  GroupedQuestionCard
} from '../audio/GroupedListeningPanel';
import { isSafeAudioUrl, normalizeAudioTimeLimitSeconds } from '../../utils/audioMedia';

const TYPE_META: Record<string, { label: string; color: string; soft: string }> = {
  grammaire: { label: 'Grammaire', color: '#2f6fd6', soft: '#e8f1ff' },
  vocabulaire: { label: 'Vocabulaire', color: '#178a55', soft: '#e4f7ee' },
  fonction: { label: 'Fonction', color: '#c2570a', soft: '#fff0e3' },
  theme: { label: 'Thème', color: '#d7263d', soft: '#ffe8ed' },
  prononciation: { label: 'Prononciation', color: '#7a4fd0', soft: '#f0eaff' }
};

export const lessonTypeMeta = (type: string) => TYPE_META[type] || TYPE_META.grammaire;

function speak(text: string) {
  const cleanText = cleanLessonSpeechText(text);
  if (!cleanText || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = 'it-IT';
  utterance.rate = 0.85;
  window.speechSynthesis.speak(utterance);
}

export const AudioButton: React.FC<{ text: string }> = ({ text }) => (
  <button type="button" onClick={() => speak(text)} className="lesson-audio" aria-label={`Écouter : ${cleanLessonSpeechText(text)}`}>
    <Volume2 size={18} />
  </button>
);

export const TypeTag: React.FC<{ type: string }> = ({ type }) => {
  const meta = lessonTypeMeta(type);
  return <span className="lesson-type-tag" style={{ background: meta.color }}>{meta.label}</span>;
};

const RichText: React.FC<{
  text: string;
  revealHighlights?: boolean;
  highlightWordMarks?: DialogueHighlightMark[];
  emphasisWordMarks?: DialogueEmphasisMark[];
}> = ({ text, revealHighlights = false, highlightWordMarks = [], emphasisWordMarks = [] }) => {
  const selectedWords = new Map(
    highlightWordMarks.map(mark => [
      mark.word_index,
      {
        text: mark.text?.toLocaleLowerCase('it-IT'),
        color: normalizeDialogueColor(mark.color)
      }
    ])
  );

  const renderToken = (token: DialogueToken, key: string) => {
    if (!token.isWord || token.wordIndex === null) {
      return <React.Fragment key={key}>{token.raw}</React.Fragment>;
    }
    const selectedMark = selectedWords.get(token.wordIndex);
    const validHighlight =
      selectedMark && (!selectedMark.text || selectedMark.text === token.raw.toLocaleLowerCase('it-IT'));
    if (!validHighlight) {
      return <React.Fragment key={key}>{token.raw}</React.Fragment>;
    }
    return (
      <span key={key} className={`lesson-word lesson-word-manual lesson-word-manual-${selectedMark.color}`}>
        {token.raw}
      </span>
    );
  };

  let wordIndex = 0;
  const parts = text.split(/(==[^=]+==|\+\+[^+]+\+\+)/g);
  return (
    <>
      {parts.map((part, i) => {
        const marked = part.match(/^(==|\+\+)(.*)\1$/);
        if (marked) {
          if (!revealHighlights) return <React.Fragment key={i}>{marked[2]}</React.Fragment>;
          return (
            <span key={i} className={`lesson-word ${part.startsWith('==') ? 'lesson-word-yellow' : 'lesson-word-green'}`}>
              {marked[2]}
            </span>
          );
        }
        const { segments, nextWordIndex } = buildDialogueSegments(part, emphasisWordMarks, wordIndex);
        wordIndex = nextWordIndex;
        return segments.map((segment, segIdx) => {
          if (segment.kind === 'token') {
            return renderToken(segment.token, `${i}-t-${segIdx}`);
          }
          return (
            <span
              key={`${i}-g-${segIdx}`}
              className={`lesson-word-emphasis lesson-word-emphasis-${segment.style} lesson-word-emphasis-${segment.color}`}
            >
              {segment.tokens.map((token, tokIdx) => renderToken(token, `${i}-g-${segIdx}-${tokIdx}`))}
            </span>
          );
        });
      })}
    </>
  );
};

const DialogueBlock: React.FC<{ content: any; showTranslation?: boolean }> = ({ content, showTranslation = true }) => (
  <section className="lesson-dialogue" aria-label="Dialogue en italien">
    {(content.lines || []).map((line: any, i: number) => (
      <div key={i} className={`lesson-dialogue-line ${line.side === 'right' ? 'right' : ''}`}>
        <div className="lesson-dialogue-speaker">{line.speaker}</div>
        <button type="button" onClick={() => speak(line.it)} className="lesson-bubble" aria-label={`Écouter : ${cleanLessonSpeechText(line.it)}`}>
          <span className="lesson-italian">
            <RichText
              text={line.it}
              revealHighlights={(content.highlight_tokens || []).some((mark: any) => mark.line_index === i)}
              highlightWordMarks={(content.highlight_tokens || [])
                .filter((mark: any) => mark.line_index === i)
                .map((mark: any) => ({ word_index: mark.word_index, text: mark.text, color: mark.color }))}
              emphasisWordMarks={(content.emphasis_tokens || [])
                .filter((mark: any) => mark.line_index === i)
                .map((mark: any) => ({
                  word_index: mark.word_index,
                  text: mark.text,
                  color: mark.color,
                  style: mark.style,
                  group_id: mark.group_id
                }))}
            />
          </span>
          {showTranslation && line.fr && <span className="lesson-translation">{line.fr}</span>}
          <span className="lesson-audio" aria-hidden="true"><Volume2 size={18} /></span>
        </button>
      </div>
    ))}
  </section>
);

const ExampleListBlock: React.FC<{ content: any; showTranslation?: boolean }> = ({ content, showTranslation = true }) => (
  <div className="lesson-example-list">
    {(content.examples || []).map((e: any, i: number) => {
      const textIt = String(e.it || '');
      const isPassage = textIt.includes('\n');
      return (
        <button
          className={isPassage ? 'lesson-example lesson-example-passage' : 'lesson-example'}
          type="button"
          key={i}
          onClick={() => speak(textIt)}
          aria-label={isPassage ? `Écouter : ${cleanLessonSpeechText(textIt)}` : undefined}
        >
          {isPassage ? (
            <span className="lesson-example-it lesson-example-it-passage">
              <RichText text={textIt} revealHighlights />
            </span>
          ) : (
            <b><RichText text={textIt} revealHighlights /></b>
          )}
          {showTranslation && e.fr && <small>{e.fr}</small>}
          {isPassage && <span className="lesson-audio" aria-hidden="true"><Volume2 size={18} /></span>}
        </button>
      );
    })}
  </div>
);

interface DiscoveryState {
  completed: string[];
  hints: Record<string, number>;
  revealed: string[];
  notebook: string[];
  answers: Record<string, string>;
}

type DiscoveryCallback = (step: DiscoveryStep, value: any) => void;

const COURSE_BLOCK_TYPES = new Set(['rules_table', 'rule_cards', 'steps_text', 'key_value_list', 'tip', 'warning', 'formula', 'exceptions', 'recap']);

function isBlockVisible(block: LessonBlock, guidedComplete: boolean): boolean {
  if (!guidedComplete && COURSE_BLOCK_TYPES.has(block.type)) return false;
  if (block.type === 'module') {
    const children = block.content?.blocks || [];
    return children.some((child: LessonBlock) => isBlockVisible(child, guidedComplete));
  }
  return true;
}

function Block({ block, discovery, onDiscovery, allBlocks, guidedComplete, revealHighlights }: {
  block: LessonBlock;
  discovery: DiscoveryState;
  onDiscovery: DiscoveryCallback;
  allBlocks: LessonBlock[];
  guidedComplete: boolean;
  revealHighlights?: boolean;
}) {
  if (!isBlockVisible(block, guidedComplete)) return null;
  const c = block.content || {};
  if (block.type === 'dialogue') return <DialogueBlock content={c} />;
  if (block.type === 'listening') {
    return (
      <section className="space-y-3 rounded-2xl border border-[#d8e6ee] bg-white p-4 sm:p-5" aria-label={c.title || 'Écoute audio'}>
        {(c.title || c.description) && (
          <div className="space-y-1">
            {c.title && <h3 className="text-base font-extrabold text-[#072a3f]">{c.title}</h3>}
            {c.description && <p className="text-sm text-[#46657a]">{c.description}</p>}
          </div>
        )}
        <AudioPlayer
          src={c.audio_url || ''}
          title={c.title || 'Extrait audio'}
          filename={c.audio_filename}
          transcript={c.transcript}
          maxPlays={c.max_plays}
        />
      </section>
    );
  }
  if (block.type === 'vocab_cards') return <div className="lesson-card-grid">{(c.items || []).map((x: any, i: number) => <button type="button" className="lesson-vocab-card" key={i} onClick={() => speak(x.it)}><b><RichText text={x.it} revealHighlights /></b><small>{x.fr}</small><span className="lesson-audio" aria-hidden="true"><Volume2 size={18} /></span></button>)}</div>;
  if (block.type === 'rules_table') return <section className="lesson-table-section">{c.title && <h3>{c.title}</h3>}<div className="lesson-table-wrap"><table className="lesson-table"><thead><tr><th>{c.label || ''}</th>{(c.columns || []).map((x: string) => <th key={x}>{x}</th>)}</tr></thead><tbody>{(c.rows || []).map((row: any, i: number) => <tr key={i}><th>{row.label}</th>{(row.cells || []).map((cell: string, j: number) => <td key={j}><button type="button" onClick={() => speak(cell)}>{cell}</button></td>)}</tr>)}</tbody></table></div></section>;
  if (block.type === 'rule_cards') return <div className="lesson-card-grid">{(c.cards || []).map((card: any, i: number) => <article className="lesson-rule-card" key={i}><h4>{card.title}</h4><p><RichText text={card.text} revealHighlights /></p>{(card.examples || []).map((e: any, j: number) => <button className="lesson-example" type="button" key={j} onClick={() => speak(e.it)}><b><RichText text={e.it} revealHighlights /></b><small>{e.fr}</small></button>)}</article>)}</div>;
  if (block.type === 'example_list') return <ExampleListBlock content={c} />;
  if (block.type === 'steps_text') return <ol className="lesson-steps">{(c.steps || []).map((x: any, i: number) => <li key={i}><strong>{x.title}</strong><button type="button" onClick={() => speak(x.it)}><RichText text={x.it} revealHighlights /></button><small>{x.fr}</small></li>)}</ol>;
  if (block.type === 'key_value_list') return <dl className="lesson-key-values">{(c.rows || []).map((x: any, i: number) => <React.Fragment key={i}><dt>{x.key}</dt><dd><RichText text={x.it} revealHighlights />{x.fr && <small>{x.fr}</small>}</dd></React.Fragment>)}</dl>;
  if (block.type === 'chips') return <div className="lesson-chips">{(c.items || []).map((x: any, i: number) => <button type="button" key={i} onClick={() => speak(x.it)}><b><RichText text={x.it} revealHighlights /></b><small>{x.fr}</small></button>)}</div>;
  if (block.type === 'tip' || block.type === 'warning') return <aside className={`lesson-callout ${block.type}`}><Lightbulb size={20} /><p><RichText text={c.text || ''} revealHighlights /></p></aside>;
  if (block.type === 'recap') {
    const keyPoints: string[] = Array.isArray(c.bullets) ? c.bullets : [];
    return <aside className="lesson-recap" aria-label="À retenir">
      <header className="lesson-recap-header">
        <span className="lesson-recap-icon" aria-hidden="true"><Sparkles size={20} /></span>
        <div className="lesson-recap-heading">
          <span className="lesson-recap-eyebrow">Fiche mémo</span>
          <h3>À retenir</h3>
          <p>Les repères essentiels pour ancrer la leçon.</p>
        </div>
        <span className="lesson-recap-count">{keyPoints.length} {keyPoints.length === 1 ? 'repère' : 'repères'}</span>
      </header>
      {keyPoints.length > 0 && <ul className="lesson-recap-list">
        {keyPoints.map((point, index) => <li key={`${index}-${point}`}>
          <span className="lesson-recap-marker" aria-hidden="true"><Check size={15} /></span>
          <span><RichText text={point} revealHighlights /></span>
        </li>)}
      </ul>}
      {c.model && <section className="lesson-recap-model" aria-label="Phrase modèle">
        <span className="lesson-recap-model-label"><BookOpen size={15} /> Phrase modèle</span>
        {c.model.it && <p className="lesson-recap-model-italian"><RichText text={c.model.it} revealHighlights /></p>}
        {c.model.fr && <p className="lesson-recap-model-french">{c.model.fr}</p>}
      </section>}
    </aside>;
  }
  if (block.type === 'formula') return <section className="lesson-formula"><h3>{c.title || 'Formule générale'}</h3>{(c.formulas || []).map((f: any, i: number) => <div key={i} className="lesson-formula-item"><b>{f.label}</b><div className="lesson-formula-parts">{(f.parts || []).map((part: any, j: number) => <span key={j} className={`formula-${part.kind}`}>{part.text}{part.hint && <small>{part.hint}</small>}</span>)}</div>{(f.examples || []).map((e: any, j: number) => <button className="lesson-example" type="button" key={j} onClick={() => speak(e.it)}><b><RichText text={e.it} revealHighlights /></b><small>{e.fr}</small></button>)}</div>)}</section>;
  if (block.type === 'exceptions') return <section className="lesson-exceptions"><h3>{c.title || 'Exceptions'}</h3>{(c.items || []).map((x: any, i: number) => <article key={i}><strong>{x.rule}</strong><p>{x.explanation}</p>{(x.examples || []).map((e: any, j: number) => <button className="lesson-example" type="button" key={j} onClick={() => speak(e.it)}><b><RichText text={e.it} revealHighlights /></b><small>{e.fr}</small></button>)}</article>)}</section>;
  if (block.type === 'module') return <ModuleBlock content={c} discovery={discovery} onDiscovery={onDiscovery} allBlocks={allBlocks} guidedComplete={guidedComplete} />;
  if (block.type === 'discovery') return <DiscoveryBlock content={c} discovery={discovery} onDiscovery={onDiscovery} allBlocks={allBlocks} />;
  return null;
}

const ModuleBlock: React.FC<{ content: any; discovery: DiscoveryState; onDiscovery: DiscoveryCallback; allBlocks: LessonBlock[]; guidedComplete: boolean }> = ({ content, discovery, onDiscovery, allBlocks, guidedComplete }) => {
  const [open, setOpen] = useState(true);
  const visibleBlocks = (content.blocks || []).filter((block: LessonBlock) => isBlockVisible(block, guidedComplete));
  if (!visibleBlocks.length) return null;
  return <section className="lesson-module"><button type="button" className="lesson-module-toggle" onClick={() => setOpen(!open)}><span>{content.emoji || '📘'} {content.title}</span><TypeTag type={content.tag_type || 'theme'} />{open ? <ChevronDown size={19} /> : <ChevronRight size={19} />}</button>{open && <div className="lesson-module-body">{visibleBlocks.map((block: LessonBlock, i: number) => <Block key={block.id || i} block={block} discovery={discovery} onDiscovery={onDiscovery} allBlocks={allBlocks} guidedComplete={guidedComplete} />)}</div>}</section>;
};

const Feedback: React.FC<{ good: boolean; children: React.ReactNode }> = ({ good, children }) => (
  <div className={`lesson-discovery-feedback ${good ? 'good' : 'try-again'}`} role="status">
    {good ? <Check size={17} /> : <MessageCircle size={17} />}
    <span>{children}</span>
  </div>
);

const DiscoveryTableExercise: React.FC<{ data: any; onResult: (answers: Record<string, string>, correct: boolean) => void; disabled?: boolean; verifySignal?: number; hideCheck?: boolean }> = ({ data, onResult, disabled, verifySignal = 0, hideCheck = false }) => {
  const rows = data?.rows || [];
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const missing = rows.flatMap((row: any, rowIndex: number) => (row.cells || []).map((cell: string, cellIndex: number) => ({ rowIndex, cellIndex, cell })).filter(({ rowIndex, cellIndex }: any) => rows[rowIndex].given?.[cellIndex] !== true));
  const choices = Array.from(new Set<string>(rows.flatMap((row: any) => (row.cells || []) as string[]))).map(value => ({ value, label: normalizeLessonText(value) }));
  const validate = () => {
    const correct = missing.every(({ rowIndex, cellIndex, cell }: any) => normalizeLessonAnswer(answers[`${rowIndex}-${cellIndex}`] || '') === normalizeLessonAnswer(cell));
    onResult(answers, correct);
  };
  useEffect(() => { if (verifySignal > 0) validate(); }, [verifySignal]);
  return <div className="lesson-discovery-table-exercise"><div className="lesson-table-wrap"><table className="lesson-table"><thead><tr><th></th>{(data?.columns || []).map((column: string) => <th key={column}>{column}</th>)}</tr></thead><tbody>{rows.map((row: any, rowIndex: number) => <tr key={rowIndex}><th>{row.label}</th>{(row.cells || []).map((cell: string, cellIndex: number) => {
    const given = row.given?.[cellIndex] === true;
    const key = `${rowIndex}-${cellIndex}`;
    return <td key={cellIndex}>{given ? <span>{cell}</span> : <select disabled={disabled} aria-label={`${row.label}, ${data?.columns?.[cellIndex] || `colonne ${cellIndex + 1}`}`} value={answers[key] || ''} onChange={event => setAnswers(previous => ({ ...previous, [key]: event.target.value }))}><option value="">Choisir…</option>{choices.map(choice => <option key={`${key}-${choice.value}`} value={choice.value}>{choice.label}</option>)}</select>}</td>;
  })}</tr>)}</tbody></table></div>{!hideCheck && <button type="button" className="lesson-discovery-check" onClick={validate} disabled={disabled}>Vérifier le tableau</button>}</div>;
};

const QuizDropdown: React.FC<{ choices: LessonQuizChoice[]; onSubmit: (choice: LessonQuizChoice | null) => void; disabled?: boolean; verifySignal?: number; hideCheck?: boolean }> = ({ choices, onSubmit, disabled, verifySignal = 0, hideCheck = false }) => {
  const [selectedId, setSelectedId] = useState('');
  const radioGroupId = useId();
  const selected = choices.find(choice => choice.id === selectedId);
  useEffect(() => { if (verifySignal > 0) onSubmit(selected || null); }, [verifySignal]);
  return (
    <div className="lesson-quiz-answer lesson-quiz-radio-answer">
      {choices.length > 0 ? (
        <fieldset className="lesson-quiz-radio-group" disabled={disabled}>
          <legend>Choisissez une réponse</legend>
          <div className="lesson-quiz-radio-options">
            {choices.map((choice, index) => {
              const checked = Boolean(selectedId) && selectedId === choice.id;
              const inputId = `${radioGroupId}-${choice.id}`;
              return (
                <label key={choice.id} htmlFor={inputId} className={`lesson-quiz-radio-option ${checked ? 'is-selected' : ''} ${disabled ? 'is-disabled' : ''}`}>
                  <input id={inputId} type="radio" name={radioGroupId} value={choice.id} checked={checked} onChange={() => setSelectedId(choice.id)} disabled={disabled} className="lesson-quiz-radio-input" />
                  <span className="lesson-quiz-radio-marker" aria-hidden="true">{String.fromCharCode(65 + index)}</span>
                  <span className="lesson-quiz-radio-label">{choice.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <p className="lesson-quiz-empty" role="status">Cette question ne contient aucun choix de réponse.</p>
      )}
      {!hideCheck && <button type="button" className="lesson-discovery-check" disabled={disabled || !selected} onClick={() => onSubmit(selected || null)}>Vérifier ma réponse</button>}
    </div>
  );
};

const FillBlanksAnswer: React.FC<{
  data: any;
  onResult: (answers: Record<string, string>, correct: boolean) => void;
  disabled?: boolean;
  verifySignal?: number;
  hideCheck?: boolean;
}> = ({ data, onResult, disabled = false, verifySignal = 0, hideCheck = false }) => {
  const items = Array.isArray(data?.items) ? data.items : [];
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const validate = () => onResult(answers, isLessonFillBlanksCorrect(data, answers));
  useEffect(() => { if (verifySignal > 0) validate(); }, [verifySignal]);
  return <div className="lesson-fill-blanks">
    {data?.group_label && <p className="lesson-fill-blanks-group">{data.group_label}</p>}
    {items.map((item: any, index: number) => {
      const key = String(item.id ?? index);
      return <label className="lesson-fill-blank-row" key={key}>
        <span className="lesson-fill-blank-subject">{item.subject}</span>
        <span className="lesson-fill-blank-verb">{item.stem}<span className="lesson-fill-blank-underscores">___</span></span>
        <input
          type="text"
          value={answers[key] || ''}
          onChange={event => setAnswers(previous => ({ ...previous, [key]: event.target.value }))}
          disabled={disabled}
          aria-label={`Terminaison pour ${item.subject} ${item.stem}`}
          placeholder="…"
          autoComplete="off"
          spellCheck={false}
        />
      </label>;
    })}
    {!hideCheck && <button type="button" className="lesson-discovery-check" disabled={disabled || items.length === 0} onClick={validate}>Vérifier les terminaisons</button>}
  </div>;
};

type LessonMotsTrousAnswerProps = {
  definition: MotsTrousDefinition;
  onResult: (answer: string, correct: boolean) => void;
  disabled?: boolean;
  verifySignal?: number;
  hideCheck?: boolean;
};

/** Adaptateur commun entre le composant natif mots_trous et les questionnaires de leçon. */
const LessonMotsTrousAnswer: React.FC<LessonMotsTrousAnswerProps> = ({
  definition, onResult, disabled = false, verifySignal = 0, hideCheck = false
}) => {
  const [answer, setAnswer] = useState('');
  const validate = () => {
    const isReusable = isReusableMotsTrousBank(definition, true);
    const score = noterMotsTrous(definition, answer, undefined, {
      allowReuse: isReusable,
      allowDuplicateBank: true
    });
    onResult(answer, score.maxScore > 0 && score.score === score.maxScore);
  };
  useEffect(() => {
    if (verifySignal > 0) validate();
  }, [verifySignal]);
  return (
    <div className="lesson-mots-trous-answer">
      <MotsTrousQuestion
        definition={definition}
        answer={answer}
        onChange={setAnswer}
        disabled={disabled}
        mode="lesson"
      />
      {!hideCheck && (
        <button type="button" className="lesson-discovery-check" disabled={disabled} onClick={validate}>
          Vérifier les réponses
        </button>
      )}
    </div>
  );
};

const FreeTextAnswer: React.FC<{ onSubmit: (answer: string) => void; disabled?: boolean; verifySignal?: number; hideCheck?: boolean }> = ({ onSubmit, disabled = false, verifySignal = 0, hideCheck = false }) => {
  const [answer, setAnswer] = useState('');
  const answerId = useId();
  useEffect(() => { if (verifySignal > 0) onSubmit(answer); }, [verifySignal]);
  return <div className="lesson-quiz-answer lesson-free-text-answer">
    <label htmlFor={answerId}><span>Rédigez votre réponse</span>
      <textarea id={answerId} rows={3} value={answer} onChange={event => setAnswer(event.target.value)} disabled={disabled} placeholder="Saisissez votre réponse complète…" />
    </label>
    {!hideCheck && <button type="button" className="lesson-discovery-check" disabled={disabled || !answer.trim()} onClick={() => onSubmit(answer)}>Vérifier ma réponse</button>}
  </div>;
};

function initialOrder(items: LessonOrderItem[], data: any): LessonOrderItem[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  const expected = getLessonExpectedOrder(data, items);
  if (expected?.length === shuffled.length && shuffled.length > 1
    && shuffled.every((item, index) => normalizeLessonAnswer(item.value) === normalizeLessonAnswer(expected[index]))) {
    shuffled.push(shuffled.shift()!);
  }
  return shuffled;
}

const ReorderAnswer: React.FC<{ data: any; onSubmit: (values: string[], correct: boolean) => void; disabled?: boolean; verifySignal?: number; hideCheck?: boolean }> = ({ data, onSubmit, disabled = false, verifySignal = 0, hideCheck = false }) => {
  const [items, setItems] = useState<LessonOrderItem[]>(() => initialOrder(buildLessonOrderItems(data), data));
  const instructionId = useId();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [keyboardLiftedId, setKeyboardLiftedId] = useState<string | null>(null);
  const activeDragIndex = useRef<number | null>(null);
  const moveItem = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return;
    setItems(current => moveLessonOrderItem(current, from, to));
    activeDragIndex.current = to;
  };
  const submit = () => {
    const values = items.map(item => item.value);
    onSubmit(values, isLessonOrderCorrect(data, values));
  };
  useEffect(() => { if (verifySignal > 0) submit(); }, [verifySignal]);
  const startPointerDrag = (event: React.PointerEvent<HTMLButtonElement>, index: number, item: LessonOrderItem) => {
    if (disabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    activeDragIndex.current = index;
    setDraggingId(item.id);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Certains navigateurs ne gèrent pas pointer capture. */ }
  };
  const movePointerDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const from = activeDragIndex.current;
    if (from === null) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-order-index]');
    if (!target) return;
    const to = Number(target.dataset.orderIndex);
    if (Number.isInteger(to) && to !== from) moveItem(from, to);
  };
  const finishPointerDrag = () => {
    activeDragIndex.current = null;
    setDraggingId(null);
  };
  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, item: LessonOrderItem, index: number) => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      setKeyboardLiftedId(current => current === item.id ? null : item.id);
      return;
    }
    if (event.key === 'Escape') {
      setKeyboardLiftedId(null);
      return;
    }
    if (keyboardLiftedId !== item.id || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const to = Math.max(0, Math.min(items.length - 1, index + (event.key === 'ArrowUp' ? -1 : 1)));
    moveItem(index, to);
  };
  return <div className="lesson-order-exercise">
    <p className="lesson-order-instructions" id={instructionId}>Faites glisser les éléments pour les remettre dans l’ordre. Au clavier : Espace pour saisir/déposer, puis ↑ ou ↓ pour déplacer.</p>
    <ol className="lesson-order-list" aria-describedby={instructionId} aria-label="Éléments à ordonner">
      {items.map((item, index) => <li key={item.id} data-order-index={index} className={`lesson-order-item ${draggingId === item.id || keyboardLiftedId === item.id ? 'is-dragging' : ''}`} aria-posinset={index + 1} aria-setsize={items.length}>
        <button type="button" className="lesson-order-handle" disabled={disabled} aria-label={`Déplacer ${item.label}`} aria-pressed={keyboardLiftedId === item.id} onPointerDown={event => startPointerDrag(event, index, item)} onPointerMove={movePointerDrag} onPointerUp={finishPointerDrag} onPointerCancel={finishPointerDrag} onLostPointerCapture={finishPointerDrag} onKeyDown={event => handleKeyDown(event, item, index)}>
          <GripVertical size={18} aria-hidden="true" /><span className="lesson-order-position">{index + 1}</span><span>{item.label}</span>
        </button>
      </li>)}
    </ol>
    {!hideCheck && <button type="button" className="lesson-discovery-check" disabled={disabled || items.length < 2} onClick={submit}>Vérifier l’ordre</button>}
    {items.length < 2 && <small>Ajoutez au moins deux éléments à ordonner dans le contenu de la leçon.</small>}
  </div>;
};

function flattenBlocks(blocks: LessonBlock[]): LessonBlock[] {
  return blocks.flatMap(block => [block, ...(block.type === 'module' ? flattenBlocks(block.content?.blocks || []) : [])]);
}

function getDirectCourseBlocks(blocks: LessonBlock[] = []): LessonBlock[] {
  return blocks.flatMap(block => {
    if (block.type === 'dialogue' || block.type === 'discovery') return [];
    if (block.type === 'module') {
      const children = getDirectCourseBlocks(block.content?.blocks || []);
      return children.length ? [{ ...block, content: { ...block.content, blocks: children } }] : [];
    }
    return [block];
  });
}

function getCorrectionEntries(step: DiscoveryStep, formulaPieces: string[], targets: string[]): string[] {
  const data = step.data || {};
  if (step.kind === 'reorder' || step.kind === 'order') return getLessonExpectedOrder(data) || ['Consultez les éléments dans leur ordre attendu.'];
  const explicitAnswer = data.accepted_answers ?? data.acceptedAnswers ?? data.alternatives ?? data.variants
    ?? data.correct_answer ?? data.correctAnswer ?? data.expected_answer ?? data.answer;
  if (explicitAnswer !== undefined && explicitAnswer !== null && explicitAnswer !== '') {
    return Array.isArray(explicitAnswer) ? explicitAnswer.map(value => normalizeLessonText(value)) : [normalizeLessonText(explicitAnswer)];
  }
  if (step.kind === 'choose' || step.kind === 'guess_meaning') {
    const options = data.options || [];
    const markedCorrect = options.filter((option: any) => option.correct === true);
    return (markedCorrect.length ? markedCorrect : options.filter((option: any) => option.correct !== false)).map((option: any) => normalizeLessonText(option.text || option.label || option.short_text || String(option)));
  }
  if (step.kind === 'highlight') return targets.length ? targets.map(target => normalizeLessonText(target)) : ['Relisez les mots ciblés.'];
  if (step.kind === 'complete_table') return (data.rows || []).flatMap((row: any) => (row.cells || []).map((cell: string) => normalizeLessonText(cell)));
  if (step.kind === 'mots_trous') return (data.mots_trous?.phrases || []).map((phrase: any) => normalizeLessonText(`${phrase.debut || ''}${phrase.mot || ''}${phrase.fin || ''}`));
  if (step.kind === 'fill_blanks') return (data.items || []).map((item: any) => normalizeLessonText(`${item.subject} ${item.stem}${item.answer}`));
  if (step.kind === 'build_formula') return formulaPieces.length ? [normalizeLessonText(formulaPieces.join(' '))] : ['Consultez la formule.'];
  if (step.kind === 'compare') {
    const options = data.options || data.sentences || [];
    const markedCorrect = options.filter((option: any) => option.correct === true);
    if (markedCorrect.length) return markedCorrect.map((option: any) => normalizeLessonText(option.text || option.it || option.label || option.short_text || String(option)));
  }
  return [step.insight || step.hints?.[0] || 'Comparez votre réponse avec les exemples et la règle de la leçon.'];
}

const DiscoveryBlock: React.FC<{ content: any; discovery: DiscoveryState; onDiscovery: DiscoveryCallback; allBlocks: LessonBlock[] }> = ({ content, discovery, onDiscovery, allBlocks }) => {
  const steps: DiscoveryStep[] = content.steps || [];
  const firstIncomplete = steps.findIndex(item => !discovery.completed.includes(item.id));
  const initialStepIndex = firstIncomplete >= 0 ? firstIncomplete : Math.max(steps.length - 1, 0);
  const [currentStepIndex, setCurrentStepIndex] = useState(initialStepIndex);
  const step = steps[currentStepIndex];
  const [feedback, setFeedback] = useState<{ good: boolean; text: string } | null>(null);
  const [hasAttempted, setHasAttempted] = useState(false);
  const done = step ? discovery.completed.includes(step.id) : false;
  const hintCount = step ? discovery.hints[step.id] || 0 : 0;
  const sourceId = content.source || step?.data?.source;
  const sourceBlock = sourceId ? allBlocks.find(block => block.id === sourceId) : undefined;

  useEffect(() => {
    setFeedback(null);
    setHasAttempted(false);
  }, [step?.id]);

  if (!step) return null;
  const stepIndex = currentStepIndex;
  const prepareAnswer = (answer: any, message = step.ok || step.insight || 'Bien joué, vous avez trouvé.') => {
    setFeedback({ good: true, text: message });
    onDiscovery(step, answer);
  };
  const answerOption = (choice: LessonQuizChoice | null) => {
    setHasAttempted(true);
    if (!choice) {
      setFeedback({ good: false, text: 'Choisissez une réponse avant de vérifier.' });
      return;
    }
    if (!isLessonQuizChoiceCorrect(step, choice)) {
      setFeedback({ good: false, text: choice.reply || step.ko || 'Pas encore. Relisez l’exemple et réessayez.' });
      return;
    }
    prepareAnswer(choice.value, choice.reply || step.ok || step.insight || 'Exact. Vous pouvez continuer.');
  };
  const answerFreeText = (answer: string) => {
    setHasAttempted(true);
    if (!answer.trim()) {
      setFeedback({ good: false, text: 'Saisissez une réponse avant de vérifier.' });
      return;
    }
    if (!isLessonFreeTextCorrect(step, answer)) {
      setFeedback({ good: false, text: step.ko || 'La réponse ne correspond pas encore. Réessayez sans raccourcir votre phrase.' });
      return;
    }
    prepareAnswer(answer, step.ok || step.insight || 'Réponse enregistrée. Vous pouvez continuer.');
  };
  const answerMotsTrous = (answer: string, correct: boolean) => {
    setHasAttempted(true);
    if (correct) prepareAnswer(answer, step.ok || 'Toutes les réponses sont correctes.');
    else setFeedback({ good: false, text: step.ko || 'Certaines réponses sont incorrectes. Réessayez.' });
  };
  const answerFillBlanks = (answers: Record<string, string>, correct: boolean) => {
    setHasAttempted(true);
    if (correct) prepareAnswer(answers, step.ok || 'Toutes les terminaisons sont correctes.');
    else setFeedback({ good: false, text: step.ko || 'Certaines terminaisons sont incorrectes. Observez le sujet et réessayez.' });
  };
  const answerOrder = (values: string[], correct: boolean) => {
    setHasAttempted(true);
    if (correct) prepareAnswer(values, step.ok || step.insight || 'Ordre correct. Vous pouvez continuer.');
    else setFeedback({ good: false, text: step.ko || 'L’ordre ne correspond pas encore à la réponse attendue. Réessayez.' });
  };
  const revealHint = () => onDiscovery(step, { hint: true });
  const targets: string[] = (step.data?.targets || []).map((target: string) => normalizeLessonAnswer(target));
  const sourceLines = sourceBlock?.type === 'dialogue'
    ? (sourceBlock.content?.lines || []).map((line: any) => ({ speaker: line.speaker, text: line.it }))
    : sourceBlock?.type === 'example_list'
      ? (sourceBlock.content?.examples || []).map((example: any) => ({ speaker: '', text: example.it }))
      : step.data?.text ? [{ speaker: '', text: step.data.text }] : [];
  const formulaBlock = step.data?.formula_block ? allBlocks.find(block => block.id === step.data.formula_block) : undefined;
  const formula = formulaBlock?.content?.formulas?.[Number(step.data?.formula_index) || 0];
  const formulaPieces: string[] = (step.data?.pieces || formula?.parts?.map((part: any) => part.text) || ['préposition', '+', 'article défini', '→', 'forme collée']).map((piece: any) => typeof piece === 'string' ? piece : piece.text);
  const contextWords = sourceLines.flatMap((line: any) => cleanLessonSpeechText(line.text).match(/[\p{L}\p{M}]+/gu) || []);
  const quizChoices = buildLessonQuizChoices(step, contextWords, formulaPieces.join(' '));
  const showCorrection = discovery.revealed.includes(step.id);
  const correctionEntries = getCorrectionEntries(step, formulaPieces, targets);

  return <section className="lesson-discovery" aria-labelledby={`discovery-${step.id}`}>
    <div className="lesson-discovery-head"><span className="lesson-discovery-icon"><Sparkles size={19} /></span><div><span>Quiz de découverte guidée</span><small>Question {Math.min(stepIndex + 1, steps.length)} sur {steps.length}</small></div></div>
    <div className="lesson-discovery-progress" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={stepIndex + (done ? 1 : 0)}><span style={{ width: `${Math.min(100, ((stepIndex + (done ? 1 : 0)) / Math.max(steps.length, 1)) * 100)}%` }} /></div>
    <h3 id={`discovery-${step.id}`}>{step.prompt}</h3>
    {step.kind === 'highlight' && <div className="lesson-highlight-exercise">{sourceLines.map((line: any, i: number) => <p className="lesson-highlight-phrase" key={i}>{line.speaker && <strong>{line.speaker}</strong>}{cleanLessonSpeechText(line.text)}</p>)}</div>}
    {step.kind === 'complete_table' && <DiscoveryTableExercise key={step.id} data={step.data} disabled={done} onResult={(answers, correct) => { setHasAttempted(true); if (correct) prepareAnswer(answers, step.ok || 'Le tableau est complet.'); else setFeedback({ good: false, text: step.ko || 'Certaines cases ne correspondent pas. Vérifiez les formes et réessayez.' }); }} />}
    {step.kind === 'free_text' && <FreeTextAnswer key={step.id} onSubmit={answerFreeText} disabled={done} />}
    {step.kind === 'mots_trous' && step.data?.mots_trous && <LessonMotsTrousAnswer key={step.id} definition={step.data.mots_trous} onResult={answerMotsTrous} disabled={done} />}
    {step.kind === 'fill_blanks' && <FillBlanksAnswer key={step.id} data={step.data} onResult={answerFillBlanks} disabled={done} />}
    {(step.kind === 'reorder' || step.kind === 'order') && <ReorderAnswer key={step.id} data={step.data} onSubmit={answerOrder} disabled={done} />}
    {['choose', 'guess_meaning', 'compare', 'highlight', 'build_formula', 'group'].includes(step.kind) && (quizChoices.length > 0
      ? <QuizDropdown key={step.id} choices={quizChoices} onSubmit={answerOption} disabled={done} />
      : <FreeTextAnswer key={step.id} onSubmit={answerFreeText} disabled={done} />)}
    {feedback && <Feedback good={feedback.good}>
      {feedback.text}
    </Feedback>}
    {hintCount > 0 && <p className="lesson-hint"><Lightbulb size={15} /> {step.hints?.[hintCount - 1] || 'Relisez attentivement les exemples de la leçon.'}</p>}
    {showCorrection && <aside className="lesson-discovery-correction" aria-live="polite"><h4><BookOpen size={17} /> Correction</h4><ul>{correctionEntries.map((entry, i) => <li key={i}>{entry}</li>)}</ul>{step.insight && <p><strong>À retenir :</strong> {step.insight}</p>}</aside>}
    <div className="lesson-discovery-actions">
      <button type="button" onClick={revealHint} disabled={hintCount >= 3 || done}><Lightbulb size={15} /> Indice {hintCount ? `${hintCount}/3` : ''}</button>
      <button type="button" onClick={() => onDiscovery(step, { reveal: true })} aria-expanded={showCorrection} disabled={!hasAttempted && !done}><BookOpen size={15} /> {showCorrection ? 'Correction affichée' : 'Voir la correction'}</button>
    </div>
    {done && !feedback?.good && <Feedback good>Étape terminée. Passez à la suite de la leçon.</Feedback>}
    <nav className="lesson-discovery-navigation" aria-label="Navigation dans la découverte guidée">
      <button type="button" onClick={() => setCurrentStepIndex(index => Math.max(0, index - 1))} disabled={stepIndex === 0}><ChevronLeft size={17} /> Précédent</button>
      <span>Étape {stepIndex + 1} / {steps.length}</span>
      <button type="button" onClick={() => setCurrentStepIndex(index => Math.min(steps.length - 1, index + 1))} disabled={stepIndex >= steps.length - 1}>Suivant <ChevronRight size={17} /></button>
    </nav>
  </section>;
};

export const LessonFullPreview: React.FC<{
  lesson: Lesson;
  progress?: LessonProgress | null;
  revealAll?: boolean;
  onProgress?: (progress: LessonProgress['discovery_state'], done?: boolean) => void;
  onQuiz?: (quizRef: string) => void;
  onNext?: () => void;
}> = ({ lesson, progress, revealAll = false, onProgress, onQuiz, onNext }) => {
  const meta = lessonTypeMeta(lesson.type);
  const savedState = progress?.discovery_state || {};
  const [discovery, setDiscovery] = useState<DiscoveryState>({
    completed: savedState.completedSteps || [],
    hints: savedState.hintsUsed || {},
    revealed: savedState.revealedSteps || [],
    notebook: savedState.notebook || [],
    answers: savedState.freeTextAnswers || {}
  });
  const allBlocks = flattenBlocks(lesson.blocks);
  const allSteps = allBlocks.flatMap(block => block.type === 'discovery' ? block.content?.steps || [] : []);
  const requiresGuidedQuiz = lesson.method === 'inductive' && allSteps.length > 0;
  const guidedComplete = revealAll || !requiresGuidedQuiz || isGuidedQuizComplete(allSteps, discovery.completed, progress?.status);
  const handleDiscovery = (step: DiscoveryStep, value: any) => {
    const completed = [...discovery.completed];
    const revealed = [...discovery.revealed];
    const notebook = [...discovery.notebook];
    const answers = { ...discovery.answers };
    const hints = { ...discovery.hints };
    if (value?.hint) hints[step.id] = Math.min(3, (hints[step.id] || 0) + 1);
    else if (value?.reveal) {
      if (!revealed.includes(step.id)) revealed.push(step.id);
    } else {
      if (!completed.includes(step.id)) completed.push(step.id);
      if (typeof value === 'string') answers[step.id] = value;
      else if (Array.isArray(value)) answers[step.id] = JSON.stringify(value);
      if (step.insight && !notebook.includes(step.insight)) notebook.push(step.insight);
    }
    const next = { ...discovery, completed, hints, revealed, notebook, answers };
    setDiscovery(next);
    onProgress?.({ completedSteps: completed, hintsUsed: hints, revealedSteps: revealed, notebook, freeTextAnswers: answers }, allSteps.length > 0 && isGuidedQuizComplete(allSteps, completed));
  };
  const completed = progress?.status === 'done';
  const completedCount = guidedComplete ? allSteps.length : allSteps.filter(step => discovery.completed.includes(step.id)).length;
  const remainingSteps = allSteps.filter(step => !discovery.completed.includes(step.id));

  return <div className="lessons-root" style={{ '--lesson-accent': meta.color, '--lesson-soft': meta.soft } as React.CSSProperties}>
    <div className="lesson-reader">
      <header className="lesson-reader-header">
        <div className="lesson-reader-heading"><TypeTag type={lesson.type} /><span className="lesson-meta">{lesson.level} · {lesson.duration_min} min · {lesson.method === 'inductive' ? 'Découverte guidée' : 'Cours direct'}</span></div>
        <span className="lesson-status">{completed ? 'Terminée' : 'En cours'}</span>
      </header>
      <h1>{lesson.title_it}</h1>
      <p className="lesson-title-fr">{lesson.title_fr}</p>
      <section className="lesson-objective"><BookOpen size={21} /><div><b>À la fin de la leçon</b><p>{lesson.objective}</p></div></section>
      {allSteps.length > 0 && <div className="lesson-overall-progress"><span>Quiz de découverte</span><strong>{completedCount}/{allSteps.length} questions</strong><div role="progressbar" aria-valuemin={0} aria-valuemax={allSteps.length} aria-valuenow={completedCount}><span style={{ width: `${Math.min(100, (completedCount / allSteps.length) * 100)}%` }} /></div></div>}
      {requiresGuidedQuiz && !guidedComplete && <aside className="lesson-course-locked" role="status"><LockKeyhole size={19} /><div><b>Quiz validés : {completedCount}/{allSteps.length} — le cours reste verrouillé</b><p>Une réponse n’est comptée qu’après le message « Exact » ou « Correct ». Il reste {remainingSteps.length} question(s) à valider :</p><ul>{remainingSteps.map(step => <li key={step.id}>{step.prompt}</li>)}</ul></div></aside>}
      {[...lesson.blocks.filter(b => b.type !== 'recap'), ...lesson.blocks.filter(b => b.type === 'recap')].map((block, i) => <Block key={block.id || i} block={block} discovery={discovery} onDiscovery={handleDiscovery} allBlocks={allBlocks} guidedComplete={guidedComplete} />)}
      {discovery.notebook.length > 0 && <aside className="lesson-notebook"><h3><Sparkles size={18} /> Ce que j’ai découvert</h3><ul>{discovery.notebook.map((item, i) => <li key={i}>{item}</li>)}</ul></aside>}
      <footer className="lesson-reader-footer">
        {lesson.quiz_ref && <button type="button" className="lesson-primary" onClick={() => onQuiz?.(lesson.quiz_ref!)}>Aller au quiz <ChevronRight size={18} /></button>}
        {onNext && <button type="button" className="lesson-secondary" onClick={onNext}>Leçon suivante <ChevronRight size={18} /></button>}
        {!completed && <button type="button" className="lesson-complete" disabled={!guidedComplete} onClick={() => onProgress?.(discovery, true)}><Check size={18} /> {guidedComplete ? 'Marquer comme terminée' : 'Terminez le quiz guidé d’abord'}</button>}
      </footer>
    </div>
  </div>;
};

export const LessonRenderer = LessonFullPreview;

type LessonPlayerProps = {
  lesson: Lesson;
  progress?: LessonProgress | null;
  avatarUrl?: string | null;
  profileName?: string;
  onProgress?: (progress: LessonProgress['discovery_state'], done?: boolean, screen?: number) => void;
  onQuiz?: (quizRef: string) => void;
  onExit?: () => void;
  showClose?: boolean;
  defaultDialogueReviewOpen?: boolean;
};

type StepScreen = Extract<LessonScreen, { kind: 'step' }>;

const LessonDialogueReviewModal: React.FC<{
  blocks: LessonBlock[];
  kind?: 'dialogue' | 'text';
  onClose: () => void;
}> = ({ blocks, kind, onClose }) => {
  const titleId = useId();
  const resolvedKind = kind || (blocks.some(block => block.type === 'dialogue') ? 'dialogue' : 'text');
  const isDialogue = resolvedKind === 'dialogue';
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="lesson-review-backdrop"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="lesson-review-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="lesson-review-header">
          <div className="lesson-review-title-wrap">
            <span className="lesson-review-icon" aria-hidden="true">
              {isDialogue ? <MessageCircle size={18} /> : <BookOpen size={18} />}
            </span>
            <div>
              <h2 id={titleId}>{isDialogue ? 'Dialogue de la leçon' : 'Texte de la leçon'}</h2>
              <p>{isDialogue ? 'Touchez une réplique pour l’écouter en italien' : 'Touchez le texte pour l’écouter en italien'}</p>
            </div>
          </div>
          <button type="button" className="lesson-review-close" onClick={onClose} aria-label={isDialogue ? 'Fermer le dialogue' : 'Fermer le texte'}>
            <X size={18} />
          </button>
        </header>

        <div className="lesson-review-body">
          {blocks.map((block, index) => (
            block.type === 'example_list'
              ? <ExampleListBlock key={block.id || `review-text-${index}`} content={block.content || {}} showTranslation={false} />
              : <DialogueBlock key={block.id || `review-dialogue-${index}`} content={block.content || {}} showTranslation={false} />
          ))}
        </div>

        <footer className="lesson-review-footer">
          <button type="button" className="lesson-review-done-btn" onClick={onClose}>
            {isDialogue ? 'Fermer le dialogue' : 'Fermer le texte'}
          </button>
        </footer>
      </section>
    </div>
  );
};

const LessonQuestionScreen: React.FC<{
  screen: StepScreen;
  allBlocks: LessonBlock[];
  completed: boolean;
  verifySignal: number;
  hasReviewDialogue: boolean;
  reviewKind?: 'dialogue' | 'text';
  dialogueReviewOpen: boolean;
  onOpenDialogueReview: () => void;
  onResult: (correct: boolean, answer: unknown, feedback: string, insight?: string) => void;
}> = ({ screen, allBlocks, completed, verifySignal, hasReviewDialogue, reviewKind = 'dialogue', dialogueReviewOpen, onOpenDialogueReview, onResult }) => {
  const { step, block, stepIndex, total } = screen;
  const sourceId = block.content?.source || step.data?.source;
  const sourceBlock = sourceId ? allBlocks.find(candidate => candidate.id === sourceId) : undefined;
  const sourceLines = sourceBlock?.type === 'dialogue'
    ? (sourceBlock.content?.lines || []).map((line: any) => ({ speaker: line.speaker, text: line.it }))
    : sourceBlock?.type === 'example_list'
      ? (sourceBlock.content?.examples || []).map((example: any) => ({ speaker: '', text: example.it }))
      : step.data?.text ? [{ speaker: '', text: step.data.text }] : [];
  const formulaBlock = step.data?.formula_block ? allBlocks.find(candidate => candidate.id === step.data.formula_block) : undefined;
  const formula = formulaBlock?.content?.formulas?.[Number(step.data?.formula_index) || 0];
  const formulaText = (step.data?.pieces || formula?.parts?.map((part: any) => part.text) || []).map((part: any) => typeof part === 'string' ? part : part?.text).join(' ');
  const contextWords = sourceLines.flatMap((line: any) => cleanLessonSpeechText(line.text).match(/[\p{L}\p{M}]+/gu) || []);
  const choices = buildLessonQuizChoices(step, contextWords, formulaText);
  const [feedback, setFeedback] = useState<{ good: boolean; text: string } | null>(null);

  const report = (answer: unknown, correct: boolean, choiceReply?: string) => {
    const message = correct
      ? [choiceReply || step.ok || 'Exact.', step.insight].filter(Boolean).join(' ')
      : choiceReply || step.ko || 'Pas encore. Réessayez avec une autre réponse.';
    setFeedback({ good: correct, text: message });
    onResult(correct, answer, message, step.insight);
  };

  const handleChoice = (choice: LessonQuizChoice | null) => {
    if (!choice) {
      setFeedback({ good: false, text: 'Choisissez une réponse avant de vérifier.' });
      onResult(false, null, 'Choisissez une réponse avant de vérifier.');
      return;
    }
    report(choice.value, isLessonQuizChoiceCorrect(step, choice), choice.reply);
  };
  const handleFreeText = (answer: string) => {
    if (!answer.trim()) {
      report(answer, false, 'Saisissez une réponse avant de vérifier.');
      return;
    }
    report(answer, isLessonFreeTextCorrect(step, answer));
  };
  const handleOrder = (values: string[], correct: boolean) => {
    report(values, correct);
  };

  const handleFillBlanks = (answers: Record<string, string>, correct: boolean) => report(answers, correct);
  const handleMotsTrous = (answer: string, correct: boolean) => report(answer, correct);

  const handleTable = (answers: Record<string, string>, correct: boolean) => {
    report(JSON.stringify(answers), correct);
  };

  return <section className="lesson-player-question" aria-labelledby={`player-question-${step.id}`}>
    <div className="lesson-player-question-top">
      <div className="lesson-player-kicker">Découverte · Question {stepIndex} sur {total}</div>
      {hasReviewDialogue && (
        <button
          type="button"
          className="lesson-player-review-btn"
          onClick={onOpenDialogueReview}
          aria-haspopup="dialog"
          aria-expanded={dialogueReviewOpen}
        >
          {reviewKind === 'dialogue' ? <MessageCircle size={15} aria-hidden="true" /> : <BookOpen size={15} aria-hidden="true" />}
          <span>{reviewKind === 'dialogue' ? 'Revoir le dialogue' : sourceBlock?.type === 'listening' ? 'Réécouter l’audio' : 'Revoir le texte'}</span>
        </button>
      )}
    </div>
    <h1 id={`player-question-${step.id}`}>{step.prompt}</h1>
    {(() => {
      const directAudioUrl = typeof step.data?.audio_url === 'string' && isSafeAudioUrl(step.data.audio_url) ? step.data.audio_url : '';
      const listeningSource = sourceBlock?.type === 'listening' && isSafeAudioUrl(sourceBlock.content?.audio_url)
        ? sourceBlock.content
        : (!directAudioUrl && !sourceBlock ? allBlocks.find(candidate => candidate.type === 'listening' && isSafeAudioUrl(candidate.content?.audio_url))?.content : null);
      if (directAudioUrl) {
        return (
          <AudioPlayer
            src={directAudioUrl}
            title={step.data?.audio_title || 'Extrait audio de la question'}
            filename={step.data?.audio_filename}
            maxPlays={step.data?.audio_max_plays}
            compact
            className="mb-3"
          />
        );
      }
      if (listeningSource) {
        return (
          <AudioPlayer
            src={listeningSource.audio_url}
            title={listeningSource.title || 'Extrait audio'}
            filename={listeningSource.audio_filename}
            maxPlays={listeningSource.max_plays}
            compact
            className="mb-3"
          />
        );
      }
      return null;
    })()}
    {step.kind === 'highlight' && sourceLines.length > 0 && <div className="lesson-highlight-exercise">{sourceLines.map((line: any, index: number) => <p className="lesson-highlight-phrase" key={index}>{line.speaker && <strong>{line.speaker}</strong>}<RichText text={line.text} revealHighlights={completed} /></p>)}</div>}
    {step.kind === 'mots_trous' && step.data?.mots_trous
      ? <LessonMotsTrousAnswer key={step.id} definition={step.data.mots_trous} onResult={handleMotsTrous} disabled={completed} verifySignal={verifySignal} hideCheck />
      : step.kind === 'complete_table'
      ? <DiscoveryTableExercise key={step.id} data={step.data} disabled={completed} verifySignal={verifySignal} hideCheck onResult={handleTable} />
      : step.kind === 'free_text'
        ? <FreeTextAnswer key={step.id} onSubmit={handleFreeText} disabled={completed} verifySignal={verifySignal} hideCheck />
        : step.kind === 'fill_blanks'
          ? <FillBlanksAnswer key={step.id} data={step.data} onResult={handleFillBlanks} disabled={completed} verifySignal={verifySignal} hideCheck />
          : step.kind === 'reorder' || step.kind === 'order'
          ? <ReorderAnswer key={step.id} data={step.data} onSubmit={handleOrder} disabled={completed} verifySignal={verifySignal} hideCheck />
          : <QuizDropdown key={step.id} choices={choices} onSubmit={handleChoice} disabled={completed} verifySignal={verifySignal} hideCheck />}
    {feedback && <Feedback good={feedback.good}>{feedback.text}</Feedback>}
    {completed && !feedback?.good && <Feedback good>Réponse déjà validée. Continuez.</Feedback>}
  </section>;
};

const GROUPED_LISTENING_SUPPORTED_KINDS = new Set(['choose', 'guess_meaning', 'compare', 'free_text']);

const LessonGroupedListeningScreen: React.FC<{
  listeningBlock: LessonBlock;
  steps: DiscoveryStep[];
  allBlocks: LessonBlock[];
  completedIds: string[];
  verifySignal: number;
  onGroupResult: (completedStepIds: string[], allCorrect: boolean, answers: Record<string, string>) => void;
}> = ({ listeningBlock, steps, allBlocks, completedIds, verifySignal, onGroupResult }) => {
  const c = listeningBlock.content || {};
  const configuredTime = normalizeAudioTimeLimitSeconds(c.time_limit_seconds);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(configuredTime);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setSecondsLeft(configuredTime);
  }, [listeningBlock.id, configuredTime]);

  useEffect(() => {
    if (configuredTime === null || secondsLeft === null || secondsLeft <= 0) return;
    const allDone = steps.every((s) => completedIds.includes(s.id));
    if (allDone) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [configuredTime, secondsLeft, steps, completedIds]);

  const choicesByStep = useMemo(() => {
    const map: Record<string, LessonQuizChoice[]> = {};
    for (const step of steps) {
      const sourceLines = step.data?.text ? [{ speaker: '', text: step.data.text }] : [];
      const formulaBlock = step.data?.formula_block ? allBlocks.find((candidate) => candidate.id === step.data.formula_block) : undefined;
      const formula = formulaBlock?.content?.formulas?.[Number(step.data?.formula_index) || 0];
      const formulaText = (step.data?.pieces || formula?.parts?.map((part: any) => part.text) || []).map((part: any) => typeof part === 'string' ? part : part?.text).join(' ');
      const contextWords = sourceLines.flatMap((line: any) => cleanLessonSpeechText(line.text).match(/[\p{L}\p{M}]+/gu) || []);
      map[step.id] = buildLessonQuizChoices(step, contextWords, formulaText);
    }
    return map;
  }, [steps, allBlocks]);

  const evaluateGroup = () => {
    const passed: string[] = [];
    let allCorrect = true;
    for (const step of steps) {
      const val = (answers[step.id] || '').trim();
      if (completedIds.includes(step.id)) {
        passed.push(step.id);
        continue;
      }
      if (step.kind === 'free_text') {
        if (val && isLessonFreeTextCorrect(step, val)) passed.push(step.id);
        else allCorrect = false;
      } else {
        const choice = (choicesByStep[step.id] || []).find((item) => item.value === val);
        if (choice && isLessonQuizChoiceCorrect(step, choice)) passed.push(step.id);
        else allCorrect = false;
      }
    }
    setChecked(true);
    onGroupResult(passed, allCorrect, answers);
  };

  useEffect(() => {
    if (verifySignal > 0) evaluateGroup();
  }, [verifySignal]);

  const answeredCount = steps.filter((step) => Boolean((answers[step.id] || '').trim()) || completedIds.includes(step.id)).length;
  const correctnessMap: Array<'correct' | 'incorrect' | 'pending'> = steps.map((step) => {
    if (completedIds.includes(step.id)) return 'correct';
    if (!checked) return 'pending';
    const val = (answers[step.id] || '').trim();
    if (step.kind === 'free_text') return val && isLessonFreeTextCorrect(step, val) ? 'correct' : 'incorrect';
    const choice = (choicesByStep[step.id] || []).find((item) => item.value === val);
    return choice && isLessonQuizChoiceCorrect(step, choice) ? 'correct' : 'incorrect';
  });

  const isExpired = configuredTime !== null && secondsLeft !== null && secondsLeft <= 0;

  return (
    <GroupedListeningPanel
      track={{
        id: listeningBlock.id || 'lesson-listening',
        title: c.title || 'Écoute audio',
        url: c.audio_url || '',
        filename: c.audio_filename,
        transcript: c.transcript,
        max_plays: c.max_plays,
        time_limit_seconds: configuredTime
      }}
      heading="Compréhension orale"
      subtitle={c.description || 'Écoutez et réécoutez l’enregistrement puis répondez à toutes les questions.'}
      totalQuestions={steps.length}
      answeredCount={answeredCount}
      answeredMap={steps.map((step) => Boolean((answers[step.id] || '').trim()) || completedIds.includes(step.id))}
      correctnessMap={correctnessMap}
      groupSecondsRemaining={configuredTime !== null ? secondsLeft : null}
      groupTotalSeconds={configuredTime}
      onRestartTimer={configuredTime !== null ? () => setSecondsLeft(configuredTime) : undefined}
    >
      {steps.map((step, idx) => {
        const status = correctnessMap[idx];
        const val = answers[step.id] || '';
        const stepChoices = choicesByStep[step.id] || [];
        const isDone = completedIds.includes(step.id);
        const correctVals = stepChoices.filter((choice) => isLessonQuizChoiceCorrect(step, choice)).map((choice) => choice.value);
        const feedbackMsg = status === 'correct'
          ? (step.ok || 'Bonne réponse !')
          : status === 'incorrect'
            ? (step.ko || 'Réponse incorrecte. Réécoutez et réessayez.')
            : undefined;
        return (
          <GroupedQuestionCard
            key={step.id}
            number={idx + 1}
            prompt={step.prompt}
            answered={Boolean(val.trim()) || isDone}
            status={status}
            feedbackText={feedbackMsg}
          >
            {step.kind === 'free_text' ? (
              <input
                type="text"
                value={val}
                disabled={isDone || isExpired}
                onChange={(event) => {
                  setAnswers((prev) => ({ ...prev, [step.id]: event.target.value }));
                  if (checked) setChecked(false);
                }}
                placeholder="Votre réponse…"
                className="min-h-[46px] w-full rounded-xl border border-[#d8e6ee] bg-[#f8fbfd] px-3.5 py-2 text-sm text-[#072a3f] outline-none focus:border-[#0b3c5d] focus:bg-white disabled:opacity-65"
              />
            ) : (
              <GroupedQcmOptions
                options={stepChoices.map((choice) => ({ value: choice.value, label: choice.label }))}
                selectedValue={val}
                disabled={isDone || isExpired}
                revealStatus={status}
                correctValues={isDone ? correctVals : undefined}
                onSelect={(nextVal) => {
                  setAnswers((prev) => ({ ...prev, [step.id]: nextVal }));
                  if (checked) setChecked(false);
                }}
              />
            )}
          </GroupedQuestionCard>
        );
      })}
    </GroupedListeningPanel>
  );
};

export const LessonPlayer: React.FC<LessonPlayerProps> = ({ lesson, progress, avatarUrl, profileName, onProgress, onQuiz, onExit, showClose = true, defaultDialogueReviewOpen = false }) => {
  const screens = useMemo(() => buildScreens(lesson), [lesson]);
  const savedState = progress?.discovery_state || {};
  const [discovery, setDiscovery] = useState<DiscoveryState>({
    completed: savedState.completedSteps || [],
    hints: savedState.hintsUsed || {},
    revealed: savedState.revealedSteps || [],
    notebook: savedState.notebook || [],
    answers: savedState.freeTextAnswers || {}
  });
  const initialScreen = progress?.status === 'done'
    ? getFirstLessonScreenIndex(screens)
    : Math.min(Math.max(Number(savedState.screen) || 0, 0), screens.length - 1);
  const [screenIndex, setScreenIndex] = useState(initialScreen);
  const [verifySignal, setVerifySignal] = useState(0);
  const [questionPassed, setQuestionPassed] = useState(false);
  const [questionAttempted, setQuestionAttempted] = useState(false);
  const [dialogueReviewOpen, setDialogueReviewOpen] = useState(defaultDialogueReviewOpen);
  const [directReading, setDirectReading] = useState(progress?.status === 'done');
  const [pdfDownloading, setPdfDownloading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const screen = screens[screenIndex] || screens[0];
  const meta = lessonTypeMeta(lesson.type);
  const allBlocks = useMemo(() => flattenBlocks(lesson.blocks), [lesson.blocks]);
  const directLesson = useMemo<Lesson>(() => ({ ...lesson, method: 'direct', blocks: getDirectCourseBlocks(lesson.blocks) }), [lesson]);
  const allSteps = allBlocks.flatMap(candidate => candidate.type === 'discovery' ? candidate.content?.steps || [] : []);
  const guidedComplete = !allSteps.length || isGuidedQuizComplete(allSteps, discovery.completed, progress?.status);
  const reviewMode = progress?.status === 'done';

  useEffect(() => {
    setQuestionPassed(screen?.kind === 'step' && discovery.completed.includes(screen.step.id));
  }, [screenIndex, screen?.kind, screen?.kind === 'step' ? screen.step.id : '', discovery.completed]);

  useEffect(() => {
    setDialogueReviewOpen(defaultDialogueReviewOpen);
  }, [screenIndex, defaultDialogueReviewOpen]);

  const serialize = (state: DiscoveryState, index: number) => ({
    screen: index,
    completedSteps: state.completed,
    hintsUsed: state.hints,
    revealedSteps: state.revealed,
    notebook: state.notebook,
    freeTextAnswers: state.answers
  });

  const persist = (state: DiscoveryState, index: number, done = false) => {
    onProgress?.(serialize(state, index), done, index);
  };

  const openDirectReading = () => {
    if (screen?.kind === 'done') persist(discovery, screenIndex, true);
    setDirectReading(true);
  };

  const handlePdfDownload = async () => {
    setPdfError('');
    setPdfDownloading(true);
    try {
      await downloadLessonPdf(lesson, { avatarUrl, displayName: profileName });
    } catch (error) {
      setPdfError(error instanceof Error ? error.message : 'Le téléchargement du PDF a échoué.');
    } finally {
      setPdfDownloading(false);
    }
  };

  const handleStepResult = (currentScreen: StepScreen, correct: boolean, answer: unknown) => {
    setQuestionAttempted(true);
    setQuestionPassed(correct);
    if (!correct || discovery.completed.includes(currentScreen.step.id)) return;
    const next: DiscoveryState = {
      ...discovery,
      completed: [...discovery.completed, currentScreen.step.id],
      revealed: discovery.revealed.includes(currentScreen.step.id) ? discovery.revealed : [...discovery.revealed, currentScreen.step.id],
      answers: { ...discovery.answers, [currentScreen.step.id]: typeof answer === 'string' ? answer : JSON.stringify(answer) },
      notebook: currentScreen.step.insight && !discovery.notebook.includes(currentScreen.step.insight)
        ? [...discovery.notebook, currentScreen.step.insight]
        : discovery.notebook
    };
    setDiscovery(next);
    persist(next, screenIndex);
  };

  const goTo = (nextIndex: number, enforceGuidedGate = true) => {
    let next = Math.min(Math.max(nextIndex, 0), screens.length - 1);
    if (enforceGuidedGate && !guidedComplete && (screens[next]?.kind === 'part' || screens[next]?.kind === 'done')) {
      const firstIncomplete = screens.findIndex(candidate => candidate.kind === 'step' && !discovery.completed.includes(candidate.step.id));
      if (firstIncomplete >= 0) next = firstIncomplete;
    }
    setScreenIndex(next);
    setVerifySignal(0);
    setQuestionAttempted(false);
    setQuestionPassed(screens[next]?.kind === 'step' && discovery.completed.includes((screens[next] as StepScreen).step.id));
    persist(discovery, next);
  };

  const restartGuidedFromBeginning = () => {
    const clean: DiscoveryState = { completed: [], hints: {}, revealed: [], notebook: [], answers: {} };
    const first = 0;
    setDiscovery(clean);
    setScreenIndex(first);
    setQuestionPassed(false);
    setQuestionAttempted(false);
    setVerifySignal(0);
    setDirectReading(false);
    setPdfError('');
    onProgress?.(serialize(clean, first), false, first);
  };

  const activeListeningGroup = useMemo(() => {
    if (screen?.kind !== 'step') return null;
    const sourceId = screen.block.content?.source;
    const directListening = sourceId
      ? allBlocks.find((candidate) => candidate.id === sourceId && candidate.type === 'listening' && isSafeAudioUrl(candidate.content?.audio_url))
      : undefined;
    if (!directListening) return null;
    const groupSteps: DiscoveryStep[] = screen.block.content?.steps || [];
    if (groupSteps.length < 2) return null;
    if (!groupSteps.every((step) => GROUPED_LISTENING_SUPPORTED_KINDS.has(step.kind))) return null;
    const indices = screens
      .map((item, idx) => (item.kind === 'step' && item.block === screen.block ? idx : -1))
      .filter((idx) => idx >= 0);
    if (indices.length < 2) return null;
    return {
      listeningBlock: directListening,
      steps: groupSteps,
      startIndex: indices[0],
      endIndex: indices[indices.length - 1]
    };
  }, [allBlocks, screen, screens]);

  const handlePrimaryAction = () => {
    if (!screen) return;
    if (activeListeningGroup) {
      const allGroupDone = activeListeningGroup.steps.every((step) => discovery.completed.includes(step.id));
      if (!allGroupDone && !questionPassed) {
        setVerifySignal((value) => value + 1);
        return;
      }
      goTo(activeListeningGroup.endIndex + 1);
      return;
    }
    if (screen.kind === 'step') {
      if (!questionPassed) {
        setVerifySignal(value => value + 1);
        return;
      }
      goTo(screenIndex + 1);
      return;
    }
    if (screen.kind === 'done') {
      persist(discovery, screenIndex, true);
      onExit?.();
      return;
    }
    goTo(screenIndex + 1);
  };

  const firstLessonIndex = getFirstLessonScreenIndex(screens);
  const activeSegment = screen ? lessonScreenSegment(screen) : 'lesson';
  const phaseOrder = ['dialogue', 'discovery', 'lesson'];
  const activePhaseIndex = phaseOrder.indexOf(activeSegment);
  const discoveryBlockFor = (block: LessonBlock) => allBlocks.find(candidate => candidate.type === 'discovery' && (
    candidate.content?.source === block.id || (candidate.content?.steps || []).some((step: DiscoveryStep) => step.data?.source === block.id)
  ));
  const highlightsRevealedFor = (block: LessonBlock) => {
    const source = discoveryBlockFor(block);
    return Boolean(source && (source.content?.steps || []).some((step: DiscoveryStep) => step.kind === 'highlight' && (discovery.completed.includes(step.id) || discovery.revealed.includes(step.id))));
  };

  const introScreens = useMemo(
    () => screens.filter((candidate): candidate is Extract<LessonScreen, { kind: 'dialogue' }> => candidate.kind === 'dialogue'),
    [screens]
  );
  const introPhaseLabel = introScreens.length > 0 && introScreens.every(item => item.block.type === 'listening')
    ? 'Écoute'
    : introScreens.length > 0 && introScreens.every(item => item.block.type !== 'dialogue')
      ? 'Texte'
      : 'Dialogue';

  const currentQuestionDialogueBlocks = useMemo(() => {
    if (screen?.kind !== 'step') return [];
    const sourceId = screen.block.content?.source || screen.step.data?.source;
    const sourceBlock = sourceId ? allBlocks.find(candidate => candidate.id === sourceId) : undefined;
    if (sourceBlock && (sourceBlock.type === 'dialogue' || sourceBlock.type === 'example_list' || sourceBlock.type === 'listening')) {
      return [sourceBlock];
    }
    const dialogueBlocks = allBlocks.filter(candidate => candidate.type === 'dialogue');
    return dialogueBlocks.length > 0 ? dialogueBlocks : introScreens.map(item => item.block);
  }, [allBlocks, introScreens, screen]);

  const currentReviewKind: 'dialogue' | 'text' = currentQuestionDialogueBlocks.some(candidate => candidate.type === 'dialogue')
    ? 'dialogue'
    : 'text';

  const renderExtraBlocks = (extras: LessonBlock[]) => extras.map((extra, index) => <Block key={extra.id || `extra-${index}`} block={extra} discovery={discovery} onDiscovery={() => undefined} allBlocks={allBlocks} guidedComplete={true} />);
  const renderScreen = (current: LessonScreen) => {
    if (current.kind === 'dialogue') return <><Block block={current.block} discovery={discovery} onDiscovery={() => undefined} allBlocks={allBlocks} guidedComplete={true} revealHighlights={highlightsRevealedFor(current.block)} />{renderExtraBlocks(current.extras)}</>;
    if (current.kind === 'step') {
      if (activeListeningGroup) {
        return (
          <LessonGroupedListeningScreen
            key={activeListeningGroup.listeningBlock.id || 'grouped-listening'}
            listeningBlock={activeListeningGroup.listeningBlock}
            steps={activeListeningGroup.steps}
            allBlocks={allBlocks}
            completedIds={discovery.completed}
            verifySignal={verifySignal}
            onGroupResult={(passedIds, allCorrect, groupAnswers) => {
              setQuestionAttempted(true);
              setQuestionPassed(allCorrect);
              const nextCompleted = Array.from(new Set([...discovery.completed, ...passedIds]));
              const nextAnswers = { ...discovery.answers, ...groupAnswers };
              const next: DiscoveryState = {
                ...discovery,
                completed: nextCompleted,
                revealed: Array.from(new Set([...discovery.revealed, ...passedIds])),
                answers: nextAnswers
              };
              setDiscovery(next);
              persist(next, screenIndex);
            }}
          />
        );
      }
      return <LessonQuestionScreen key={current.step.id} screen={current} allBlocks={allBlocks} completed={discovery.completed.includes(current.step.id)} verifySignal={verifySignal} hasReviewDialogue={currentQuestionDialogueBlocks.length > 0} reviewKind={currentReviewKind} dialogueReviewOpen={dialogueReviewOpen} onOpenDialogueReview={() => setDialogueReviewOpen(true)} onResult={(correct, answer) => handleStepResult(current, correct, answer)} />;
    }
    if (current.kind === 'part') return <><Block block={current.block} discovery={discovery} onDiscovery={() => undefined} allBlocks={allBlocks} guidedComplete={true} revealHighlights={current.block.type === 'dialogue' && highlightsRevealedFor(current.block)} />{renderExtraBlocks(current.extras)}</>;
    return <section className="lesson-player-done"><span className="lesson-player-done-mark"><Check size={30} /></span><p className="lesson-player-kicker">Parcours terminé</p><h1>Ottimo lavoro!</h1><p>Vous avez parcouru cette leçon. Vous pouvez maintenant relire le cours sans refaire le guide.</p>
      <div className="lesson-player-completion-actions">
        <button type="button" className="lesson-player-restart-guide" onClick={restartGuidedFromBeginning}><RotateCcw size={17} /> Reprendre le parcours guidé depuis le début</button>
        <button type="button" className="lesson-player-read-course" onClick={openDirectReading}><BookOpen size={17} /> Lire la leçon directement</button>
        <button type="button" className="lesson-player-download-pdf" onClick={() => void handlePdfDownload()} disabled={pdfDownloading}><Download size={17} /> {pdfDownloading ? 'Préparation du PDF…' : 'Télécharger le PDF A4'}</button>
      </div>
      {pdfError && <p className="lesson-pdf-error" role="alert">{pdfError}</p>}
      {lesson.quiz_ref && <button type="button" className="lesson-player-quiz-link" onClick={() => onQuiz?.(lesson.quiz_ref!)}>Accéder au quiz associé <ChevronRight size={16} /></button>}
    </section>;
  };

  if (directReading) return <div className="lessons-root lesson-direct-reading-root" style={{ '--lesson-accent': meta.color, '--lesson-soft': meta.soft } as React.CSSProperties}>
    <header className="lesson-direct-toolbar">
      {showClose && <button type="button" className="lesson-direct-back" onClick={onExit}><X size={17} /> <span className="hidden sm:inline">Retour aux leçons</span><span className="sm:hidden">Retour</span></button>}
      <div className="lesson-direct-toolbar-copy"><span>Révision autonome</span><strong>{lesson.title_it}</strong></div>
      <div className="lesson-direct-toolbar-actions">
        <button type="button" className="lesson-direct-restart" onClick={restartGuidedFromBeginning} title="Reprendre le dialogue et les quiz guidés depuis le début"><RotateCcw size={16} /> Recommencer le guide</button>
        <button type="button" className="lesson-direct-download" onClick={() => void handlePdfDownload()} disabled={pdfDownloading}><Download size={17} /> {pdfDownloading ? 'Préparation…' : 'Télécharger le PDF A4'}</button>
      </div>
    </header>
    {pdfError && <p className="lesson-pdf-error" role="alert">{pdfError}</p>}
    <LessonFullPreview lesson={directLesson} progress={progress ? { ...progress, status: 'done' } : null} revealAll onQuiz={onQuiz} />
  </div>;

  if (!screen) return null;
  const canRedo = reviewMode && getFirstDiscoveryScreenIndex(screens) < firstLessonIndex;
  const isQuestion = screen.kind === 'step';
  const primaryLabel = screen.kind === 'done' ? 'Terminer la leçon' : isQuestion && !questionPassed ? (questionAttempted ? 'Réessayer' : 'Vérifier') : 'Continuer';

  return <div className="lessons-root lesson-player-root" style={{ '--lesson-accent': meta.color, '--lesson-soft': meta.soft } as React.CSSProperties}>
    <div className="lesson-player-shell">
      <header className="lesson-player-header">
        {showClose && <button type="button" className="lesson-player-close" onClick={onExit} aria-label="Fermer la leçon"><X size={21} /></button>}
        <nav className="lesson-player-segments" aria-label="Progression de la leçon">
          {phaseOrder.map((phase, index) => <div key={phase} className={`lesson-player-segment ${index <= activePhaseIndex ? 'active' : ''} ${phase === activeSegment ? 'current' : ''}`}><span /><small>{phase === 'dialogue' ? introPhaseLabel : phase === 'discovery' ? 'Découverte' : 'Leçon'}</small></div>)}
        </nav>
      </header>
      {canRedo && <button type="button" className="lesson-player-redo" onClick={restartGuidedFromBeginning}><RotateCcw size={14} /> Reprendre le parcours guidé depuis le début</button>}
      {screen.kind === 'step' && guidedComplete && <button type="button" className="lesson-player-skip" onClick={() => goTo(firstLessonIndex, false)}>Voir la règle directement</button>}
      <main className="lesson-player-content" key={screenIndex}>
        {screen.kind === 'dialogue' && <div className="lesson-player-dialogue-heading"><h1>{lesson.title_it}</h1><p>{lesson.title_fr}</p></div>}
        {screen.kind === 'part' && <div className="lesson-player-part-heading"><span>Leçon · {screen.index} / {screen.total}</span>{screen.block.type === 'chips' && <h1>Mots du dialogue</h1>}</div>}
        {renderScreen(screen)}
      </main>
      <footer className="lesson-player-actionbar">
        <div className="lesson-player-actionbar-inner">
          <span>{activeListeningGroup ? `Écoute groupée · ${activeListeningGroup.steps.length} questions` : screen.kind === 'step' ? `Question ${screen.stepIndex} sur ${screen.total}` : screen.kind === 'done' ? 'Fin de la leçon' : screen.kind === 'part' ? `Partie ${screen.index} sur ${screen.total}` : 'Prenez le temps d’observer'}</span>
          <button type="button" onClick={handlePrimaryAction} className="lesson-player-primary"><span>{primaryLabel}</span><ChevronRight size={19} /></button>
        </div>
      </footer>
    </div>
    {dialogueReviewOpen && currentQuestionDialogueBlocks.length > 0 && (
      <LessonDialogueReviewModal blocks={currentQuestionDialogueBlocks} kind={currentReviewKind} onClose={() => setDialogueReviewOpen(false)} />
    )}
  </div>;
};
