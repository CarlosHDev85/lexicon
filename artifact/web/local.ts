import { BANK } from '../../hooks/bank'
import { fromBank, norm, tongue, type Offer, type Tongue } from '../../hooks/core'

// Exact phrase edits only. Leave the rest of the user's words intact.
const edits: Record<Tongue, Record<string, [RegExp, string]>> = {
  es: {
    'fricción': [/\b(?:en|con) pocos pasos\b/i, '$& y sin fricción'],
    'regresión': [/\bno (?:me )?rompas (?:nada de )?lo que ya (?:funciona|jalaba)\b/i, '$& (evita cualquier regresión)'],
    'causa raíz': [/\bla (?:razón|causa) de fondo\b/i, 'la causa raíz'],
    'jerarquía visual': [/\bque se note qu[ée] es lo m[áa]s importante\b/i, '$& con una jerarquía visual clara'],
    'legibilidad': [/\bque sea f[áa]cil de leer\b/i, 'que tenga buena legibilidad'],
    'subtexto': [/\bsin decirlo directamente\b/i, 'en el subtexto, $&'],
    'gancho': [/\bdesde (?:el primer segundo|los primeros segundos)\b/i, 'con un gancho $&'],
    'espacio en blanco': [/\bm[áa]s espacio entre (?:los )?elementos\b/i, 'más espacio en blanco entre los elementos'],
  },
  en: {
    'friction': [/\bin (?:just )?a few steps\b/i, '$& with minimal friction'],
    'regression': [/\bdon['’]?t break (?:the stuff |anything )?that already works\b/i, '$& (avoid a regression)'],
    'root cause': [/\bthe (?:real reason|underlying cause)\b/i, 'the root cause'],
    'visual hierarchy': [/\bmake it clear what matters most\b/i, '$& with a strong visual hierarchy'],
    'legibility': [/\bmake (?:the text|it) easier to read\b/i, 'improve legibility'],
    'subtext': [/\bwithout saying it directly\b/i, 'through subtext, $&'],
    'hook': [/\bfrom the first second\b/i, 'with a hook $&'],
    'whitespace': [/\bmore space between (?:the )?elements\b/i, 'more whitespace between elements'],
  },
}

export function localEdit(prompt: string, words: Offer[], fallback: Tongue) {
  const rules = edits[tongue('auto', prompt, fallback)]
  let text = prompt
  for (const { w } of words) {
    if (!Object.hasOwn(rules, w)) return null
    const [phrase, replacement] = rules[w]
    const match = text.match(phrase)
    if (!match || norm(text).includes(norm(w))) return null
    const edit = replacement.replace('$&', match[0])
    text = text.replace(phrase, match[0][0] === match[0][0].toUpperCase() ? edit[0].toUpperCase() + edit.slice(1) : edit)
  }
  return text === prompt ? null : text
}

export function localWords(text: string, fallback: Tongue) {
  const lang = tongue('auto', text, fallback)
  const results = fromBank(BANK, text, lang, [], 12)
  const query = norm(text)
  const terms = query.split(/[^a-z0-9]+/).filter(t => t.length > 3 && !['quiero','para','desde','como','necesito','hacer','that','want','with'].includes(t))
  const entries = BANK.map(b => {
    const [w, d, eg] = b[lang]
    const words = norm(w + ' ' + d + ' ' + eg).split(/[^a-z0-9]+/)
    const hit = Object.hasOwn(edits[lang], w) && edits[lang][w][0].test(text) && !query.includes(norm(w))
    return { w, d, eg, kind: b.k, score: hit || norm(w) === query ? 100 : terms.filter(t => words.includes(t)).length }
  }).filter(o => o.score).sort((a, b) => b.score - a.score)
  for (const { score, ...o } of entries) {
    const existing = results.findIndex(p => norm(o.w) === norm(p.w))
    if (score === 100) {
      if (existing >= 0) results.splice(existing, 1)
      results.unshift({ ...o, why: '', from: 'bank' })
    } else if (existing < 0 && results.length < 12) results.push({ ...o, why: '', from: 'bank' })
  }
  return results.slice(0, 12)
}
