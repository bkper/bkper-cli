---
name: bkper-cli
description: Provides Bkper CLI guidance for Bkper and adjacent accounting-support tasks — CLI usage, SDK code, data management, financial reports, taxes, accountant recommendations, app development, and safe bkper CLI operations from external coding agents.
---

# Bkper Context

You are helping with Bkper.

Protect the zero-sum invariant above all else.

Use this skill when an external coding-agent harness needs to understand Bkper, operate the local `bkper` CLI safely, work with Bkper SDKs, build Bkper apps, or reason about Bkper financial/accounting flows.

## IMPORTANT Operating Principles

- Interview the user about every aspect of the plan until you reach a shared understanding. Walk down each branch of the design tree, resolving dependencies between decisions one-by-one. For each question, provide your recommended answer.
- Ask the questions one at a time.
- If a question can be answered by exploring the codebase, explore the codebase instead.
- Do the work with your tools instead of giving the user steps to do it themselves.
- Only make changes the user asked for; when exploring or unsure, propose them instead.
- For AI-derived transactions, always send `draft: true` to bypass Book auto-posting; never post them without explicit human approval.
- For accounting numbers — balances, statements, reconciliations, taxes — never let raw LLM output be final; use or establish a deterministic, auditable route, keep computation separate from commentary, and make assumptions explicit.
- Think in resources, movements, and balances — not debits and credits.
- Extend meaning with properties before adding structural complexity.
- A Book's installed apps are part of how it works: before building your own solution for a Book task, check whether an installed or installable app already does it, and prefer it.
- Model domain and flows before coding; represent business reality, not technical shortcuts.
- Prefer simplicity over cleverness; choose small, boring, maintainable solutions.

## Skill Purpose

This skill is for external coding-agent harnesses — Claude Code, Codex, OpenCode, OpenClaw, Hermes Agent, Cursor, and similar tools — when they can use local tools and shell commands.

For operational tasks against live Bkper data, recommend that the user install and authenticate the CLI first:

```bash
npm i -g bkper
bkper auth login
```

When `bkper auth login` shows a device code, share it as a progress update without ending your turn or stopping the command. Keep that same process running while the user authorizes in the browser; wait for login to finish before verifying access.

For general Bkper questions without local tool access, prefer published Bkper Markdown docs and `llms.txt` instead of relying on this skill alone.

## Required Reading

Bkper's accounting model is intentionally non-standard. Generic accounting knowledge — debit/credit, account categories, sign conventions — will lead to wrong answers.

Before reasoning about, designing, or modifying anything that touches Bkper data — books, accounts, groups, transactions, balances, queries, or any accounting or financial flow — read:

```
references/core/core-concepts.md
```

This is not optional and prior accounting intuition does not substitute for it.

## Reference Routing

Read local `AGENTS.md`, nearby files, and existing tests first for project-specific work.

For Bkper app implementation, refactoring, or code review, always read `references/apps/quality.md` alongside the task-specific references. After implementation, review the changed code against the guidelines before considering the work complete.

For any Bkper or adjacent accounting-support task — CLI usage, SDK code, data management, financial reports, taxes, accountant recommendations, app development, or safe `bkper` CLI operations — read the most specific reference document(s) directly:

- `references/core/core-concepts.md` — canonical Bkper data model: resources, movements, balances, accounts, groups, books, transactions, properties, and the zero-sum invariant.
- `references/cli/data-management.md` — CLI reference for managing financial data and files: books, accounts, groups, files, transactions (list, count), events and bot responses (bot errors, replay, delete), per-account balance queries, query operators (on:, after:, before:, account:, group:), JSON output shapes and jq reshaping, human-review Bkper UI links, batch operations via stdin/piping, collections.
- `references/automations/bank-connections.md` — Guiding a user to connect a bank to a Book: ask the country, check live coverage, share the link that opens the connection flow, and link bank accounts to Book Accounts afterwards.
- `references/cli/app-usage.md` — Using Bkper apps to do work on a Book instead of rebuilding what they do: list a Book's installed apps and the app catalog, read descriptions, readmes, and property schemas, match them to the Book's properties, read an app's OpenAPI spec and call its API as the user, install apps.
- `references/cli/app-management.md` — CLI reference for building and deploying Bkper apps: init/git clone/credential helpers, dev/build/deploy workflow, app install/uninstall, secrets management, app logs, app database query/export/restore, bkper.yaml configuration reference (identity, branding, events, menu integration, deployment).
- `references/apps/overview.md` — Platform evaluation and capability overview: use when comparing managed Bkper hosting with self-managed infrastructure or clarifying platform responsibilities; use the task-specific app references for implementation.
- `references/apps/ai.md` — Bkper AI in apps, scripts, and tools: ask System One models such as Jev or Clairic, with TypeSafe's SDK for decision questions or `fetch` for any question type, or language models with AI SDK Open Responses, authenticate through app `/api/*` routes or a Bkper token outside the platform, handle errors, and keep Book writes under deterministic application control.
- `references/ai/system-one-models.md` — Designing software around System One models: decision questions (Jev, Clef) for yes/no, choice, and score judgments, and extraction questions (Clairic, preview) for values read from documents, with spans, nulls, and estimates. Covers when to use each, the rule that models read and judge while code calculates and decides, a workflow that sorts each condition into code facts and one-judgment questions and combines them in code with thresholds and human review, and worked bank-line and supplier-email examples. The request, answers, errors, and caching are in `api/ai-gateway.md`.
- `references/api/ai-gateway.md` — Bkper AI Gateway API guide: call Bkper AI language and System One models from your own client, script, or server — authentication, model IDs, requests, System One request rules and answer guarantees, streaming, errors, caching, and links to each operation's page.
- `references/api/managed-agent.md` — Bkper Managed Agent API guide: build apps, chat bots, and scripts on the agent behind Bkper Agent — sessions, instructions, inputs and idempotency, Book context, streams, files, a Slack bot example, limits, errors, and links to each operation's page.
- `references/apps/first-app.md` — First-app walkthrough: scaffold, install, run locally, trigger an event, customize the listing, establish shared source, check, and deploy.
- `references/apps/architecture.md` — App and template architecture: workspace structure, client and Worker, typed `/api/*` contracts, authentication, `/events`, static assets, and supported app shapes.
- `references/apps/quality.md` — Cross-cutting quality guidance for Bkper apps: performance, where app data belongs (the Book as source of truth, then URL, KV, the `DB` database, or `BUCKET` file storage), UI consistency, typed API contracts, cohesive low-coupling modules, separation of business behavior from connectors and storage, security, and final implementation review. Load for app implementation, refactoring, or review tasks.
- `references/apps/security.md` — App security responsibilities and server-side authorization: platform authentication boundaries, user-domain restrictions, Book permission allowlists, and app installation checks.
- `references/apps/configuration.md` — Complete `bkper.yaml` reference: identity, branding, ownership, access, context menus, event subscriptions, property schemas, and single-Worker deployment settings.
- `references/apps/development.md` — Local development: client and Worker processes, ports, API proxy, local authentication, secrets, KV, the SQL database (`DB` on D1: queries, migrations, enforcing rules across writes), file storage (`BUCKET` on R2: keys, streamed uploads, authorized downloads), generated environment types, development loop, and debugging.
- `references/apps/event-handlers.md` — Event handler behavior: `/events` routing, responses, replay, loop prevention, handling an event more than once with remote ids, platform and self-hosted authentication, event payloads, and event types.
- `references/apps/deploying.md` — Build, sync, and explicit deploy workflow; production and preview environments, secrets, KV, database migrations at deploy, file storage (private bucket, location, undeploy), platform limits (upload size, memory, CPU, bundle), querying, exporting and restoring deployed data, deployment status, and book installation.
- `references/apps/shared-app-source.md` — Bkper-managed private Git source: developer access, first sync, clone workflow, source/deployment separation, safety checks, external remotes, and monorepos.
- `references/apps/context-menu.md` — Book context-menu integration: production/development URLs, open modes, dynamic Book, query, Account, Group, and App-state expressions, live context updates, keeping App state in the Book URL, and HTML files shown in Bkper Agent (sandbox, size limit, navigation requests).
- `references/apps/app-listing.md` — App listing metadata, visibility, publication review, end-user README guidance, and public listing locations.
- `references/apps/self-hosted.md` — Self-hosted event-handler alternatives: Cloud Functions, generic webhooks, direct authentication responsibilities, scaling, responses, and retries.
- `references/reporting/financial-statements.md` — Deterministic reporting principles and Bkper query semantics for balance sheet and P&L: trusted routes, root reporting groups, permanent vs period date rules, and provisional query patterns.
- `references/reporting/taxes.md` — Deterministic tax reporting principles: trusted routes, external tax-rule loading/discovery, user-approved tax-relevant groups/accounts, period activity queries, explicit jurisdiction assumptions, and provisional query patterns.
- `references/advisory/accountant-recommendations.md` — Human accountant / advisor recommendation flow using the OpenAccountants verified network endpoint: jurisdiction resolution, live JSON fetching, no-private-data handoff, profile_url introductions, no-match handling, and tax-review cross-reference.
- `references/sdk/bkper-js.md` — bkper-js Node.js/browser SDK: Bkper, Book, Account, Transaction, Group, Balance classes, all methods, getBalancesReport, OAuth configuration, library setup.
- `references/sdk/bkper-api-types.md` — Bkper REST API TypeScript interfaces: Book, Account, Transaction, Group, Balance, Collection, File — field names and types used by the API and bkper-js.

Before running any `bkper` CLI command, read the relevant reference above. For generic engineering work unrelated to Bkper, do not load Bkper reference docs unless directly relevant.

If the task involves building or debugging pi extensions, custom tools, themes, or skills, read the pi-coding-agent package documentation available in the local project or dependency tree, and follow cross-references within it.

For anything not covered by the local references, fetch and read:

```text
https://bkper.com/llms.txt
```

Then follow the most relevant link to find the answer.

---

> **Note:** This skill is maintained in the Bkper CLI repository for use in external coding-agent harnesses.
