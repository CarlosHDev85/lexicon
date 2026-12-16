// What the pane, its toasts and /lex say beyond the words the mod shares with
// the artifact (hooks/voice.ts). English and Spanish.

import type { Tongue } from './core'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const en = {
  commandDescription: 'Lexicon: /lex opens it · /lex <what you want> finds words · /lex word: definition adds one',
  commandSaved: 'Saved to your shelf.',
  commandUsage: 'Use: /lex word: definition',
  commandOpened: 'Lexicon open.',
  commandReading: 'Lexicon is finding words for that.',

  // Spill
  spillPlaceholder: 'make me a… it should feel like… and don’t…',
  fromBox: 'Use my message box',
  boxEmpty: 'Your message box is empty',
  writeFirst: 'Spill something first',
  stop: 'Stop',
  cost: 'Words from the shelf are instant and free. Find my words and Weave ask Claude, on your usage.',
  instant: 'Off the shelf, while you type',
  findFailed: (why: string) => `Couldn’t find words: ${why}`,
  noWords: 'Nothing came back; try saying a bit more',

  // Words
  pickHint: 'Press a word to pick it.',
  why: 'For you',

  // Picked
  retellHint: 'Say it again in your own words up top (each one lights up when you use it), or let me work them in.',
  pickFirst: 'Pick a word or two first',
  alreadyKept: 'Already on your shelf',

  // Woven
  weaveFailed: (why: string) => `Couldn’t weave: ${why}`,
  weaveUnreadable: 'Couldn’t read the result; try again',
  used: 'used',
  skipped: 'left out',
  toBox: 'Put in message box',
  placed: 'It’s in your message box. Read it, then send.',
  cannotWrite: 'Couldn’t write to the message box',
  cannotCopy: 'Couldn’t reach the clipboard here; select the text instead',
  keepEditing: 'Keep editing',
  readAloud: 'Or read it out loud to your agent, as is.',
  close: 'Close',

  // Shelf
  words: (n: number) => plural(n, 'word', 'words'),
  matches: (n: number) => plural(n, 'match', 'matches'),
  byMeaning: (n: number) => `≈ ${n} by meaning`,
  searchingMeaning: 'Searching by meaning…',
  searchPlaceholder: 'Search a word or describe it…',
  meaningLabel: 'by meaning',
  meaningFailed: (why: string) => `Meaning search failed: ${why}`,
  emptyTitle: 'Your shelf is empty',
  emptyHint: 'Pick words above and keep them, or add one below, like  terse: few words, to the point',
  noMatch: (q: string) => `Nothing matches “${q}”`,
  noMatchHint: 'Press Enter to search by meaning instead',
  noMeaning: (q: string) => `No word on your shelf means “${q}”`,
  noMeaningHint: 'Try other words, or add it below',
  show: 'Open',
  hide: 'Close',
  remove: 'Delete',
  removeArmed: 'Press again to delete',
  addPlaceholder: 'word / palabra: definition',
  addLabel: 'add',
  addFormat: 'Format: word: definition  ·  terse / conciso: definition',
  needsDefinition: (w: string) => `“${w}” needs a definition`,
  added: (w: string) => `Added “${w}”`,
  updated: (w: string) => `Updated “${w}”`,
  removed: (w: string) => `Removed “${w}”`,
  eg: 'E.g.',
}

export type Copy = typeof en

const es: Copy = {
  commandDescription: 'Lexicon: /lex lo abre · /lex <lo que quieres> busca palabras · /lex palabra: definición añade una',
  commandSaved: 'Guardada en tu estante.',
  commandUsage: 'Uso: /lex palabra: definición',
  commandOpened: 'Lexicon abierto.',
  commandReading: 'Lexicon está buscando palabras para eso.',

  spillPlaceholder: 'hazme un… que se sienta como… y que no…',
  fromBox: 'Usar mi caja de mensaje',
  boxEmpty: 'Tu caja de mensaje está vacía',
  writeFirst: 'Primero suelta algo',
  stop: 'Parar',
  cost: 'Las palabras del estante son instantáneas y gratis. Buscar y Entretejer le preguntan a Claude, con tu uso.',
  instant: 'Del estante, mientras escribes',
  findFailed: (why: string) => `No pude buscar palabras: ${why}`,
  noWords: 'No llegó nada; prueba a decir un poco más',

  pickHint: 'Pulsa una palabra para elegirla.',
  why: 'Para ti',

  retellHint: 'Dilo otra vez con tus palabras arriba (cada una se enciende cuando la usas), o déjame entretejerlas.',
  pickFirst: 'Primero elige una o dos palabras',
  alreadyKept: 'Ya están en tu estante',

  weaveFailed: (why: string) => `No pude entretejer: ${why}`,
  weaveUnreadable: 'No pude leer el resultado; prueba otra vez',
  used: 'usada',
  skipped: 'sin usar',
  toBox: 'Poner en la caja',
  placed: 'Está en tu caja de mensaje. Léelo y envía.',
  cannotWrite: 'No pude escribir en la caja de mensaje',
  cannotCopy: 'No pude llegar al portapapeles aquí; selecciona el texto',
  keepEditing: 'Seguir editando',
  readAloud: 'O léeselo en voz alta a tu agente, tal cual.',
  close: 'Cerrar',

  words: (n: number) => plural(n, 'palabra', 'palabras'),
  matches: (n: number) => plural(n, 'resultado', 'resultados'),
  byMeaning: (n: number) => `≈ ${n} por significado`,
  searchingMeaning: 'Buscando por significado…',
  searchPlaceholder: 'Busca una palabra o descríbela…',
  meaningLabel: 'por significado',
  meaningFailed: (why: string) => `La búsqueda por significado falló: ${why}`,
  emptyTitle: 'Tu estante está vacío',
  emptyHint: 'Elige palabras arriba y guárdalas, o añade una abajo, como  escueto: pocas palabras, al punto',
  noMatch: (q: string) => `Nada coincide con “${q}”`,
  noMatchHint: 'Pulsa Enter para buscar por significado',
  noMeaning: (q: string) => `Ninguna palabra de tu estante significa “${q}”`,
  noMeaningHint: 'Prueba con otras palabras, o añádela abajo',
  show: 'Abrir',
  hide: 'Cerrar',
  remove: 'Borrar',
  removeArmed: 'Pulsa otra vez para borrar',
  addPlaceholder: 'palabra / word: definición',
  addLabel: 'añadir',
  addFormat: 'Formato: palabra: definición  ·  escueto / terse: definición',
  needsDefinition: (w: string) => `“${w}” necesita una definición`,
  added: (w: string) => `Añadida “${w}”`,
  updated: (w: string) => `Actualizada “${w}”`,
  removed: (w: string) => `Borrada “${w}”`,
  eg: 'Ej:',
}

export const copyFor = (lang: Tongue): Copy => (lang === 'es' ? es : en)
