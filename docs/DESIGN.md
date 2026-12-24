# How Nobi looks and behaves

For anyone, person or agent, changing what is on the screen. The values are in
[`src/tones.css`](../src/tones.css); this says what they are for.

**The idea:** Nobi is a lantern. The mascot's light falls on what matters and takes the colour of the
risk. Everything else stays quiet.

## Rules

- **One thing asks at a time.** On a card the request comes first, then the reasons, then the answer.
- **Colour means risk.** `--low`, `--medium`, `--high` and `--critical` are for levels and states, never
  for decoration. On the card MEDIUM leans yellow and HIGH red-orange, because only HIGH needs a hold.
  A level is always written out as well.
- **Name a tone, never write a colour.** Every colour in a rule comes from `src/tones.css`, which has
  one value for night and one for day. A colour written out is wrong half of the time.
- **Text can be read.** Secondary text keeps at least 4.8:1. The request itself is in `--mono` and
  never cut without saying so.
- **Danger takes effort, refusing doesn't.** Allow is held down for HIGH and CRITICAL; Deny is one
  click.
- **Motion says something.** Looping animations run only while the island is open, and
  `prefers-reduced-motion` is respected.
- **Nothing freezes under the hand,** and a control being dragged is never redrawn.
- **Original only.** No character, icon or sound from anywhere else.

## Words

- Short, plain and calm. Say what will happen, not how alarming it is.
- Turkish and English are written, not translated word by word. No sentence is put together from
  pieces, as word order differs.
- A button says what it does: **Restore** / **Geri al**.

## Look at it before calling it done

By day and by night, in Turkish, English and German (long words), in the smallest window, with the
longest text, and with nothing to show. The `verify` skill has the commands.
