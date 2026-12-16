# Lexicon

**A prompting dictionary for Claude Code.** Lexicon keeps the precise words I use to talk to AI models next to the chat, so I can find the right word fast, check my draft against it before sending, and turn a vague prompt into a clear one.

> *Resumen en español más abajo.*

## Why

Models do what you *say*, not what you *mean*. Most bad answers trace back to a prompt that was ambiguous, wordy or loose, not to a weak model. My way of working with AI comes down to one habit: **say exactly what I mean, in plain words, with as little as possible.**

A good vocabulary is the cheapest way to get there:

- **Clear.** One precise word removes a whole family of misreadings. *"Logging is orthogonal to this change"* leaves less room than *"logging doesn't really have much to do with this"*.
- **Efficient.** One word often replaces a sentence. *"Don't hedge"* says what *"please don't fill the answer with qualifiers and 'it depends' to avoid committing"* says.
- **Rigorous.** Some words carry a standard with them. Asking for a *falsifiable* hypothesis, the *invariants* of a function or the *root cause* of a bug sets a bar the model has to meet.
- **Not complicated.** No tricks, templates or magic phrases. Just the right word in the right place, the way you'd brief a sharp colleague.

Lexicon is the tool I built to practise that habit every day.

## What it does

A pane beside the chat in every Claude Code session:

- **Search as you type.** Matches in the word rank above matches in the definition. Accents and case are ignored, and small typos are tolerated when nothing matches exactly.
- **Search by meaning.** Press Enter and Claude (Haiku) finds the entry you half-remember from a fragment of its definition, a synonym or a related idea.
- **Read and add fast.** Click a word for its definition. Add one with `word: definition` in the pane, or with `/lex word: definition` from the prompt.
- **Bilingual entries.** One entry can hold an English and a Spanish word that share a definition: `orthogonal / ortogonal: independent; changing one doesn't affect the other`.
- **Review my draft.** "review prompt" reads the unsent draft and underlines the places where a dictionary word would be more precise, with the suggestion shown inline. Click a suggestion to apply it. Nothing is ever sent for you.
- **Improve a pasted prompt.** Paste a prompt and Claude (Sonnet) rewrites it with your words where they truly add precision. It keeps your intent, requirements, language and length, and shows which words it used and why. One click puts the result in the message box.

It starts with **59 words** from my own dictionary, for reasoning, precise language, engineering and design, and communication: *steelman*, *falsifiable*, *parsimony*, *conflate*, *invariant*, *blast radius*, *Chesterton's fence*, *survivorship bias*, *Goodhart's law*, *sycophancy*, and more. Each comes with an example of use in a prompt. Seeding only ever adds: your own words and edits are never touched, and a word you delete stays deleted.

### English, Spanish or both

The `language` option sets the language of the pane (buttons, hints, toasts) and of the starter words. `en` shows the pane in English; `es` and `en-es` show it in Spanish:

| Option | Entry looks like |
| --- | --- |
| `en` (default) | **orthogonal**: independent; changing one doesn't affect the other. E.g. "logging is orthogonal to this change, don't touch it" |
| `es` | **ortogonal**: independiente; cambiar uno no afecta al otro. Ej: "el logging es ortogonal a este cambio, no lo toques" |
| `en-es` | **orthogonal / ortogonal**: independiente; cambiar uno no afecta al otro. Ej: … |

`en-es` keeps both words with the Spanish definition: it's for Spanish speakers learning the English terms models know best. You pick the option when you install, and can change it later in the plugin's settings. Changing it switches the starter words you haven't edited; anything you edited or added stays as it is.

## Lexicon in Claude: the shareable version

There is also a version of Lexicon that runs as a Claude artifact, so anyone with the link can use it in claude.ai, on their own Claude plan, with nothing to install:

1. **Vent.** Type or dictate what you want to make, as messy as it comes out.
2. **Read me.** Lexicon reads your intent (what you want, the vibe, what you left unsaid) and hands you 12 to 14 words, concepts and techniques, each with a plain definition, why it fits *your* prompt, and an example inside *your* prompt. Words from the shelf (258 curated entries) show up while you type, before any model call.
3. **Pick** the ones that resonate. They are kept in *My words*, so your vocabulary grows every time.
4. **Weave.** Claude rewrites your prompt with the words you picked, keeping your voice, intent, language and length. See the changes, edit, undo, copy, or have it read aloud to your agent.

English, Spanish, or Auto (follows the language you type in). The code is in `artifact/`.

## One brain for both

The mod and the artifact share `shared/`: the word corpus (`shared/brain/lexicon.json`), the intent-reading and rewrite prompts with their parsers (`shared/brain/prompts.js`), the playbook behind them (`shared/brain/PLAYBOOK.md`), eval cases, and the visual tokens (`shared/design/`). See `shared/brain/CONTRACT.md`.

## Install

At the prompt of a terminal Claude Code session:

```
/plugin install lexicon --marketplace CarlosHDev85/lexicon
```

From a shell:

```
claude plugin install lexicon --marketplace CarlosHDev85/lexicon
```

In the Claude desktop app (Code tab): click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `CarlosHDev85/lexicon`, then **Add plugin**.

Then open the pane with `/lex`. It also opens by itself at the start of each session.

## Privacy and cost

- Your dictionary is stored locally, in Claude Code's plugin store on your machine.
- Search by meaning, draft review and prompt improvement send your dictionary and the text involved to Claude through your own Claude Code session. Those calls count toward your usage like any other request. Plain search, reading and adding make no model calls.

## Development

```
claude plugin validate .
claude plugin test .
```

The code is a single hooks module (`hooks/register.tsx`), the starter words are in `hooks/seed.ts`, and the tests are in `hooks/lexicon.test.tsx`.

## License

MIT

---

## Resumen en español

**Lexicon es un diccionario para escribir prompts en Claude Code.** Lo hice porque creo que los modelos hacen lo que dices, no lo que quieres decir. Por eso intento decir exactamente lo que quiero, con palabras simples y las menos posibles. Una palabra precisa hace un prompt más **claro** (menos interpretaciones), más **eficiente** (una palabra reemplaza una frase) y más **riguroso** (palabras como *falsable* o *invariante* le ponen un estándar al modelo), sin complicarlo con trucos.

Es un panel junto al chat con búsqueda instantánea y por significado, 59 palabras iniciales que puedes usar en inglés, en español o en ambos (opción `language`: `en`, `es` o `en-es`), una revisión de tu borrador antes de enviarlo y una función que mejora un prompt pegado usando tus palabras. Para instalarlo: `/plugin install lexicon --marketplace CarlosHDev85/lexicon`.
