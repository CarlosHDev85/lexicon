# Lexicon brain: the shared contract

Everything in `shared/` is used by **both** Lexicon front ends: the Claude
artifact (`artifact/`) and the Claude Code mod (`hooks/`). Change the
behaviour here once and both get it.

| File | What it is |
| --- | --- |
| `shared/brain/lexicon.json` | The curated corpus: words, concepts and techniques with plain definitions, EN + ES. Used for instant, offline suggestions and as a quality bar for the model. |
| `shared/brain/prompts.js` | Plain ES module, no dependencies. Builds the two prompts and parses their output. Both front ends import (mod) or inline (artifact) it. |
| `shared/brain/PLAYBOOK.md` | How Lexicon reads intent and picks words: the rules the prompts encode, in prose, with examples. |
| `shared/brain/evals/` | Test vents and the checks a good answer must pass. |
| `shared/design/tokens.css` | Colour, type, radius and motion tokens. |
| `shared/design/VISUAL.md` | The visual language, so the mod pane and the artifact feel like one product. |

## The flow

1. **Vent.** The person writes (or says) what they want, messy, angry, half-formed.
2. **Read.** `buildReadPrompt` asks Claude to read the intent and suggest words.
3. **Pick.** The person keeps the words that resonate.
4. **Weave.** `buildWeavePrompt` rewrites the vent using the picked words,
   keeping the person's voice, vibe, intent and language. Minimal edits.

## Corpus entry (`lexicon.json`)

```json
{
  "id": "orthogonal",
  "en": { "term": "orthogonal", "def": "independent; changing one doesn't affect the other", "ex": "logging is orthogonal to this change, don't touch it" },
  "es": { "term": "ortogonal", "def": "independiente; cambiar uno no afecta al otro", "ex": "el logging es ortogonal a este cambio, no lo toques" },
  "kind": "word",
  "family": "engineering",
  "tags": ["independent", "unrelated", "separate", "decoupled", "scope"],
  "lift": "Stops the model from touching things you didn't ask about."
}
```

- `kind`: `word` | `concept` | `technique` | `phrase`
- `family`: one of `reasoning`, `precision`, `voice`, `structure`, `engineering`, `design`, `product`, `creative`, `story`, `motion`, `sound`, `data`, `collaboration`
- `tags`: plain everyday words a person would type when they *need* this term (for local matching).
- `lift`: one line, what the model does differently when you use it.

## Read output (line protocol, one JSON object per line, streamed)

```
{"t":"read","goal":"…","vibe":"…","gaps":["…","…"]}
{"t":"word","term":"…","kind":"word","family":"design","def":"…","why":"…","ex":"…"}
{"t":"word", …}
```

- `read` comes first: the intent in the person's terms (`goal`), the feeling
  they want (`vibe`), and what the prompt leaves unsaid (`gaps`).
- Each `word` line is one suggestion: `def` is a simple definition, `why` ties
  it to *this* prompt, `ex` shows it inside a phrase from *this* prompt.
- 10 to 14 words, ordered most useful first, mixing kinds and families.

## Weave output

The rewritten prompt as plain text, then a line `---`, then one JSON line:

```
<rewritten prompt>
---
{"used":[{"term":"…","how":"…"}],"skipped":[{"term":"…","why":"…"}]}
```

The text before `---` streams straight to the screen.

## Languages

Three modes, the same in both front ends: `en`, `es` and `auto`.
`auto` tells Claude to write definitions and notes in the vent's own language,
and `detectLang(text)` (in `prompts.js`) picks the UI copy and the corpus side
(`en` or `es`) locally. The rewrite always keeps the vent's language.
