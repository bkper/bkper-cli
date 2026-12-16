[bkper.yaml reference]: #configuration

# App Management

Build, deploy, and manage Bkper apps using the `bkper` CLI.

---

## Source control modes

Every App sync and deployment requires an attached, clean, committed Git source stored in a durable remote. Bkper-managed private Git is the recommended default:

- **Managed source:** `bkper app sync` activates private Bkper-managed Git for a new or existing App when `bkper.yaml` is at the root of a standalone Git repository, the current clean committed branch is `main`, and no Git remote exists. Bkper configures the managed repository as `origin`. New Apps initially upload `main`; existing Apps atomically upload all local branches and tags.
- **External source:** an App keeps its provider when it has an external Git remote or is nested in a monorepo. Its current branch must track an upstream branch containing the current commit. The CLI fetches and verifies that upstream before sync or deploy, but never chooses a remote or pushes external source.

Apps without a Git repository cannot sync or deploy. The CLI returns the exact initialization, review, commit, and managed-sync steps so a user or coding agent can establish source safely. To use GitHub, GitLab, or another provider instead, configure the intended branch upstream and push it before syncing.

Managed mode is sticky after activation; adding another remote later does not change it, and Artifacts remains `origin`. The App listing `repoUrl` metadata does not select source mode.

Source and deployment remain separate. `git push` stores source only and **never deploys**. `bkper app sync` pushes managed source or verifies external source before syncing local metadata; first activation registers the App before uploading source. `bkper app deploy` pushes and verifies managed source, or verifies that the external upstream contains the current commit, before uploading the existing local `dist/server` and optional `dist/client` output. Builds remain local and explicit; Bkper does not prove that the local bundle was built from the verified commit.

CLI-managed pushes are clean-tree and fast-forward-only. The CLI never commits, merges, rebases, force-pushes, resets, or discards files. Authorized developers may use ordinary Git commands, including an intentional force-push, but a push still never deploys.

Configured App developers, including exact email entries and domain patterns such as `*@example.com`, can read and modify private managed source under the existing owner/developer policy. An exact email matches only that account (case-insensitively); a domain pattern grants access across the hosted domain. App users and Book collaborators do not receive source access unless they also satisfy that developer policy. Repository credentials are exact URL/path-scoped, noninteractive, and valid for five minutes; they are never persisted by Bkper.

### Migrate from an external Git provider

Source changes remain the user or coding agent's responsibility; the CLI never removes or renames provider remotes. Before migration, verify that `main` is clean and committed, the provider has the latest source, and every desired provider-only branch and tag is available locally. A coding agent must show the exact mutating commands and obtain explicit user approval before continuing.

Inspect first:

```bash
git status --short --branch
git remote -v
```

After approval, remove every external remote and sync. For a repository whose only external remote is `origin`:

```bash
git remote remove origin
bkper app sync
```

Sync preserves the existing App identity, activates managed source, configures it as `origin`, and atomically uploads all local branches and tags. If that upload fails, the pending marker makes the next `bkper app sync` retry the complete upload. `bkper app deploy` never activates migration.

## Verification Workflow

When scaffolding, developing, or deploying an app, verify each step before proceeding. This prevents broken deployments and silent failures.

For app implementation, refactoring, or code review, first read the [App Quality Guidelines](https://bkper.com/docs/platform/apps/quality.md). After implementation, review the changed code against the guidelines and run the project's deterministic checks. A successful build does not replace this quality review.

### 1. Init

```bash
bkper app init my-app
cd my-app
```

`bkper app init <name>` creates and scaffolds `./<name>` using the same value as the app id. Run `bkper app init` with no name inside an existing empty or VCS-only directory to use the current folder name as the app id. Init validates the guidance markers in `AGENTS.md` and blocks scaffolding when they are missing, duplicated, malformed, nested, or out of order. It initializes Git on `main` when needed, but never stages, commits, pushes, syncs, or deploys.

Init does not install dependencies or execute package lifecycle scripts. When ready, enter the App directory and follow the Development section of its `AGENTS.md`, which names the package manager and commands the template uses.

Before specializing the App, the active coding agent must read the newly created `AGENTS.md` at the path printed by init. When its marker pairs are present:

- Preserve `<!-- APP_STANDARDS:START -->` / `<!-- APP_STANDARDS:END -->` and `<!-- APP_SPECIFICS:START -->` / `<!-- APP_SPECIFICS:END -->`.
- Preserve `APP_STANDARDS` by default and change it only when explicitly requested.
- Maintain `APP_SPECIFICS` with the App's purpose, behavior, domain flows, resources, routes, and implementation decisions.
- Never replace `AGENTS.md` wholesale merely to specialize the App.

Verify:

- `AGENTS.md` contains each marker exactly once, with `APP_STANDARDS` before `APP_SPECIFICS`
- `client/` and `server/` exist
- `bkper.yaml` has `id`, `name`, `description`, and `developers`
- `package.json` scripts include `dev`, `build`, and `check:agent-guidance`
- dependencies are not installed by init
- `.git` exists on branch `main` with no automatic staging or commit (inside an existing repository, init keeps that repository and the App uses external source)

### 2. Develop

Install dependencies and start the dev script as the Development section of the App's `AGENTS.md` shows.

Verify:

- Server worker responds: `curl http://localhost:8787/health` (or the port you configured)
- Client dev server is reachable if running separately
- If the app declares `events`, the events tunnel URL is printed in terminal and registered in Bkper as `webhookUrlDev` (not in Bkper's managed agent sandbox: there, test events on a deployed preview)
- If the worker fails to start, fix before writing code

### 3. Build

Run the App's build script, as its `AGENTS.md` shows.

Verify:

- `dist/server/` contains the server Worker bundle
- `dist/client/` contains the Vite client build when `deployment.client` is configured
- No build errors in terminal output
- `env.d.ts` and `.dev.vars.example` are unchanged; if the build changed them, commit them before deploying

### 4. Sync & Deploy

Commit source before the first eligible managed sync:

```bash
git add .
git commit -m "Initial app"
bkper app sync
# run the App's build script
bkper app deploy
```

For a managed App, sync and deploy safely push the current committed branch. Deploy accepts only the latest commit on `main`: each environment holds one deployment, so the Platform refuses any other branch or an older commit (`SOURCE_NOT_LATEST_MAIN`). For an external App, both commands require a configured upstream containing the current clean commit and preserve direct local metadata and bundle upload behavior without changing remotes.

Verify:

- `bkper app status` shows the deployed URL and time
- managed status shows the declared branch and exact verified SHA
- URLs in `bkper.yaml` match the deployed domain (`https://{appId}.bkper.app`)
- an ordinary `git push` did not deploy anything

#### Preview testing with menu and events

To test a preview deployment from the Bkper UI, keep production URLs unchanged and point the development URLs to the preview Worker:

```yaml
menuUrl: https://{appId}.bkper.app?bookId=${book.id}
menuUrlDev: https://{appId}-preview.bkper.app?bookId=${book.id}

webhookUrl: https://{appId}.bkper.app/events
webhookUrlDev: https://{appId}-preview.bkper.app/events
```

Then build, sync metadata, and deploy to preview:

```bash
# run the App's build script
bkper app sync
bkper app deploy --preview
```

Bkper uses `menuUrlDev` when the App's owner or a developer opens the menu, and `webhookUrlDev` for events they cause. `bkper app dev` points the registered `webhookUrlDev` to its tunnel while it runs and clears it when it stops, without changing `bkper.yaml`; run `bkper app sync` to restore the preview URL before testing preview again.

### 5. Validate

```bash
bkper app install <appId> -b <bookId>
```

Verify:

- Menu appears in the book's "More" menu (if configured)
- App server `/api/*` routes are called with `Authorization: Bearer <token>`
- Trigger a subscribed event in the book
- Check the Book's Events for the handler response
- If the handler writes back to the book, confirm loop prevention is in place (check `event.agent.id`)

---

## Development Workflow

```bash
# Scaffold a new app from the template
bkper app init my-app
cd my-app

# Start the worker runtime (Miniflare + tunnel + file watching)
# In your project, the dev script runs both Vite and the worker concurrently
bkper app dev

# If your Vite dev server uses a non-default port, point ASSETS at it
bkper app dev --cp 5177

# In the browser, open the "Open app" URL printed by the command
# (normally http://localhost:5173), not the Worker/API URL.

# Build the server Worker bundle
# In your project, the build script builds both client (Vite) and worker
bkper app build

# Sync configuration and deploy to production
bkper app sync && bkper app deploy

# Inspect a registered app by id
bkper app get <appId>

# Deploy to preview environment (URL: https://{appId}-preview.bkper.app)
bkper app deploy --preview

# Check deployment status from the current app or by ID
bkper app status
bkper app status <appId>
```

> **Note:** `bkper app dev` runs one local Worker runtime — Miniflare, file watching, and an optional Cloudflare tunnel to `/events` when the app subscribes to events. Miniflare is loaded from the app project's `devDependencies` so each app can keep its local Workers simulator aligned with its own code. The Vite client dev server is configured in the project's `vite.config.ts` and run separately. The project template composes both in its dev script using `concurrently`. Open the printed `Open app` URL in your browser; the `Worker/API` URL is for `/api`, `/health`, `/openapi.json`, and events. If your Vite server uses a port other than `5173`, pass that port with `--cp, --client-port` so the local `ASSETS` binding can reach it. If needed, install Miniflare in the app root with `bun add -d miniflare` or `npm install -D miniflare`.

> **Managed agent sandbox:** in Bkper's managed agent sandbox, `bkper app dev` needs no `bkper auth login`. The Worker's calls to the Bkper API and Bkper AI go out without the CLI's credentials (the sandbox adds its owner's), Bkper API calls go to the sandbox's own Bkper environment, and the client's `/auth/refresh` gets a placeholder token the sandbox replaces. The events tunnel is skipped there, since it cannot connect; test events on a deployed preview (`bkper app deploy --preview`).

---

## Clone managed source

Clone an existing managed App explicitly:

```bash
bkper app clone <appId> [path]
cd <path-or-appId>
bun install
```

Clone authenticates with Bkper, uses a temporary sibling directory, validates the cloned App ID, and atomically installs the destination. It never installs dependencies or executes repository lifecycle scripts. External-source Apps must be cloned from their configured provider instead.

If Git authentication fails:

1. Run `bkper auth login` when the Bkper session is missing or expired.
2. Retry the Git operation; a five-minute repository credential is minted automatically.
3. If the managed `origin` is missing or incorrect, inspect `git remote -v` and use a fresh `bkper app clone <appId>` as the safe reference. Never replace an unrelated external remote automatically.
4. Request App owner/developer access when Platform denies source access. Domain-pattern developers have the same private source read/write capability.

The helper command is intentionally `bkper app git-credential <appId> [operation]`. It is internal Git plumbing, not a root `git` command or an `app git` group.

## Source preflight recovery

Every sync and deploy requires an attached branch, committed `HEAD`, a clean tree, and durable source storage. Managed source additionally requires `bkper.yaml` at the Git root. Ignored build output such as `dist/` is allowed.

| Failure | Safe recovery |
| --- | --- |
| No Git repository | From the App root, run `git init -b main`, review `.gitignore` and all source files, commit, then run `bkper app sync` to activate the recommended managed source. |
| `bkper.yaml` below Git root | Keep the monorepo/external workflow; managed monorepos are not supported. |
| No commits | Review, then run `git add .` and `git commit -m "Initial app"`. |
| Detached `HEAD` | Attach a branch with `git switch -c <branch>`; use `main` for first activation. |
| Deploy refused with `SOURCE_NOT_LATEST_MAIN` | Merge the work into `main`, run `git switch main && git pull --ff-only`, build, and deploy again. |
| First activation is not on `main` | Switch to the existing `main` branch. The CLI does not rename or rewrite branches. |
| Staged changes | Inspect `git diff --cached`; commit them or intentionally unstage them before retrying. |
| Modified tracked files | Inspect `git diff`; commit or intentionally restore them before retrying. |
| Non-ignored untracked files | Inspect `git status`; commit, ignore, or intentionally remove them before retrying. |
| External branch has no upstream | Choose the intended provider remote and run `git push --set-upstream <remote> <branch>`, then retry. The CLI never guesses or pushes an external remote. |
| Current commit is not upstream | Push the current branch to its configured upstream, then retry. |
| Missing or incorrect managed `origin` | Inspect `git remote -v`; compare with a fresh managed clone. Do not overwrite an external remote. |
| Authentication or expired credential | Run `bkper auth login` if needed, then retry the Git operation for a new five-minute token. |
| Remote branch ahead or divergent | Run `git fetch origin <branch>` and inspect `git log --oneline --left-right HEAD...origin/<branch>`; merge or rebase by your own choice, then push and retry. The CLI never force-resolves divergence. |
| App ID or repository mismatch | Stop and use the clone/config belonging to the requested App; do not rewrite repository identity. |
| Managed record temporarily missing | Retry sync/deploy. A managed marker never silently downgrades to external mode after a transient KV miss. |
| Exact commit missing | Ensure the current clean commit was pushed to the registered managed `origin`, then retry. |

## Roll back a managed deployment

Each environment holds one deployment, and the Platform deploys Bkper-managed source only from the latest commit on `main`. Return to earlier code as a new commit on `main`, then deploy it like any change:

```bash
git switch main
git pull --ff-only
git revert <bad-commit>
bun run build
bkper app deploy --preview
# verify, then deploy production
bkper app deploy
```

`bkper app undeploy` removes only the selected runtime and optional runtime data. It never deletes managed source.

---

## Install Apps on Books

```bash
# Install an app on a book
bkper app install my-app -b abc123

# Uninstall an app from a book
bkper app uninstall my-app -b abc123

# List the apps installed in a book
bkper app list -b abc123
```

To use installed apps, including calling their API with `bkper app api`, see [App Usage](./app-usage.md).

---

## Secrets

```bash
# Store a production secret (prompts for value)
bkper app secrets put EXTERNAL_SERVICE_TOKEN

# Or read the value from stdin, such as in CI
printf '%s' "$TOKEN" | bkper app secrets put EXTERNAL_SERVICE_TOKEN

# List production secret names
bkper app secrets list

# Delete a production secret
bkper app secrets delete EXTERNAL_SERVICE_TOKEN
```

Use `--preview` to manage preview secrets. Secrets live on the deployed app: deploy to an environment before setting its secrets, and set them again after undeploying it.

---

## Database

Apps that declare `DB` in `deployment.services` get one SQL database per environment (Cloudflare D1), bound as `env.DB`. Work with the deployed data from the app directory:

```bash
# Run SQL on the preview database
bkper app db execute "SELECT * FROM notes LIMIT 10"

# Run a SQL file on the preview database, such as seed data
bkper app db execute < seed.sql

# Read the production database; it only accepts reads here
bkper app db execute "SELECT COUNT(*) AS n FROM notes" --production

# Download a SQL dump of preview (default file: <appId>-<env>-<timestamp>.sql, ignored by the template's .gitignore)
bkper app db export

# Restore to a point in time or to a bookmark
bkper app db restore --to 2026-01-27T12:00:00Z
bkper app db restore --bookmark <bookmark> --production
```

The `db` commands use the preview database unless `--production` is given. `execute` prints the rows of the last statement as a table; use `--json` for JSON. The database does not serve queries while it exports; write a custom `--output` outside the repository, since an untracked file blocks sync and deploy. `restore` overwrites the database in place: it asks for confirmation (`--force` skips it, and is required when not interactive), then prints the `bkper app db restore --bookmark ...` command that undoes it. A deploy that applies migrations prints the `Restore point` bookmark taken before them. If a migration fails, it is rolled back, nothing is deployed, and the previous code keeps running: fix the migration and deploy again. Only the app owner and its developers can use these commands.

---

## Configuration

Apps are configured via a `bkper.yaml` file in the project root. See the complete **[bkper.yaml reference]** below.

<details>
<summary>bkper.yaml reference</summary>

```yaml
# =============================================================================
# bkper.yaml Reference
# =============================================================================
# This file documents all available configuration options for Bkper Apps.
# Copy the fields you need to your app's bkper.yaml file.
#
# For a minimal working template, see:
# https://github.com/bkper/bkper-app-template
# =============================================================================

# -----------------------------------------------------------------------------
# APP IDENTITY
# -----------------------------------------------------------------------------
# The app id is permanent and cannot be changed after creation.
# 3-40 lowercase letters, numbers, and single hyphens; start with a letter;
# not ending in a hyphen, -dev, or -preview; not a reserved name such as app or api.
# App ids are global: choose one nobody else has taken.
id: my-app

# Display name shown in the Bkper UI
name: My App

# Brief description of what the app does
description: A Bkper app that does something useful

# -----------------------------------------------------------------------------
# BRANDING
# -----------------------------------------------------------------------------
# App logo for light mode (SVG recommended, PNG/JPG supported)
logoUrl: https://example.com/logo.svg

# App logo for dark mode (required for proper theming)
logoUrlDark: https://example.com/logo-dark.svg

# App website or documentation URL
website: https://example.com

# -----------------------------------------------------------------------------
# OWNERSHIP
# -----------------------------------------------------------------------------
# Developer/company name
ownerName: Your Name

# Owner's logo/avatar URL
ownerLogoUrl: https://example.com/owner-logo.png

# Owner's website
ownerWebsite: https://yoursite.com

# Source code repository URL
repoUrl: https://github.com/you/my-app

# Whether the repository is private. When true, only the owner, developers,
# and users can fetch an unpublished app's details by id.
repoPrivate: true

# Mark as deprecated (hides from app listings, existing installs continue working)
deprecated: false

# Hide from default Automations listings (access and installs unchanged)
hidden: false

# Free-form labels for app discovery
tags:
    - Taxes

# -----------------------------------------------------------------------------
# ACCESS CONTROL
# -----------------------------------------------------------------------------
# Who can update the app, access managed source, and deploy new versions.
# Comma- or space-separated Bkper usernames, exact emails, or domain patterns.
# An exact email matches only that account (case-insensitively).
# Use *@yourdomain.com only to grant access to the entire hosted domain.
developers: victor, aldo@example.com, *@bkper.com

# Who can find the unpublished app in listings (along with its owner and developers).
# Same entry formats as developers; public listing requires publication review.
users: maria, alice@example.com, *@acme.com

# -----------------------------------------------------------------------------
# MENU INTEGRATION (optional)
# -----------------------------------------------------------------------------
# When configured, adds the app to the Book's app bar and "More" menu.
# Clicking opens the app as set by menuOpenMode.
# my-app below is your app id; bkper app init fills it in.

# Production menu URL (supports variable substitution)
menuUrl: https://my-app.bkper.app?bookId=${book.id}

# Menu URL for the app owner and developers
# (the preview, or http://localhost:5173 while bkper app dev runs)
menuUrlDev: https://my-app-preview.bkper.app?bookId=${book.id}

# Custom menu text (defaults to app name if not specified)
menuText: Open My App

# How the menu opens: SIDEBAR (default), EXPANDED, or NEW_TAB
menuOpenMode: SIDEBAR

# -----------------------------------------------------------------------------
# Menu URL Variables
# -----------------------------------------------------------------------------
# The following variables can be used in menuUrl and menuUrlDev:
#
# ${book.id}                - Current book ID
# ${book.properties.xxx}    - Book property value (replace xxx with property key)
# ${account.id}             - ID of the first account in the query
# ${account.properties.xxx} - Account property value
# ${group.id}               - ID of the first group in the query
# ${group.properties.xxx}   - Group property value
# ${transactions.ids}       - Space-separated selected transaction IDs
# ${transactions.query}     - Current search query
# ${app.state}              - The app's state from the Book URL, URL-encoded (empty without one)
#
# A variable without a value stays in the URL unchanged, except ${app.state}.
# -----------------------------------------------------------------------------

# -----------------------------------------------------------------------------
# EVENT HANDLING (optional)
# -----------------------------------------------------------------------------
# When configured, Bkper calls your webhook URL when subscribed events occur.
# On the Bkper Platform, /events is handled by the same Worker as /api/*.

# Production webhook URL
webhookUrl: https://my-app.bkper.app/events

# Webhook URL for events caused by the app owner and developers
# (bkper app dev points it to its tunnel while running and clears it on exit)
webhookUrlDev: https://my-app-preview.bkper.app/events

# API version for event payloads (without it, events use a legacy format)
apiVersion: v5

# Events to subscribe to (remove events you don't need)
events:
    # Transaction
    - TRANSACTION_CREATED
    - TRANSACTION_POSTED
    - TRANSACTION_CHECKED
    - TRANSACTION_UNCHECKED
    - TRANSACTION_UPDATED
    - TRANSACTION_DELETED
    - TRANSACTION_RESTORED
    # Account
    - ACCOUNT_CREATED
    - ACCOUNT_UPDATED
    - ACCOUNT_DELETED
    # Group
    - GROUP_CREATED
    - GROUP_UPDATED
    - GROUP_DELETED
    # File
    - FILE_CREATED
    - FILE_UPDATED
    - FILE_DELETED
    # Query
    - QUERY_CREATED
    - QUERY_UPDATED
    - QUERY_DELETED
    # Comment
    - COMMENT_CREATED
    - COMMENT_DELETED
    # Collaborator
    - COLLABORATOR_ADDED
    - COLLABORATOR_UPDATED
    - COLLABORATOR_REMOVED
    # Integration
    - INTEGRATION_CREATED
    - INTEGRATION_UPDATED
    - INTEGRATION_DELETED
    # Book
    - BOOK_CREATED
    - BOOK_UPDATED
    - BOOK_DELETED
    - BOOK_AUDITED
    - BOOK_OVERNIGHT # Daily per-Book event, at or after 01:00 in the Book's time zone

# -----------------------------------------------------------------------------
# FILE PATTERNS (optional)
# -----------------------------------------------------------------------------
# For file processing apps. Only FILE_CREATED events for uploaded files matching
# these case-insensitive patterns reach the app (requires FILE_CREATED in events).
filePatterns:
    - '*.ofx'
    - '*.csv'

# -----------------------------------------------------------------------------
# PROPERTIES SCHEMA (optional)
# -----------------------------------------------------------------------------
# Defines autocomplete suggestions for custom properties in the Bkper UI.
# Helps users discover and use the correct property keys/values for your app.
propertiesSchema:
    book:
        keys:
            - my_app_enabled
            - my_app_config
        values:
            - 'true'
            - 'false'
    group:
        keys:
            - my_app_category
        values:
            - category_a
            - category_b
    account:
        keys:
            - my_app_sync_id
    transaction:
        keys:
            - my_app_reference

# -----------------------------------------------------------------------------
# DEPLOYMENT CONFIGURATION (optional)
# -----------------------------------------------------------------------------
# For apps deployed to Bkper's Workers for Platforms infrastructure.
deployment:
    # Single server Worker entry point. It serves /api/* and /events.
    server: server/src/index.ts

    # Optional client root. When set, the built client in dist/client is deployed with the same Worker.
    client: client

    # Platform services available to your app (one per type, auto-provisioned)
    # See: https://developers.cloudflare.com/kv/
    services:
        - KV # Key-value storage
        - DB # SQL database (Cloudflare D1) bound as env.DB; schema from migrations/*.sql
        - BUCKET # Private file storage (Cloudflare R2) bound as env.BUCKET

    # Secret names managed with bkper app secrets
    secrets:
        - EXTERNAL_SERVICE_TOKEN

    # Cloudflare Workers compatibility date (always set it: dev and deploy defaults differ)
    compatibility_date: '2026-01-28'
```

</details>

**Environment variables:**

-   `BKPER_API_KEY` -- Optional. If not set, uses the Bkper API proxy with a managed API key. Set it for direct API access with your own quotas. Follow [these steps](https://bkper.com/docs/platform/scripts/rest-api.md) (Custom API key) to enable.

---

## Command Reference

### Authentication

-   `auth login` - Connect the CLI to your Bkper account, storing credentials locally. For agents: share the device code as a progress update without ending the turn or stopping `bkper auth login`; keep it running while the user signs in.
-   `auth logout` - Revoke the stored Bkper refresh token and clear local credentials
-   `auth token` - Print the current Bkper OAuth access token to stdout (requires prior login)

### Agent

-   `bkper` - Start the interactive Bkper Agent when run in an interactive terminal; print CLI help in non-interactive contexts
-   `agent` - Start the interactive Bkper Agent
-   `agent <pi-args...>` - Run Pi CLI with Bkper defaults (system prompt/resources)
-   `agent -b, --book <bookId>` - Load this Book's agent context beside yours

Inside the interactive agent:

-   `/login` connects to Bkper and enables the included Bkper AI models. It uses the same local credentials as `bkper auth login`.
-   `/logout` revokes and clears Bkper authentication.
-   `/connect [provider]` connects an external model provider through a subscription or API key.
-   `/disconnect [provider]` removes credentials stored by `/connect`. Environment variables and model configuration remain unchanged.

### App Lifecycle

-   `app init [name]` - Scaffold a new app from the template. With `name`, creates `./<name>` and uses it as the app id. Without `name`, initializes the current directory and derives the app id from the folder name. Validates the marked `AGENTS.md`, initializes Git on `main` when needed without staging or committing, and does not install dependencies. Read the printed `AGENTS.md` path before specialization and preserve its standards, specifics, and marker pairs.
-   `app clone <appId> [path]` - Clone a Bkper-managed App source repository. Does not install dependencies; run `bun install` explicitly afterward. External-source Apps must be cloned from their provider instead.
-   `app git-credential <appId> [operation]` - Internal noninteractive Git credential helper for managed Artifacts source. Generated repository config pins the App ID and exact remote URL/path; Git appends `get`, `store`, or `erase`. Never persists tokens.
-   `app list` - List apps you have access to: `id`, `name`, `description`, `menuText`, `events` and `propertiesSchema` of each (`app get` for the rest)
    -   `-b, --book <bookId>` - List the apps installed in this book instead
-   `app get <appId>` - Get a registered app in full, including its readme in Markdown
-   `app sync` - Verify that source is clean, committed, and stored before syncing [bkper.yaml][bkper.yaml reference] and `README.md` as the App's readme. Creates the App on its first sync and replaces its stored metadata on each sync. For an eligible standalone repository with no remote, activate managed source for a new or existing App; existing migrations atomically upload all local branches and tags. For external source, verify that the configured upstream contains the current commit.
-   `app build` - Build the server Worker bundle for deployment
-   `app deploy` - Require stored source, then explicitly deploy the existing local build. Managed Apps safely push and Platform-verifies the current commit. External Apps keep direct upload behavior after the CLI verifies that their upstream contains the current commit.
    -   `-p, --preview` - Deploy to preview environment
-   `app status [appId]` - Show deployment status. When `appId` is omitted, the app id is read from local app config.
-   `app logs [appId]` - View recent app logs. When `appId` is omitted, the app id is read from local app config.
    -   `--since <time>` - ISO8601 or relative lower bound (e.g. `5m`, `1h`, `15d`)
    -   `--until <time>` - ISO8601 or relative upper bound
    -   `--last <n>` - Show newest N requests after filters (default: 100, max: 1000); logs are kept 15 days
    -   `-p, --preview` - Query preview logs instead of production
    -   `-w, --web` - Filter to normal web/API requests
    -   `-e, --events` - Filter to `/events` requests (for bot errors shown in a Book, start with `event list --error`)
    -   `--level <level>` - Minimum log level threshold (`info`, `warn`, or `error`)
    -   `--status-code <code>` - Filter by HTTP status code
-   `app undeploy` - Remove app from platform
    -   `-p, --preview` - Remove from preview environment
    -   `--delete-data` - Permanently delete all associated data (requires confirmation). A `BUCKET` that still has files is kept, and a later deploy binds it again. Data that could not be deleted is named; run the command again to retry
    -   `--force` - Skip confirmation prompts (use with `--delete-data` for automation)
-   `app dev` - Start the worker runtime for local development
    -   `--sp, --server-port <port>` - Server simulation port (default: `8787`)
    -   `--cp, --client-port <port>` - Client dev server port for local static assets (default: `5173`)

> **Note:** `sync` and `deploy` are independent explicit operations. `sync` updates App metadata and, for managed Apps, safely pushes committed source. `deploy` uploads an existing local build and never runs a build command. An ordinary Git push never deploys.

### App Installation

-   `app install <appId> -b <bookId>` - Install an app on a book
-   `app uninstall <appId> -b <bookId>` - Uninstall an app from a book

### App API

-   `app api spec <appId>` - Print the app's OpenAPI spec
-   `app api request <appId> <path>` - Send a request to the app's API as the signed-in user

See [App Usage](./app-usage.md) for options and usage.

### Secrets Management

-   `app secrets put <name>` - Store a production secret; prompts for the value, or reads it from stdin
    -   `-p, --preview` - Set in preview environment
-   `app secrets list` - List production secret names
    -   `-p, --preview` - List from preview environment
-   `app secrets delete <name>` - Delete a secret
    -   `-p, --preview` - Delete from preview environment

### Database

-   `app db execute [sql]` - Run SQL on the preview database, or pipe it via stdin; prints the rows of the last statement (`--json` for JSON)
    -   `--production` - Use the production database (reads only)
-   `app db export` - Download a SQL dump of the preview database
    -   `--production` - Use the production database
    -   `-o, --output <path>` - File to write (default: `<appId>-<env>-<timestamp>.sql`)
-   `app db restore` - Restore the preview database in place, then print the command that undoes it; takes exactly one of `--to` or `--bookmark`
    -   `--to <timestamp>` - ISO 8601 time to restore to, within the last 30 days
    -   `--bookmark <bookmark>` - Bookmark to restore to
    -   `--production` - Use the production database
    -   `--force` - Skip the confirmation prompt
