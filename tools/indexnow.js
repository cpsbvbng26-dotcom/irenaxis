#!/usr/bin/env node
/* Tells search engines that accept IndexNow which pages exist, once the site that Vercel serves matches the build.
 * Sends only the addresses in the sitemap. Google does not take IndexNow.
 *
 *   node tools/indexnow.js            (after node build.js; --dry-run prints and sends nothing)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.json'), 'utf8'));
const urls = [...fs.readFileSync(path.join(ROOT, 'site', 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const host = new URL(SITE.baseUrl).host;
const body = { host, key: SITE.indexnowKey, keyLocation: SITE.baseUrl + SITE.indexnowKey + '.txt', urlList: urls };
if (process.argv.includes('--dry-run')) { console.log(JSON.stringify(body, null, 1)); process.exit(0); }
fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) })
  .then((r) => { console.log('IndexNow: HTTP ' + r.status + ' for ' + urls.length + ' addresses'); process.exit(r.status === 200 || r.status === 202 ? 0 : 1); })
  .catch((e) => { console.error(e); process.exit(1); });
