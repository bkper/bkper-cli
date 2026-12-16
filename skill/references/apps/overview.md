# The Bkper Platform

The Bkper Platform is a complete managed environment for building, deploying, and hosting apps on Bkper. It removes infrastructure complexity so you can focus on business logic.

### Hosting

Apps are deployed to `{appId}.bkper.app` on a global edge network powered by [Cloudflare Workers for Platforms](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/). Your app runs close to your users, with zero infrastructure to manage.

Preview environments are built in — deploy to a preview URL to test before going to production.

### App APIs

The same Worker can expose app-defined `/api/*` routes. Treat those routes as the reusable contract for your app behavior:

- The bundled web client can call them.
- Scripts, external clients, and agents can call them too.
- The default template documents them with an app OpenAPI spec at `/openapi.json`.

### AI gateway

Apps call Bkper AI models through the AI gateway, with no provider accounts or keys:

- **Language models** — multi-provider models over the Open Responses protocol, for text and structured output.
- **System One models** — typed answers with calibrated confidence: judgments, such as yes or no, one of your options, or a level on a scale; values read from documents, such as an invoice total; and estimates of uncertain numbers. Your code decides what to do with them.

Usage counts against the user's included Bkper AI allowance. An authenticated app API route or event establishes the user and app identity, and the platform adds authorization and usage attribution to the Worker's requests. For inference used only by the UI, the client can also call Bkper AI directly with the signed-in user's token.

See [Add Bkper AI to an App](https://bkper.com/docs/platform/apps/ai.md) for the authentication flow and SDK setup.

### Managed agents

Build your own agent, such as a chat inside a Book or a Slack bot, on the Managed Agent API. Your app keeps its screens and instructions; Bkper runs the rest:

- **The agent loop** — models, tool calls, and durable sessions that continue across apps, including Bkper Agent.
- **A dedicated sandbox machine for each user** — the `bkper` CLI, Node, Python, and a persistent workspace for files and reports.
- **The user's permissions** — the agent acts as the user, and credentials never enter the machine.

See [Add Bkper AI to an App → Run an agent](https://bkper.com/docs/platform/apps/ai.md#run-an-agent).

### Authentication

OAuth is pre-configured. No client IDs, no redirect URIs, no consent screens to build.

- **Web client** — Use `@bkper/web-auth`: `auth.getAccessToken()`. See [App Architecture → Client authentication](https://bkper.com/docs/platform/apps/architecture.md#client-authentication).
- **Server API routes** — Send `Authorization: Bearer <token>` to `/api/*`; dispatch validates it and platform outbound injects auth for server-side Bkper API calls. See [App Architecture → Server API authentication](https://bkper.com/docs/platform/apps/architecture.md#server-api-authentication).
- **Event handlers** — Handle `/events` in the same Worker and call Bkper with server-side `new Bkper()`; dispatch/outbound handle auth and agent identity. See [Event Handlers → Authentication](https://bkper.com/docs/platform/apps/event-handlers.md#authentication).
- **Local development** — The Vite auth middleware uses your CLI credentials. See [Development Experience → Local development authentication](https://bkper.com/docs/platform/apps/development.md#local-development-authentication).

### Services

Declare the services you need in [`bkper.yaml`](https://bkper.com/docs/platform/apps/configuration.md) and the platform provisions them:

- **KV storage** — Key-value storage for technical state, such as caches. Access via `env.KV` from the template's `WorkerEnv` service.
- **SQL database** — A D1 database per environment for records with no place in a Book, with schema migrations applied on deploy. The Book stays the source of truth. Access via `env.DB` from the `WorkerEnv` service.
- **File storage** — A private R2 bucket per environment for files with no place in a Book, such as PDFs. Only the app's Worker reaches it. Access via `env.BUCKET` from the `WorkerEnv` service.
- **Secrets** — Securely stored environment variables. Set via `bkper app secrets put`, access via `env.SECRET_NAME`.

### Developer experience

The project template composes the full development environment in its `dev` script, which runs two processes concurrently: `vite dev` for the client UI (HMR), and `bkper app dev` for the Worker runtime (Miniflare for `/api/*` and `/events`, plus, when the app declares `events`, a Cloudflare tunnel so Bkper can route webhook events to your laptop). Your entire development environment, running locally.

### Shared app source

Bkper can host one private codebase for your app. Authorized teammates and coding agents can clone it, improve it locally, and continue building from the same shared history.

Source synchronization remains separate from deployment. A Git push stores source but never builds or deploys the app.

See [Shared App Source](https://bkper.com/docs/platform/apps/shared-app-source.md) for the collaboration workflow, access rules, and external Git options.

### Deployment

Check and deploy the app with the template's `check` and `deploy` scripts.

Your app is live at `{appId}.bkper.app`. The platform handles routing, SSL, and edge distribution.

## What you'd build yourself without it

Without the platform, creating a Bkper app with a UI, event handling, and authentication requires:

| Concern                  | Without the platform                                                                             | With the platform                               |
| ------------------------ | ------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| **Hosting**              | Provision servers, configure domains, SSL, CDN                                                   | `bkper app deploy`                              |
| **Authentication**       | Register OAuth client, build consent screen, handle token refresh, manage redirect URIs          | `auth.getAccessToken()`                         |
| **Event webhooks**       | Set up a public endpoint, configure DNS, handle JWT verification                                 | Declare in `bkper.yaml`, platform routes events |
| **Local dev webhooks**   | Install ngrok or similar, manually configure tunnel URL                                          | `bkper app dev` starts tunnel automatically     |
| **Secrets**              | Set up a secrets manager, configure access                                                       | `bkper app secrets put`                         |
| **KV storage**           | Deploy Redis/Memcached, manage connections                                                       | Declare `KV` in `bkper.yaml`                    |
| **SQL database**         | Provision a database, run migrations, manage backups                                             | Declare `DB` in `bkper.yaml`                    |
| **File storage**         | Provision a private bucket, manage its access keys                                               | Declare `BUCKET` in `bkper.yaml`                |
| **Preview environments** | Build a staging pipeline                                                                         | `bkper app deploy --preview`                    |
| **Shared app source**    | Operate a separate private Git host                                                              | Managed source for app developers and agents    |
| **AI models**            | Open provider accounts, manage API keys, pay separate bills                                      | AI gateway with the included Bkper AI allowance |
| **Agents**               | Run the agent loop and a sandbox for each user, persist sessions and files, keep credentials out | Managed Agent API                               |
| **Type safety**          | Manually create type definitions                                                                 | `env.d.ts` auto-generated                       |

The platform eliminates all of this. You write business logic, the platform handles infrastructure.

## Getting started

```bash
# Create a new app from the template
bkper app init my-app
cd my-app
```

Then install the dependencies and run the `dev` script, as the Development section of the app's `AGENTS.md` shows. This gives you a working app with a client UI, server API routes, and `/events` handling in one Worker — all running locally with full HMR and webhook tunneling.

## Next steps

- [Your First App](https://bkper.com/docs/platform/apps/first-app.md) — Build and deploy a complete platform app
- [Shared App Source](https://bkper.com/docs/platform/apps/shared-app-source.md) — Collaborate from one private codebase
- [App Architecture](https://bkper.com/docs/platform/apps/architecture.md) — Understand how platform apps are structured
