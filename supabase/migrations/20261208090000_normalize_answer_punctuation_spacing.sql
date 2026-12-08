-- Uniformise les espaces autour de la ponctuation dans toutes les corrections
-- qui utilisent quiz_norm_answer : quiz, exercices et examens écrits.
-- Les mots, accents et signes de ponctuation restent comparés exactement.
CREATE OR REPLACE FUNCTION public.quiz_norm_answer(p_val TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT btrim(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(
            replace(
              translate(
                lower(normalize(btrim(coalesce(p_val, '')), NFC)),
                chr(8217) || chr(8216) || chr(96) || chr(171) || chr(187) || chr(8220) || chr(8221),
                repeat(chr(39), 3) || repeat(chr(34), 4)
              ),
              chr(160), ' '
            ),
            chr(39) || '\\s+', chr(39), 'g'
          ),
          '\\s+', ' ', 'g'
        ),
        '\\s*([,;:])\\s*', E'\\\\1 ', 'g'
      ),
      '\\s*([!?]+)\\s*', E'\\\\1 ', 'g'
    )
  );
$$;

NOTIFY pgrst, 'reload schema';
