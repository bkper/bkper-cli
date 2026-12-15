export interface Env {
    BUCKET: R2Bucket;
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url);
        const key = url.searchParams.get('key') ?? 'evidence.txt';
        if (request.method === 'PUT') {
            await env.BUCKET.put(key, await request.text());
            return new Response('Stored');
        }
        const object = await env.BUCKET.get(key);
        if (!object) {
            return new Response('Not found', { status: 404 });
        }
        return new Response(await object.text());
    },
};
