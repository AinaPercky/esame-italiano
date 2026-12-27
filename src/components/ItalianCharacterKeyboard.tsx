import React from 'react';

export const ITALIAN_SPECIAL_CHARACTERS = ['à', 'è', 'é', 'ì', 'ò', 'ù', 'À', 'È', 'É', 'Ì', 'Ò', 'Ù'] as const;

type Props = {
  onInsert: (character: string) => void;
  disabled?: boolean;
  className?: string;
};

export const ItalianCharacterKeyboard: React.FC<Props> = ({ onInsert, disabled = false, className = '' }) => (
  <div className={`rounded-xl border border-[#cfe1ec] bg-[#f3f8fb] p-3 ${className}`} lang="it" aria-label="Clavier des caractères italiens">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#0b3c5d]">Caractères italiens</span>
      <span className="text-[10px] text-[#607f93]">Touchez un caractère pour l’insérer</span>
    </div>
    <div className="flex flex-wrap gap-2">
      {ITALIAN_SPECIAL_CHARACTERS.map(character => (
        <button
          key={character}
          type="button"
          disabled={disabled}
          onMouseDown={event => event.preventDefault()}
          onClick={() => onInsert(character)}
          aria-label={`Insérer ${character}`}
          className="inline-flex h-10 min-w-10 items-center justify-center rounded-lg border border-[#b9cfdd] bg-white px-3 font-mono text-base font-extrabold text-[#072a3f] shadow-sm transition hover:border-[#0b3c5d] hover:bg-[#e6f0f7] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:h-11 sm:min-w-11 sm:text-lg"
        >
          {character}
        </button>
      ))}
    </div>
  </div>
);
