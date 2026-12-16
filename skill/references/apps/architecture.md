# App Architecture

Bkper platform apps use one Worker bundle per app and environment. The same Worker serves the browser client, app-defined `/api/*` routes, and Bkper event ingress at `/events`.

Treat `/api/*` as the reusable surface for app behavior. The bundled web client is one consumer; scripts, external clients, and agents can call the same routes with bearer authentication.

Follow the [App Quality Guidelines](https://bkper.com/docs/platform/apps/quality.md) when implementing, changing, or reviewing an app.

## Structure

The template is written in [Effect](https://effect.website/): a typed API contract shared by an Effect Worker and an Effect UI client.

```txt
my-app/
├── shared/src/          — the contract both sides import
│   ├── api/             — AppApi (HttpApi) and its error responses
│   └── domain/          — Schemas and pure functions of the contract
├── server/src/          — Worker: index.ts (entry), routes.ts (every route), WorkerEnv.ts (bindings)
│   ├── api/             — HttpApi handlers, /openapi.json, API error mapping
│   ├── events/          — /events: Schema-validated Bkper events
│   ├── services/        — app behavior
│   └── connectors/      — one service per external system, such as BkperApi
├── client/
│   ├── index.html
│   ├── vite.config.ts
│   ├── public/          — static files, such as images/ with the logos
│   └── src/             — main.ts (entry), App.ts (root), routes.ts (URL)
│       ├── pages/       — one per route
│       ├── components/  — view code shared by pages
│       ├── queries/     — one Query per file
│       ├── domain/      — client-only Schemas and errors
│       ├── connectors/  — Auth, BkperApi, AppApiClient
│       └── kit/         — Web Awesome elements the client uses
├── scripts/             — checks run by the check script
├── AGENTS.md
├── bkper.yaml
├── env.d.ts
├── oxlint.config.ts
└── package.json
```

The root workspace orchestrates development, checks, tests, builds, and deployment over three workspaces:

- **`shared/`** holds the API contract and imports only `effect`.
- **`server/`** holds the Worker and its dependencies.
- **`client/`** holds the browser UI and its dependencies.

Imports flow one way: client and server import `shared/` and never each other. Tests sit beside the code they test, such as `BooksPage.scene.test.ts` next to `BooksPage.ts`. The app's `AGENTS.md` lists these rules and the checks that enforce them.

## Client

The client uses:

- [Effect UI](https://effect.website/) (`effect/ui`) for components, state, Queries, routing, and tests.
- [Web Awesome](https://webawesome.com/) for UI controls, bound once in `client/src/kit/web-awesome.ts`.
- [`@bkper/web-design`](https://www.npmjs.com/package/@bkper/web-design) for Bkper design tokens, used in `client/src/styles.css`.
- [Vite](https://vitejs.dev/) for development and production builds, configured in `client/vite.config.ts`.

Client code has three data paths. Choose based on who owns the behavior:

- **Direct Bkper calls** use `bkper-js` through `client/src/connectors/BkperApi.ts` for generic Bkper data needed only by the browser UI, such as the list of Books.
- **App API calls** use `client/src/connectors/AppApiClient.ts`, a typed client of the shared contract, for app-owned behavior, especially when it needs server-only capabilities or more than one caller.
- **Direct Bkper AI calls** send the signed-in user's token for inference needed only by the browser UI, when its prompts may be visible to the user. See [Call from the browser](https://bkper.com/docs/platform/apps/ai.md#call-from-the-browser).

Keep app-owned behavior in one place. Do not implement the same behavior separately in the UI and the app API.

Pages load data with Queries and render it. Each component keeps its state in a Model that only its `update` changes, in response to Messages. Pages do not know the URL: they emit events, and the root `App` changes the route defined in `client/src/routes.ts`. Standalone, each navigation is a history entry; embedded in a Book, it only replaces the URL. See [Client state](https://bkper.com/docs/platform/apps/quality.md#client-state).

### Client authentication

The client authenticates users with [`@bkper/web-auth`](https://www.npmjs.com/package/@bkper/web-auth). OAuth is preconfigured on the platform, so there are no client IDs, redirect URIs, or consent screens to configure.

The `Auth` service in `client/src/connectors/Auth.ts` is the only module that uses `@bkper/web-auth`:

```ts
export class Auth extends Context.Service<
    Auth,
    {
        readonly accessToken: Effect.Effect<string, AuthFailed>;
        readonly refresh: Effect.Effect<void, AuthFailed>;
    }
>()('my-bkper-app-client/connectors/Auth') {}
```

- **`accessToken`** signs in once and returns the current token. When nobody is signed in, it starts the sign-in: standalone, the page goes to Bkper's sign-in; embedded, the Book signs in and reloads the app.
- **`refresh`** gets a new token. `BkperApi` and `AppApiClient` call it once when Bkper or the app API answers `401`.
- **Failures** become `AuthFailed`, which the client shows as a safe message.

`@bkper/web-auth` handles login, redirects, and token refresh. Do not implement custom OAuth flows.

See the [@bkper/web-auth API Reference](https://bkper.com/docs/api/bkper-web-auth.md) for the full SDK documentation.

## Server Worker

The server runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/) with Effect's `HttpRouter` and `HttpApi`. It handles:

- `GET /health`;
- app API routes under `/api/*`, and `/openapi.json`;
- Bkper event ingress under `/events`;
- static client assets through the `ASSETS` binding.

`server/src/routes.ts` lists every route, and `server/src/index.ts` serves them:

```ts
export const AppRoutes = Layer.mergeAll(HealthRoute, ApiRoutes, EventRoutes, AssetsRoute).pipe(
    Layer.provide(HttpServer.layerServices),
);
```

```ts
const { handler } = HttpRouter.toWebHandler(AppRoutes.pipe(Layer.provide(BkperApi.layer)));

export default {
    fetch: (request: Request, env: Env): Promise => handler(request, Context.make(WorkerEnv, env)),
};
```

Each request gets the Worker's bindings, such as KV, the SQL database, and secrets, as the `WorkerEnv` service. Routes and handlers stay thin and delegate business behavior to services in `server/src/services/`, which call Bkper through the `BkperApi` connector.

## App API contract

The default template publishes versioned routes under `/api/v1/*`. `AppApi` in `shared/` is the one contract: the server implements it, the client calls it, and `/openapi.json` is generated from it.

| Concern                          | Location                                |
| -------------------------------- | --------------------------------------- |
| Contract (`HttpApi`)             | `shared/src/api/AppApi.ts`              |
| Error body and statuses          | `shared/src/api/ApiError.ts`            |
| Contract Schemas                 | `shared/src/domain/`                    |
| Thin handlers                    | `server/src/api/ApiV1Handlers.ts`       |
| `/api/*` routes, `/openapi.json` | `server/src/api/ApiRoutes.ts`           |
| Business behavior                | `server/src/services/`                  |
| Typed client                     | `client/src/connectors/AppApiClient.ts` |
| Contract snapshot                | `server/src/api/openapi.snapshot.json`  |

Errors use the body `{ success: false, error: { code, message } }`. Unknown `/api/*` routes answer `404` with the same body.

When changing the API:

1. Change `AppApi` and its Schemas in `shared/`, the handler and service in `server/`, their tests, and the client if it uses the route.
2. Review the OpenAPI snapshot diff and update it intentionally.
3. Run the `check` script before release.

Keep existing `/api/v1/*` contracts backward compatible. Additive fields and routes can remain in `v1`; breaking changes belong in a new group such as `/api/v2/*`.

### Reuse Bkper API types

When an app API returns payloads from the Bkper REST API, reference the canonical types from `@bkper/bkper-api-types` instead of recreating their fields in the app. The template's balances endpoint demonstrates this with `bkper.Book` in `shared/src/domain/BkperBook.ts`:

```ts
const BookJson = Schema.Record(Schema.String, Schema.Json).annotate({
    identifier: 'Book',
    'x-typescript-type': 'bkper.Book',
});

export const BkperBook = Schema.declare((input: unknown): input is bkper.Book => Predicate.isObject(input), {
    identifier: 'Book',
    toCodecJson: () =>
        Schema.link<bkper.Book>()(
            BookJson,
            SchemaTransformation.passthrough<bkper.Book, typeof BookJson.Type>({ strict: false }),
        ),
});
```

Server and client both type the payload as `bkper.Book`, and `/openapi.json` names the canonical type with `x-typescript-type: bkper.Book` for other callers.

This bridge provides compile-time types but does not validate payload fields at runtime. Use it directly for trusted Bkper-owned responses. Request bodies, especially those used to create or modify Book resources, still require concrete Schemas.

### URLs

```txt
Production API: https://{appId}.bkper.app/api/*
Preview API:    https://{appId}-preview.bkper.app/api/*
Local API:      http://localhost:8787/api/*

Production spec: https://{appId}.bkper.app/openapi.json
Preview spec:    https://{appId}-preview.bkper.app/openapi.json
Local spec:      http://localhost:8787/openapi.json
```

Example script call:

```bash
TOKEN="$(bkper auth token)"

curl \
  -H "Authorization: Bearer ${TOKEN}" \
  "https://my-app.bkper.app/api/v1/ping"
```

Replace `my-app` with the app id from `bkper.yaml`.

### Server API authentication

Deployed `/api/*` routes require a Bkper OAuth bearer token. The template's `AppApiClient` sends the `Auth` token as a bearer token and refreshes it once on `401`, so token handling stays in `@bkper/web-auth`.

Dispatch validates the incoming bearer token and strips the `Authorization` header before the Worker runs. Server code should not read or forward the token.

When a route calls Bkper, create the SDK without a token provider. In the template, only `server/src/connectors/BkperApi.ts` does this:

```ts
import { Bkper } from 'bkper-js';

const bkper = new Bkper();
const book = await bkper.getBook(bookId);
```

Platform outbound authentication injects the validated user's OAuth token on Bkper API requests.

### Authorize app operations

Authentication identifies the Bkper user, but each app must authorize sensitive data and actions server-side. Client-side checks are not an authorization boundary.

See [App Security](https://bkper.com/docs/platform/apps/security.md) for domain restrictions, Book permissions, and app installation checks.

## Event handlers

Platform event deliveries reach `/events` on the same Worker. Event adapters live in `server/src/events/`, while reusable business behavior belongs in `server/src/services/`.

Event code uses server-side `new Bkper()` and must not read `bkper-oauth-token`, `bkper-agent-id`, or `Authorization` headers. Dispatch and platform outbound authentication handle the event token and app agent identity.

See [Event Handlers](https://bkper.com/docs/platform/apps/event-handlers.md) for routing, responses, loop prevention, and event types. Self-hosted handlers process event authentication directly because the platform outbound layer is not involved.

## App shapes

The platform supports different shapes:

- **Full app** — Client UI, `/api/*` backend behavior, and `/events` automation in one Worker. This is the default template.
- **Event-only app** — Keep `server/`, omit `deployment.client`, and remove `AssetsRoute` from `server/src/routes.ts`: without a client there is no `ASSETS` binding.
- **UI-only app** — Keep a minimal Worker for static assets when behavior is truly browser-only. Add `/api/*` when scripts, integrations, or agents should reuse that behavior.
