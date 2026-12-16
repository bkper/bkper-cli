# Development Experience

Local development uses two composable processes — the worker runtime and the client dev server — that run concurrently.

## What runs

The project template's `dev` script runs both processes via `concurrently`:

1. **`vite dev`** — Client dev server with HMR and Effect UI DevTools. Client changes reflect instantly in the browser. Configured in `client/vite.config.ts`.
2. **`bkper app dev`** — The worker runtime:
    - **Miniflare** — Simulates the single Cloudflare Worker locally.
    - **Cloudflare tunnel** — When `bkper.yaml` declares `events`, exposes the local Worker through a public URL so Bkper can deliver events to `/events`. Anyone with the URL reaches the whole Worker, which calls Bkper with your CLI credentials: do not share it.
    - **File watching** — Server changes trigger automatic rebuilds via esbuild.

You can also run them independently: the `dev:client` script for just the UI, or the `dev:server` script for the local Worker.

The Development section of the app's `AGENTS.md` shows how to install dependencies and run its scripts.

## URLs

| Endpoint                               | URL                                         |
| -------------------------------------- | ------------------------------------------- |
| Client (Vite dev server)               | `http://localhost:5173`                     |
| Server Worker (Miniflare)              | `http://localhost:8787`                     |
| App API routes                         | `http://localhost:8787/api/*`               |
| App OpenAPI spec                       | `http://localhost:5173/openapi.json`        |
| Events (via tunnel to the same Worker) | `https://<random>.trycloudflare.com/events` |

The Vite dev server proxies `/api` and `/openapi.json` requests to `http://127.0.0.1:8787` through `client/vite.config.ts`, so the client and OpenAPI spec share the same local origin just as they do in production. The spec also remains available directly from the Worker at `http://localhost:8787/openapi.json`. Page requests to the Worker redirect to the client.

When the app is already synced, `bkper app dev` registers the tunnel URL as the app's `webhookUrlDev` at startup, so events caused by the app's owner and developers reach your machine; other users' events still go to `webhookUrl`. Stopping it clears `webhookUrlDev`, and `bkper app sync` restores the value from `bkper.yaml`: restart `bkper app dev` after syncing.

## Configuration flags

Override the Worker port with `--sp` and the client port with `--cp` (defaults `8787` and `5173`):

```bash
bkper app dev --sp 8787 --cp 5173
```

When you change them, update the `server.port` and `proxy` targets in `client/vite.config.ts` to match.

## Client configuration

The client dev server is configured in `client/vite.config.ts`. This standard Vite configuration registers local auth middleware, adds Effect UI DevTools in the dev server only, and proxies `/api` and `/openapi.json` requests to the Worker. Production builds never include DevTools.

### Local development authentication

During local development, the Vite dev server runs `createBkperAuthMiddleware()` from `bkper/dev`. It serves the local `/auth/refresh` endpoint used by `@bkper/web-auth`, obtaining OAuth tokens from your CLI credentials.

The separate Vite proxy configuration forwards `/api` and `/openapi.json` requests to the Miniflare Worker.

Before starting development, run:

```bash
bkper auth login   # one-time setup
```

Then the `dev` script handles local authentication. The client's `Auth` service gets tokens from `@bkper/web-auth`; both `bkper-js` and the typed app API client use them.

Local outbound uses your CLI credentials when the app server or event handler calls Bkper.

If you see authentication errors in the browser, verify you're logged in:

```bash
bkper auth token   # should print a token
```

This is the canonical pattern for local development. Do not manually pass tokens or implement custom auth flows.

## Local secrets

Environment variables for local development live in a `.dev.vars` file at the project root:

```bash
# .dev.vars (gitignored)
EXTERNAL_SERVICE_TOKEN=your-token-here
```

Declare each secret under `deployment.secrets` in `bkper.yaml` first. That types it in `env.d.ts`, lists it in `.dev.vars.example`, and lets you set it in production with `bkper app secrets put`. A key only in `.dev.vars` works locally but not once deployed.

Copy from the provided template:

```bash
cp .dev.vars.example .dev.vars
```

Restart `bkper app dev` after editing `.dev.vars`. During development, these variables are available on the `WorkerEnv` service, as in production. See [Accessing in code](https://bkper.com/docs/platform/apps/deploying.md#accessing-in-code).

## KV storage

Declare `KV` for technical state with no place in a Book, such as caches of outside data. Settings belong in Book properties. See [App data](https://bkper.com/docs/platform/apps/quality.md#app-data).

KV data persists locally in the `.mf/kv/` directory during development. This means your data survives restarts — useful for testing caching and state patterns.

```ts
const env = yield* WorkerEnv;

// Read
const value = yield* Effect.promise(() => env.KV.get('my-key'));

// Write with TTL
yield* Effect.promise(() => env.KV.put('my-key', 'value', { expirationTtl: 3600 }));
```

See the [Cloudflare KV documentation](https://developers.cloudflare.com/kv/) for more usage patterns.

## SQL database

Declare `DB` for records with no place in a Book, when the app must query many of them or keep a rule across several writes. The Book stays the source of truth. See [App data](https://bkper.com/docs/platform/apps/quality.md#app-data).

Apps that declare `DB` in `deployment.services` get a SQL database bound as `DB`, on the `WorkerEnv` service like KV. It is a [Cloudflare D1](https://developers.cloudflare.com/d1/) database, which speaks SQLite.

```ts
const env = yield* WorkerEnv;
const { results } = yield* Effect.tryPromise(() =>
    env.DB.prepare('SELECT id, title FROM notes WHERE book_id = ?').bind(bookId).all(),
);
```

- **Transactions** — D1 has no `BEGIN` or `COMMIT` and rejects them. Each statement, each `batch()`, and each migration file runs in its own transaction. See [Enforcing rules](#enforcing-rules).
- **Amounts** — When a row keeps an amount copied from the Book, store it as text, like the decimal strings Bkper returns, or as integers in the smallest unit. Never as `REAL`: floating point and JavaScript numbers lose precision.
- **Limits** — A query takes at most 100 bound parameters, so insert many rows in chunks. A `batch()` counts as one query. A database holds up to 10 GB. See [D1 limits](https://developers.cloudflare.com/d1/platform/limits/).

### Local database

`bkper app dev` runs a local database that persists in the `.mf/d1/` directory, so data survives restarts.

- **Migrations** — Pending migrations are applied when `bkper app dev` starts, before the Worker serves requests. Restart it to apply a new migration. A failed migration stops `bkper app dev`; under the `dev` script the client keeps running, so check the server output.
- **Start over** — Stop `bkper app dev`, delete `.mf/d1/`, and start it again. All migrations run on the new, empty database.
- **Sample data** — Seed it with an ordinary script, for example one that calls your app's `/api/*` routes on `http://localhost:8787`. Keep sample data out of migrations: migrations also run on production.

### Migrations

The schema lives in SQL files in a `migrations/` folder at the app root:

```txt
my-app/
└── migrations/
    ├── 0001_create_notes.sql
    └── 0002_add_notes_due_date.sql
```

- **Naming** — Start each name with a zero-padded number. Migrations are applied in name order, and only top-level `.sql` files count.
- **Applied once** — Each applied migration is recorded by name in a `d1_migrations` table, the same one Wrangler uses. Never edit or rename an applied migration; add a new one instead.
- **Plain SQL** — Write SQLite SQL, without `BEGIN` or `COMMIT`: each file runs as one transaction, so a failing file changes nothing. If a tool generates your migrations, have it write flat `.sql` files into `migrations/`.
- **Foreign keys** — D1 enforces them. Start a migration that rebuilds a table with `PRAGMA defer_foreign_keys = true;`.
- **Additive changes** — Old code keeps running while a deploy migrates the database. See [Database migrations](https://bkper.com/docs/platform/apps/deploying.md#database-migrations) for the rule and how deploys apply migrations.

SQL files in `migrations/` without `DB` declared make `bkper app deploy` stop with an error.

### Enforcing rules

Without `BEGIN` and `COMMIT`, reading a row and then writing based on it can race with another request. Check the rule and write in the same call to D1:

- **One write** — Put the rule in the `WHERE` of an `UPDATE ... RETURNING`. `.first()` returns `null` when the rule blocked it.
- **Several writes** — Send them in one `batch()`, which is all-or-nothing: if one statement fails, the whole batch rolls back. Guard the rule with a constraint (`UNIQUE`, `CHECK`, `FOREIGN KEY`, `NOT NULL`) or a trigger that calls `RAISE(ABORT, '...')`, so that breaking it makes a statement fail.

One write, a task can be claimed only while open:

```ts
const env = yield* WorkerEnv;
const claimed = yield* Effect.tryPromise(() =>
    env.DB.prepare("UPDATE tasks SET status = 'claimed', claimed_by = ? WHERE id = ? AND status = 'open' RETURNING id")
        .bind(email, taskId)
        .first(),
);
// claimed is null when the task was not open, so the API handler can answer 409.
```

Several writes, a task can be signed off only once:

```sql
-- migrations/0003_create_sign_offs.sql
CREATE TABLE sign_offs (
    task_id TEXT PRIMARY KEY,
    signed_off_by TEXT NOT NULL,
    signed_off_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

```ts
const env = yield* WorkerEnv;
yield* Effect.tryPromise({
    try: () =>
        env.DB.batch([
            env.DB.prepare('INSERT INTO sign_offs (task_id, signed_off_by) VALUES (?, ?)').bind(taskId, email),
            env.DB.prepare("UPDATE tasks SET status = 'done' WHERE id = ?").bind(taskId),
        ]),
    catch: (cause) =>
        String(cause).includes('SQLITE_CONSTRAINT')
            ? new SignOffRejected({ taskId })
            : new DatabaseFailed({ cause }),
});
```

A second sign-off violates the primary key, so the batch fails and the task is not updated again. D1 reports a broken constraint as `SQLITE_CONSTRAINT`, so only that becomes `SignOffRejected`, which the API handler can map to a `409`. Any other failure stays an error.

> **Caution: An UPDATE that matches no rows is not a failure**
> It does not roll back the batch, and the other statements still apply. When a rule needs more than one write, guard it with a constraint or a trigger, not a conditional update.
### Who sees which rows

The database belongs to the app, like KV. The app's own code decides which rows each user or Book can read and change, for example by storing the Book ID with each row and checking access before every query. See [App Security](https://bkper.com/docs/platform/apps/security.md) for authorization checks.

## File storage

Declare `BUCKET` for files with no place in a Book, such as evidence PDFs. See [App data](https://bkper.com/docs/platform/apps/quality.md#app-data).

Apps that declare `BUCKET` in `deployment.services` get a private bucket bound as `BUCKET`, on the `WorkerEnv` service like KV. It is a [Cloudflare R2](https://developers.cloudflare.com/r2/) bucket.

```ts
const env = yield* WorkerEnv;
const key = `${bookId}/${fileId}.pdf`;

// Write
yield* Effect.tryPromise(() =>
    env.BUCKET.put(key, file, { httpMetadata: { contentType: 'application/pdf' } }),
);

// Read: null when no file has that key
const object = yield* Effect.tryPromise(() => env.BUCKET.get(key));
```

- **Keys** — Make each key on the server, from the Book ID and an ID the app generates, never from the uploaded file's name. A key holds up to 1,024 bytes.
- **Uploads** — Files reach the bucket through the Worker, up to 100 MB per request. Pass the request body to `put` as a stream instead of reading the whole file first: a Worker has 128 MB of memory. One key takes at most one write per second.
- **Downloads** — The bucket has no public URL. Serve each file from an `/api/*` route that checks the user may read it, then returns its body with `Cache-Control: private, no-store`, so browsers keep no copy once access ends.
- **Records** — When a database row refers to a file, write the file first and the row after, so no row points to a missing file.
- **Types** — `env.d.ts` types `head`, `get`, `put`, `delete`, and `list`.

`bkper app dev` runs a local bucket that persists in the `.mf/r2/` directory, so files survive restarts. It does not enforce the upload limit: check large files on preview. See [Limits](https://bkper.com/docs/platform/apps/deploying.md#limits).

The bucket belongs to the app, like KV. Key each file with the Book ID and check access to that Book before every read or write. See [App Security](https://bkper.com/docs/platform/apps/security.md) for authorization checks.

## Type generation

The `env.d.ts` file provides TypeScript types for the Worker environment — KV bindings, the `DB` database, the `BUCKET` bucket, secrets, and the `ASSETS` binding when the app has a client. It's auto-generated based on your `bkper.yaml` configuration and checked into version control. `bkper app dev` regenerates it at startup.

Rebuild it after changing services or secrets in `bkper.yaml`:

```bash
bkper app build
```

The `check` script fails when the committed `env.d.ts` or `.dev.vars.example` is out of date.

## Checks

The `check` script is the single gate before considering a change complete. It runs:

- **Formatting** — oxfmt; fix with the `format` script.
- **Lint and types** — oxlint with the Cloudflare and Effect strict presets, type-checked on tsrs, warnings denied (`oxlint.config.ts`).
- **Module boundaries** — per-folder import and global rules in `oxlint.config.ts`, such as client and server never importing each other.
- **No `await` in loops** — batch requests or run them in parallel instead of awaiting one after another.
- **Test presence** — each component, Query, and API handler group has a test beside it.
- **Tests** — Vitest in every workspace, including the OpenAPI contract snapshot. Tests sit beside the code they test and never touch live Books.
- **Client build** — the production build.
- **Bundle budget** — the JavaScript the first screen loads stays under its compressed size budget; load later screens lazily instead of raising it.
- **UI baseline** — Web Awesome, Bkper design tokens, the theme script, and a static shell of the first screen in `index.html`.
- **Generated files** — `env.d.ts` and `.dev.vars.example` match `bkper.yaml`.
- **Agent guidance** — `AGENTS.md` keeps its guidance markers, and the Web Awesome agent skills are synced.

Run parts on their own with the `test`, `lint`, or `typecheck` scripts. Never loosen a lint rule, type-check flag, or test to get green; a lint exception needs its reason written next to it in `oxlint.config.ts`.

## The development loop

1. Run the `dev` script.
2. Edit client code and use Vite HMR.
3. Edit server code and let the Worker reload.
4. Trigger events in a Book where the app is installed, as its owner or a developer, and inspect handler responses in the Book's Events.
5. Run the `check` script before considering the change complete.

## Develop with Bkper Agent

[Bkper Agent](https://bkper.com/docs/ai/bkper-agent/build-apps.md) can build and change your app in its cloud workspace, and show it live beside the conversation. There, `bkper app dev` runs without `bkper auth login`: the workspace adds the person's credentials to the app's calls to Bkper.

To show live, an app needs:

- **Bkper CLI 5.8.0 or later** in its lockfile.
- **The template's current Vite config**, which accepts the live host the agent sets in `BKPER_LIVE_HOST`:

```ts
// client/vite.config.ts
export default defineConfig(() => {
    const liveHost = process.env.BKPER_LIVE_HOST;
    return {
        plugins: [
            ...(liveHost ? [] : [DevToolsVite.plugin()]),
            // ...
        ],
        server: {
            // ...
            ...(liveHost
                ? { allowedHosts: [liveHost] }
                : { hmr: { host: 'localhost', port: 5173, clientPort: 5173 } }),
        },
    };
});
```

Effect UI DevTools stays off there: it talks to `127.0.0.1`, which the live page's browser cannot reach.

The events tunnel does not run in the agent's workspace, and only the person's browser reaches the live app. Test event handlers and integrations on a preview with `bkper app deploy --preview`.

## Debugging

- **Server errors** — Check the terminal output from `bkper app dev`. Worker runtime errors appear here.
- **Event handler errors** — Check the Book's Events. Click on an event handler response to see the result or error, and replay it.
- **Client errors** — Use browser DevTools and the Effect UI DevTools panel the local dev server adds. The Vite dev server provides source maps.
