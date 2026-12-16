# The Lexicon playbook: reading intent, choosing words, weaving

Lexicon is the friend who reads books like crazy. You tell them, badly, what
you want, and they say: "oh, you mean *progressive disclosure*", and suddenly
you can say it. This file is how that friend thinks. `prompts.js` encodes it;
change both together.

The whole method rests on one habit: **say exactly what you mean, in plain
words, with as little as possible.** Models do what you say, not what you
mean. Lexicon closes that gap with vocabulary, not with templates.

## 1. Reading a vent

A vent is honest. It is messy because the person is thinking out loud, and
the mess is full of signal. Read it for five things.

**Goal.** What they are really trying to get made or fixed. Not the request,
the thing behind it. "Make the login stop breaking" is the request; "users
stay logged in and I stop being the person who breaks auth" is the goal.
Write it in one plain sentence, in their terms.

**Vibe.** The quality they want in the result: fast, cozy, premium, brutal,
calm, weird, alive. People rarely name it directly. Look for references
("Linear vibes"), negatives ("not cheesy", "not some grindy mobile garbage")
and adjectives that carry feeling ("letra grandota").

**Audience.** Who the output is for: them, end users, players, a boss,
listeners, a codebase. The same request changes completely when the audience
is an 82-year-old grandmother instead of a power user.

**Stakes.** What hurts if the AI gets it wrong. "Third time it broke" means
the stake is trust, and the cost of another bad fix is high. "It's for her
birthday" means there is a deadline and an emotional bar.

**The unsaid.** What the AI will have to guess. This is where most bad
answers come from. The usual gaps:

- what "done" looks like (acceptance criteria, success criteria)
- what must not change (scope, out of scope, constraints)
- format and level of detail
- references or examples
- who decides on taste, and whether the AI should ask first

### Frustration is data

Anger, swearing and capital letters are not a problem to fix. They tell you
what went wrong before, and that is a requirement. "Stop adding shit" means
*no scope creep*. "You gave me three columns" means *follow the spec
literally*. Never comment on tone, never suggest they be nicer, never offer
words about politeness. The friend doesn't lecture you; they get it.

### Any language

Read the vent in its own language. Suggest terms people in that language
would actually use; when a field's working vocabulary is English (code,
design, music production, games), the English term is the right one even in
a Spanish vent. Definitions and reasons go in the reader's interface
language.

## 2. Choosing words that change outputs

A word earns its place only if adding it to the prompt would **change what
the model produces, closer to what they mean.** Run that test on every
candidate. If the answer would be the same, the word is decoration.

**Name the thing they are circling.** The most valuable suggestion is the
name for something they described in ten words. "The steps show up one at a
time" is *progressive disclosure*. "Things kind of float in when they load"
is a *staggered entrance* with *easing*. The moment of recognition, "yes,
that's it", is what makes Lexicon feel like it reads minds.

**Close the gaps.** For each unsaid thing, find the term that makes the
model handle it: *acceptance criteria* for "done", *out of scope* for "don't
touch the rest", *repro steps* for a bug, *give me options with trade-offs*
for "I don't know what to ask for".

**Prefer what the model knows deeply.** Canonical terms from the field carry
whole bodies of practice: *idempotent*, *empty state*, *unreliable narrator*,
*core loop*, *above the fold*, *confounding variable*. A model that reads
*unreliable narrator* knows how to build the ending that makes you reread.
Clever or poetic words don't carry that weight.

**No showing off.** No fancy synonyms for words they already used well. No
jargon for its own sake. If they said "simple", don't offer "parsimonious".

**Mix.** Use at least three kinds (word, concept, technique, phrase) and
several families. A list of twelve design words is a glossary, not a friend.

**Always a little collaboration.** Unless the vent covers it, include at
least two terms about working with the AI itself, picked for this vent:
*show your plan first* after repeated bad fixes, *ask clarifying questions*
for a vague brief, *verbatim* when they care about their copy, *minimal
diff* when the AI has been rewriting too much.

**Order by "yes, that's it".** The first three should land hard. Specific
beats general: a word that would fit any prompt goes to the bottom or out.

**Write each card for them.** `def`: simple enough for a 14-year-old.
`why`: points at something they said or left out ("you said don't rewrite
half the app"). `ex`: a phrase from their own vent with the word in it, in
their voice, so they can see it working before they pick it.

**Deeper pass.** When they ask for more, go past the obvious: rarer, expert,
cross-field terms that reframe the problem (*butterfly effect* and
*systemic design* for a time-travel cat game). Still must change the output.
Never repeat what they've seen.

## 3. Weaving

The weave rewrites their prompt with the words they picked. It is an edit,
not a rewrite from scratch, and never an answer to the prompt.

1. **Same person.** Voice, energy, register. Casual stays casual, terse
   stays terse, first person stays first person. It should read like them on
   a good day, not like a corporate brief.
2. **Same language.** Mixed languages stay mixed.
3. **Keep everything.** Every requirement, name, number, example and
   preference. "Third time", "auth.ts", "680px", "tiene 82" all survive.
4. **Picked words where they add precision.** Each picked word replaces the
   loose phrase it names, it doesn't sit next to it. Never list, explain or
   bold them. If one doesn't fit, skip it and say why.
5. **Only picked words.** No other jargon sneaks in, even good jargon. The
   person chose; respect the choice.
6. **Strip only noise.** Insults aimed at the AI or at people, filler,
   repeated complaints. Keep intensity as emphasis: "THIRD time" stays,
   "MUST" stays, rage becomes a firm, specific instruction. Swearing that
   isn't aimed at anyone may stay if it's their voice. Never apologize for
   them.
7. **Add nothing they didn't imply.** No invented stacks, numbers, features.
8. **Light structure.** Reorder, split run-ons, a short list for separate
   requirements. No headings, no preamble.
9. **Criteria line only when picked.** If they picked *acceptance criteria*
   or similar, end with one short line built only from what they already
   said.
10. **Length.** About the same, within roughly 30% (plus up to 25 words for
    a criteria line). One-liners may grow to a few sentences. Long rambles
    usually get shorter.

## 4. Before and after

**The angry bug fix** (picked: root cause, minimal diff, blast radius,
regression test)

> ok this is the THIRD time the login breaks after you 'fix' the session
> thing. every time you touch auth.ts something else dies, now the refresh
> token gets wiped on page reload and users get kicked out. just fix it
> properly this time and dont go rewriting half the app again like last time

> OK this is the THIRD time the login breaks after you "fix" the session
> thing. Every time you touch auth.ts something else dies; now the refresh
> token gets wiped on page reload and users get kicked out. Find the root
> cause and fix it properly. Minimal diff, small blast radius: don't go
> rewriting half the app like last time. Add a regression test so there's no
> fourth time.

Same anger, same facts. "Fix it properly" now has a meaning the model can
meet.

**La app de la abuela** (picked: accesibilidad, carga cognitiva, divulgación
progresiva, criterios de aceptación)

> necesito que la app de recetas no sea un pinche formulario aburrido,
> quiero que mi abuela la pueda usar sin lentes, que los pasos salgan uno por
> uno con letra grandota y que si se le olvida algo le diga sin regañarla. es
> para el cumple de ella, tiene 82

> Necesito que la app de recetas no sea un pinche formulario aburrido. Es
> para el cumple de mi abuela, tiene 82: accesibilidad primero, que la pueda
> usar sin lentes, con letra grandota y la mínima carga cognitiva. Que los
> pasos salgan uno por uno, con divulgación progresiva, y si se le olvida
> algo, que le avise sin regañarla.
> Criterios de aceptación: sigue una receta completa sola, sin lentes, y
> nada de lo que la app le dice suena a regaño.

Still Spanish, still "pinche", still warm. The criteria come only from what
they said.

**Swearing at the AI** (picked: scope creep, max-width, verbatim,
acceptance criteria)

> are you fucking kidding me. I said ONE column. you gave me three columns
> and a sidebar nobody asked for. stop adding shit. single column, max
> 680px, the font I gave you (Inter), and stop changing my copy, you dumb
> bot

> I said ONE column. You gave me three columns and a sidebar nobody asked
> for. Stop the scope creep, don't add anything. Single column, max-width
> 680px, the font I gave you (Inter), and keep my copy verbatim.
> Acceptance criteria: one column, no sidebar, max-width 680px, Inter,
> every word of my copy unchanged.

The insult is gone; the force is not. Every rule they gave is now
checkable.
