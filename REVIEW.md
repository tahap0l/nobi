# What to look for in a review

Read by automated reviewers and by people. Start with a count ("2 important, 1 nit"), and say so
plainly when there is nothing to fix.

## Failure here means

- a dangerous request is allowed without a person, or scored lower than it is;
- an agent waits, or stops, because of Nobi;
- the card shows something other than what runs;
- something leaves the computer that the user didn't switch on.

Anything that leads to one of these is **important**. Point to the file and line, and give the input
that shows it. Don't guess from a name.

## Always needs a person's approval

- `src-tauri/src/pipe.rs`, `rules.rs`, `brake.rs`, `inputguard*`, `phone.rs`: who may allow what
- `src-tauri/src/risk*`: a rule that lowers a level
- `src-tauri/src/update.rs`, `src-tauri/update.pub`, `.github/workflows/`, `scripts/pack.mjs`: what is
  signed, shipped and installed
- `src-tauri/src/hooks.rs`: what is written to `~/.claude/settings.json`
- `SECURITY.md`, `PRIVACY.md`: what is promised

An agent's approval never stands in for this one.

## Keep it short

- At most five nits. Leave out what CI checks: formatting, types, lint, invisible characters.
- Name the kind of bug once and list every place, instead of one comment per line.
- After the first round, look only at what changed. After the third, question the approach instead.
- Skip `src/i18n/locales/`, `src-tauri/locales/`, `docs/media/`, `website/public/`, lock files and
  `src-tauri/icons/`, unless the change is about them.
- When the same comment comes back a second time, propose a check or a line here instead.
