# App Security

Bkper and each platform app have separate security responsibilities. This guide explains the platform authentication boundary and common authorization checks an app must enforce.

## Authentication and authorization

Authentication identifies the Bkper user making a request. The platform handles this flow for deployed apps.

Authorization determines whether that user may perform a specific operation.

See [App Architecture](https://bkper.com/docs/platform/apps/architecture.md) for the client and server authentication flow.

## Authorize app operations

Platform authentication identifies the Bkper user and provides outbound authentication for server-side Bkper requests. Your app must still decide which authenticated users may perform each operation. Protect sensitive data and actions in the server API; client-side checks may improve the UI, but they are not an authorization boundary.

In the template, a service in `server/src/services/` runs these checks with the `BkperApi` connector and fails with a tagged error. The API handler maps that error to `ApiForbidden`, a `403` with the API error body. `server/src/services/Balances.ts` and `server/src/api/ApiV1Handlers.ts` do this for view permission, as in this excerpt:

```ts
Effect.catchTag('BookPermissionDenied', error =>
    Effect.fail(new ApiForbidden({ success: false, error: { code: '403', message: error.message } })),
);
```

The examples below run inside a service's `Effect.gen` function, with `bkper` from `yield* BkperApi`. Add connector methods such as `getUser` and `getApps` to `server/src/connectors/BkperApi.ts`, and tagged errors such as `OutsideOrganization` beside the service, when you need them.

### Restrict an internal app by user domain

For an app intended only for people in one organization, authorize the authenticated user's hosted domain:

```ts
const ALLOWED_DOMAIN = 'example.com';

const user = yield* bkper.getUser();

if (user.hostedDomain?.toLowerCase() !== ALLOWED_DOMAIN) {
    return yield* new OutsideOrganization();
}
```

### Authorize a Book-backed operation

When an operation acts on a Book, use an explicit permission allowlist appropriate to that operation. For an operation that requires edit access:

```ts
const EDIT_PERMISSIONS: ReadonlySet<bkper.Book['permission']> = new Set(['EDITOR', 'OWNER']);

const book = yield* bkper.getBook(bookId);

if (!EDIT_PERMISSIONS.has(book.permission)) {
    return yield* new BookPermissionDenied({ permission: book.permission });
}
```

Read, posting, and other operations may require different policies. Choose the minimum authorization appropriate to the behavior instead of treating every authenticated user as authorized.

### Require app installation

Having permission to access a Book does not mean the app is installed in that Book. If an app is only supposed to be used with Books where it is installed, verify installation:

```ts
const installedApps = yield* bkper.getApps(bookId);

if (!installedApps.some(app => app.id === APP_ID)) {
    return yield* new AppNotInstalled({ bookId });
}
```

`APP_ID` comes from `server/src/appId.ts`.

## Next Steps

- [App Quality Guidelines](https://bkper.com/docs/platform/apps/quality.md) — Review cross-cutting app quality and security expectations.
- [App Architecture](https://bkper.com/docs/platform/apps/architecture.md) — Understand client and server authentication flows.
- [Building & Deploying](https://bkper.com/docs/platform/apps/deploying.md#setting-secrets) — Store production and preview secrets.
- [Event Handlers](https://bkper.com/docs/platform/apps/event-handlers.md#authentication) — Understand authentication for platform and self-hosted events.
