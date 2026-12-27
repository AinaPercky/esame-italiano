import React, { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import { ItalianCharacterKeyboard } from './ItalianCharacterKeyboard';
import { ShieldAlert } from 'lucide-react';
import { countExpressionEcriteWords } from '../utils/writtenExam';

export interface ExpressionEcriteInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  textareaRef?: React.Ref<HTMLTextAreaElement>;
  placeholder?: string;
  ariaLabel?: string;
  onBlockedClipboard?: (eventType: 'copy_attempt' | 'paste_attempt') => void;
}

export const ExpressionEcriteInput: React.FC<ExpressionEcriteInputProps> = ({
  value,
  onChange,
  disabled = false,
  textareaRef,
  placeholder = 'Rédigez votre texte complet ici…',
  ariaLabel = 'Zone de rédaction d’expression écrite',
  onBlockedClipboard
}) => {
  const [notice, setNotice] = useState<string>('');
  const textareaId = useId();
  const helpId = useId();
  const internalTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingCaretRef = useRef<number | null>(null);
  const setTextareaRefs = useCallback((node: HTMLTextAreaElement | null) => {
    internalTextareaRef.current = node;
    if (typeof textareaRef === 'function') textareaRef(node);
    else if (textareaRef) (textareaRef as React.MutableRefObject<HTMLTextAreaElement | null>).current = node;
  }, [textareaRef]);

  useLayoutEffect(() => {
    const caret = pendingCaretRef.current;
    const textarea = internalTextareaRef.current;
    if (caret === null || !textarea) return;
    pendingCaretRef.current = null;
    textarea.focus({ preventScroll: true });
    textarea.setSelectionRange(caret, caret);
  }, [value]);

  const insertCharacter = useCallback((character: string) => {
    if (disabled) return;
    const textarea = internalTextareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart ?? value.length;
    const end = textarea.selectionEnd ?? value.length;
    const next = value.slice(0, start) + character + value.slice(end);
    pendingCaretRef.current = start + character.length;
    onChange(next);
  }, [disabled, onChange, value]);
  const wordCount = countExpressionEcriteWords(value);
  const charCount = value.length;

  const blockAction = (
    event: React.SyntheticEvent,
    type: 'copy_attempt' | 'paste_attempt',
    message: string
  ) => {
    event.preventDefault();
    event.stopPropagation();
    setNotice(message);
    onBlockedClipboard?.(type);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const key = event.key.toLowerCase();
    const hasModifier = event.ctrlKey || event.metaKey;
    if (hasModifier && !event.altKey) {
      if (key === 'v') {
        blockAction(
          event,
          'paste_attempt',
          'Le collage est désactivé dans ce champ d’expression écrite.'
        );
        return;
      }
      if (key === 'c' || key === 'x') {
        blockAction(
          event,
          'copy_attempt',
          'La copie et le coupage sont désactivés dans ce champ d’expression écrite.'
        );
        return;
      }
    }
    if (event.shiftKey && event.key === 'Insert') {
      blockAction(
        event,
        'paste_attempt',
        'Le collage est désactivé dans ce champ d’expression écrite.'
      );
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-end justify-between gap-2 text-xs text-[#46657a]">
        <div className="min-w-0">
          <label htmlFor={textareaId} className="block text-sm font-extrabold text-[#072a3f]">
            {ariaLabel}
          </label>
          <span id={helpId} className="mt-0.5 block text-[11px] leading-relaxed text-[#607f93]">
            Copier-coller désactivé · Correcteur automatique désactivé
          </span>
        </div>
        <span className="font-mono font-semibold tabular-nums text-[#0b3c5d]">
          {wordCount} mot{wordCount > 1 ? 's' : ''} · {charCount} caractère{charCount > 1 ? 's' : ''}
        </span>
      </div>

      <textarea
        ref={setTextareaRefs}
        id={textareaId}
        value={value}
        disabled={disabled}
        onChange={event => {
          if (disabled) return;
          if (notice) setNotice('');
          onChange(event.target.value);
        }}
        onPaste={event =>
          blockAction(
            event,
            'paste_attempt',
            'Le collage est désactivé dans ce champ d’expression écrite.'
          )
        }
        onCopy={event =>
          blockAction(
            event,
            'copy_attempt',
            'La copie est désactivée dans ce champ d’expression écrite.'
          )
        }
        onCut={event =>
          blockAction(
            event,
            'copy_attempt',
            'Le coupage est désactivé dans ce champ d’expression écrite.'
          )
        }
        onDrop={event =>
          blockAction(
            event,
            'paste_attempt',
            'Le glisser-déposer de texte est désactivé dans ce champ.'
          )
        }
        onDragOver={event => event.preventDefault()}
        onContextMenu={event => event.preventDefault()}
        onKeyDown={handleKeyDown}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        inputMode="text"
        enterKeyHint="enter"
        data-gramm="false"
        data-gramm_editor="false"
        data-enable-grammarly="false"
        aria-describedby={helpId}
        rows={12}
        placeholder={placeholder}
        className="min-h-[260px] max-h-[65dvh] w-full resize-y overflow-y-auto rounded-xl border border-[#b9cfdd] bg-white px-4 py-3.5 text-base leading-7 text-[#072a3f] outline-none transition-colors placeholder:text-slate-400 focus:border-[#0b3c5d] focus-visible:ring-2 focus-visible:ring-[#0b3c5d]/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 sm:min-h-[340px] sm:max-h-[70dvh]"
      />

      <ItalianCharacterKeyboard onInsert={insertCharacter} disabled={disabled} />

      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"
        >
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}

      <p className="text-xs leading-relaxed text-[#607f93]">
        Aucune limite de mots. Si le temps imparti s’écoule avant que vous n’appuyiez sur « Valider », l’intégralité du texte saisi est automatiquement enregistrée.
      </p>
    </div>
  );
};
