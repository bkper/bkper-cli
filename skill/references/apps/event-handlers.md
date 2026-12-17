# Bkper Webhooks and Event Handlers

Event handlers are the code that reacts to events in your Bkper Books. When a transaction is checked, an account is created, or any other event occurs, your handler receives it and can take action — calculate taxes, sync data between books, post to external services, and more.

![Bkper Event Handler](https://bkper.com/images/bots/bkper-tax-bot/bkper-tax-bot.gif)

## How it works

1. You declare which events your app handles in [`bkper.yaml`](https://bkper.com/docs/platform/apps/configuration.md)
2. Bkper sends an HTTP POST to your webhook URL when those events fire
3. Your handler processes the event and returns a response

On the [Bkper Platform](https://bkper.com/docs/platform/apps/overview.md), events are routed to `/events` on your app's single Worker — including local development via tunnels. Set `webhookUrl: https://{appId}.bkper.app/events` and `webhookUrlDev: https://{appId}-preview.bkper.app/events`: the platform treats only `/events` as event delivery. For [self-hosted](https://bkper.com/docs/platform/apps/self-hosted.md) setups, you configure the webhook URL directly.

## Agent identity

Event handlers **run on behalf of the user who installed the app**. Their transactions and activities are identified in the UI by the app's logo and name:

![Event handler agents identified in the activity stream](https://bkper.com/docs/_astro/bkper-bot-agents.CtsWIZEd.png)

## Responses

Handler responses are recorded on the event that triggered them, in the Book's activity. Responses to book-level events, such as `BOOK_AUDITED`, are recorded on that event too. The event shows the app's logo: click it to open a dialog with the message in a monospace box, with wrap and copy buttons:

![Event handler responses in the activity stream](https://bkper.com/docs/_astro/bkper-bot-responses.UQXhqdai.png)

### Response format

Your handler must return a response in this format, `EventResult` in the template's `server/src/events/BkperEvent.ts`:

```ts
interface EventResult {
    readonly result?: string | ReadonlyArray<string> | boolean;
    readonly error?: string;
    readonly warning?: string;
}
```

- The `result` is recorded as the handler response in the book activity
- If you return `{ result: false }`, the response is suppressed and not recorded, and any earlier response from the app to that event, such as before a replay, is removed
- Errors like `{ error: "This is an error" }` are recorded as error responses
- Only one field is recorded: `error`, else `warning`, else `result`. A response body that is not JSON is recorded as an error
- Bkper accepts any JSON value in `result`, `warning` and `error`, not only the types above

Only `error` responses are marked:

- The dialog has a red background.
- The app's logo on the event is tinted red.
- The event appears in the activity's **Errors** filter.

A `warning` looks the same as a `result`.

### How responses are shown

Bkper stores the recorded value as pretty-printed JSON, and the dialog shows that JSON:

- A string is shown inside JSON double quotes.
- A string array is shown as a JSON array, one quoted element per line.
- A `\n` inside a string is shown literally, not as a line break. To show several lines, return a string array.

For example, this handler response:

```ts
return { result: ['Tax: 10.00', 'Account: Sales Tax'] };
```

is shown as:

```json
[
  "Tax: 10.00",
  "Account: Sales Tax"
]
```

The template answers failures as `error`, so a person sees them in the Book's activity:

- **Bkper rejected the handler's change** — Bkper's message, such as a missing permission.
- **Any other failure** — a generic message. The details go to the Worker logs.

### HTML in responses

If a response contains an HTML tag, such as a link, the dialog renders it as HTML without sanitizing it. Escape any Book data, such as descriptions, that you put in it.

Use single quotes in HTML attributes. Double quotes are stored escaped as `\"` inside the JSON string, which breaks the attribute:

```ts
return { result: "<a href='https://example.com/report'>Open report</a>" };
```

## Development mode

Events go to `webhookUrlDev` instead of `webhookUrl` when the person whose action produced the event, or who replays it, is the App's **owner or one of its developers**. For `BOOK_OVERNIGHT`, the user who installed the app decides. With the template, that is the preview deployment, or your tunnel while `bkper app dev` runs. Everyone else's events go to `webhookUrl`.

Responses, including errors, are recorded the same way in both modes:

![Event handler error response](https://bkper.com/docs/_astro/bkper-bot-error.4eq2AKEM.png)

Book editors can click any response to **replay** or delete it — useful for debugging without recreating the triggering event. A replay calls the app again and replaces the stored response. If the app is unavailable, the error replaces the original response.

To find events with error responses in a book, open the Book's **Events** and choose the **Errors** filter, which also offers a batch replay, or run:

```bash
bkper event list -b <bookId> --error
```

## Preventing loops

When your event handler creates or modifies transactions, those changes fire new events. Bkper does not deliver an app the events its own changes produce, but replays can still deliver them, and two apps can trigger each other. To prevent loops, check the `event.agent.id` field, as the template's `server/src/events/TransactionChecked.ts` does:

```ts
const OwnAgent = Schema.Struct({ id: Schema.Literal(APP_ID) });

// Skip events triggered by this app
if (Schema.is(OwnAgent)(event.agent)) {
    return { result: false };
}
```

`APP_ID` lives in `server/src/appId.ts`; `bkper app init` sets it to your app id.

This pattern is essential for any handler that writes back to the same book.

## Handling an event more than once

Your handler can get the same event again, such as when a person replays it. Make each change safe to repeat.

When the handler creates a transaction, give it a remote id built from what triggered it. Bkper keeps one transaction per remote id in a Book: creating it again returns the existing transaction, until that one is trashed. The template's `BkperApi` connector adds the id `<app id>-<checked transaction id>` to each draft:

```ts
new Transaction(book, { draft: true })
    // date, amount, description, from, to
    .addRemoteId(transaction.remoteId)
    .create();
```

Use letters, digits, and `-` in remote ids: Bkper removes `:` and other punctuation.

## Authentication

Platform-hosted event handlers use the same server-side Bkper API pattern as `/api/*` routes. In the template, the `BkperApi` connector does it for both:

```ts
const bkper = new Bkper();
const book = new Book(event.book, bkper.getConfig());
```

Dispatch consumes the event delivery token, strips platform headers before your Worker runs, and platform outbound auth injects the OAuth token and app agent identity on Bkper API calls.

Do not read `bkper-oauth-token`, `bkper-agent-id`, or `Authorization` headers in platform app code.

> **Note**
> During local development, `bkper app dev` points the app's `webhookUrlDev` to its Cloudflare tunnel, so events from your own actions as owner or developer reach your machine, and clears it when it stops. Local outbound uses your CLI credentials when the handler calls Bkper. No tunnel starts in the Bkper Agent workspace: test events on a preview deployment there.
For [self-hosted](https://bkper.com/docs/platform/apps/self-hosted.md) setups, the event auth headers are sent to both `webhookUrl` and `webhookUrlDev` and must be handled directly by your infrastructure.

## Event routing pattern

On the Bkper Platform, `server/src/events/EventRoutes.ts` receives webhook calls at `/events`. It decodes the payload with the `BkperEvent` Schema, answers `400` when it is invalid, and routes events by type:

```ts
const dispatch = (event: BkperEvent) => {
    switch (event.type) {
        case 'TRANSACTION_CHECKED':
            return handleTransactionChecked(event);
        default:
            return Effect.succeed({ result: false });
    }
};
```

Each handler decodes the part of `data` it needs with its own Schema, skips events it does not handle, and delegates the change to a service in `server/src/services/`. To handle another event type, subscribe to it in `bkper.yaml`, add a handler beside `TransactionChecked.ts`, and add its case to `dispatch`.

## The Event object

The event payload is `bkper.Event` from [`@bkper/bkper-api-types`](https://www.npmjs.com/package/@bkper/bkper-api-types), in the v5 shape that `apiVersion: v5` selects:

```ts
{
    /** The unique id that identifies the Event */
    id?: string;

    /** The type of the Event */
    type?: "TRANSACTION_CHECKED" | "ACCOUNT_CREATED" | ...; // See Event types below

    /** The id of the Book associated to the Event */
    bookId?: string;

    /** The Book associated with the Event: id, name, properties, timeZone, permission, and more */
    book?: bkper.Book;

    /** The user in charge of the Event */
    user?: {
        avatarUrl?: string;
        name?: string;
        username?: string;
    };

    /** The Event agent, such as the App, Bot or Bank institution */
    agent?: {
        id?: string;
        logo?: string;
        logoDark?: string;
        name?: string;
    };

    /** The creation timestamp, in milliseconds */
    createdAt?: string;

    /** The creation date time, in RFC 3339 format */
    createdOn?: string;

    /** The event data */
    data?: {
        /** The object payload. Depends on the event type. */
        object?: any;
        /** The object previous attributes when updated */
        previousAttributes?: { [name: string]: string };
    };

    /** The resource associated to the Event */
    resource?: string;

    /** The responses of apps to the Event */
    botResponses?: bkper.BotResponse[];
}
```

The event payload is the same structure exposed by the [REST API](https://bkper.com/docs/platform/scripts/rest-api.md). If you use TypeScript, add the [`@bkper/bkper-api-types`](https://www.npmjs.com/package/@bkper/bkper-api-types) package to your project for full type definitions.

For update events, `data.previousAttributes` contains the fields that changed and their previous values — useful for computing diffs or reacting only to specific field changes.

## Event types

Declare which events your app handles in `bkper.yaml`:

```yaml
apiVersion: v5
events:
    - TRANSACTION_CHECKED
    - TRANSACTION_POSTED
    - ACCOUNT_CREATED
```

The complete API set of event types is listed below. `COMMENT_CREATED` and `COMMENT_DELETED` remain in the API for compatibility with historical Events; Comments are not available in the current Bkper PWA.

| Event | Description |
| --- | --- |
| `FILE_CREATED` | A file was attached to the book. |
| `FILE_UPDATED` | An attached file was updated. |
| `FILE_DELETED` | An attached file was deleted. |
| `TRANSACTION_CREATED` | A draft transaction was created. |
| `TRANSACTION_UPDATED` | A transaction was updated. |
| `TRANSACTION_DELETED` | A transaction was deleted. |
| `TRANSACTION_POSTED` | A draft transaction was posted and now affects balances. |
| `TRANSACTION_CHECKED` | A posted transaction was checked (reviewed and locked). |
| `TRANSACTION_UNCHECKED` | A checked transaction was unchecked and becomes editable again. |
| `TRANSACTION_RESTORED` | A deleted transaction was restored. |
| `ACCOUNT_CREATED` | An account was created. |
| `ACCOUNT_UPDATED` | An account was updated. |
| `ACCOUNT_DELETED` | An account was deleted. |
| `QUERY_CREATED` | A saved query was created. |
| `QUERY_UPDATED` | A saved query was updated. |
| `QUERY_DELETED` | A saved query was deleted. |
| `GROUP_CREATED` | A group was created. |
| `GROUP_UPDATED` | A group was updated. |
| `GROUP_DELETED` | A group was deleted. |
| `COMMENT_CREATED` | A comment was added. |
| `COMMENT_DELETED` | A comment was deleted. |
| `COLLABORATOR_ADDED` | A collaborator was added to the book. |
| `COLLABORATOR_UPDATED` | A collaborator's permissions were updated. |
| `COLLABORATOR_REMOVED` | A collaborator was removed from the book. |
| `INTEGRATION_CREATED` | An integration was created in the book. |
| `INTEGRATION_UPDATED` | An integration was updated. |
| `INTEGRATION_DELETED` | An integration was deleted. |
| `BOOK_CREATED` | A book was created. |
| `BOOK_AUDITED` | A balances audit completed for the book. |
| `BOOK_OVERNIGHT` | Daily scheduled event for the book, delivered at or after 01:00 in the book's time zone. |
| `BOOK_UPDATED` | Book settings were updated. |
| `BOOK_DELETED` | The book was deleted. |

### Scheduled work with `BOOK_OVERNIGHT`

`BOOK_OVERNIGHT` lets your app run daily work on a book without waiting for a user action — for example, end-of-day recalculations, fetching external data, or consistency checks.

- **When:** once per day, at or after 01:00 in the book's time zone (UTC if the book has no time zone). Delivery may be up to about an hour later.
- **Which books:** only books where an installed app subscribes to `BOOK_OVERNIGHT`. Books without such an app receive nothing.
- **What day:** each event represents the local day that just ended. A book gets at most one `BOOK_OVERNIGHT` event per local day.
- **Idempotency:** the event `id` is stable for the book and day, so use it to skip repeated deliveries.
- **User:** the event `user` is the book owner. Your handler still runs on behalf of the user who installed the app.
- **Development webhook:** `webhookUrlDev` is used when the user who installed the app is its owner or one of its developers.
- **Responses:** `BOOK_OVERNIGHT` events are not shown in the web app activity. Read their responses through the API or with `bkper event list`.
