// The contract stands alone, so these repeat hooks/core.ts.
export type Mode = 'en' | 'es' | 'auto'
export type Tongue = 'en' | 'es'
export type Offer = {
  w: string
  kind: 'sharpen' | 'craft' | 'bar' | 'spark'
  d: string
  why: string
  eg: string
  from: 'model' | 'bank' | 'shelf'
}
export type Note = { w: string; used: boolean; note: string }

// A word on the shelf. `s` marks a starter word not yet edited: its English
// word, the seed's id.
export type Entry = { w: string; d: string; at: number; s?: string }
export type Semantic = { q: string; words: string[] } | null

// Claude's reading of the spill: what it heard, and the words it offers.
// `source` is the text it read; `isDone` turns true when the reply ended.
export type Heard = { source: string; lang: Tongue; intent: string; offers: Offer[]; isDone: boolean } | null
// The spill with the picked words worked in.
export type Weave = { source: string; text: string; notes: Note[]; words: string[]; isDone: boolean } | null

declare module 'claude-code' {
  interface PluginState {
    lexicon: {
      entries: Shaped<Entry[]>
      query: Shaped<string>
      semantic: Shaped<Semantic>
      busy: Shaped<boolean>
      open: Shaped<string>
      armed: Shaped<string>
      nonce: Shaped<number>
      mode: Shaped<Mode>
      draft: Shaped<string>
      heard: Shaped<Heard>
      finding: Shaped<boolean>
      picks: Shaped<Offer[]>
      weave: Shaped<Weave>
      weaving: Shaped<boolean>
      shelfOpen: Shaped<boolean>
    }
  }
}
