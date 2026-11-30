import { expect, setupTestEnvironment } from '../../helpers/test-setup.js';
import { setMockBkper } from '../../helpers/mock-factory.js';
import { BkperError } from 'bkper-js';

// Import after mock setup
const { batchUpdateTransactions } = await import(
    '../../../../src/commands/transactions/batch-update.js'
);

describe('CLI - transaction batch-update Command', function () {
    let mockBook: any;
    let batchCalls: { transactions: any[]; updateChecked?: boolean }[];
    let storedTransactions: Record<string, bkper.Transaction>;
    let consoleOutput: string[];

    beforeEach(function () {
        setupTestEnvironment();
        batchCalls = [];
        storedTransactions = {};
        consoleOutput = [];

        const originalLog = console.log;
        console.log = (...args: any[]) => {
            consoleOutput.push(args.join(' '));
        };

        mockBook = {
            getDecimalSeparator: () => 'DOT',
            getAccount: async (nameOrId: string) => {
                if (nameOrId.startsWith('Missing')) {
                    throw new BkperError(404, `Account NOT found! ID: ${nameOrId}`);
                }
                return { getId: () => `${nameOrId}-id`, getName: () => nameOrId };
            },
            getTransactionsByIds: async (ids: string[]) =>
                ids
                    .filter(id => id !== 'tx-missing')
                    .map(id => ({
                        json: () => storedTransactions[id] ?? { id, date: '2024-01-01', amount: '1' },
                    })),
            batchUpdateTransactions: async (transactions: any[], updateChecked?: boolean) => {
                batchCalls.push({ transactions, updateChecked });
                return transactions.map((_: any, idx: number) => ({
                    json: () => ({ id: `tx-${idx}`, amount: '100', description: 'updated' }),
                    getCreditAccount: async () => undefined,
                    getDebitAccount: async () => undefined,
                }));
            },
        };

        setMockBkper({
            setConfig: () => {},
            getBook: async () => mockBook,
        });

        afterEach(() => {
            console.log = originalLog;
        });
    });

    it('should update a single transaction', async function () {
        await batchUpdateTransactions('book-123', [
            { id: 'tx-1', date: '2024-01-15', amount: '100', description: 'Updated' },
        ]);

        expect(batchCalls).to.have.length(1);
        expect(batchCalls[0].transactions).to.have.length(1);
    });

    it('should output updated transactions in an items envelope', async function () {
        await batchUpdateTransactions('book-123', [
            { id: 'tx-1', date: '2024-01-15', amount: '100' },
            { id: 'tx-2', date: '2024-01-16', amount: '200' },
        ]);

        expect(consoleOutput).to.have.length(1);
        const parsed = JSON.parse(consoleOutput[0]);
        expect(parsed).to.have.property('items').that.is.an('array').with.length(2);
        parsed.items.forEach((item: unknown) => expect(item).to.have.property('id'));
    });

    it('should send all items in a single batch call', async function () {
        const items = Array.from({ length: 150 }, (_, i) => ({
            id: `tx-${i}`,
            date: '2024-01-15',
            amount: String(i + 1),
        }));
        await batchUpdateTransactions('book-123', items);

        expect(batchCalls).to.have.length(1);
        expect(batchCalls[0].transactions).to.have.length(150);
    });

    it('should throw when items are missing id field', async function () {
        try {
            await batchUpdateTransactions('book-123', [
                { date: '2024-01-15', amount: '100' },
                { id: 'tx-2', date: '2024-01-16', amount: '200' },
                { date: '2024-01-17', amount: '300' },
            ]);
            expect.fail('should have thrown');
        } catch (err: unknown) {
            const message = (err as Error).message;
            expect(message).to.include('item[0]');
            expect(message).to.include('item[2]');
            expect(message).not.to.include('item[1]');
        }
    });

    it('should set properties from stdin payload', async function () {
        await batchUpdateTransactions('book-123', [
            { id: 'tx-1', date: '2024-01-15', amount: '100', properties: { category: 'travel' } },
        ]);

        expect(batchCalls).to.have.length(1);
        const tx = batchCalls[0].transactions[0];
        expect(tx.getProperty('category')).to.equal('travel');
    });

    it('should apply property overrides from CLI flags', async function () {
        await batchUpdateTransactions(
            'book-123',
            [{ id: 'tx-1', date: '2024-01-15', amount: '100' }],
            ['source=import']
        );

        expect(batchCalls).to.have.length(1);
        const tx = batchCalls[0].transactions[0];
        expect(tx.getProperty('source')).to.equal('import');
    });

    it('should pass updateChecked flag to the API', async function () {
        await batchUpdateTransactions(
            'book-123',
            [{ id: 'tx-1', date: '2024-01-15', amount: '100' }],
            undefined,
            true
        );

        expect(batchCalls).to.have.length(1);
        expect(batchCalls[0].updateChecked).to.equal(true);
    });

    it('should default updateChecked to undefined', async function () {
        await batchUpdateTransactions('book-123', [
            { id: 'tx-1', date: '2024-01-15', amount: '100' },
        ]);

        expect(batchCalls).to.have.length(1);
        expect(batchCalls[0].updateChecked).to.be.undefined;
    });

    it('should set description when provided', async function () {
        await batchUpdateTransactions('book-123', [
            { id: 'tx-1', date: '2024-01-15', amount: '50', description: 'Updated Coffee' },
        ]);

        expect(batchCalls).to.have.length(1);
        const tx = batchCalls[0].transactions[0];
        expect(tx.getDescription()).to.equal('Updated Coffee');
    });

    // The batch API replaces each transaction whole, so fields left out would be cleared.
    it('should keep the stored fields an item leaves out', async function () {
        storedTransactions['tx-1'] = {
            id: 'tx-1',
            date: '2024-03-10',
            amount: '250.50',
            description: 'Old',
            creditAccount: { id: 'cash-id' },
            debitAccount: { id: 'rent-id' },
            properties: { category: 'office' },
        };

        await batchUpdateTransactions('book-123', [{ id: 'tx-1', description: 'New' }]);

        const json = batchCalls[0].transactions[0].json();
        expect(json).to.include({ date: '2024-03-10', amount: '250.50', description: 'New' });
        expect(json.creditAccount?.id).to.equal('cash-id');
        expect(json.debitAccount?.id).to.equal('rent-id');
        expect(json.properties).to.deep.equal({ category: 'office' });
    });

    it('should update nothing when a transaction does not exist', async function () {
        let error: Error | undefined;
        try {
            await batchUpdateTransactions('book-123', [
                { id: 'tx-1', description: 'New' },
                { id: 'tx-missing', description: 'New' },
            ]);
        } catch (err) {
            error = err as Error;
        }

        expect(error?.message).to.include('item[1]: Transaction not found: tx-missing');
        expect(batchCalls).to.have.length(0);
    });

    // The batch API reads Account ids only and silently ignores name-only references.
    it('should send Accounts referenced by name as their ids', async function () {
        await batchUpdateTransactions('book-123', [
            { id: 'tx-1', creditAccount: { name: 'Cash' }, debitAccount: { name: 'Utilities' } },
        ]);

        const json = batchCalls[0].transactions[0].json();
        expect(json.creditAccount?.id).to.equal('Cash-id');
        expect(json.debitAccount?.id).to.equal('Utilities-id');
    });

    it('should update nothing when a referenced Account does not exist', async function () {
        let error: Error | undefined;
        try {
            await batchUpdateTransactions('book-123', [
                { id: 'tx-1', debitAccount: { name: 'Utilities' } },
                { id: 'tx-2', debitAccount: { name: 'Missing' } },
            ]);
        } catch (err) {
            error = err as Error;
        }

        expect(error?.message).to.include('item[1]: Debit account (to) not found: Missing');
        expect(batchCalls).to.have.length(0);
    });
});
