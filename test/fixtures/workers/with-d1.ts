export interface Env {
    DB: D1Database;
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname === '/add') {
            await env.DB.prepare('INSERT INTO notes (body) VALUES (?)')
                .bind(url.searchParams.get('body'))
                .run();
            return new Response('Added');
        }
        const { results } = await env.DB.prepare('SELECT body FROM notes ORDER BY id').all();
        return Response.json(results.map(row => row.body));
    },
};
