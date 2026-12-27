import React from 'react';

export const ITALIAN_SPECIAL_CHARACTERS = ['à', 'è', 'é', 'ì', 'ò', 'ù', 'À', 'È', 'É', 'Ì', 'Ò', 'Ù'] as const;

type Props = {
  onInsert: (character: string) => void;
  disabled?: boolean;
  className?: string;
};

export const ItalianCharacterKeyboard: React.FC<Props> = ({ onInsert, disabled = false, className = '' }) => (
  <fieldset
    lang="it"
    disabled={disabled}
    className={`min-w-0 rounded-xl border border-[#cfe1ec] bg-[#f3f8fb] p-3 ${className}`}
  >
    <legend className="px-1 text-[11px] font-extrabold uppercase tracking-wide text-[#0b3c5d]">
      Caractères italiens
    </legend>
    <div className="flex flex-wrap gap-2">
      {ITALIAN_SPECIAL_CHARACTERS.map(character => (
        <button
          key={character}
          type="button"
          disabled={disabled}
          onMouseDown={event => event.preventDefault()}
          onClick={() => onInsert(character)}
          aria-label={`Insérer le caractère ${character}`}
          className="inline-flex h-11 min-w-11 items-center justify-center rounded-lg border border-[#b9cfdd] bg-white px-3 font-mono text-base font-extrabold text-[#072a3f] shadow-sm transition-colors hover:border-[#0b3c5d] hover:bg-[#e6f0f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3c5d] focus-visible:ring-offset-2 active:bg-[#dcebf4] disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none"
        >
          {character}
        </button>
      ))}
    </div>
    <p className="mt-2 text-[11px] leading-relaxed text-[#607f93]">
      Sélectionnez un caractère pour l’insérer à la position du curseur.
    </p>
  </fieldset>
);
