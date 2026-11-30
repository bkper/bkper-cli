import { getBkperInstance } from '../../bkper-factory.js';
import { Transaction, type Book } from 'bkper-js';
import { parsePropertyFlag } from '../../utils/properties.js';
import { renderList } from '../../render/index.js';
import { transactionsToJson } from './transaction-json.js';
import { resolveAccountNames } from './account-references.js';
import { throwIfErrors } from '../../utils/validation.js';

/**
 * Lays each item over the transaction stored with its id.
 *
 * The batch API replaces each transaction whole, clearing the fields an item
 * leaves out, such as its amount. A field an item includes replaces the stored
 * one entirely. Throws, naming every missing transaction, before anything is sent.
 */
async function mergeOntoStored(
    book: Book,
    items: bkper.Transaction[]
): Promise<bkper.Transaction[]> {
    const ids = [...new Set(items.map(item => item.id as string))];
    const stored = new Map<string, bkper.Transaction>();
    for (const transaction of await book.getTransactionsByIds(ids)) {
        const json = transaction.json();
        if (json.id) stored.set(json.id, json);
    }

    const errors: string[] = [];
    const merged = items.map((item, index) => {
        const original = stored.get(item.id as string);
        if (!original) errors.push(`item[${index}]: Transaction not found: ${item.id}`);
        return { ...original, ...item };
    });

    throwIfErrors(errors);
    return merged;
}

/**
 * Updates multiple transactions from stdin items using the batch API.
 * Outputs all updated transactions in an `{"items":[...]}` envelope.
 *
 * Each stdin item must have an `id` field identifying the transaction to update.
 * Only the fields an item includes change; the others keep their stored values.
 *
 * @param bookId - Target book ID
 * @param items - Parsed stdin items as bkper.Transaction payloads (must include id)
 * @param propertyOverrides - CLI --property flags that override stdin properties
 * @param updateChecked - Whether to also update checked transactions
 */
export async function batchUpdateTransactions(
    bookId: string,
    items: Record<string, unknown>[],
    propertyOverrides?: string[],
    updateChecked?: boolean
): Promise<void> {
    const missing = items.map((item, idx) => (item.id ? null : idx)).filter(idx => idx !== null);
    if (missing.length > 0) {
        const positions = missing.map(idx => `item[${idx}]`).join(', ');
        throw new Error(`Missing required "id" field on: ${positions}`);
    }

    const bkper = getBkperInstance();
    const book = await bkper.getBook(bookId);

    const payloads = await mergeOntoStored(
        book,
        await resolveAccountNames(book, items as bkper.Transaction[])
    );
    const transactions: Transaction[] = [];

    for (const item of payloads) {
        const tx = new Transaction(book, item);

        // CLI --property flags override stdin properties
        if (propertyOverrides) {
            for (const raw of propertyOverrides) {
                const [key, value] = parsePropertyFlag(raw);
                if (value === '') {
                    tx.deleteProperty(key);
                } else {
                    tx.setProperty(key, value);
                }
            }
        }

        transactions.push(tx);
    }

    const results = await book.batchUpdateTransactions(transactions, updateChecked);
    renderList({ items: await transactionsToJson(results) });
}
