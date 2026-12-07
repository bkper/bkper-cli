# Building & Deploying

## The deployment workflow

Sync and deployment require an attached, clean, committed Git branch whose current commit is stored remotely. Bkper-managed private Git is recommended. Apps without Git receive actionable initialization and managed-sync instructions from the CLI; external repositories must configure and push the current branch to its intended upstream.

Run the template's deterministic checks before releasing:

```bash
npm run check
```

1. **Build** — Compile your code

    ```bash
    npm run build
    ```

    This type-checks every workspace, then runs two build steps:
    - Client (Vite) to static assets in `dist/client/`
    - Server Worker bundle (esbuild) to `dist/server/`

    Build output includes size reporting so you can monitor bundle sizes.

2. **Sync** — Update app metadata and managed source

    ```bash
    bkper app sync
    ```

    Verifies stored source, then syncs your `bkper.yaml` configuration to Bkper — name, description, menu URLs, webhook URLs, access control, and branding. For managed source, it safely pushes the current clean, committed branch. For external source, it fetches the configured upstream and verifies that it contains the current commit. Sync does not build or deploy the app.

3. **Deploy** — Upload the local build to the platform

    ```bash
    bkper app deploy
    ```

    Deploy verifies stored source again. Managed source is pushed and Platform-verified; external source is checked against the configured upstream by the CLI. Deploy then uploads your existing pre-built code from `dist/` to the Bkper Platform. The command does not run a build, and the Platform does not prove that `dist/` was produced from the verified commit. Your app is live at `https://{appId}.bkper.app`.

The app template combines all three after source changes are committed:

```bash
npm run deploy
```

Use `npm run deploy:preview` for the preview environment.

> **Caution: Source is not deployment**
> An ordinary `git push` stores source only and never deploys. `bkper app sync` also does not deploy. Run `bkper app deploy` explicitly when the local build is ready to release.
See [Shared App Source](https://bkper.com/docs/platform/apps/shared-app-source.md) for managed-source setup, cloning, access, and external Git workflows.

### Production

The default deployment target. Your app runs at `https://{appId}.bkper.app`.

```bash
bkper app deploy
```

Production serves:

```txt
Client:       https://{appId}.bkper.app
API routes:   https://{appId}.bkper.app/api/*
OpenAPI spec: https://{appId}.bkper.app/openapi.json
Events:       https://{appId}.bkper.app/events
```

### Preview

Deploy to a separate preview environment for testing before production:

```bash
bkper app deploy --preview
```

Preview URLs use a dash suffix: `https://{appId}-preview.bkper.app`. For example, an app with `id: my-app` deploys to `https://my-app-preview.bkper.app`.

Preview serves:

```txt
Client:       https://{appId}-preview.bkper.app
API routes:   https://{appId}-preview.bkper.app/api/*
OpenAPI spec: https://{appId}-preview.bkper.app/openapi.json
Events:       https://{appId}-preview.bkper.app/events
```

Preview has its own secrets, KV storage, and database, independent from production.

There is one app deployment per environment. `/events` is handled by the same Worker as the client assets and `/api/*` routes.

## Secrets management

Secrets are environment variables stored securely on the platform. Declare them in `bkper.yaml`:

```yaml
deployment:
    secrets:
        - EXTERNAL_SERVICE_TOKEN
```

### Setting secrets

```bash
# Set for production
bkper app secrets put EXTERNAL_SERVICE_TOKEN

# Set for preview
bkper app secrets put EXTERNAL_SERVICE_TOKEN --preview
```

You'll be prompted to enter the value.

### Listing and deleting

```bash
# List all secrets
bkper app secrets list

# Delete a secret
bkper app secrets delete EXTERNAL_SERVICE_TOKEN
```

### Accessing in code

Secrets are available on the `WorkerEnv` service, which each request gets with the Worker's bindings:

```ts
import { WorkerEnv } from '../WorkerEnv.ts';

const env = yield* WorkerEnv;
const token = env.EXTERNAL_SERVICE_TOKEN;
```

`bkper app build` adds each declared secret to the `Env` type in `env.d.ts`.

During local development, use the `.dev.vars` file instead. See [Development Experience](https://bkper.com/docs/platform/apps/development.md#local-secrets).

### KV storage

Declare KV in `bkper.yaml`:

```yaml
deployment:
    services:
        - KV
```

The platform provisions a KV namespace for your app. Access it via `WorkerEnv`:

```ts
const env = yield* WorkerEnv;
yield* Effect.promise(() => env.KV.put('key', 'value', { expirationTtl: 3600 }));
const value = yield* Effect.promise(() => env.KV.get('key'));
```

KV storage is separate between production and preview environments.

### SQL database

Declare `DB` in `bkper.yaml`:

```yaml
deployment:
    services:
        - DB
```

The platform creates one database per environment at its first deploy, and the app reads it as `env.DB` from the `WorkerEnv` service. See [SQL database](https://bkper.com/docs/platform/apps/development.md#sql-database) for the schema, local development, and writing rules.

- **Location** — The database is created near the machine running that first deploy: your computer, or your CI. Deploys from South America create it in Eastern North America, since D1 has no South American location. The location never changes afterwards.
- **Smart Placement** — The platform runs app Workers with Cloudflare Smart Placement, so your server code can run near its database instead of near each user.

## Database migrations

When the app declares `DB`, `bkper app deploy` sends the files in `migrations/`. The platform applies the pending ones before the new code goes live:

1. Takes a restore point of the database, when any migration is pending.
2. Applies each pending migration in name order, stopping at the first failure.
3. Uploads the new code only if every migration succeeded.

The deploy prints what it applied and the restore point:

```txt
  Applied migrations: 0002_add_notes_due_date.sql
  Restore point: <bookmark>
```

When a migration fails, it is rolled back completely, the new code is not deployed, and the previous code keeps running. Migrations applied before it in the same deploy are kept; being additive, they work with the live code. Fix the migration and deploy again. To change a kept migration, add a new one.

```txt
Error: Migration 0003_create_approvals.sql failed: <message>
  It was rolled back. The new code was not deployed; the previous code keeps running.
  Kept from this deploy: 0002_add_notes_due_date.sql
  Restore point: <bookmark>
  Fix the migration and deploy again.
```

> **Caution: Restoring rewinds data too**
> Restore only to undo damage. Going back to the restore point also discards every write made since, including your live app's.
### Additive changes only

Old code runs while migrations apply, and keeps running if a later step fails. Every migration must work with the code that is already live:

1. **Add** — New tables and nullable or defaulted columns. Deploy code that writes them.
2. **Backfill** — Fill existing rows: in the migration for small tables, or from app code in chunks of about 1,000 rows for large ones. A migration must finish within 30 seconds.
3. **Remove later** — Drop or rename old columns in a later deploy, once no live code reads them.

Rehearse each migration with `bkper app deploy --preview` first. Preview has its own database, so it can fail there without touching production. Preview has its own data too: a migration can still fail on production data, for example a new `UNIQUE` index over existing duplicates.

## Working with deployed data

The app owner and its developers can work with the deployed database from the app directory. The `bkper app db` commands use the preview database unless you pass `--production`.

```bash
# Run SQL on the preview database
bkper app db execute "SELECT * FROM notes LIMIT 10"

# Run a SQL file on the preview database, such as seed data
bkper app db execute < seed.sql

# Read the production database
bkper app db execute "SELECT COUNT(*) AS n FROM notes" --production

# Download a SQL dump (default file: <appId>-<env>-<timestamp>.sql)
bkper app db export --output backup.sql

# Restore to a point in time or to a bookmark
bkper app db restore --to 2026-01-27T12:00:00Z
bkper app db restore --bookmark <bookmark> --production
```

- **Execute** — Runs any SQL on preview and prints the rows of the last statement as a table, or JSON with `--json`. On production, it accepts only a single `SELECT`, `WITH`, or `EXPLAIN` statement.
- **Export** — Blocks every other request to the database while it runs, including your live app's. Export production when it is quiet.
- **Restore** — Goes back to any minute in the last 30 days, or to a bookmark. It overwrites the database in place and discards every write since that point. It asks for confirmation, or takes `--force` when not interactive, then prints the `bkper app db restore --bookmark ...` command that undoes it.

### Deleting the database

Undeploying keeps the database, and the next deploy uses it again. The only way to delete it is to undeploy with `--delete-data`, which asks for confirmation:

```bash
# Delete the production app and its data
bkper app undeploy --delete-data

# Delete the preview app and its data
bkper app undeploy --preview --delete-data
```

## Deployment status

Check the current state of your deployment:

```bash
bkper app status
```

## Installing on books

After deploying, install the app on specific books to activate it:

```bash
# Install on a book
bkper app install <appId> -b <bookId>

# Uninstall from a book
bkper app uninstall <appId> -b <bookId>
```

Once installed, the app's [event handlers](https://bkper.com/docs/platform/apps/event-handlers.md) receive events from that book at `/events`, and the app's [context menu](https://bkper.com/docs/platform/apps/context-menu.md) appears in the book's UI.

## Next steps

- [Shared App Source](https://bkper.com/docs/platform/apps/shared-app-source.md) — Share private source without coupling Git pushes to deployment
- [Development Experience](https://bkper.com/docs/platform/apps/development.md) — Run the app and event delivery locally
- [App Listing](https://bkper.com/docs/platform/apps/app-listing.md) — Prepare the app for installation
