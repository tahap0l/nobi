// Patterns of the rule templates that promise to block an action in every
// common spelling (Settings → Rules → Templates). rules.rs tests each one as
// shipped, written there as the same raw string; tests/rule-templates.test.mjs
// checks the two stay equal. Rust compiles them case-insensitively.

/**
 * `git push` that forces: `--force`, `--force-with-lease`, `-f` alone or in a
 * group (`-uf`), or a `+branch` refspec — the engine's own force_push pattern
 * (risk.rs), with git's options before `push`.
 */
export const FORCE_PUSH_PATTERN = String.raw`\bgit(\s+(-[Cc]\s*\S+|--(git-dir|work-tree|namespace)(=|\s+)\S+|--no-pager|-P|--bare))*\s+push\b([^\n]*(\s--force(-with-lease)?\b|\s-f\b|\s\+\S+)|[^\n;&|]*\s-[a-z]*f[a-z]*\b)`;

/** `rm` told both to recurse and to force, in any spelling and order: `-rf`, `-fr`, `-r -f`, `--recursive --force`, `-rfv`. */
export const RM_RF_PATTERN = String.raw`\brm\b[^\n;&|]*\s(-[a-z]*r[a-z]*f[a-z]*|-[a-z]*f[a-z]*r[a-z]*)\b|\brm\b[^\n;&|]*\s(-[a-z]*r[a-z]*|--recursive)\b[^\n;&|]*\s(-[a-z]*f[a-z]*|--force)\b|\brm\b[^\n;&|]*\s(-[a-z]*f[a-z]*|--force)\b[^\n;&|]*\s(-[a-z]*r[a-z]*|--recursive)\b`;

/** npm, pnpm, yarn, bun or cargo publish, with options (and their values) before it: `pnpm -r publish`, `cargo +nightly publish`. */
export const PUBLISH_PATTERN = String.raw`\b(npm|pnpm|yarn|bun|cargo)(\s+(-\S+|\+\S+)(\s+[^-\s]\S*)?)*\s+(npm\s+)?publish\b`;
