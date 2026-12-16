# Building & Deploying

## The deployment workflow

Sync and deployment require an attached, clean, committed Git branch whose current commit is stored remotely. Bkper-managed private Git is recommended. Apps without Git receive actionable initialization and managed-sync instructions from the CLI; external repositories must configure and push the current branch to its intended upstream.

A Bkper-managed App deploys only the latest commit on `main`, to production and preview alike. Each environment holds one deployment, so deploying another branch or an older commit would replace work that is on `main`. To return to earlier code, revert it on `main` and deploy again. Keep work in progress on `main` too, gated in code to preview, rather than deploying a feature branch.

Run the template's deterministic checks, its `check` script, before releasing.

1. **Build** — Compile your code

    Run the template's `build` script. It type-checks every workspace, then runs two build steps:
    - Client (Vite) to static assets in `dist/client/`
    - Server Worker bundle (esbuild) to `dist/server/`

    Build output includes size reporting so you can monitor bundle sizes.

2. **Sync** — Update app metadata and managed source

    ```bash
    bkper app sync
    ```

    Verifies stored source, then syncs your whole `bkper.yaml` configuration and `README.md` to Bkper — name, description, menu URLs, webhook URLs, events, access control, and branding — creating the app on its first sync. For managed source, it safely pushes the current clean, committed branch. For external source, it fetches the configured upstream and verifies that it contains the current commit. Sync does not build or deploy the app.

3. **Deploy** — Upload the local build to the platform

    ```bash
    bkper app deploy
    ```

    Deploy verifies stored source again. Managed source is pushed and Platform-verified; external source is checked against the configured upstream by the CLI. Deploy then uploads your existing pre-built code from `dist/` to the Bkper Platform. The command does not run a build, and the Platform does not prove that `dist/` was produced from the verified commit. Your app is live at `https://{appId}.bkper.app`.

After source changes are committed, the template's `deploy` script runs `check`, then all three steps. Use its `deploy:preview` script for the preview environment.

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

Preview has its own secrets, KV storage, database, and bucket, independent from production.

There is one app deployment per environment. `/events` is handled by the same Worker as the client assets and `/api/*` routes.

## Browser caching

Browsers keep an app's built JavaScript and CSS for a year, so pages load without checking them again. This applies to a file when:

- It is under `/assets/`.
- It is named like Vite's default build output: `name-<8-character hash>.js` or `.css`, such as `index-BZ1G92Ym.js`.

Every other file is checked on each load, including `index.html`, so a new deploy reaches users on their next load. A cached file never changes: when its content changes, Vite gives it a new name.

Keep `/assets/` for the build output. Put files that may change under the same name elsewhere, such as `/images/`.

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

You'll be prompted to enter the value. Without a terminal, such as in CI or for a coding agent, pipe it in:

```bash
printf '%s' "$TOKEN" | bkper app secrets put EXTERNAL_SERVICE_TOKEN
```

Secrets live on the deployed app, so deploy to an environment once before setting its secrets. Code that reads a secret must handle it missing on that first deploy. Undeploying an environment removes its secrets with its code; set them again after deploying.

### Listing and deleting

```bash
# List production secret names (add --preview for preview)
bkper app secrets list

# Delete a production secret (add --preview for preview)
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
- **Placement** — The platform runs the app's Worker in its database's region, so server code runs next to its data instead of near each user. Apps without a database run with Cloudflare Smart Placement.

### File storage

Declare `BUCKET` in `bkper.yaml`:

```yaml
deployment:
    services:
        - BUCKET
```

The platform creates one bucket per environment at the first deploy that declares it, and the app reaches it as `env.BUCKET` from the `WorkerEnv` service. See [File storage](https://bkper.com/docs/platform/apps/development.md#file-storage) for reading and writing files.

- **Private** — The bucket has no public URL. Only the app's Worker reaches it, and serves each download to the users it allows.
- **Location** — When the app has a database, the platform asks for the bucket in the database's region. Otherwise it asks for the region nearest the machine running that deploy, as for a new database. Cloudflare takes this as a preference, not a guarantee. The location never changes afterwards.
- **Undeploy** — Undeploying keeps the bucket. `--delete-data` deletes it only when it is empty. A bucket that still has files is kept, and a later deploy binds it again:

```txt
Removed app from production
Associated data has been permanently deleted, except BUCKET.
  Kept BUCKET because it still has files. A later deploy binds it again.
```

A deleted bucket's name is freed a few minutes later. A deploy in the meantime fails and asks you to deploy again in a few minutes.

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
Error: Migration 0003_create_sign_offs.sql failed: <message>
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

# Download a SQL dump of preview (default file: <appId>-<env>-<timestamp>.sql)
bkper app db export

# Restore to a point in time or to a bookmark
bkper app db restore --to 2026-01-27T12:00:00Z
bkper app db restore --bookmark <bookmark> --production
```

- **Execute** — Runs any SQL on preview and prints the rows of the last statement as a table, or JSON with `--json`. On production, it accepts only a single `SELECT`, `WITH`, or `EXPLAIN` statement, with no writing keyword such as `REPLACE` or `PRAGMA`, even as a function name.
- **Export** — Blocks every other request to the database while it runs, including your live app's. Export production when it is quiet. An export that takes longer than about a minute fails. The template's `.gitignore` ignores the default file names; write a custom `--output` outside the repository, since an untracked file blocks `bkper app sync` and `bkper app deploy`.
- **Restore** — Goes back to any minute in the last 30 days, or to a bookmark. It overwrites the database in place and discards every write since that point. It asks for confirmation, or takes `--force` when not interactive, then prints the `bkper app db restore --bookmark ...` command that undoes it.

### Deleting the database

Undeploying keeps the database, and the next deploy uses it again. The only way to delete it is to undeploy with `--delete-data`, which asks you to type the app id, or takes `--force` when not interactive:

```bash
# Delete the production app and its data
bkper app undeploy --delete-data

# Delete the preview app and its data
bkper app undeploy --preview --delete-data
```

## Limits

| Limit                                                         | Value        |
| ------------------------------------------------------------- | ------------ |
| Worker bundle                                                 | 10 MB        |
| Request body, such as an upload                               | 100 MB       |
| Worker memory                                                 | 128 MB       |
| CPU time per request                                          | 30 seconds   |
| Calls per request to outside services, KV, `DB`, and `BUCKET` | 10,000       |
| Database size                                                 | 10 GB        |
| File key in `BUCKET`                                          | 1,024 bytes  |
| Custom metadata per file                                      | 8 KB         |
| Writes to the same file key                                   | 1 per second |
| Client file in `dist/client/`                                 | 25 MB        |
| Client build total                                            | 50 MB        |
| Client files                                                  | 10,000       |

Memory is shared by the requests one Worker instance serves at once, so stream large bodies instead of reading them whole. `bkper app dev` does not enforce most of these limits: check large files and heavy requests on preview.

## Deployment status

Check the current state of your deployment:

```bash
bkper app status
```

It shows production and preview: each URL and when it was deployed, and, for managed source, the verified commit, branch, and who deployed it.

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
