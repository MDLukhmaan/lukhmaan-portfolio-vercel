// Vercel Function. vercel.json sends every /api/* request here; the routes live in server/api.mjs.
import handler from '../server/api.mjs';

export default {
  fetch: request => handler(request),
};
