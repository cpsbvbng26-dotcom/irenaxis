#!/usr/bin/env node
/* Compares the site that Vercel serves with the site that build.js writes: every address in the sitemap, and the files beside
 * the pages, must be served with the same bytes. A difference or a failure fails the run, which GitHub reports to the owner.
 *
 *   node tools/live.js            (after node build.js)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.json'), 'utf8'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

async function main() {
  const sitemap = fs.readFileSync(path.join(ROOT, 'site', 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).concat(['favicon.svg', 'og.png', 'feed.xml', 'llms.txt', 'robots.txt', 'sitemap.xml'].map((f) => SITE.baseUrl + f));
  let bad = 0;
  for (const u of urls) {
    const rel = u === SITE.baseUrl ? 'index.html' : u.slice(SITE.baseUrl.length);
    const local = fs.readFileSync(path.join(ROOT, 'site', rel));
    let state;
    try {
      const r = await fetch(u, { headers: { 'user-agent': 'Irenaxis live check' }, signal: AbortSignal.timeout(60000) });
      const body = Buffer.from(await r.arrayBuffer());
      state = !r.ok ? 'HTTP ' + r.status : sha(body) === sha(local) ? 'same' : 'differs';
    } catch (e) { state = 'failed: ' + (e.message || e); }
    if (state !== 'same') bad++;
    console.log(state.padEnd(10) + ' ' + u);
  }
  console.log(bad ? `${bad} of ${urls.length} differ from the build.` : `All ${urls.length} are served as built.`);
  process.exit(bad ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
