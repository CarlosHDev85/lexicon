// The words Lexicon itself speaks that the mod and the artifact share, so
// both name the same things the same way. English and Spanish.

import type { Kind, Tongue } from './core'

type Voice = {
  tagline: string
  // The three moves, in order.
  spill: string
  spillHint: string
  words: string
  weave: string
  // Buttons.
  find: string
  finding: string
  more: string
  weaveIt: string
  weaving: string
  copy: string
  copied: string
  again: string
  keep: string
  shelf: string
  // What the reading opens with: "You want …"
  heard: string
  // What each kind of word is called, and what it does.
  kind: Record<Kind, { name: string; does: string }>
  mode: { en: string; es: string; auto: string }
  picked: (n: number) => string
  onShelf: string
  kept: (n: number) => string
}

const en: Voice = {
  tagline: 'Say it rough. Leave with better words.',
  spill: 'Spill it',
  spillHint: 'Type what you want, however it comes out. No need to be clear yet.',
  words: 'Your words',
  weave: 'Woven',
  find: 'Find my words',
  finding: 'Reading you…',
  more: 'More words',
  weaveIt: 'Weave them in',
  weaving: 'Weaving…',
  copy: 'Copy',
  copied: 'Copied',
  again: 'Start over',
  keep: 'Keep',
  shelf: 'Your shelf',
  heard: 'What I heard',
  kind: {
    sharpen: { name: 'Say it sharper', does: 'The exact word for something you said loosely' },
    craft: { name: 'Terms of the craft', does: 'What people in this field call it' },
    bar: { name: 'Raise the bar', does: 'A standard that asks for better work' },
    spark: { name: 'Open it up', does: 'A neighbouring idea you might want' },
  },
  mode: { en: 'English', es: 'Español', auto: 'Auto' },
  picked: n => `${n} picked`,
  onShelf: 'On your shelf',
  kept: n => (n === 1 ? 'Kept 1 new word' : `Kept ${n} new words`),
}

const es: Voice = {
  tagline: 'Dilo como salga. Llévate mejores palabras.',
  spill: 'Suéltalo',
  spillHint: 'Escribe lo que quieres, como te salga. Todavía no hace falta que quede claro.',
  words: 'Tus palabras',
  weave: 'Entretejido',
  find: 'Busca mis palabras',
  finding: 'Leyéndote…',
  more: 'Más palabras',
  weaveIt: 'Entretejerlas',
  weaving: 'Entretejiendo…',
  copy: 'Copiar',
  copied: 'Copiado',
  again: 'Empezar de nuevo',
  keep: 'Guardar',
  shelf: 'Tu estante',
  heard: 'Lo que entendí',
  kind: {
    sharpen: { name: 'Dilo más preciso', does: 'La palabra exacta para algo que dijiste a medias' },
    craft: { name: 'Términos del oficio', does: 'Cómo lo llama la gente de ese campo' },
    bar: { name: 'Sube el listón', does: 'Un estándar que pide mejor trabajo' },
    spark: { name: 'Ábrelo', does: 'Una idea vecina que quizá quieras' },
  },
  mode: { en: 'English', es: 'Español', auto: 'Auto' },
  picked: n => `${n} ${n === 1 ? 'elegida' : 'elegidas'}`,
  onShelf: 'En tu estante',
  kept: n => (n === 1 ? '1 palabra nueva guardada' : `${n} palabras nuevas guardadas`),
}

export const voice = (lang: Tongue): Voice => (lang === 'es' ? es : en)
export type { Voice }
