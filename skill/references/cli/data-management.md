# Data Management

Interact with books, files, accounts, transactions, events, and balances using the `bkper` CLI.

All commands that operate within a book use `-b, --book <bookId>` to specify the book context.

## Bkper UI links for human review

When asking a user to review or confirm Bkper data, include a browser link when the relevant IDs or query are known.

Use canonical Bkper links:

-   Book transactions: `https://bkper.app/books/{bookId}/transactions`
-   Book accounts: `https://bkper.app/books/{bookId}/accounts`
-   Transaction: `https://bkper.app/books/{bookId}/transactions/{transactionId}`
-   Query view: `https://bkper.app/books/{bookId}/transactions?query={encodedQuery}`
-   Chart/report view: `https://bkper.app/books/{bookId}/transactions?query={encodedQuery}&charts=true`. Charts show only when the query filters by `account:` or `group:`, and not on phones; hashtags and dates in the query narrow them
-   Banks: `https://bkper.app/automations/{bookId}/banks`
-   Apps: `https://bkper.app/automations/{bookId}/apps`
-   User Connections: `https://bkper.app/automations/{bookId}/connections`
-   User Connection: `https://bkper.app/automations/{bookId}/connections/{connectionId}`
-   Book Integrations: `https://bkper.app/automations/{bookId}/integrations`
-   Book Integration: `https://bkper.app/automations/{bookId}/integrations/{integrationId}`
-   AI usage: `https://ai.bkper.app/`

Encode query parameter values. Only build links from IDs and queries obtained from Bkper or provided by the user; do not invent IDs.

---

## Books

Create and manage financial books with locale-specific settings.

```bash
# List all books
bkper book list

# Get book details
bkper book get abc123

# Create a book with Brazilian settings
bkper book create --name "My Company" --fraction-digits 2 \
  --date-pattern "dd/MM/yyyy" --decimal-separator COMMA \
  --time-zone "America/Sao_Paulo"

# Create a book with custom properties
bkper book create --name "Project X" -p "code=PX001" -p "department=Engineering"

# Copy a book's structure without transactions
bkper book copy abc123 --name "My Company Copy"

# Copy a book with transactions from a specific date (source book owner only)
bkper book copy abc123 --name "My Company 2025" --transactions --from-date 2025-01-01

# Update a book
bkper book update abc123 --lock-date 2024-12-31
```

<details>
<summary>Command reference</summary>

-   `book list` - List all books
    -   `-q, --query <query>` - Search query
-   `book get <bookId>` - Get a book's details
-   `book create` - Create a new book
    -   `--name <name>` - Book name (required)
    -   `--fraction-digits <digits>` - Number of decimal places (`0`-`8`)
    -   `--date-pattern <pattern>` - Date format pattern (`dd/MM/yyyy`, `MM/dd/yyyy`, or `yyyy/MM/dd`)
    -   `--decimal-separator <separator>` - Decimal separator (`DOT` or `COMMA`)
    -   `--time-zone <timezone>` - IANA time zone (e.g. `America/New_York`, `UTC`)
    -   `--period <period>` - Period (`MONTH`, `QUARTER`, or `YEAR`)
    -   `-p, --property <key=value>` - Set a property (repeatable)
-   `book copy <bookId>` - Copy a book
    -   `--name <name>` - Name for the copied book (required)
    -   `--transactions` - Include transactions (source book owner only)
    -   `--from-date <YYYY-MM-DD>` - Include transactions from this date; requires `--transactions`
-   `book update <bookId>` - Update a book
    -   `--name <name>` - Book name
    -   `--fraction-digits <digits>` - Number of decimal places (`0`-`8`)
    -   `--date-pattern <pattern>` - Date format pattern (`dd/MM/yyyy`, `MM/dd/yyyy`, or `yyyy/MM/dd`)
    -   `--decimal-separator <separator>` - Decimal separator (`DOT` or `COMMA`)
    -   `--time-zone <timezone>` - IANA time zone identifier (e.g. `America/New_York`, `Europe/London`, `UTC`)
    -   `--lock-date <date>` - Lock date in ISO format (`yyyy-MM-dd`, e.g. `2024-01-31`)
    -   `--closing-date <date>` - Closing date in ISO format (`yyyy-MM-dd`)
    -   `--period <period>` - Period (`MONTH`, `QUARTER`, or `YEAR`)
    -   `-p, --property <key=value>` - Set a property (repeatable, e.g. `-p code=1010 -p branch=NYC`; empty value deletes the property)

</details>

---

## Accounts

Manage your chart of accounts within a book.

```bash
# List all accounts
bkper account list -b abc123

# Get an account by name
bkper account get "Bank Account" -b abc123

# Create an asset account
bkper account create -b abc123 --name "Bank Account" --type ASSET --groups "Current Assets"

# Update an account
bkper account update "Bank Account" -b abc123 --type LIABILITY

# Archive an account
bkper account update "Old Account" -b abc123 --archived true

# Delete an account
bkper account delete "Old Account" -b abc123
```

<details>
<summary>Command reference</summary>

-   `account list -b <bookId>` - List accounts in a book
-   `account get <nameOrId> -b <bookId>` - Get an account
-   `account create -b <bookId>` - Create a new account
    -   `--name <name>` - Account name (required)
    -   `--type <type>` - Account type (`ASSET`, `LIABILITY`, `INCOMING`, `OUTGOING`)
    -   `--description <description>` - Account description
    -   `--groups <groups>` - Comma-separated group names
    -   `-p, --property <key=value>` - Set a property (repeatable)
-   `account update <nameOrId> -b <bookId>` - Update an account
    -   `--name <name>` - Account name
    -   `--type <type>` - Account type (`ASSET`, `LIABILITY`, `INCOMING`, `OUTGOING`)
    -   `--archived <true|false>` - Archive status
    -   `-p, --property <key=value>` - Set a property (repeatable, merges with existing)
-   `account delete <nameOrId> -b <bookId>` - Delete an account

</details>

---

## Groups

Organize accounts into hierarchical groups for structured reporting.

```bash
# List all groups (shows hierarchy)
bkper group list -b abc123

# Create a group
bkper group create -b abc123 --name "Current Assets"

# Create a child group
bkper group create -b abc123 --name "Cash" --parent "Current Assets"

# Update a group
bkper group update "Cash" -b abc123 --hidden true

# Delete a group
bkper group delete "Cash" -b abc123
```

### Book setup guidance (important)

When setting up a full Book or starter chart of accounts, prefer a hierarchical group structure by default.

Give the Book one root group per report it needs, named in the Book's language. Each root holds accounts of one time basis — `ASSET`/`LIABILITY` (position at a date) or `INCOMING`/`OUTGOING` (activity over a period) — and each report has a single root. For a financial Book, that means a **Balance Sheet root** and a **P&L root**:

```
Balance Sheet
├── Assets ──────► ASSET accounts
└── Liabilities ─► LIABILITY accounts
Profit & Loss
├── Revenue ─────► INCOMING accounts
└── Expenses ────► OUTGOING accounts
```

Add other root groups (by project, branch, etc.) only when the user asks for them.

Create top-level groups first, then child groups with `--parent`, then accounts with `--groups`.

Verify the resulting group hierarchy and account memberships before reporting success, including that each report has its root and every account sits under one.

Avoid using the same name for a Group and an Account in the same Book.

<details>
<summary>Command reference</summary>

-   `group list -b <bookId>` - List groups in a book
-   `group get <nameOrId> -b <bookId>` - Get a group
-   `group create -b <bookId>` - Create a new group
    -   `--name <name>` - Group name (required)
    -   `--parent <parent>` - Parent group name or ID
    -   `--hidden` - Hide the group
    -   `-p, --property <key=value>` - Set a property (repeatable)
-   `group update <nameOrId> -b <bookId>` - Update a group
    -   `--name <name>` - Group name
    -   `--hidden <true|false>` - Hide status
    -   `-p, --property <key=value>` - Set a property (repeatable, merges with existing)
-   `group delete <nameOrId> -b <bookId>` - Delete a group

</details>

---

## Files

Upload local files to a book and optionally route them with properties.

```bash
# List the first page of files in a book
bkper file list -b abc123

# Fetch the next page using the cursor from the previous output
bkper file list -b abc123 --limit 100 --cursor cursor_123

# Upload a file to a book
bkper file upload ./receipt.jpg -b abc123

# Get a file by id
bkper file get file_123 -b abc123

# Delete a file by id
bkper file delete file_123 -b abc123

# Upload and resolve an account to canonical account_id
bkper file upload ./statement.pdf -b abc123 --account "Credit Card"

# Upload with workflow properties
bkper file upload ./statement.pdf -b abc123 \
  -p statement_period=2025-01 -p group_id=grp_123
```

Use `-p group_id=...` for group-based routing. The CLI infers `contentType` from the local filename when possible, so PDFs are uploaded as `application/pdf` instead of a generic binary type. It rejects `--account` together with raw `-p account_id=...` and forbids `-p upload_method=...` because that property is reserved for transaction attachments.

<details>
<summary>Command reference</summary>

-   `file list -b <bookId>` - List one page of files in a book
    -   `--limit <number>` - Page size (default `100`)
    -   `--cursor <cursor>` - Cursor for fetching the next page
-   `file get <fileId> -b <bookId>` - Get a file by ID
-   `file delete <fileId> -b <bookId>` - Delete a file by ID
-   `file upload <path> -b <bookId>` - Upload a local file to a book
    -   `--account <accountIdOrName>` - Resolve an account by name or id and persist canonical `account_id=<resolvedAccountId>`
    -   `-p, --property <key=value>` - Set a property (repeatable, empty value deletes)

</details>

---

## Transactions

Record, query, and manage financial transactions.

```bash
# Create a draft transaction
bkper transaction create -b abc123 --description "Office supplies"

# Create a complete transaction
bkper transaction create -b abc123 --date 2025-01-15 --amount 100.50 \
  --from "Bank Account" --to "Office Supplies" --description "Printer paper"

# Keep a complete AI-derived transaction as a draft
printf '%s\n' '[{"date":"2025-01-15","amount":"100.50","creditAccount":{"name":"Bank Account"},"debitAccount":{"name":"Office Supplies"},"description":"Extracted printer paper","draft":true}]' | \
  bkper transaction create -b abc123

# Create a transaction with one local attachment
bkper transaction create -b abc123 --date 2025-01-15 --amount 23.90 \
  --from "Cash" --to "Meals" --description "Team lunch" --file ./receipt.pdf

# Create a file-only draft for receipt capture
bkper transaction create -b abc123 --file ./invoice.pdf

# Get a transaction by id
bkper transaction get tx_456 -b abc123

# List transactions for a full year (on:YYYY)
bkper transaction list -b abc123 -q 'on:2025'

# List transactions for a month (on:YYYY-MM)
bkper transaction list -b abc123 -q 'on:2025-01'

# Fetch one page of transactions explicitly
bkper transaction list -b abc123 -q 'on:2025' --limit 100

# Fetch the next transaction page
bkper transaction list -b abc123 -q 'on:2025' --limit 100 --cursor cursor_123

# Update a transaction
bkper transaction update tx_456 -b abc123 --amount 120.00 --description "Printer paper (corrected)"

# Post a draft transaction
bkper transaction post tx_456 -b abc123

# Check (reconcile) a transaction
bkper transaction check tx_456 -b abc123

# Uncheck a transaction
bkper transaction uncheck tx_456 -b abc123

# Trash a transaction
bkper transaction trash tx_456 -b abc123

# Restore a transaction from the trash
bkper transaction untrash tx_456 -b abc123

# Merge two duplicate transactions
bkper transaction merge tx_123 tx_456 -b abc123
```

### Counting transactions

To answer how many transactions match, use `transaction count` (one call per account, group, or period), never `transaction list`. Queries include drafts: add `is:posted` for posted only. Trashed transactions are excluded unless `is:trashed`.

```bash
bkper transaction count -b abc123 -q "account:'Capital' on:2025 is:posted"  # {"count":N}
bkper transaction count -b abc123 -q "group:'Equity' on:2025 is:posted"

# Accounts directly in a group, to count per account
GROUP_ID=$(bkper group get 'Equity' -b abc123 | jq -r '.id')
bkper account list -b abc123 | jq -r --arg g "$GROUP_ID" '.items[] | select(any(.groups[]?; .id == $g)) | .name'
```

<details>
<summary>Command reference</summary>

-   `transaction get <id> -b <bookId>` - Get a transaction by ID
-   `transaction list -b <bookId> -q <query>` - List transactions matching a query (auto-paginates through all results unless `--limit` or `--cursor` is provided)
    -   `--limit <number>` - Fetch one page with up to this many transactions
    -   `--cursor <cursor>` - Cursor for fetching the next page
-   `transaction count -b <bookId> [-q <query>]` - Count transactions matching a query, returning `{"count":N}`; counts all transactions when `-q` is omitted
-   `transaction create -b <bookId>` - Create a transaction
    -   `--date <date>` - Transaction date
    -   `--amount <amount>` - Transaction amount
    -   `--description <description>` - Transaction description
    -   `--from <from>` - Credit account (source)
    -   `--to <to>` - Debit account (destination)
    -   `--url <url>` - URL (repeatable)
    -   `--remote-id <remoteId>` - Remote ID (repeatable)
    -   `--file <path>` - Attach one local file during single-create mode only
    -   `-p, --property <key=value>` - Set a property (repeatable, empty value deletes)
-   `transaction update [transactionId] -b <bookId>` - Update a transaction (or batch update via stdin)
    -   `--date <date>` - Transaction date
    -   `--amount <amount>` - Transaction amount
    -   `--description <description>` - Transaction description
    -   `--from <from>` - Credit account (source)
    -   `--to <to>` - Debit account (destination)
    -   `--url <url>` - URL (repeatable, replaces all)
    -   `--update-checked` - Also update checked transactions
    -   `-p, --property <key=value>` - Set a property (repeatable, empty value deletes)
-   `transaction post <id> -b <bookId>` - Post a draft transaction
-   `transaction check <id> -b <bookId>` - Check a transaction
-   `transaction uncheck <id> -b <bookId>` - Uncheck a transaction
-   `transaction trash <id> -b <bookId>` - Trash a transaction
-   `transaction untrash <id> -b <bookId>` - Restore a transaction from the trash
-   `transaction merge <id1> <id2> -b <bookId>` - Merge two transactions

</details>


---

## Events

Inspect book events and bot responses — start here when debugging bot errors shown in a Book.

```bash
# List recent events (one page, default limit 50)
bkper event list -b abc123

# List only events with error bot responses (includes full botResponses)
bkper event list -b abc123 --error

# Filter by resource (transaction, account, or group id)
bkper event list -b abc123 --resource tx_456

# Filter by event type and date range
bkper event list -b abc123 --type TRANSACTION_POSTED --after 2026-01-01T00:00:00Z

# Fetch the next page
bkper event list -b abc123 --limit 50 --cursor cursor_123

# Replay one bot response after inspecting an error
bkper event response replay evt_789 -b abc123 --agent-id tax-bot

# Delete one bot response
bkper event response delete evt_789 -b abc123 --agent-id tax-bot
```

<details>
<summary>Command reference</summary>

-   `event list -b <bookId>` - List one page of events in a book (includes bot responses)
    -   `--after <date>` - Start date inclusive (RFC3339)
    -   `--before <date>` - End date exclusive (RFC3339)
    -   `--resource <resourceId>` - Filter by resource ID (Transaction, Account, or Group). When set, `--error` and `--type` are ignored by the API
    -   `--error` - Only events with at least one error bot response. When set, `--type` is ignored by the API
    -   `--type <type>` - Filter by event type (e.g. `TRANSACTION_POSTED`, `ACCOUNT_CREATED`)
    -   `--limit <number>` - Fetch one page with up to this many events (default `50`, max `200`)
    -   `--cursor <cursor>` - Cursor for fetching the next page
-   `event response replay <eventId> -b <bookId> --agent-id <agentId>` - Replay one bot response for an event (returns the updated event with bot responses)
-   `event response delete <eventId> -b <bookId> --agent-id <agentId>` - Delete one bot response for an event (does not undo its effects; returns the updated event)

Output includes the full event payload, including nested `botResponses` (`agentId`, `type`, `message`, `createdAt`), for LLM-assisted debugging.

</details>

---

## Balances

Query account balances and group totals.

```bash
# List balances for a specific date (point-in-time)
bkper balance list -b abc123 -q 'on:2025-12-31'

# Monthly balance evolution of one account during 2025
bkper balance list -b abc123 -q "account:'<accountName>' after:2025-01-01 before:2026-01-01 by:m" --expanded 2

# Point-in-time trial view with separate debit and credit columns
bkper balance list -b abc123 \
  -q "group:'<balanceSheetRootGroup>' before:2026-01-01" --expanded 2 --trial
```

<details>
<summary>Command reference</summary>

-   `balance list -b <bookId> -q <query>` - List balances
    -   `--expanded <level>` - Expand groups to specified depth (`0`+)
    -   `--trial` - Show total balances in separate debit and credit columns

`--trial` uses cumulative balances unless the query contains `after:`, in which case it uses period movements. It works with any balance query. A filtered subset, including Balance Sheet accounts alone, is not necessarily zero-sum; the Book-wide ledger remains zero-sum.

</details>

---

## Query Semantics

Use the same query language across Bkper web app, CLI, and Google Sheets integrations.

-   `on:` supports different granularities:
    -   `on:2025` → full year
    -   `on:2025-01` → full month
    -   `on:2025-01-31` → specific day
-   `after:` is **inclusive** and `before:` is **exclusive**.
    -   Full year 2025: `after:2025-01-01 before:2026-01-01`
-   In shell commands, wrap queries with Bkper date variables (`$d`, `$m`, `$y`) in single quotes to avoid shell expansion.
    -   Example: `bkper transaction list -b abc123 -q 'after:$m-3 before:$m+1'`
    -   If the query already needs single quotes inside (for example, `account:'Brex Cash'`), keep double quotes and escape `$`: `-q "account:'Brex Cash' after:\$m-3 before:\$m+1"`
-   For point-in-time statements (typically permanent accounts `ASSET`/`LIABILITY`), prefer `on:` or `before:`.
-   For activity statements over a period (typically non-permanent accounts `INCOMING`/`OUTGOING`), prefer `after:` + `before:`.
-   For statement-level analysis, prefer filtering by the report root group. Root names vary by book — run `bkper group list -b <bookId>` first to discover them: top-level groups containing `ASSET`/`LIABILITY` accounts are Balance Sheet roots; those containing `INCOMING`/`OUTGOING` accounts are P&L roots.

```bash
# Discover root groups
bkper group list -b abc123

# Balance Sheet snapshot (point-in-time)
bkper balance list -b abc123 -q "group:'<balanceSheetRootGroup>' before:2026-01-01"

# P&L activity over 2025
bkper balance list -b abc123 -q "group:'<profitAndLossRootGroup>' after:2025-01-01 before:2026-01-01"
```

For the full balance sheet and P&L workflow, see the [Financial Statements guide](../reporting/financial-statements.md).

---

## Collections

Organize books into collections.

```bash
# Create a collection
bkper collection create --name "My Collection"

# Add books to a collection
bkper collection add-book col_789 -b abc123 -b def456

# List all collections
bkper collection list

# Remove a book from a collection
bkper collection remove-book col_789 -b abc123

# Delete a collection
bkper collection delete col_789
```

<details>
<summary>Command reference</summary>

-   `collection list` - List all collections
-   `collection get <collectionId>` - Get a collection
-   `collection create` - Create a new collection
    -   `--name <name>` - Collection name (required)
-   `collection update <collectionId>` - Update a collection
    -   `--name <name>` - Collection name
-   `collection delete <collectionId>` - Delete a collection
-   `collection add-book <collectionId>` - Add books to a collection
    -   `-b, --book <bookId>` - Book ID (repeatable)
-   `collection remove-book <collectionId>` - Remove books from a collection
    -   `-b, --book <bookId>` - Book ID (repeatable)

</details>

---

## Output Format

All data commands output **JSON only**. Results go to stdout; hints (such as the next-page command), warnings, and notices go to stderr, so stdout is always parseable.

| Output                                              | Shape                                                   |
| --------------------------------------------------- | ------------------------------------------------------- |
| Lists (`book list`, `transaction list`, batch writes, ...) | `{"items":[...]}`, plus `"cursor"` only when another page exists |
| Single items (`get`, `create`, `update`, ...)       | One JSON object                                         |
| Balances (`balance list`)                           | A 2D matrix: header row first, then one row per account or group |

```bash
# List output: one record per line inside the envelope
bkper account list -b abc123
# {"items":[
# {"id":"acc-abc","name":"Cash","type":"ASSET",...},
# {"id":"acc-def","name":"Revenue","type":"INCOMING",...}
# ]}
```

**Layout:**

-   Lists and balance matrices put one record or row per line, so `head`, `grep`, and `wc -l` work on records.
-   Single items are pretty-printed on an interactive terminal and compact (one line) otherwise.

**Transactions** keep the [Bkper API Types](https://raw.githubusercontent.com/bkper/bkper-api-types/refs/heads/master/index.d.ts) shape, with `creditAccount.name` and `debitAccount.name` added so the from/to flow is readable without a separate account lookup. Custom properties are always included. Inline agent logo images are omitted.

**Balances** values are unformatted JSON numbers (never locale-formatted strings), dates are ISO `yyyy-MM-dd`, and account/group properties are included as extra columns. Transaction `amount` values are exact decimal strings.

**Reshape with jq** instead of output flags:

```bash
# Iterate list items
bkper transaction list -b abc123 -q 'on:2025-01' | jq '.items[]'

# Pick columns
bkper transaction list -b abc123 -q 'on:2025-01' | \
  jq '.items[] | {date, amount, from: .creditAccount.name, to: .debitAccount.name, description}'

# Export to CSV
bkper transaction list -b abc123 -q 'on:2025-01' | \
  jq -r '.items[] | [.date, .amount, .creditAccount.name, .debitAccount.name, .description] | @csv'

# Balance matrix to CSV
bkper balance list -b abc123 -q 'on:2025-12-31' | jq -r '.[] | @csv'

# Read the next-page cursor
bkper transaction list -b abc123 -q 'on:2025' --limit 100 | jq -r '.cursor // empty'
```

For accounting numbers, compute with a deterministic script or query rather than summing by eye. Balance values are JSON numbers, so extremely large values with many decimal places (beyond ~15 significant digits) can lose their last digits; use transaction `amount` strings when exact digits matter.

`--json` and `--format json` are accepted for compatibility and have no effect. Table and CSV output formats were removed; any other `--format` value fails with a jq hint.

---

## Batch Operations & Piping

Write commands (`account create`, `transaction create`) accept JSON data piped via stdin for batch operations. The `transaction update` command also accepts stdin for batch updates. The input format follows the [Bkper API Types](https://raw.githubusercontent.com/bkper/bkper-api-types/refs/heads/master/index.d.ts) exactly -- a single JSON object or an array of objects.

`transaction create --file` is not available in stdin batch mode. Use single-create commands when attaching a local file.

```bash
# Create transactions
echo '[{
  "date": "2025-01-15",
  "amount": "100.50",
  "creditAccount": {"name": "Bank Account"},
  "debitAccount": {"name": "Office Supplies"},
  "description": "Printer paper",
  "properties": {"invoice": "INV-001"}
}]' | bkper transaction create -b abc123

# Create accounts
echo '[{"name":"Cash","type":"ASSET"},{"name":"Revenue","type":"INCOMING"}]' | \
  bkper account create -b abc123

# Pipe from a script
python export_bank.py | bkper transaction create -b abc123
```

The input follows the exact `bkper.Transaction` or `bkper.Account` type from the [Bkper API Types](https://raw.githubusercontent.com/bkper/bkper-api-types/refs/heads/master/index.d.ts). Custom properties go inside the `properties` object.

Amounts are stored exactly as given. A Book's decimal places only control how amounts are displayed, so round amounts before sending them if they should match what the screen shows.

Batches of posted transactions are processed in the background, so balances fill in over time. After a large batch, confirm with `transaction count` that every transaction is there before reading balances.

### AI-derived transaction safety

Always set `"draft": true` for AI-derived transactions, even when complete. It bypasses Book auto-posting, so the transaction stays out of balances until explicitly posted. Do not rely on missing fields; parsing or Account discovery may complete them. A transaction is read like a typed line when created: if it has no Accounts, Account names in its description can become its Accounts, and a single name found is kept in the hidden `parsed_account_name_` property. When anything is filled in this way, the description is replaced by what remains, so a number in it, such as an Account code, can be taken out. To keep the description as sent, give both Accounts, the date and the amount.

Groups are created explicitly with `bkper group create --name` and optional `--parent` so hierarchy stays deterministic during setup.

The `--property` CLI flag can override or delete properties from the stdin payload:

```bash
echo '[{"name":"Cash","type":"ASSET"}]' | \
  bkper account create -b abc123 -p "region=LATAM"
```

**Batch output:** write commands output created or updated resources in the same `{"items":[...]}` envelope as lists:

```bash
bkper account create -b abc123 < accounts.json
# {"items":[
# {"id":"acc-abc","name":"Cash",...},
# {"id":"acc-def","name":"Revenue",...}
# ]}
```

Stdin accepts a single object, an array, or the `{"items":[...]}` envelope, so list and batch output can be piped directly into another command.

**Piping between commands:**

For resources that support stdin creation, output can be piped directly into create or update commands:

```bash
# Copy all accounts from one book to another
bkper account list -b $BOOK_A | bkper account create -b $BOOK_B

# Copy transactions matching a query. Account ids belong to one Book:
# drop them so the other Book finds its Accounts by name
bkper transaction list -b $BOOK_A -q 'after:2025-01-01' | \
  jq '[.items[] | del(.creditAccount.id, .debitAccount.id)]' | \
  bkper transaction create -b $BOOK_B

# Clone accounts, then transactions
bkper account list -b $SOURCE | bkper account create -b $DEST
bkper transaction list -b $SOURCE -q 'after:2025-01-01' | \
  jq '[.items[] | del(.creditAccount.id, .debitAccount.id)]' | \
  bkper transaction create -b $DEST

# Batch update: list transactions, modify, and pipe back to update
bkper transaction list -b $BOOK -q 'after:2025-01-01' | \
  jq '[.items[] | .description = "Updated: " + .description]' | \
  bkper transaction update -b $BOOK

# Batch update: send only what changes; other fields keep their stored values
echo '[{"id":"tx_456","description":"Printer paper (corrected)"}]' | \
  bkper transaction update -b $BOOK

# Batch update: add a property to all matching transactions
bkper transaction list -b $BOOK -q 'account:Expenses' | \
  bkper transaction update -b $BOOK -p "reviewed=true"

# Batch update checked transactions
bkper transaction list -b $BOOK -q 'is:checked after:2025-01-01' | \
  bkper transaction update -b $BOOK --update-checked -p "migrated=true"
```

<details>
<summary>Writable fields reference</summary>

Only the fields below are meaningful when creating or updating resources via stdin. For batch updates, items must include an `id` field, and only the fields an item includes change: each one replaces the stored field entirely, so `properties` replaces all properties. Other read-only fields (`createdAt`, `updatedAt`, etc.) are ignored.

**Transaction** (`bkper.Transaction`)

| Field           | Type                               | Notes                                         |
| --------------- | ---------------------------------- | --------------------------------------------- |
| `id`            | `string`                           | Required for batch updates, ignored on create |
| `date`          | `string`                           | ISO format `yyyy-MM-dd`                       |
| `amount`        | `string`                           | Decimal format `####.##` (string, not number) |
| `creditAccount` | `{"name":"..."}` or `{"id":"..."}` | Reference to an existing account              |
| `debitAccount`  | `{"name":"..."}` or `{"id":"..."}` | Reference to an existing account              |
| `description`   | `string`                           | Free-text description                         |
| `draft`         | `boolean`                          | `true` forces a draft and bypasses Book auto-posting |
| `urls`          | `string[]`                         | Attached URLs (e.g. receipts)                 |
| `remoteIds`     | `string[]`                         | External IDs to prevent duplicates            |
| `properties`    | `{"key": "value", ...}`            | Custom key/value properties                   |

**Account** (`bkper.Account`)

| Field        | Type                    | Notes                                              |
| ------------ | ----------------------- | -------------------------------------------------- |
| `name`       | `string`                | Account name (required)                            |
| `type`       | `string`                | `ASSET`, `LIABILITY`, `INCOMING`, or `OUTGOING`    |
| `credit`     | `boolean`               | Credit nature (`true`) or debit (`false`)          |
| `archived`   | `boolean`               | Archive the account on creation                    |
| `permanent`  | `boolean`               | Permanent accounts (e.g. bank accounts, customers) |
| `groups`     | `[{"name":"..."}, ...]` | Groups to assign by name or id                     |
| `properties` | `{"key": "value", ...}` | Custom key/value properties                        |

</details>
