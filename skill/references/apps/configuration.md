# App Configuration

The `bkper.yaml` file is the single configuration file for your Bkper app. It defines the app's identity, access control, menu integration, event handling, and deployment settings.

It lives in the root of your project. Use `bkper app sync` to push metadata changes to Bkper, and use `bkper app deploy` to upload built code to the platform.

`bkper app sync` sends the whole file, plus the `README.md` next to it, and replaces the App stored in Bkper: a field you remove from `bkper.yaml` is cleared. Commit your changes first: sync requires a clean Git working tree.

## Minimal example

```yaml
id: my-app
name: My App
description: A Bkper app that does something useful
developers: myuser
```

## Starter example

From the [app template](https://github.com/bkper/bkper-app-template):

```yaml
id: my-app
name: My App
description: A Bkper app that does something useful

logoUrl: https://my-app.bkper.app/images/logo-light.svg
logoUrlDark: https://my-app.bkper.app/images/logo-dark.svg

website: https://my-app.bkper.app

developers: someuser *@yoursite.com
users: someuser *@yoursite.com

menuUrl: https://my-app.bkper.app?bookId=${book.id}
menuUrlDev: https://my-app-preview.bkper.app?bookId=${book.id}
menuOpenMode: SIDEBAR

webhookUrl: https://my-app.bkper.app/events
webhookUrlDev: https://my-app-preview.bkper.app/events
apiVersion: v5
events:
    - TRANSACTION_CHECKED

propertiesSchema:
    book:
        keys:
            - draft_percentage

deployment:
    server: server/src/index.ts
    client: client
    services: []
    secrets: []
    compatibility_date: '2026-01-28'
```

### App identity

| Field         | Description                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| `id`          | Permanent app identifier and subdomain (`{id}.bkper.app`). 3–40 lowercase letters, numbers, and single hyphens; starts with a letter, does not end with a hyphen, `-dev`, or `-preview`, and is not a reserved name such as `app` or `api`. Cannot be changed after creation. |
| `name`        | Required. Display name shown in the Bkper UI.                                                             |
| `description` | Required. Brief description of what the app does.                                                         |

Each account can own up to 10 apps.

### Branding

| Field         | Description                                |
| ------------- | ------------------------------------------ |
| `logoUrl`     | App logo for light mode (SVG recommended). |
| `logoUrlDark` | App logo for dark mode.                    |
| `website`     | App website or documentation URL.          |

### Ownership

| Field          | Description                                                  |
| -------------- | ------------------------------------------------------------ |
| `ownerName`    | Developer or company name shown to users before they install. Defaults to the owner's Bkper account name. `Bkper` is reserved for Bkper. |
| `ownerLogoUrl` | Owner's logo/avatar URL.                                     |
| `ownerWebsite` | Owner's website.                                             |
| `repoUrl`      | Source code repository URL.                                  |
| `repoPrivate`  | Whether the repository is private. When `true`, only the owner, `developers`, and `users` can fetch an unpublished app's details by id. |
| `deprecated`   | Hides from app listings; existing installs continue working. |

### Discovery

| Field    | Description                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------- |
| `hidden` | Excludes the app from normal Automations listings; access permissions and existing installations remain unchanged. A published hidden app still appears on [bkper.com/apps](https://bkper.com/apps). |
| `tags`   | List of free-form labels for app discovery. |

### Access control

| Field        | Description                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `developers` | Can update, deploy, and access managed source. Comma- or space-separated usernames, exact emails (case-insensitive), or hosted-domain patterns (`*@example.com`). |
| `users`      | Who can find an unpublished app in listings. Accepts the same entries as `developers`. |

### Menu integration

| Field          | Description                                                                 |
| -------------- | --------------------------------------------------------------------------- |
| `menuUrl`      | Production menu URL. Supports [variable substitution](#menu-url-variables). |
| `menuUrlDev`   | Menu URL used instead of `menuUrl` when the App's owner or a developer opens it, typically the preview URL. |
| `menuText`     | Custom menu text (defaults to app name).                                    |
| `menuOpenMode` | How the app menu opens: `SIDEBAR` (default), `EXPANDED`, or `NEW_TAB`. Removing the field keeps the previous mode; set `SIDEBAR` to revert. |

`SIDEBAR` and `EXPANDED` Apps can receive live context updates while their iframe stays loaded. `NEW_TAB` Apps receive context only in the URL used to open the tab.

See [Context Menu](https://bkper.com/docs/platform/apps/context-menu.md#live-context-updates) for menu URL configuration and live context updates.

### Menu URL variables

The following variables can be used in `menuUrl` and `menuUrlDev`:

| Variable                    | Description                              |
| --------------------------- | ---------------------------------------- |
| `${book.id}`                | Current book ID                          |
| `${book.properties.xxx}`    | Book property value                      |
| `${account.id}`             | ID of the first account in the query     |
| `${account.properties.xxx}` | Account property value                   |
| `${group.id}`               | ID of the first group in the query       |
| `${group.properties.xxx}`   | Group property value                     |
| `${transactions.ids}`       | Space-separated selected transaction IDs |
| `${transactions.query}`     | Current search query                     |
| `${app.state}`              | The App's state in the Book URL, URL-encoded; empty without one. See [Keeping state in the Book URL](https://bkper.com/docs/platform/apps/context-menu.md#keeping-state-in-the-book-url). |

A variable without a value in the current context, such as `${account.id}` when the query names no account, stays in the URL unchanged. Only `${app.state}` becomes empty.

### Event handling

| Field           | Description                                                                         |
| --------------- | ----------------------------------------------------------------------------------- |
| `webhookUrl`    | Production webhook URL for receiving events.                                        |
| `webhookUrlDev` | Development webhook URL. Receives events caused by the App's owner or developers. While `bkper app dev` runs, it points to a local tunnel and is cleared on exit; `bkper app sync` restores the value from `bkper.yaml`. |
| `apiVersion`    | API version for event payloads. Set `v5`; without it, events use a legacy format.   |
| `events`        | List of [event types](https://bkper.com/docs/platform/apps/event-handlers.md#event-types) to subscribe to. |

See [Event Handlers](https://bkper.com/docs/platform/apps/event-handlers.md) for details on handling events.

### File patterns

| Field          | Description                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `filePatterns` | List of case-insensitive glob patterns (e.g., `*.ofx`, `*.csv`) that limit which uploaded files send the App a `FILE_CREATED` event. Requires `FILE_CREATED` in `events`; without patterns, every file does. |

### Properties schema

The `propertiesSchema` field defines autocomplete suggestions for custom properties in the Bkper UI, helping users discover the correct property keys and values for your app.

Suggested keys must follow the same custom property rules as user-entered keys, including the 30-character maximum after normalization.

```yaml
propertiesSchema:
    book:
        keys:
            - my_app_enabled
        values:
            - 'true'
            - 'false'
    group:
        keys:
            - my_app_category
    account:
        keys:
            - my_app_sync_id
    transaction:
        keys:
            - my_app_reference
```

### Deployment

For apps deployed to the [Bkper Platform](https://bkper.com/docs/platform/apps/overview.md):

| Field                           | Description                                                                                                            |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `deployment.server`             | TypeScript (`.ts`) entry point for the single server Worker. It serves `/api/*`, `/events`, and static assets.         |
| `deployment.client`             | Optional client root. When set, the built client in `dist/client/` is deployed with the same Worker.                   |
| `deployment.services`           | Platform services to provision. See [Services](#services).                                                             |
| `deployment.secrets`            | Secret names used by the app. Managed via `bkper app secrets`.                                                         |
| `deployment.compatibility_date` | [Cloudflare Workers compatibility date](https://developers.cloudflare.com/workers/configuration/compatibility-dates/). Always set it: when omitted, local development and deployed Workers use different dates. |

See [Building & Deploying](https://bkper.com/docs/platform/apps/deploying.md) for the full deployment workflow.

### Services

Each service is named for what it does and bound under that same name. Its type in `env.d.ts` names the Cloudflare product behind it:

| Service  | Binding      | Type          | Cloudflare product                                          |
| -------- | ------------ | ------------- | ----------------------------------------------------------- |
| `KV`     | `env.KV`     | `KVNamespace` | [Workers KV](https://developers.cloudflare.com/kv/)         |
| `DB`     | `env.DB`     | `D1Database`  | [D1](https://developers.cloudflare.com/d1/), a SQL database |
| `BUCKET` | `env.BUCKET` | `R2Bucket`    | [R2](https://developers.cloudflare.com/r2/), object storage |

Durable Objects are not supported in app Workers.
