# Your First App

This tutorial walks you through building and deploying a Bkper app from scratch. For the deep reference on any topic — architecture, configuration, development, events, or deployment — follow the links in each step.

## Prerequisites

- [Development Setup](https://bkper.com/docs/platform/getting-started/setup.md) — the CLI installed and authenticated.
- [Bun](https://bun.sh) (`npm install -g bun`), which the template uses to install dependencies and run scripts.

## Walkthrough

1. **Scaffold from the template**

    ```bash
    bkper app init my-app
    cd my-app
    ```

    `bkper app init my-app` creates `./my-app`, uses `my-app` as the app id, and initializes a Git repository on `main`. The CLI sets your package name, URLs, and event-handler loop guards automatically. App ids are global and permanent, so choose one nobody else has taken: `my-app` is only an example. See [App Configuration](https://bkper.com/docs/platform/apps/configuration.md) for the id rules and the full `bkper.yaml` reference.

2. **Install and start developing**

    Install the dependencies and run the `dev` script, as the Development section of the app's `AGENTS.md` shows. The template uses [Bun](https://bun.sh) to install dependencies and run scripts.

    The `dev` script runs the Vite client dev server and the local Worker runtime, plus a tunnel for events. See [Development Experience](https://bkper.com/docs/platform/apps/development.md) for details.

3. **Open the app**

    Visit [http://localhost:5173](http://localhost:5173). Select a book to see account balances. No OAuth setup required — the platform handles authentication.

4. **Customize your listing**

    Update `bkper.yaml` with your app's description, owner details, `developers`, and `users`: the template's placeholders grant access to `someuser` and `*@yoursite.com`. Replace the placeholder logos in `client/public/images/`. See [App Listing](https://bkper.com/docs/platform/apps/app-listing.md) for publishing details.

5. **Establish shared source**

    Review the app, create its first commit, and sync it:

    ```bash
    git add .
    git commit -m "Initial app"
    bkper app sync
    ```

    The first sync registers the app in Bkper. Sync requires a clean, committed `main`. For this standalone app without an external remote, sync creates the recommended private Bkper-managed source and configures it as `origin`. Authorized teammates and coding agents can then clone the same codebase with `bkper app clone my-app`. See [Shared App Source](https://bkper.com/docs/platform/apps/shared-app-source.md) for access rules and external source workflows.

6. **Trigger an event**

    Install the app in a test Book, then restart the `dev` script so it points the app's events to your tunnel:

    ```bash
    bkper app install my-app -b <bookId>
    ```

    In that Book, check a transaction. Events you cause as the app's owner or developer reach your local Worker. The event handler creates a 20% draft using the original from and to Accounts. It does not affect balances unless posted. To use another percentage, set the Book property `draft_percentage`, such as `12.5`. See [Event Handlers](https://bkper.com/docs/platform/apps/event-handlers.md) for the full event model.

7. **Make a change**

    Change how the draft is built in `server/src/services/TransactionDrafts.ts`, or which checked transactions it answers in `server/src/events/TransactionChecked.ts`, and save. The Worker reloads automatically. Check another transaction to see your change, then update the tests beside those files.

8. **Update the README**

    Edit `README.md` for end users — what the app does and how to use it. If your app exposes `/api/*` routes for users or integrators, include the app API base URL, `/openapi.json` URL, and one minimal authenticated example. Keep deeper developer docs in `AGENTS.md`. Each `bkper app sync` sends it to your app's listing.

9. **Check and deploy**

    Commit your changes, then run the `deploy:preview` script. It runs `check`, builds, syncs, and deploys to `https://my-app-preview.bkper.app`. Once the preview works, run the `deploy` script to go live at `https://my-app.bkper.app`.

    `check` verifies formatting, lint with type checking, tests, and the client build. See [Development Experience → Checks](https://bkper.com/docs/platform/apps/development.md#checks).

    Deployment is explicit: syncing or pushing source does not deploy the app. See [Building & Deploying](https://bkper.com/docs/platform/apps/deploying.md) for preview environments, secrets, and KV.

## Next steps

- [Shared App Source](https://bkper.com/docs/platform/apps/shared-app-source.md) — Clone and improve one private app codebase together
- [App Architecture](https://bkper.com/docs/platform/apps/architecture.md) — Understand the single Worker client/server structure
- [App Configuration](https://bkper.com/docs/platform/apps/configuration.md) — Full `bkper.yaml` reference
- [Event Handlers](https://bkper.com/docs/platform/apps/event-handlers.md) — All event types and patterns
- [Building & Deploying](https://bkper.com/docs/platform/apps/deploying.md) — Preview environments and secrets
