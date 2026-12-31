// Keeps a greeting on your own Netlify site, so its link can be short.
//   POST /api/greeting            body = the long code   -> a 16 character id
//   GET  /api/greeting?id=<id>                           -> the long code
// 404 means "no such greeting". 503 means "storage did not answer, try again".
import { getStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';

const headers = { 'access-control-allow-origin': '*', 'content-type': 'text/plain', 'cache-control': 'no-store' };
const reply = (body, status = 200) => new Response(body, { status, headers });

export default async (req) => {
  try {
    const store = getStore({ name: 'greetings', consistency: 'strong' });
    if (req.method === 'GET') {
      const id = new URL(req.url).searchParams.get('id') || '';
      const code = /^[0-9a-f]{16}$/.test(id) ? await store.get(id) : null;
      return code ? reply(code) : reply('Not found', 404);
    }
    if (req.method === 'POST') {
      const code = await req.text();
      if (code.length > 60000 || !/^(?:[\w-]+~)?[\w-]+[AB]$/.test(code)) return reply('Not a greeting', 400);
      // the same greeting always gets the same id, and nobody can guess it
      const id = createHash('sha256').update(code).digest('hex').slice(0, 16);
      await store.set(id, code);
      return reply(id);
    }
    return reply('Method not allowed', 405);
  } catch (error) {
    console.error('greeting storage failed:', error); // shows up in the Netlify function log
    return reply('Storage is not answering', 503);
  }
};

export const config = { path: '/api/greeting' };
