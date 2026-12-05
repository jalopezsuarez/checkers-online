// Address of the Cloudflare Worker (see worker/). Empty disables online play.
const PRODUCTION_API = 'https://checkers-online.jalopezsuarez.workers.dev';
const LOCAL_API = 'http://localhost:8787'; // `npm run dev` inside worker/

const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

export const API_URL = local ? LOCAL_API : PRODUCTION_API;
