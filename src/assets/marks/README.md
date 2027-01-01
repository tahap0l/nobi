# The marks of AIs and agents

A file in this folder is what Nobi shows for the AI or agent of that name: in the row of those who can answer (the page
**AI** in Settings, the mascot's bubble), on the page **Agents**, and `chatgpt` also before the words of every button
*Continue with ChatGPT*. No line of code names a file: put one here, build, and it is there; take it away, and it is
gone. Where there is none, Nobi shows the picture the system has for the program, if that is installed on the user's
computer, and else two letters.

One rule for all of them: **a file goes in where its owner's own words let us, and stays out where the owner wants to be
asked first**, until the permission is there.

The marks belong to their owners, who have nothing to do with Nobi. They name whose AI or agent it is, and say no more
than that. Each file is byte for byte the one it was taken from: nobody redraws, traces, recolours, crops or optimises
one. Nobi shows it as it is, 30 pixels large with clear space around it (26 in the bubble, 18 on a button), without a
tint, an edge or a movement of its own.

| File | Stands for | Taken from | Its licence | What its owner says about showing it |
| --- | --- | --- | --- | --- |
| `chatgpt.svg`, `chatgpt-dark.svg` | ChatGPT | `OpenaiLogoRegular` in OpenAI's own package [@openai/apps-sdk-ui](https://www.npmjs.com/package/@openai/apps-sdk-ui) 0.2.2, in black and in white | MIT, © 2025 OpenAI | [OpenAI's brand](https://openai.com/brand/): only where it is about OpenAI's services, within its terms or with its permission, as provided, less prominent than one's own mark, and with no hint of a partnership. [Its sign-in](https://developers.openai.com/siwc/website) has a button with this mark. |
| `openai.svg`, `openai-dark.svg` | OpenAI, by key | the same; the name under it tells the two apart | the same | the same |
| `codex.svg`, `codex-dark.svg` | Codex | [@thesvg/icons](https://www.npmjs.com/package/@thesvg/icons) 4.1.8, `codex`, light and dark | MIT, © 2025 thesvg.org | the same page of OpenAI's |
| `openrouter.svg` | OpenRouter | [OpenRouterTeam/docs](https://github.com/OpenRouterTeam/docs), `assets/favicon-v2.svg` | none is named | [OpenRouter's brand](https://openrouter.ai/brand) hands its marks out: not stretched, not recoloured, not remixed. |

## Those without a file

| Name | Stands for | What has to be asked, and where |
| --- | --- | --- |
| claude | Claude Code, and Anthropic by key where that has no file of its own | Anthropic's written permission: [what it says for Claude Code](https://code.claude.com/docs/en/legal-and-compliance), [its trademark guidelines](https://www.anthropic.com/legal/trademark-guidelines) |
| anthropic | Anthropic, by key | the same |
| gemini | Google Gemini by key, and Gemini CLI | Google's approval, by the form of its Partner Marketing Hub, with an account there; the files are there, too: [how to show its brand](https://partnermarketinghub.withgoogle.com/brands/google/branding-guidelines/how-to-show-googles-brand/), [in apps that work with its products](https://partnermarketinghub.withgoogle.com/brands/google/use-cases/product-co-branding/) |
| antigravity | Antigravity | the same: it is Google's |
| ollama | Ollama | Ollama's permission, hello@ollama.com: [its terms](https://ollama.com/terms), section 7. The licence of its sources (MIT) is none for its marks. |
| cursor | Cursor / Grok Build | [Its page](https://cursor.com/brand) hands files out and doesn't say who may show them: ask. |
| copilot | GitHub Copilot CLI | [Its page](https://brand.github.com/brand-identity/copilot) doesn't say: ask GitHub. |
| amp | Amp | [Its page](https://ampcode.com/press-kit) hands files out and doesn't say who may show them: amp-devs@ampcode.com |
| opencode | OpenCode | Nothing: [its page](https://opencode.ai/brand) hands files out. But its rules (16 × 20 pixels at the least in steps of 4 × 5, clear space of half its width all round, no words beside it) don't fit the square and the name beside it here. |
| qwen | Qwen Code | no page found |
| kilo | Kilo Code | nobody has looked for its owner's page yet |
| mimo | MiMo Code | nobody has looked for its owner's page yet |
| pi | Pi | nobody has looked for its owner's page yet |
| grok | Grok Build CLI | nobody has looked for its owner's page yet |
| codebuddy | CodeBuddy Code | nobody has looked for its owner's page yet |
| zcode | ZCode | nobody has looked for its owner's page yet |
| kimi | Kimi Code | nobody has looked for its owner's page yet |
| vibe | Mistral Vibe | nobody has looked for its owner's page yet |
| commandcode | Command Code | nobody has looked for its owner's page yet |
| goose | Goose | nobody has looked for its owner's page yet |
| qoder | Qoder | nobody has looked for its owner's page yet |
| kiro | Kiro | nobody has looked for its owner's page yet |
| devin | Devin CLI | nobody has looked for its owner's page yet |
| droid | Factory Droid | nobody has looked for its owner's page yet |
| auggie | Auggie | nobody has looked for its owner's page yet |
| omp | Oh My Pi | nobody has looked for its owner's page yet |
| dsh | DeepSeek Harness | nobody has looked for its owner's page yet |
| hermes | Hermes | nobody has looked for its owner's page yet |
| cline | Cline | nobody has looked for its owner's page yet |
| minimax | MiniMax Code | nobody has looked for its owner's page yet |
| deepagents | Deep Agents Code | nobody has looked for its owner's page yet |
| crush | Crush | nobody has looked for its owner's page yet |
| junie | Junie | nobody has looked for its owner's page yet |
| trae | Trae | nobody has looked for its owner's page yet |

## Putting one in

The file is all that Nobi needs:

- **Name:** `NAME.svg` or `NAME.png` (one of the two), with a NAME out of the tables here, in small letters.
- **Size:** square; what isn't is shown whole, only smaller. An SVG needs a `viewBox`. A PNG has 128 pixels a side, 64 at
  the least. It lies inside Nobi's pages, so a few kilobytes are better than many.
- **Dark ground:** if it can't be seen on one, its owner's file for that goes beside it as `NAME-dark.svg` or
  `NAME-dark.png`. `NAME` is then for a light ground only. Without a `-dark` the one file is shown on both.

It is built and shown with that alone, and nothing waits for more. The tests (`tests/app-mark.test.mjs`) then remind of
what nobody should have to wonder about later, without failing:

- its row in the first table, out of the second;
- for claude, anthropic, gemini, antigravity and ollama the permission, in the last column of that row, with the day and
  how it came: `Permission: 3 January 2027, by e-mail`.

If the file comes out of a package, that one's licence goes into `markEntries` in `scripts/third-party-notices.mjs`.
