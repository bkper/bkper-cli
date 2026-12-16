# Context Menu

Apps with a menu URL appear in the Book's app bar and in the Transactions page **More** menu. This lets you open dynamically built URLs with reference to the current Book's context — the active query, the account or group in it, selected transactions, and more.

Embedded interfaces should follow the [App Quality Guidelines](https://bkper.com/docs/platform/apps/quality.md) for visual consistency, startup behavior, and Book-context verification.

## How it works

Once you install an App with a menu configuration, a new menu item appears in your Book:

![Custom menu item in the More menu](https://bkper.com/docs/_astro/bkper-report-menu.eu_pyhWe.png)

When clicked, the App opens in a panel beside the Book, carrying the Book's context at that moment:

![App menu popup with book context](https://bkper.com/docs/_astro/bkper-app-menu-popup.BQ95Y-ki.png)

## Configuration

Configure the menu URL in your [`bkper.yaml`](https://bkper.com/docs/platform/apps/configuration.md):

```yaml
menuUrl: https://my-app.bkper.app?bookId=${book.id}&query=${transactions.query}
```

When the user clicks the menu item, the URL expressions `${xxxx}` are replaced with contextual information from the Book:

```
https://my-app.bkper.app?bookId=abc123&query=account%3ASales
```

Where `abc123` is the current Book id and `account:Sales` is the current query being executed. Values are URL-encoded, so read them with `URLSearchParams`, as in `new URL(location.href).searchParams.get('query')`.

An expression without a value in the current context, such as `${transactions.query}` with no query, stays in the URL unchanged. Only `${app.state}` becomes empty. Treat a value that still starts with `${` as missing.

### Development URL

Use `menuUrlDev` to keep developer testing separate from production. The app template points it to the preview deployment:

```yaml
menuUrl: https://my-app.bkper.app?bookId=${book.id}&query=${transactions.query}
menuUrlDev: https://my-app-preview.bkper.app?bookId=${book.id}&query=${transactions.query}
```

During local development, you can instead point it to the local client at `http://localhost:5173`, the Vite server the template's `dev` script starts. Do not use the Worker URL at `http://localhost:8787`: it redirects pages to the client, and Bkper then ignores the App's messages because their origin differs from the URL it opened.

The development URL replaces `menuUrl` whenever the App's owner or one of its developers opens the App.

### Menu open mode

Control how the menu opens with `menuOpenMode`:

```yaml
menuOpenMode: SIDEBAR
```

| Mode       | Behavior                                                              |
| ---------- | --------------------------------------------------------------------- |
| `SIDEBAR`  | Opens in a narrow side panel (default).                               |
| `EXPANDED` | Opens in a wider panel with more room for complex UIs.                |
| `NEW_TAB`  | Opens the menu URL in a new browser tab instead of an embedded panel. |

An `EXPANDED` panel returns to sidebar size the first time the App changes the Book after opening, so the person sees the change.

On a phone, the panel always opens full size, and returning to sidebar size minimizes it.

Google Apps Script URLs always open outside Bkper, since Google refuses to be framed.

Collaborators with record-only access cannot open installed Apps.

Embedded Apps run in an `<iframe sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads" allow="clipboard-write">`. Dialogs such as `alert()` and `confirm()` are blocked, and the App cannot navigate the Bkper page itself: use links with `target="_blank"` or [`bkper:navigate`](#navigating-the-book).

### Live context updates

Bkper keeps embedded Apps informed of context changes without reloading the iframe, allowing them to preserve their current state. For Apps opened in `SIDEBAR` or `EXPANDED`, Bkper communicates those changes by sending the updated App URL to the iframe when its origin remains the same:

```js
{
    type: 'bkper:app-url-changed',
    url: 'https://my-app.bkper.app?bookId=abc123&query=account%3ASales',
}
```

Listen for the message in the App:

```js
const BKPER_ORIGIN = 'https://bkper.app';

window.addEventListener('message', event => {
    // Verify that the trusted Bkper parent sent the message.
    if (event.source !== window.parent || event.origin !== BKPER_ORIGIN) return;

    // Verify that this is a valid App URL update.
    const message = event.data;
    if (message?.type !== 'bkper:app-url-changed' || typeof message.url !== 'string') return;

    // Parse the updated URL, ignoring malformed URL strings.
    let nextUrl;
    try {
        nextUrl = new URL(message.url);

        // Accept only URLs belonging to this App.
        if (nextUrl.origin !== window.location.origin) return;
    } catch {
        return;
    }

    // Apply the validated context update.
    handleAppUrlChange(nextUrl);
});
```

`handleAppUrlChange` is App logic, best in the part of the App that [owns the URL](https://bkper.com/docs/platform/apps/quality.md#client-state): it takes the Book's context, keeps the App's own state, such as its selection, and replaces the URL without reloading. The App can update internal state, notify components, refresh data, change its UI, or ignore the message. Bkper only communicates the new URL; it does not reload the iframe or apply the context inside the App.

Bkper sends the message only when the rebuilt URL differs, so the App hears only about the context its menu URL contains.

Apps opened with `NEW_TAB` do not receive this message. Their context is set only by the URL used to open the tab.

Bkper also sends `bkper:theme-changed` when the App loads and when the user changes theme. Apps using `@bkper/web-components` apply it already.

### Navigating the Book

Embedded Apps can take the user to a page in Bkper, such as a chart or a transaction, without reloading Bkper or the App. Bkper navigates around the panel and keeps the App open, so the user can follow the App through the Book.

The App asks Bkper to navigate with a message. Bkper decides whether and how to navigate.

#### Host support

Each time the App iframe finishes loading, Bkper announces the requests it supports:

```js
{
    type: 'bkper:host-ready',
    supports: ['navigate', 'show-book', 'expand', 'login', 'app-state'],
}
```

Send each request only after receiving this message with its name in `supports`:

- `bkper:navigate` with `navigate`.
- `bkper:show-book` with `show-book`.
- `bkper:expand` with `expand`.
- `bkper:login` with `login`.
- `bkper:app-state` with `app-state`.

Until then, keep the normal link behavior. Register the message listener when the App starts, so it does not miss the message.

Apps opened with `NEW_TAB` do not receive this message, because they have no Bkper parent.

#### Requesting navigation

Post the Bkper URL to the parent:

```js
window.parent.postMessage(
    {
        type: 'bkper:navigate',
        url: 'https://bkper.app/books/abc123/transactions?query=account%3ASales&charts=true',
    },
    BKPER_ORIGIN
);
```

Bkper ignores the message when any of these is true:

- It does not come from the App iframe currently open in the panel.
- It does not come from that iframe's own origin.
- `url` is not an absolute URL on the Bkper origin.
- `url` includes a username or password.

For a valid request, Bkper navigates as follows:

- **Book pages** (Transactions and Accounts, under `/books/{bookId}/`): Bkper navigates without reloading and adds a browser history entry, so Back returns to the previous page. Then, in the panel:
    - **A URL that names Bkper Agent** (`app=bkper-agent`): Bkper keeps it, and the Agent replaces the App in the same panel. See [Opening Bkper Agent with a prompt](#opening-bkper-agent-with-a-prompt).
    - **Any other URL**: the App stays open. Bkper sets the App in the URL, replacing any other App given there. An expanded panel returns to sidebar size, so the destination is visible.
- **Other Bkper pages**: Bkper loads the page as a normal navigation, which closes the panel.

The usual Bkper rules apply at the destination:

- The user needs access to the destination Book.
- When the destination is in the same Book, the App receives `bkper:app-url-changed` if its context changes, as described in [Live context updates](#live-context-updates).
- When the destination is another Book, Bkper opens the App again for that Book if it is installed there, and closes it otherwise.

Bkper does not reply to `bkper:navigate`.

Send `bkper:navigate` only in response to a user action, such as a click. Bkper cannot verify this, and navigation the user did not ask for interrupts their work.

#### Example

Keep links in the App as real links that open in a new tab, so they work wherever navigation is not available, such as in a `NEW_TAB` App or an older Bkper version:

```html
<a href="https://bkper.app/books/abc123/transactions?query=account%3ASales" target="_blank">Sales</a>
```

Then turn plain clicks on Bkper links into navigation requests once Bkper supports them:

```js
const BKPER_ORIGIN = 'https://bkper.app';
let canNavigate = false;

window.addEventListener('message', event => {
    // Verify that the trusted Bkper parent sent the message.
    if (event.source !== window.parent || event.origin !== BKPER_ORIGIN) return;

    const message = event.data;
    if (message?.type === 'bkper:host-ready' && Array.isArray(message.supports)) {
        canNavigate = message.supports.includes('navigate');
    }
});

document.addEventListener('click', event => {
    // Keep modified and non-primary clicks as normal links, such as opening a new tab.
    if (!canNavigate || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    // Only links to Bkper itself become navigation requests.
    const link = event.composedPath().find(node => node instanceof HTMLAnchorElement);
    if (!link || new URL(link.href).origin !== BKPER_ORIGIN) return;

    event.preventDefault();
    window.parent.postMessage({ type: 'bkper:navigate', url: link.href }, BKPER_ORIGIN);
});
```

#### Opening Bkper Agent with a prompt

An App can hand the user to Bkper Agent with a request ready to send, such as asking the agent to fix what the App found. Navigate to a Book page with two parameters:

- `app=bkper-agent` names the Agent.
- `q` is the prompt: the request, as plain text.

```js
const url = new URL('/books/abc123/transactions', BKPER_ORIGIN);
url.searchParams.set('app', 'bkper-agent');
url.searchParams.set(
    'q',
    'Help me organize the groups of this Book for a balance sheet and an income statement. Change groups only, not transactions.'
);
window.parent.postMessage({ type: 'bkper:navigate', url: url.href }, BKPER_ORIGIN);
```

`URLSearchParams` encodes the prompt. When building the URL as a string, encode it with `encodeURIComponent`.

The Agent opens in the panel, in a new session, with the prompt in its message box. These rules apply:

- **Never sent by itself.** The user reads the prompt, edits it if needed, and sends it. The agent can change Books, so a link never acts with one click.
- **One plain-text value of 1 to 2,000 characters**, counted after trimming spaces. Anything else is ignored whole, never cut, and the Agent opens with an empty message box:
    - A missing or empty `q`.
    - More than one `q`.
    - A `q` longer than 2,000 characters.
    - A `q` that makes the URL longer than 16,000 bytes once encoded, such as a long prompt in Chinese or Japanese.
- **Only with `app=bkper-agent`.** Without it, Bkper ignores `q` on Book pages, so it never mixes with the Book's `query`.
- **Always a new session for a valid prompt.** A `sessionId` or `appState` in the same URL is then ignored.
- **Read once.** Bkper removes `q` from the Book URL as the Agent opens, so a reload, Back, or a shared link of the Book does not fill it in again.
- **The user's own message.** The agent works with the user's access only. Write the prompt as a request the user would make, in their language, naming what the App found, such as Book, group, and account names.

Other Bkper pages that show the Agent take the same parameters, such as the Books list (`https://bkper.app/books?app=bkper-agent&q=…`). Navigating to them loads the page as a normal navigation, which closes the panel and opens the Agent there.

In a `NEW_TAB` App, or wherever `navigate` is not supported, use the same URL as a plain link. It opens the Agent with the prompt in a new tab. Learn more about [prompt links](https://bkper.com/docs/ai/bkper-agent.md#prompt-links).

#### Showing the Book

An expanded panel covers the Book. When the user changes what the Book shows behind it, such as by clicking an account, the App can ask Bkper to let the user see the change:

```js
window.parent.postMessage({ type: 'bkper:show-book' }, BKPER_ORIGIN);
```

Bkper ignores the message when it does not come from the App iframe currently open in the panel, or not from that iframe's own origin. For a valid request, an expanded panel returns to sidebar size; otherwise nothing changes. Bkper does not reply.

The App decides when to ask. An App whose panel already reflects the Book's context, such as a report rebuilt for each query, may prefer to stay expanded and never send it. To follow the user's changes, send it when a [`bkper:app-url-changed`](#live-context-updates) message changes the context the Book shows.

#### Asking for room

When the user opens something in the App that needs more room than the sidebar, such as a report or a preview, the App can ask Bkper to expand the panel:

```js
window.parent.postMessage({ type: 'bkper:expand' }, BKPER_ORIGIN);
```

Bkper ignores the message when it does not come from the App iframe currently open in the panel, or not from that iframe's own origin. For a valid request, a panel at sidebar size expands; an expanded panel, or one already full size on a phone, stays as it is. Bkper does not reply.

As after opening, the first Book event the App makes after its expansion returns the panel to sidebar size, so the user sees what it did. To give the room back earlier, such as when the user closes what they opened, send [`bkper:show-book`](#showing-the-book), and only if the App did get wider: on a phone, where the panel is already full size, `bkper:show-book` minimizes it.

Send `bkper:expand` only in response to a user action, such as a click. Bkper cannot verify this, and a panel that grows by itself covers the Book the user is working in.

#### Signing in

An App in the panel shares the user's Bkper session. When the App finds no session, it cannot sign in inside its iframe: Google refuses to show its sign-in page in a frame, and shows a `403` error instead. The App asks Bkper to sign in for it:

```js
window.parent.postMessage({ type: 'bkper:login' }, BKPER_ORIGIN);
```

Apps using `@bkper/web-auth` do not send this themselves: inside a frame, `login()` sends it instead of redirecting. Outside a frame, such as a `NEW_TAB` App or the App opened on its own, `login()` redirects to sign-in as usual.

Bkper ignores the message when it does not come from the App iframe currently open in the panel, or not from that iframe's own origin. For a valid request, Bkper first checks its own session:

- **No session**: Bkper signs the whole page in, then returns the user to the same Book with the App open.
- **A valid session**: the App's check was out of date, so Bkper reloads the App once. If the App asks again while Bkper is still signed in, Bkper ignores it until the page reloads, so an App can never take the user out of their Book.
- **Bkper cannot tell**, such as when offline: nothing changes.

Bkper does not reply.

#### Keeping state in the Book URL

An App can keep a short state in the Book's URL, such as the report or item open in it. Reloading the Book, going Back, or opening a shared link of the Book then opens the App where the user left it:

```js
window.parent.postMessage({ type: 'bkper:app-state', state: 'expenses-2025' }, BKPER_ORIGIN);
```

Bkper keeps the state as `appState`, next to the App's id in `app`:

```
https://bkper.app/books/abc123/transactions?app=my-app&appState=expenses-2025
```

Bkper ignores the message when any of these is true:

- It does not come from the App iframe currently open in the panel.
- It does not come from that iframe's own origin.
- `app` in the Book URL names another App.
- `state` is not a string of at most 1,024 letters (`A–Z`, `a–z`), digits, `_` or `-`.

For a valid request, Bkper replaces `appState` in the Book URL without reloading Bkper or the App and without adding a history entry, so Back stays the Book's. An empty `state` removes it. Bkper does not reply.

The App reads its state back through the [`${app.state}`](#available-expressions) expression of its menu URL:

```yaml
menuUrl: https://my-app.bkper.app?bookId=${book.id}&state=${app.state}
```

- **Opening a Book URL that names the App and its state**, such as from a link, Back, or a reload, opens the App with that state in its URL. When the App is already open, it receives the new URL in [`bkper:app-url-changed`](#live-context-updates) instead.
- **After a valid `bkper:app-state` that changes the App's URL**, such as a new state with `${app.state}` in its menu URL, the App receives `bkper:app-url-changed` with the state it just sent. Treat it as its own state, not a new place.
- **Opening the App from the menu, opening another App, or closing the App** removes `appState`.

The state is opaque to Bkper and visible in the Book's URL:

- Keep it a short reference, such as an id, not data.
- Anyone can write a link with any `appState`. Validate it, and treat a state the App does not recognize as no state.
- Older Bkper versions leave `${app.state}` in the URL unreplaced. Treat it, an empty value, or a missing one as no state.

### Files in Bkper Agent

Bkper Agent shows the HTML files it delivers, such as a report an App's API returns for the agent, beside the conversation. Each file runs in a sandboxed frame:

- **An `<iframe sandbox="allow-scripts">` with the file as its `srcdoc`.** The frame's origin is opaque (`null`), so the file cannot reach Bkper, the Agent, or their sessions.
- **A Content Security Policy ahead of the file's own content**: `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'`. Scripts and styles must be inline, and images, fonts, and media `data:` or `blob:` URLs. The file reaches no network.
- **Up to 1 MiB, named `.html` or `.htm`.** Larger or differently named files only download.

A file can use one request of the Bkper page around the Agent: `bkper:navigate`, such as for an **Open in** link that replaces the Agent with an App in the same panel and Book.

#### File host support

Each time the file's frame finishes loading, while the Agent is open in a Bkper panel that accepts navigation, the Agent tells the file:

```js
{
    type: 'bkper:host-ready',
    supports: ['navigate'],
    origin: 'https://bkper.app',
}
```

- `origin` is the Bkper origin to link to. The message's `event.origin` is the Agent's, such as `https://agent.bkper.app`, because the Agent hosts the file, not Bkper.
- When Bkper starts accepting navigation after the file loaded, the Agent tells the file again.
- When the Agent is not in a Bkper panel that accepts navigation, such as the Agent opened on its own, the Agent sends nothing. Keep links as plain links that open a new tab.

#### Requesting navigation from a file

Post the Bkper URL to the Agent, at the `event.origin` of its `bkper:host-ready`:

```js
window.parent.postMessage(
    {
        type: 'bkper:navigate',
        url: 'https://bkper.app/books/abc123/transactions?app=my-app&appState=expenses-2025',
    },
    agentOrigin
);
```

The Agent ignores the message silently unless all of these are true:

- It comes from the file's own frame.
- That frame has focus: the user is interacting with the file, such as by clicking in it.
- `url` is an absolute Bkper URL with no username or password, as for a link in the agent's replies.
- The Agent is open in a Bkper panel that accepts navigation.

Then the Agent asks Bkper to navigate, as when the user clicks a link in the conversation:

- **A Book page that names an App and its state** (`app` and `appState`): Bkper opens that App with that state, if the App is installed in that Book. When the Agent is open in a Book, the App replaces it in the same panel, without reloading Bkper.
- **A Book page without `app`**: Bkper navigates to it and the Agent stays open.
- **Other Bkper pages**: Bkper loads the page as a normal navigation.

Neither the Agent nor Bkper replies.

Send `bkper:navigate` only in response to a user action, such as a click. The focus rule keeps a file from navigating as it loads, but the frame keeps focus after a click, so the Agent cannot tell a click from a later request.

#### File example

Keep the link a real link to the App that opens in a new tab, so it works wherever navigation is not available:

```html
<a id="open-in-app" href="https://my-app.bkper.app?bookId=abc123&state=expenses-2025" target="_blank">
    Open in My App
</a>
```

Then turn a plain click into a navigation request once the Agent supports it:

```js
let host; // The Bkper origin to link to, and the Agent's origin to post to.

window.addEventListener('message', event => {
    // Only the window around the file, the Agent, tells it what it may ask.
    if (event.source !== window.parent) return;

    const message = event.data;
    if (message?.type !== 'bkper:host-ready' || !Array.isArray(message.supports)) return;
    host =
        message.supports.includes('navigate') && typeof message.origin === 'string'
            ? { bkper: message.origin, agent: event.origin }
            : undefined;
});

document.getElementById('open-in-app').addEventListener('click', event => {
    // Keep modified and non-primary clicks as normal links, such as opening a new tab.
    if (!host || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    event.preventDefault();
    const url = new URL('/books/abc123/transactions', host.bkper);
    url.searchParams.set('app', 'my-app');
    url.searchParams.set('appState', 'expenses-2025');
    window.parent.postMessage({ type: 'bkper:navigate', url: url.href }, host.agent);
});
```

The file cannot verify the Bkper origin itself. It posts only to the window that sent `bkper:host-ready`, and the Agent checks the URL again.

### Available expressions

The menu URL supports these dynamic expressions:

| Expression              | Description               |
| ----------------------- | ------------------------- |
| `${book.id}`            | The current Book ID       |
| `${transactions.query}` | The current query string  |
| `${transactions.ids}`   | Space-separated IDs of the selected transactions |
| `${account.id}`         | ID of the first account in the query |
| `${group.id}`           | ID of the first group in the query   |
| `${book.properties.KEY}`, `${account.properties.KEY}`, `${group.properties.KEY}` | A property value of the Book, or of the account or group in the query |
| `${app.state}`          | The App's state in the Book URL, URL-encoded; empty without one. See [Keeping state in the Book URL](#keeping-state-in-the-book-url). |

For the full list of accepted expressions, see the [Menu URL variables](https://bkper.com/docs/platform/apps/configuration.md#menu-url-variables) reference.
