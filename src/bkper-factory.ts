import { Bkper } from 'bkper-js';
import { getStoredOAuthToken } from './auth/local-auth-service.js';

let configuredBkperInstance: Bkper | undefined = undefined;

/**
 * Get a configured Bkper instance with authentication setup.
 * Uses singleton pattern to avoid repeated configuration.
 *
 * @returns Configured Bkper instance
 */
export function getBkperInstance(): Bkper {
    // Return mock instance if in test environment
    if (process.env.NODE_ENV === 'test' || (globalThis as any).__mockBkper) {
        return (globalThis as any).__mockBkper || Bkper;
    }

    // Return cached instance if already configured
    if (configuredBkperInstance) {
        return configuredBkperInstance;
    }

    // Configure Bkper with authentication
    setupBkper();
    // Cache the configured instance
    configuredBkperInstance = new Bkper();

    return configuredBkperInstance;
}

/**
 * Configure Bkper with authentication.
 *
 * If BKPER_API_KEY is set, uses direct API access (for power users with own quotas).
 * Otherwise, bkper-js automatically uses the API proxy which injects a managed key server-side.
 *
 * BKPER_API_URL points the CLI at another Bkper API, such as https://api-dev.bkper.app.
 * BKPER_API_SOURCE, when set, is sent as the `bkper-source` header, which chooses who answers
 * behind that API: `worker` asks for the Bkper core Worker.
 */
export function setupBkper() {
    const apiKey = process.env.BKPER_API_KEY;
    const apiBaseUrl = process.env.BKPER_API_URL;
    const apiSource = process.env.BKPER_API_SOURCE;

    Bkper.setConfig({
        apiKeyProvider: apiKey ? async () => apiKey : undefined,
        oauthTokenProvider: () => getStoredOAuthToken(),
        requestHeadersProvider: async () => {
            return {
                'bkper-agent-id': 'bkper-cli',
                ...(apiSource ? { 'bkper-source': apiSource } : {}),
            };
        },
        //@ts-ignore
        apiBaseUrl,
    });
}
