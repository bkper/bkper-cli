# Changelog

## [Unreleased]

## [5.10.2] - 2026-12-24

-   **Agent Experience**
    -   Updated Pi to 1.11.0, which adds Claude Opus 5.6 and Claude Sonnet 5.6

## [5.10.1] - 2026-12-16

-   **App Development**
    -   `bkper app init` rejects app ids that Bkper would refuse on the first sync: ids need 3 to 40 characters, single hyphens, and no `-dev` or `-preview` ending
    -   The app docs match the Platform and the CLI: `bkper.yaml` fields, event handling, menu URL encoding, secrets defaults and app data commands

## [5.10.0] - 2026-12-15

-   **App Development**
    -   Apps can store files in a private bucket: add `BUCKET` to a deployment's `services` in `bkper.yaml`. `bkper app deploy` sets it up, `bkper app dev` binds a local bucket saved under `.mf/r2`, and `env.d.ts` types it as `R2Bucket`
    -   `bkper app undeploy --delete-data` keeps a bucket that still has files, names any data it could not delete, and no longer says all data was deleted when some is left
    -   The app docs cover file storage and the Platform's limits
-   **Agent Experience**
    -   Updated Pi to 1.10.0

## [5.9.6] - 2026-12-07

-   **App Development**
    -   Fixed `bkper app init` crashing at times with `assert(!this.paused)` on Node 24: it now downloads the whole template before extracting it

## [5.9.5] - 2026-12-07

-   **App Development**
    -   Renamed `bkper app db query` to `bkper app db execute`, since it also writes on preview. The production database still only accepts reads
    -   `bkper app init` no longer names a package manager: it points to the Development section of the new app's `AGENTS.md`, which lists the template's install and dev commands. The app docs name the template's scripts instead of npm commands

## [5.9.4] - 2026-12-04

-   **Security**
    -   Updated dependencies of `bkper agent` and of the CLI's development tooling with security fixes

## [5.9.3] - 2026-12-04

-   **Security**
    -   Updated `tar` to 8 and other dependencies with security fixes. `bkper app init` creates apps as before

## [5.9.2] - 2026-12-04

-   **Agent Experience**
    -   Updated Pi to 1.8.0
    -   With `bkper agent --session <path>`, `/new`, `/fork` and `/clone` now save the new session in the default session folder, not next to the opened file

## [5.9.1] - 2026-12-04

-   **App Development**
    -   When a migration fails, `bkper app deploy` says to fix it and deploy again, and no longer prints a restore command: restoring discards every write since, and the failed migration was already rolled back. The restore point shows only when earlier migrations of the deploy were kept
    -   Updated the app checks guidance: no `await` in loops, a bundle budget for the first screen, and a static shell in `index.html`

## [5.9.0] - 2026-12-04

-   **App Development**
    -   Apps can declare a SQL database with `services: [DB]` in `bkper.yaml`, bound as `env.DB` (Cloudflare D1). Each environment gets its own database, with its schema in `migrations/*.sql`
    -   `bkper app dev` runs a local database and applies pending migrations at start
    -   `bkper app deploy` sends the migrations, and the platform applies pending ones before the new code goes live. It prints the applied migrations and a restore point. If a migration fails, its changes are rolled back, the new code is not deployed, and the previous code keeps running
    -   `bkper app db query`, `export` and `restore` work with the deployed database, preview by default or with `--production`. A production query only reads. `restore` asks for confirmation and prints the command that undoes it
    -   `bkper app init` keeps the template's formatting in `bkper.yaml`, `package.json` and `package-lock.json`, so a new app's first `npm run check` passes
    -   Updated the app guidance for the Effect template: where app data belongs, performance, and handling an event more than once with remote ids

## [5.8.7] - 2026-11-30

-   **Agent Experience**
    -   Updated Pi to 1.7.0
-   **Data Management**
    -   `transaction create` and `transaction update` from stdin now apply Accounts given by name, as in `{"name": "Checking"}`. Before, created transactions lost those Accounts and updates silently changed nothing. Each distinct name is looked up once, and if any Account is missing, nothing is created or updated and every missing name is listed
    -   `transaction update` from stdin changes only the fields each item includes. Before, the fields an item left out were cleared, such as its amount and date. If any transaction is missing, nothing is updated and every missing one is listed
    -   `transaction update <id> --update-checked` now updates a checked transaction. Before, the flag worked only from stdin

## [5.8.6] - 2026-11-21

-   **Agent Experience**
    -   Updated Pi to 1.6.0

## [5.8.4] - 2026-11-10

-   **Agent Experience**
    -   `bkper app list` shows only what helps choose an app and match it to a Book: its `id`, `name`, `description`, `menuText`, `events` and `propertiesSchema`, so a Book's apps take a third of the space in an agent's context. `bkper app get` shows the rest
    -   `bkper app get` gives the readme once, in Markdown, instead of in both HTML and Markdown

## [5.8.3] - 2026-11-09

-   **Agent Experience**
    -   Ask the agent to connect your bank: it checks that your country is supported and sends a link that opens the bank connection for your Book
    -   Updated Pi to 1.5.1

## [5.8.2] - 2026-11-07

-   **Agent Experience**
    -   System One models can be used as classifiers in codemode
    -   Terminal titles show `bkper` instead of Pi

## [5.8.0] - 2026-11-01

-   **Agent Experience**
    -   Share your procedures and skills (`AGENTS.md` and `.agents/skills/<name>/SKILL.md`) with all your agents from a Git clone at `~/.bkper/user`: `bkper agent` loads it at every start and `/reload` and updates it in the background, and `bkper context pull` clones or updates it now. Commit and `git push` from that folder to publish; unpushed changes are never overwritten
    -   People in a company domain also get the company's agent context in `~/.bkper/domain`, loaded before their own. Everyone in the domain reads it; only the domain's admin publishes
    -   `bkper agent -b <bookId>` loads a Book's agent context beside yours, and `bkper context pull -b <bookId>` pulls it now into `~/.bkper/books/<bookId>`. Everyone who can view the Book reads it; its editors publish
-   **App Development**
    -   `bkper app dev` runs in Bkper's managed agent sandbox without `bkper auth login`: the App's calls to the Bkper API and Bkper AI go out without the CLI's credentials for the sandbox to add its owner's, Bkper API calls reach the sandbox's own Bkper environment, and the client's sign-in gets a placeholder token. The events tunnel is skipped there, since it cannot connect; test events on a deployed preview

## [5.7.2] - 2026-10-26

-   **Agent Experience**
    -   `bkper agent` now starts Bkper Agent instead of plain Pi when given a session, model, thinking level, tools, `@file` arguments, or a prompt, for example `bkper agent --model <model> "prompt"`. Subagents launched from Bkper Agent now run as Bkper Agent, with its tools and header
    -   Invalid startup arguments, such as `--provider` without `--model` or a missing `@file`, are reported as a short error

## [5.7.1] - 2026-10-23

-   **Agent Experience**
    -   Images sent to Bkper AI classifiers are shrunk to the 1568-pixel limit the classifier accepts, so classifying screenshots and other large images no longer fails

## [5.7.0] - 2026-10-23

-   **Agent Experience**
    -   Bkper AI decision models accept image input when the model catalog offers it
    -   Updated Pi to 1.4.0
-   **Documentation**
    -   Synced the bundled references from bkper.com: image requests through the AI gateway and image input for decision models

## [5.6.1] - 2026-10-21

-   **Agent Experience**
    -   The agent counts transactions with `bkper transaction count` instead of listing them when it only needs the number

## [5.6.0] - 2026-10-21

-   **Transactions**
    -   `bkper transaction count` counts the transactions matching a query without listing them

## [5.5.4] - 2026-10-15

-   **Agent Experience**
    -   Fixed the Pi startup screen flashing before the Bkper header when `bkper agent` starts and on `/new`, resume, or fork
    -   `bkper agent` starts faster: it ships as a single bundled file instead of loading ~1,600 small ones, and no longer waits for the Bkper AI model list, which it now saves and refreshes in the background
    -   Bkper AI models are now available in `bkper agent --list-models`, print mode (`-p`), and the JSON and RPC modes, not only in the interactive session

## [5.5.3] - 2026-10-14

-   **Documentation**
    -   Synced the bundled references from bkper.com: AI gateway and Managed Agent sections in the apps overview, the `bkper:show-book` panel message, the Managed Agent beta, and clearer Incoming and Outgoing wording in core concepts

## [5.5.2] - 2026-10-13

-   **Agent Experience**
    -   Fixed `bkper agent` crashing at startup with `does not provide an export named 'MCP_TYPESCRIPT_PREAMBLE'` after Pi 1.2.0 was released; Bkper now installs matching versions of every Pi package
    -   Updated Pi to 1.2.0

## [5.5.1] - 2026-10-11

-   **Apps**
    -   `bkper app clone` and the first `bkper app sync` of managed source work without a stored login when an outbound proxy authenticates the requests, as in Bkper Agent's sandbox
-   **Agent Experience**
    -   The agent does requested work instead of describing steps, and runs requested Book writes without asking again; it never makes changes you did not ask for

## [5.5.0] - 2026-10-09

-   **Apps**
    -   `bkper app list -b <bookId>` lists the apps installed in a book. List output leaves out readmes; `bkper app get` still shows them
    -   `bkper app api spec <appId>` prints an app's OpenAPI spec, or tells you when the app doesn't publish one
    -   `bkper app api request <appId> <path>` calls an app's API like curl, as the signed-in user
    -   The agent now prefers using an existing app over rebuilding what it does
-   **Agent Experience**
    -   The model picker shows which model revision Bkper AI is currently serving, next to the stable model ID
    -   The agent asks for confirmation before deleting files or bot event responses
    -   The agent now describes itself as specialized in Bkper and puts more weight on simple solutions
-   **Documentation**
    -   Bundled the AI Gateway and Managed Agent API guides. Decision Models is now the design guide

## [5.4.1] - 2026-10-07

-   **Agent Experience**
    -   Updated Pi to 1.1.0
    -   Login failures are now reported separately from model setup errors

## [5.4.0] - 2026-10-07

-   **Events**
    -   `bkper event replay` is now `bkper event response replay`
    -   New `bkper event response delete` removes a single bot response without undoing what it did

## [5.3.4] - 2026-10-05

-   **Agent Experience**
    -   Removed automatic AI classification before each prompt. The agent now follows its required-reading instructions to load the Bkper core concepts reference when needed, without a separate routing request
    -   Cancelling the handoff goal editor restores your latest edits to the main input. If handoff generation or session creation fails or is cancelled, your original draft is preserved
    -   The handoff goal editor uses Pi's standard editor dialog with prompt-template completion and prompt-history search

## [5.3.2] - 2026-10-03

-   **Agent Experience**
    -   The core concepts reference now loads based on a Jev decision about your request and recent conversation, covering finance, accounting, and Bkper help—including vague requests about accounts or bots. App development loads it for business logic and resource-flow modeling, not technical-only work such as stacks, builds, or styling. Keyword detection remains as a fallback when Jev is unavailable

## [5.3.1] - 2026-10-02

-   **Updates**
    -   `bkper agent` checks for updates on every start again, instead of at most once a day, so a new release is installed in the background and ready on the next session. Plain commands still check at most once a day
-   **Agent Experience**
    -   Custom keybindings now also apply to the Bkper parts of `bkper agent`, such as the startup key hints and prompt history search, when the CLI is installed with npm
    -   npm installs are smaller, because the CLI no longer installs its own second copy of Pi's terminal UI and AI packages

## [5.3.0] - 2026-10-02

-   **Agent Experience**
    -   Updated Pi to 1.0.0
    -   The `quietStartup: "header"` setting keeps the Bkper startup header (logo, version, and key hints) while hiding the rest of the startup output
    -   When you ask the agent to rank, score, classify, or filter many items, such as finding the most frustrated customers in a set of support conversations, it now uses Bkper AI decision models (Jev) in a codemode script on its own, instead of reading every item itself. Only the counts and the selected items reach the conversation
    -   Codemode's instructions to the agent now come from Pi itself, so they stay current as Pi updates
    -   The Bkper core concepts reference now loads as part of the agent's instructions instead of a conversation message, so it stays in effect for the whole session, including after compaction, and keeps prompt caching working on models that support it

## [5.2.0] - 2026-10-01

-   **Agent Experience**
    -   Bkper CLI Agent has a new look: the startup screen shows the Bkper logo in its account type colors, and new Bkper light and dark themes replace Pi's default colors, following your terminal's light or dark background. Custom themes you selected are kept
    -   The startup screen no longer breaks in narrow terminals
    -   Updated Pi to 0.99.2
    -   The agent can now run several tool calls in one JavaScript script (codemode), so batch lookups and large outputs are handled in one step and only the result reaches the conversation. Scripts that write to a Book follow the same rule as single commands: the agent shows the exact script and every change first, and runs it only after you confirm. Codemode is on by default; a `defaultTools` setting you set is kept, and `+codemode` or `-codemode` turns it on or off
    -   Codemode scripts can ask Bkper AI decision models (Jev) bounded questions about many items at once, such as which account fits each bank line, using your Bkper login. Each answer comes with probabilities, so the agent can propose results and send uncertain cases to you for review. Usage counts toward your Bkper AI allowance and shows in the session cost
    -   The agent can now connect to MCP servers you add, such as file storage, email, or other services: add one with `bkper agent mcp add`, check it with `bkper agent mcp list`, sign in with `bkper agent mcp login`, and manage it in a session with `/mcp`. No servers are added by default
    -   The warning about Anthropic subscription extra usage is now off by default. Set `warnings.anthropicExtraUsage` to `true` in your settings to show it again
    -   Bkper AI prompt caches now stay warm between prompts. The agent reads each model's cache lifetime from the Bkper AI catalog and defaults `cacheWarming` to `idle`, so long sessions avoid paying to rebuild the cache after a pause. The cache is refreshed only when the expected savings outweigh the cost; an existing `cacheWarming` setting is kept and can be changed with `/settings`
    -   Prompt history is now shared across open agent sessions: `Ctrl+R` picks up prompts entered in other sessions, and history rotation no longer drops their entries
-   **App Development**
    -   Updated the Bkper AI app guidance: ask decision models with TypeSafe's SDK and language models with AI SDK Open Responses, call Bkper AI from scripts and tools outside the platform with a Bkper token, and handle errors from both SDKs
    -   Bundled the Bkper AI decision models reference with the agent and skill, covering how to write questions and state, read calibrated answers, and turn them into thresholded actions that send uncertain cases to a person

## [5.1.0] - 2026-09-29

-   **Updates**
    -   bkper now keeps itself up to date: at most once a day, commands and `bkper agent` check npm in the background and install a newer version into the running global install (npm, pnpm, yarn or bun) when its folder is writable. Nothing is installed in CI or when `BKPER_DISABLE_AUTOUPDATE` is set
    -   When the running copy can't update itself (npx, project-local installs, source checkouts, read-only folders), commands print one line on stderr with the exact command to run
    -   `bkper upgrade` now updates only the copy that is running, checks the installed version afterwards, and refuses unmanaged or read-only installs with the manual command instead of guessing. The `--method` option was removed
-   **Documentation**
    -   Documented the `BOOK_OVERNIGHT` event in the `bkper.yaml` events reference and the synced app and SDK references

## [5.0.0] - 2026-09-29

-   **Breaking: JSON-only output**
    -   Data commands now always output JSON; `--format table` and `--format csv` were removed and fail with guidance to reshape output with `jq`. `--json` and `--format json` are still accepted and have no effect
    -   To migrate CSV exports, pipe to `jq`: `jq -r '.items[] | [...] | @csv'` for lists, or `jq -r '.[] | @csv'` for balances
    -   List and batch-write output always uses the `{"items":[...]}` envelope, adding `"cursor"` only when another page exists, with one record per line
    -   Single items are pretty-printed on an interactive terminal and compact otherwise
    -   Next-page hints and notices such as `collection delete` confirmations are written to stderr, keeping stdout parseable
-   **Data Management**
    -   Transaction output adds `creditAccount.name` and `debitAccount.name` and omits inline agent logo images, reducing typical transaction list output by about two thirds
    -   Event output (`event list`, `event replay`) omits agent logo images, including those on embedded transactions, reducing typical event list output by about 40%
    -   Balance values are unformatted JSON numbers with ISO dates and account/group property columns, instead of locale-formatted strings such as `"1234,56"`. Group hierarchy indentation in names is unchanged
    -   Balance date columns use ISO dates in the book time zone, fixing CSV headers that showed full JavaScript date strings
    -   `transaction list -p/--properties` is now a no-op because properties are always included

## [4.31.0] - 2026-09-24

-   **Data Management**
    -   Added `--trial` to `bkper balance list` for separate debit and credit columns, with cumulative totals by default and period totals when the query contains `after:`
-   **Agent Experience**
    -   Updated the bundled Pi runtime to 0.87.0 and made handoff summaries respect the session's model-visible context
    -   Changed `Ctrl+R` prompt-history search to case-insensitive substring matching in newest-first order
-   **App Development**
    -   Updated Bkper AI app guidance to distinguish typed evaluations from language responses and show an Open Responses integration
    -   Documented exact email addresses for `bkper.yaml` developer and user access, alongside usernames and domain patterns
-   **Documentation**
    -   Clarified external agent setup and linked the assistant setup guide from the CLI README

## [4.29.2] - 2026-08-31

-   **Agent Experience**
    -   Updated the bundled Pi runtime to 0.84.4, including stability fixes for compaction, session resumption, tool-result ordering, Windows shell aborts, and image-heavy output
-   **App Development**
    -   Clarified how to put an existing unversioned app under Git before creating Bkper-managed source with `bkper app sync`

## [4.29.0] - 2026-08-25

-   **Agent Experience**
    -   Added persistent global fuzzy input-history search with `Ctrl+R` in standard and handoff editors, and moved the session tree shortcut to `Ctrl+Alt+R`
    -   Changed handoff prompt-template completion to expand the selected prompt into the goal editor for review before starting the handoff
-   **App Development**
    -   Added cross-cutting app quality guidance for user interfaces, startup behavior, typed API contracts, module boundaries, security, and final implementation review

## [4.28.0] - 2026-08-24

-   **Agent Experience**
    -   Added native PowerShell support for the Bkper Agent on Windows, with automatic shell-tool selection and Bash fallback when needed
    -   Fixed `/connect` and `/disconnect` routing for external model providers after agent runtime updates
    -   Added safety guidance requiring AI-derived transactions to remain drafts until explicitly approved by a person
    -   Added prompt-template autocomplete and argument expansion to the handoff goal editor
-   **App Development**
    -   Added app security guidance for server-side authorization, including user-domain restrictions, Book permission allowlists, and app installation checks
    -   Expanded app architecture guidance for API ownership, canonical Bkper API types, and server-side authorization boundaries
-   **Installation**
    -   Improved npm package discovery and documented direct execution with `npx bkper`

## [4.27.0] - 2026-08-18

-   **Data Management**
    -   Added `bkper book copy <bookId>` with optional transaction and start-date copying
    -   Added `bkper transaction get <transactionId>` to retrieve one transaction directly by ID
    -   Added `bkper transaction uncheck <transactionId>` to make a checked transaction editable again
    -   Added `bkper transaction untrash <transactionId>` to restore a transaction from the trash

## [4.26.1] - 2026-08-17

-   **App Development**
    -   Added Bkper AI integration support for Platform apps, including local outbound authentication and app attribution, live model discovery, strict structured output, response validation, and error-preservation guidance
    -   Updated the built-in app-development context to discover and bundle individual canonical app guides from the lightweight documentation index

## [4.26.0] - 2026-08-16

-   **Agent Experience**
    -   Fixed `Ctrl+H` handoffs to prefill the goal editor with the current input text
-   **App Development**
    -   `bkper app init` now leaves dependency installation to the scaffold workflow and provides explicit coding-agent handoff instructions

## [4.25.0] - 2026-08-12

-   **App Development**
    -   Existing standalone apps with no Git remote can now migrate on `bkper app sync`, preserving the App identity and atomically uploading all local branches and tags

## [4.24.3] - 2026-08-12

-   **Agent Experience**
    -   Fixed `Ctrl+H` so the handoff shortcut remains available across agent sessions
-   **App Development**
    -   Added private Bkper-managed Git source for eligible standalone apps; `bkper app sync` configures the managed repository and pushes committed source, while apps with external remotes and monorepo apps keep their existing workflow
    -   Added `bkper app clone <appId> [path]` to safely clone managed app source without installing dependencies or running repository lifecycle scripts
    -   Managed `bkper app sync` and `bkper app deploy` now push committed source with clean-tree and fast-forward safety checks; deploy verifies the exact commit before uploading the existing local build
    -   `bkper app init` now initializes Git on `main` when needed without staging or committing files

## [4.24.1] - 2026-08-08

-   **Agent Experience**
    -   Fixed npm global installations failing to start agent mode when the Pi TUI dependency was nested

## [4.24.0] - 2026-08-08

-   **Agent Experience**
    -   Added `/handoff <goal>` and `Ctrl+H` to continue work in a linked, focused session with a generated context draft
    -   Added automatic handoff prompts before context compaction, enabled by default and independently configurable from `/settings`

## [4.22.0] - 2026-07-27

-   **Data Management**
    -   Added `bkper file delete <fileId>` to delete a Book file by ID

## [4.21.0] - 2026-07-24

-   **Agent Experience**
    -   Included Bkper AI models: GPT-5.6 Luna, GPT-5.6 Terra, and Grok 4.5
    -   Included Bkper AI models now use a 200,000-token managed context window to keep usage costs controlled

## [4.20.0] - 2026-07-19

-   **Agent Experience**
    -   New agent sessions now default to GPT-5.6 Terra with high thinking
    -   Bkper AI models now use fixed thinking levels to preserve consistent session caching; external providers remain configurable

## [4.19.0] - 2026-07-14

-   **Authentication**
    -   `bkper auth login` now identifies the authenticated account by email when available
-   **Agent Experience**
    -   `/login` and `/logout` now manage Bkper authentication, while `/connect` and `/disconnect` manage external model providers
    -   Bkper authentication now enables the included Bkper AI models by default
    -   Bkper AI model responses are capped at 32,000 output tokens
-   **Events**
    -   Added `bkper event list` to inspect Book events and bot responses, with date, resource, error, and event-type filters plus cursor pagination
    -   Added `bkper event replay <eventId>` to replay a bot response for a specific agent

## [4.18.1] - 2026-06-30

-   **Agent Integrations**
    -   Added Agent Skills discovery artifacts for the Bkper CLI skill

## [4.18.0] - 2026-06-26

-   **App Development**
    -   Added `bkper app get <appId>` to inspect a registered app by ID
-   **Agent Integrations**
    -   Added Codex plugin marketplace metadata for installing the Bkper CLI skill from this repository
    -   Added Claude Code plugin marketplace metadata for installing the Bkper CLI skill from this repository
    -   Agent mode now runs through a dedicated child entrypoint for cleaner CLI startup behavior
-   **Installation**
    -   Bkper CLI now requires Node.js `>=22.19.0` and shows a clear upgrade message on older Node.js versions

## [4.17.0] - 2026-06-18

-   **Data Management**
    -   Added `file list` with `--limit` and `--cursor` for paginated Book file discovery
    -   Added `--limit` and `--cursor` to `transaction list` for explicit one-page fetching while keeping the default full-query behavior
    -   Breaking: resource list commands with `--format json` now return an `{ "items": [...] }` envelope, with `cursor` included only when another page is available

## [4.16.0] - 2026-06-01

-   **Authentication**
    -   `bkper auth login` now uses a Google verification URL and one-time code, so login works smoothly over SSH, in containers, and anywhere a localhost callback is inconvenient
    -   Removed the local callback server OAuth flow from CLI login

## [4.15.0] - 2026-05-28

-   **App Development**
    -   Added preview deployment guidance for testing app menus and events with `menuUrlDev` and `webhookUrlDev`
-   **App Logs**
    -   `bkper app logs` now accepts an optional app id, for example `bkper app logs my-app`
    -   Replaced outcome filtering with `--level info|warn|error`
-   **Agent Experience**
    -   Running bare `bkper` now starts the Bkper Agent in interactive terminals, while non-interactive invocations print CLI help

## [4.14.0] - 2026-05-27

-   **App Development**
    -   Updated app development to use a unified server Worker lifecycle for web/API requests and event handling
    -   `bkper app build` now outputs the server Worker bundle to `dist/server`
    -   `bkper app dev` now proxies local client assets

## [4.13.7] - 2026-05-26

-   **App Development**
    -   `bkper app dev` now emulates app outbound requests locally

## [4.13.6] - 2026-05-26

-   **Agent Experience**
    -   Pi management commands now pass through with `bkper agent <command>`

## [4.13.1] - 2026-05-15

-   **Data Management**
    -   Transaction merge now uses the canonical merge implementation from the SDK

## [4.13.0] - 2026-05-13

-   **Authentication**
    -   OAuth login now falls back to another local callback port when the default port is already in use
-   **Data Management**
    -   Added `file upload` and `file get` commands for working with Book files from the CLI
    -   Added `transaction create --file` to attach a local file while creating a transaction
    -   Local file uploads now infer MIME types so PDFs and other known file types keep the correct `contentType`

## [4.12.27] - 2026-04-29

-   **App Platform**
    -   Added [`app logs`](https://bkper.com/docs/build/tools/cli) command to view recent web and events handler logs with filtering by time, handler, level, and status code

## [4.8.0] - 2026-03-17

-   **Agent Experience**
    -   Running `bkper agent` now starts the embedded agent TUI (interactive terminals)
    -   Added startup maintenance for agent mode with background checks
-   **Pi Bridge**
    -   Added `bkper agent <pi-args...>` passthrough command to run Pi CLI features with Bkper defaults

## [4.1.0] - 2026-02-15

-   **CLI**
    -   Added `--format` flag with `table`, `json`, and `csv` output modes — replaces the `--json` flag
    -   CSV output follows RFC 4180 — raw values, all metadata, no truncation, ideal for spreadsheets and data pipelines
    -   Batch operations via stdin — pipe JSON or CSV data into create commands for bulk processing
-   **Data Management**
    -   Added batch create for [Account](https://bkper.com/docs/guides/using-bkper/accounts)s, [Group](https://bkper.com/docs/guides/using-bkper/groups)s, and [Transaction](https://bkper.com/docs/guides/using-bkper/transactions)s — accepts JSON arrays or CSV via stdin

## [4.0.1] - 2026-02-11

-   **Data Management**
    -   Renamed `balance get` to `balance list` for consistency

## [4.0.0] - 2026-02-10

-   **CLI**
    -   Table-formatted output is now the default for all commands
    -   Added `-b, --book` option for scoping commands to a specific [Book](https://bkper.com/docs/guides/using-bkper/books)
    -   Added `-p, --properties` repeatable flag for setting custom properties as `key=value` pairs
    -   [Transaction](https://bkper.com/docs/guides/using-bkper/transactions) tables show formatted dates and values with IDs
    -   [Group](https://bkper.com/docs/guides/using-bkper/groups) tables render as indented trees showing hierarchy
    -   Single-item commands display as indented key-value pairs
    -   Removed MCP server — now maintained as a separate project
-   **Data Management**
    -   Added [Book](https://bkper.com/docs/guides/using-bkper/books) create command
    -   Added [Collection](https://bkper.com/docs/guides/using-bkper/collections) commands: create, list, get, update, delete, add-book, remove-book
    -   Added [Transaction](https://bkper.com/docs/guides/using-bkper/transactions) update command
-   **Authentication**
    -   Switched to PKCE-based OAuth flow — no client secret required
    -   Branded OAuth callback pages for a polished sign-in experience
-   **App Development**
    -   Local development now uses Cloudflare Tunnel for event handling — no cloud deployment needed during development
    -   Renamed `dev` environment to `preview` for clarity
    -   Added `--no-open` flag to suppress automatic browser launch during dev
-   **App Platform**
    -   Added [`app init`](https://bkper.com/docs/build/apps/deploying) command to scaffold new apps from template
    -   Added [`app deploy`](https://bkper.com/docs/build/apps/deploying) and [`app undeploy`](https://bkper.com/docs/build/apps/deploying) commands for managing deployments
    -   Added [`app status`](https://bkper.com/docs/build/apps/deploying) to view current deployment information
    -   Added [`app dev`](https://bkper.com/docs/build/apps/development) and [`app build`](https://bkper.com/docs/build/apps/deploying) commands for local development and build workflows
    -   Added [`app secrets`](https://bkper.com/docs/build/apps/deploying) management — put, list, and delete secrets for your apps
    -   Added [`app sync`](https://bkper.com/docs/build/apps/configuration) command to push `bkper.yaml` configuration to the platform
    -   Support for shared packages in monorepo setups with hot reload
    -   Asset file uploads included in deployments
    -   Migrated app configuration from `bkperapp.yaml` to `bkper.yaml`

## [3.6.0] - 2025-10-21

-   **MCP Server**
    -   Added smart [Transaction](https://bkper.com/docs/guides/using-bkper/transactions) merging — combine multiple transactions based on date and account matching
    -   Simplified [Transaction](https://bkper.com/docs/guides/using-bkper/transactions) creation — accounts are now optional for recording simple income and expenses
    -   Improved transaction data responses for better AI assistant integration

## [3.5.5] - 2025-09-11

-   **MCP Server**
    -   Streamlined transaction data for cleaner AI assistant responses

## [3.5.3] - 2025-09-03

-   **MCP Server**
    -   Fixed credential storage to follow standard configuration directories

## [3.4.0] - 2025-07-14

-   **CLI**
    -   Introduced MCP server — connect AI assistants to your Bkper [Books](https://bkper.com/docs/guides/using-bkper/books) with `bkper mcp start`
    -   Added [Book](https://bkper.com/docs/guides/using-bkper/books) name filtering to quickly find specific books
-   **MCP Server**
    -   Added monthly and year-to-date [Balance](https://bkper.com/docs/guides/using-bkper/chart-reports) analysis for AI assistants
    -   Improved date filtering with `before:` operator
    -   Added setup instructions for Claude Desktop and other AI tools
