import { Bkper } from 'bkper-js';
import { expect } from './helpers/test-setup.js';
import { setupBkper } from '../../src/bkper-factory.js';

describe('setupBkper', function () {
    let originalConfig: ReturnType<Bkper['getConfig']>;
    let originalSource: string | undefined;

    beforeEach(function () {
        originalConfig = new Bkper().getConfig();
        originalSource = process.env.BKPER_API_SOURCE;
    });

    afterEach(function () {
        Bkper.setConfig(originalConfig);
        if (originalSource === undefined) {
            delete process.env.BKPER_API_SOURCE;
        } else {
            process.env.BKPER_API_SOURCE = originalSource;
        }
    });

    async function requestHeaders(): Promise<{ [key: string]: string }> {
        const provider = new Bkper().getConfig().requestHeadersProvider;
        expect(provider).to.be.a('function');
        return provider ? provider() : {};
    }

    it('sends BKPER_API_SOURCE as the bkper-source header', async function () {
        process.env.BKPER_API_SOURCE = 'worker';
        setupBkper();

        expect(await requestHeaders()).to.deep.equal({
            'bkper-agent-id': 'bkper-cli',
            'bkper-source': 'worker',
        });
    });

    it('sends no bkper-source header without BKPER_API_SOURCE', async function () {
        delete process.env.BKPER_API_SOURCE;
        setupBkper();

        expect(await requestHeaders()).to.deep.equal({ 'bkper-agent-id': 'bkper-cli' });
    });
});
