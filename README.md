# Lexicon

**The place to rage-prompt.** Spill what you want, however it comes out. Lexicon hands you the words that say it better, each with a plain definition. Pick the ones that resonate, then say it again yourself or let Lexicon weave them into your prompt without losing your voice.

It is a dictionary that starts from what you mean instead of from a word you already know.

> *Resumen en español más abajo.*

## Project vocabulary

Start with `$lexicon brief` in the bundled Codex skill or choose **Modo proyecto** in the desktop app. Tell Lexicon what you're working on and what result you want. It suggests a short list of techniques with plain definitions and examples you can try. The desktop game example works offline.

## How it goes

```
1. Spill it      ok so I want like a dashboard thing for my gym app, it should look sick
                 and not boring, show the workouts and progress and stuff, make it fast
                 and dont break anything that already works

2. Your words    What I heard: You want a gym dashboard that feels exciting rather than
                 dull, shows your workouts and progress at a glance, loads fast, and
                 leaves the parts of your app that already work untouched.

                 Say it sharper       kinetic · punchy
                 Terms of the craft   sparkline · skeleton screen · progressive disclosure
                 Raise the bar        regression test · performance budget · acceptance criteria
                 Open it up           bento grid · heatmap

3. Weave         ok so I want like a dashboard thing for my gym app, it should look sick
                 and kinetic, show the workouts and progress and stuff in a bento grid,
                 make it fast and add a regression test for anything that already works

                 left out: sparkline (would invent a chart you never asked for)
```

That is a real run, unedited; `evals/proof-live.md` has it and three more (Spanish, Spanglish, a short story).

Every word comes with a definition a 14-year-old would get, why it fits *your* prompt, and a phrase showing it in use. The four groups say what a word does for you:

| Group | What it gives you |
| --- | --- |
| **Say it sharper** | The exact word for something you said loosely |
| **Terms of the craft** | What people in that field call it |
| **Raise the bar** | A standard that asks for better work |
| **Open it up** | A neighbouring idea you might want |

Then it is up to you:

- **Retell it yourself.** Keep typing. Each picked word lights up when you use it.
- **Weave them in.** Lexicon rewrites as little as it can: same voice, same energy, same requirements, with your picked words where they earn their place. Words that do not fit are left out, and it says why.
- **Take it with you.** Copy it, put it straight in the message box, or read it out loud to your agent.

The words you pick go on **your shelf**, so you leave every session with a few more.

## Ways to use it

**[LexiCon Órbita for Linux, macOS and Windows](desktop/README.md)** · A Spanish desktop companion with a floating chat, local dictionary and simulated stream mode. On macOS 14 or later, run `npm ci` and `npm run mac` in `desktop/` to build a universal Mac app. On Linux, `npm run linux` builds the `.deb`, `.rpm` and AppImage.

**Codex skill 1.0** · [Download ZIP / Descargar ZIP](https://github.com/CarlosHDev85/lexicon/raw/main/lexicon-1.0.zip) · [Installation, demo and ChatGPT fallback · Instalación y demo](INSTALL.md). Run `node tools/generate-skill-references.mjs` after bank changes and append `--check` to verify parity.

**The Claude Code mod** (this repo): a pane beside the chat.

```
/plugin install lexicon --marketplace CarlosHDev85/lexicon
```

From a shell: `claude plugin install lexicon --marketplace CarlosHDev85/lexicon`. In the Claude desktop app (Code tab): **+** next to the prompt box, **Plugins**, **Add marketplace** with `CarlosHDev85/lexicon`, then **Add plugin**.

- `/lex` opens the pane (it also opens by itself at the start of a session).
- `/lex <what you want>` finds words for it right away. With no pane to draw in (a headless run), the words come back as the answer.
- `/lex word: definition` adds a word to your shelf.
- **Use my message box** pulls in the draft you were typing; **Put in message box** sends the woven prompt back. Nothing is ever sent for you.

**The Claude artifact** (`artifact/`): the same flow as a shareable page, for people who are not in Claude Code. It adds dictation (spill by voice) and a read-aloud view. Build it with `cd artifact && npm install && node build.mjs`.

Both run on the same shared modules, so they suggest and rewrite the same way.

## Languages

English, Spanish, or **Auto**, which follows the language you type in. Switch it in the pane, or set the `language` option:

| Option | What you get |
| --- | --- |
| `en` (default) | English pane, English words and definitions |
| `es` | Spanish pane, Spanish words and definitions |
| `auto` | Follows the language of each spill |
| `en-es` | Spanish pane; starter words show both the English and Spanish word, for learning the English terms models know best |

In Spanish, a term the trade says in English (*bento grid*, *rollback*) stays in English, and the definition explains it.

## Where the words come from

1. **The bank**: 265 hand-written words, each in English and Spanish with a definition, an example and the rough phrases that hint you need it ("dont break anything" → *regression*). It answers while you type, on your machine, with no model call.
2. **Claude's reading**: *Find my words* sends your spill to Claude (Haiku), which reads what you are after and offers words for this prompt specifically.
3. **Your shelf**: 59 starter words to begin with, plus every word you keep. Search it as you type, or press Enter to search by meaning.

## Privacy and cost

- Your shelf is stored locally, in Claude Code's plugin store (the artifact keeps it in your browser).
- Typing, bank words, picking, retelling, copying and the shelf make **no model calls**.
- *Find my words* is one Haiku call; *Weave them in* is one Haiku call; *search by meaning* is one Haiku call. They run through your own Claude session and count toward your usage like any request. The instructions sent with each call are kept short on purpose. `evals/` has the runs these choices came from.

## What changed in 0.3

- New: spill → words → pick → weave, the bank, the four groups, auto language, the in-pane language switch, copy, `/lex <what you want>`.
- The dictionary is now **your shelf**; search, search by meaning, add and delete work as before, and your saved words are untouched.
- *Review my draft* and *Improve a pasted prompt* are gone: **Use my message box** followed by the new flow does both, and lets you choose the words.

## Development

```
claude plugin validate .
claude plugin test .
node tools/try.mjs suggest --file evals/rage/en-01-gym-dashboard.txt    # a real model call
node tools/build-bank.mjs                                              # after editing bank/*.json
```

| Path | What it holds |
| --- | --- |
| `hooks/register.tsx` | The mod: pane, `/lex`, shelf |
| `hooks/core.ts` | Shared: language detection, readers for the model's replies, marks, bank matching |
| `hooks/playbook-suggest.ts`, `hooks/playbook-weave.ts` | Shared: the two prompts |
| `hooks/voice.ts`, `hooks/copy.ts` | What Lexicon says, in English and Spanish |
| `bank/*.json` → `hooks/bank.ts` | The word bank |
| `hooks/seed.ts` | The 59 starter words |
| `artifact/` | The Claude artifact page |
| `evals/` | Rough prompts used for tuning, and the reports |

## License

MIT

---

## Resumen en español

**Lexicon es el lugar para soltar tu prompt como salga.** Escribes lo que quieres, sin ordenarlo. Lexicon te da las palabras que lo dicen mejor, cada una con una definición simple, por qué encaja en *tu* prompt y un ejemplo. Eliges las que te resuenan y luego lo vuelves a decir tú, o dejas que Lexicon las entreteja en tu prompt sin cambiarte la voz ni la intención.

Las palabras vienen en cuatro grupos: **Dilo más preciso** (la palabra exacta para algo que dijiste a medias), **Términos del oficio** (cómo lo llama la gente de ese campo), **Sube el listón** (un estándar que pide mejor trabajo) y **Ábrelo** (una idea vecina que quizá quieras). Las que eliges se guardan en **tu estante**.

Funciona en inglés, en español o en **Auto**, que sigue el idioma en que escribes (opción `language`: `en`, `es`, `auto` o `en-es`; también se cambia en el panel). El banco de 265 palabras responde mientras escribes, sin llamar a ningún modelo; *Busca mis palabras* y *Entretejerlas* le preguntan a Claude y cuentan en tu uso.

Para instalarlo: `/plugin install lexicon --marketplace CarlosHDev85/lexicon`. Luego `/lex` abre el panel y `/lex <lo que quieres>` busca palabras al momento.
