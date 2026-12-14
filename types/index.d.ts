export type Entry = { w: string; d: string; at: number }
// One place in the draft a dictionary word would say better.
export type Suggestion = { phrase: string; word: string; replacement: string; why: string }
export type Review = { draft: string; items: Suggestion[] } | null
// A pasted prompt rewritten with the dictionary's words.
export type Improved = { source: string; text: string; used: { word: string; why: string }[] } | null
export type Semantic = { q: string; words: string[] } | null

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
      review: Shaped<Review>
      reviewing: Shaped<boolean>
      improved: Shaped<Improved>
      improving: Shaped<boolean>
      pasteNonce: Shaped<number>
    }
  }
}
