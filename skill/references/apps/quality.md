# App Quality Guidelines

Use these guidelines when building, changing, or reviewing a Bkper app. They complement the detailed architecture, security, and feature documentation.

After implementation, review the changed code against these guidelines before considering the work complete. Automated checks support this review but do not replace it.

An app's own `AGENTS.md` and code define its stack and architecture; follow them when changing the app. Moving an app to the current template standard is a deliberate change, done when requested.

## Performance

Performance is a requirement. Build every screen and action to be fast from the start, and treat a slow one as a defect.

Before writing code, find where the time will go: requests, data size, computation, and what blocks the first render. Then use what fits:

- **First render.** Paint the app's shell from the HTML itself, before any script runs, then fill it in. Keep the code for the first screen small and load the rest when it's needed.
- **Fewer requests.** One balances report, not one request per Account. `batch` operations, not one request per Transaction. A precise query with large pages (up to 1,000 transactions), not many small ones. Never one request per item in a loop.
- **In parallel.** Start independent work together, not one after another, and start loading data as early as possible.
- **Reuse.** Load each piece of data once and keep it while it's valid. Cache outside data in KV with an expiry.
- **Precompute.** Calculate heavy results ahead of time, such as when the data changes, rather than each time someone opens the app.
- **Respond at once.** Every action shows feedback immediately and keeps the interface usable while the work finishes.

Measure on a Book of realistic size and on a phone-class device and network, not only on an empty test Book.

## Bkper behavior

Always:

- Model financial activity as balanced resource movements between Accounts.
- Design workflows around the Book: processes change its state, and its state changes start processes.
- Keep calculations deterministic and cover financial behavior with focused unit tests.
- Use canonical Bkper SDK and API types instead of recreating Bkper data structures.
- Add meaning with properties before introducing new structural complexity.

## App data

The Book is the source of truth. App storage complements it and never replaces it: it holds what has no place in a Book, or copies the app can rebuild from the Book. When they disagree, the Book wins.

Keep each piece of data in the first place that fits:

1. **The Book.** Movements are Transactions. Settings and meaning are properties of the Book, Accounts, Groups, or Transactions: people see and edit them in Bkper, and they follow the Book's sharing.
2. **The URL.** What a person would reload or share, such as the selected item. See [Client state](#client-state).
3. **KV** for technical state with no place in a Book, such as caches of outside data or deduplication. Key it with the Book ID and check access to that Book before using it.
4. **The `DB` service** for records with no place in a Book, when the app must query many of them or keep a rule across several writes.
5. **The `BUCKET` service** for files with no place in a Book, such as evidence PDFs. Key each file with the Book ID and check access to that Book before using it.

Credentials for outside services are [secrets](https://bkper.com/docs/platform/apps/deploying.md#setting-secrets), never app data.

Declaring KV, `DB`, or `BUCKET` is a deliberate change, made when the app needs it.

## User interface

Always:

- Prefer Web Awesome for all UI controls. Do not use native controls when Web Awesome provides an equivalent.
- If no equivalent exists, first compose existing Web Awesome components. Create a reusable component only when necessary, keeping any native controls encapsulated within it.
- Style with Bkper design tokens instead of ad-hoc design constants.
- Support the active Bkper light or dark theme.
- Make layouts responsive from phone width (about 360px) to full desktop: content reflows without horizontal page scrolling, wide content such as tables scrolls within its own container, and controls remain usable by touch.
- Keep interactions accessible and provide clear loading, empty, and error states.

Apps opened from a Book context menu should feel like part of the Book. Keep their layout focused, make them work in the configured sidebar or expanded width, and preserve context when the Book URL changes.

## API contracts

When an app exposes its own HTTP API:

- Define one typed contract shared by server and client, published at `/openapi.json`.
- Call the API through that contract rather than duplicating request or response types.
- Validate untrusted request data at the server boundary.
- Keep published routes backward compatible or introduce a new API version for breaking changes.

UI-only and event-only apps without an app-owned HTTP API do not need to add one. Direct calls to Bkper should use the canonical Bkper SDK and API types.

## Focused modules

Prefer modules with one clear responsibility, high cohesion, and few dependencies.

- Components render state and communicate user intent. They should delegate API and Bkper operations to client API or service modules.
- HTTP routes and event handlers adapt transport concerns and delegate app behavior.
- Business modules contain domain decisions without depending on UI, HTTP, storage, or external-service details.
- Connectors isolate external APIs and storage concerns from business behavior.
- Add a repository or another layer when connection or storage complexity justifies it, not by default.
- Avoid layers that only forward calls without creating a useful boundary.

Split a module when unrelated behavior changes for different reasons or when mixed responsibilities make it difficult to understand or test.

## Client state

Start every client with this structure, so it grows by adding pieces instead of restructuring:

- **State transitions in one place.** Each piece of shared state, such as loaded data, the selection, or errors, changes in one place that defines every transition. Rendering never changes state, and loading data or navigating runs outside the transition, so transitions stay deterministic and testable.
- **Components render and report intent.** A component renders the state it is given and reports what the person did, such as picking an item. It does not reach into other components' state. Only its own presentation, such as an open menu or hover, stays in the component.
- **One owner of the URL.** Only one part of the client reads or writes the URL's path, query, and history, mapping the URL to state. Put in the URL what a person would reload or share, such as the selected item:
    - Standalone, push a history entry for each place the person goes, so Back works. When a place becomes another, such as a new item once saved, replace its entry.
    - Embedded in a Book, replace the URL so Back stays the Book's. Keep what a person would reload or share in the Book's URL with [`bkper:app-state`](https://bkper.com/docs/platform/apps/context-menu.md#keeping-state-in-the-book-url).
- **Split by concern, not by screen region.** Split state or a component when its parts change for different reasons.

## Security

Keep the security boundary simple and explicit:

- Authorize sensitive app operations on the server.
- Validate untrusted requests, events, and browser messages at their boundaries.
- Keep application secrets and privileged credentials out of client bundles.
- Access only the Book data needed for the operation.
- Make event handling safe to retry, such as with [remote ids](https://bkper.com/docs/platform/apps/event-handlers.md#handling-an-event-more-than-once), and prevent event loops.

See [App Security](https://bkper.com/docs/platform/apps/security.md) and [Event Handlers](https://bkper.com/docs/platform/apps/event-handlers.md) for implementation details.

## Verification

After implementation:

1. Review the changed code against these guidelines.
2. Run the app's deterministic checks, including unit tests, type checking, and production builds.
3. Confirm the API contract snapshot is current when the API changed.
4. Verify user interfaces in their intended Book context, including first rendering, loading, errors, theme, configured width, and phone width.
5. Measure the first render and the slowest action on a realistic Book.

App reviews should report concrete findings with file locations and suggested fixes. If no issues are found, a short confirmation is enough.

## Next Steps

- [App Architecture](https://bkper.com/docs/platform/apps/architecture.md) — Client, server, API, and event structure.
- [App Security](https://bkper.com/docs/platform/apps/security.md) — Authentication and authorization boundaries.
- [Context Menu](https://bkper.com/docs/platform/apps/context-menu.md) — Embedded Book context and open modes.
- [Development Experience](https://bkper.com/docs/platform/apps/development.md) — Local development and deterministic checks.
