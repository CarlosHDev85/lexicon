# Lexicon visual language

Lexicon looks like a friend's notebook: **ballpoint ink on paper, with the
words you pick marked in highlighter.** Both front ends (the artifact and the
mod pane) use `tokens.css`, so they read as one product.

| Role | Token | Use it for |
| --- | --- | --- |
| Paper | `--paper`, `--sheet`, `--rule` | Ground, cards, ruled lines |
| Ink | `--ink`, `--soft` | Your text, secondary text |
| Ballpoint blue | `--pen`, `--pen-wash`, `--on-pen` | Lexicon's own voice: "What I hear", the *why for you* line, the main button |
| Highlighter pink | `--hi`, `--hi-wash`, `--hi-ink` | Everything you picked: the card's swipe, the tray chips, words woven into the prompt, the Weave button |

## Type

- **Newsreader** (serif) for headwords and for anything that is *your prompt*. It is the dictionary.
- **Geist** for controls and definitions.
- **Caveat** only for small margin notes ("For you", "Shelf", "What I hear"). Never for body text.

## The diegetic rules

1. **Picking is highlighting.** A picked card gets a highlighter swipe under its headword; the same pink marks the word when it lands in the woven prompt.
2. **Lexicon speaks in blue ink.** Anything Claude inferred about you (goal, vibe, unsaid, why-for-you) is in `--pen`.
3. **Your words sit on ruled paper.** The vent box is a lined sheet with a margin rule; suggestions live "in the margin".
4. **Three steps, always visible:** Vent, Pick, Weave (es: Desahógate, Elige, Teje).
5. Motion is short and soft (`--ease`), only on new things, and off under `prefers-reduced-motion`.
