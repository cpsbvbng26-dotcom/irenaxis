#!/usr/bin/env node
/* Watches the articles of Japanese law that the legal review relies on, so that a change in the law is noticed without
 * anyone looking. Ported from Sophaxis's tools/statutes.js, made smaller: no pull request is written.
 *
 *   node tools/statutes.js            compare with verification/statutes.json; exit 1 on any difference or failure
 *   node tools/statutes.js --record   fetch and record the title, the SHA-256 and the text of every article
 *
 * No issue is written (the repository receives requests by email, not in issues), so in the weekly run a difference or a failure is
 * written to the run's summary, with the difference of each text, and the run fails, which GitHub reports to the owner.
 * The text of the summary comes only from e-Gov and from this script. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'verification', 'statutes.json');
const TEXTS = path.join(ROOT, 'verification', 'statutes-texts.json');
const CONF = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const RECORD = process.argv.includes('--record');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const plain = (x) => x.replace(/<Rt>[^<]*<\/Rt>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const sha = (x) => crypto.createHash('sha256').update(x, 'utf8').digest('hex');

function article(main, num, items) {
  const m = new RegExp('<Article[^>]*\\sNum="' + num + '"[^>]*>[\\s\\S]*?</Article>').exec(main);
  if (!m) return null;
  if (!items) return plain(m[0]);
  const parts = items.map((n) => (new RegExp('<Item[^>]*\\sNum="' + n + '"[^>]*>[\\s\\S]*?</Item>').exec(m[0]) || [null])[0]);
  return parts.every(Boolean) ? parts.map(plain).join('\n') : null;
}

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'Irenaxis statutes watch' }, signal: AbortSignal.timeout(90000) });
      if (r.ok) return await r.text();
      if (r.status < 500 && r.status !== 429) throw new Error('HTTP ' + r.status);
    } catch (e) { if (i === 2) throw e; }
    await sleep(5000 * (i + 1));
  }
  throw new Error('no answer');
}

/* The lines that differ, old and new, for an issue. */
function diff(a, b) {
  const x = (a || '').split(/(?<=。)/), y = (b || '').split(/(?<=。)/);
  return x.filter((s) => !y.includes(s)).map((s) => '- ' + s.trim()).concat(y.filter((s) => !x.includes(s)).map((s) => '+ ' + s.trim())).join('\n');
}

async function main() {
  const texts = fs.existsSync(TEXTS) ? JSON.parse(fs.readFileSync(TEXTS, 'utf8')) : {};
  const laws = new Map();
  const results = [];
  for (const e of CONF.statutes) {
    const key = e.law_id + ':' + e.article + (e.items ? ':' + e.items.join(',') : '');
    const r = { key, e };
    try {
      if (!laws.has(e.law_id)) { laws.set(e.law_id, await get('https://laws.e-gov.go.jp/api/1/lawdata/' + e.law_id)); await sleep(1500); }
      const xml = laws.get(e.law_id);
      const title = (/<LawTitle[^>]*>([^<]*)<\/LawTitle>/.exec(xml) || [])[1] || '';
      const main = (/<MainProvision[\s\S]*?<\/MainProvision>/.exec(xml) || [''])[0];
      const text = article(main, e.article, e.items);
      if (text === null) r.state = 'missing';
      else {
        Object.assign(r, { title, text, value: sha(text) });
        r.state = !e.sha256 ? 'unrecorded' : (title !== e.title || r.value !== e.sha256 ? 'changed' : 'same');
      }
    } catch (err) { Object.assign(r, { state: 'failed', note: String(err.message || err) }); }
    results.push(r);
    console.log(r.state.padEnd(10) + ' ' + (r.title || e.law_id) + ' ' + e.label + (r.note ? ' (' + r.note + ')' : ''));
  }

  if (RECORD) {
    const bad = results.filter((r) => r.state === 'failed' || r.state === 'missing');
    if (bad.length) { console.error('Not recorded: ' + bad.length + ' could not be read.'); process.exit(1); }
    for (const r of results) { r.e.title = r.title; r.e.sha256 = r.value; texts[r.key] = r.text; }
    CONF.recorded = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(FILE, JSON.stringify(CONF, null, 2) + '\n');
    fs.writeFileSync(TEXTS, JSON.stringify(texts, null, 1) + '\n');
    console.log('Recorded ' + results.length + ' articles.');
    return;
  }

  const odd = results.filter((r) => r.state !== 'same');
  console.log(odd.length ? `${odd.length} of ${results.length} differ from the recorded values.` : `All ${results.length} match the recorded values.`);
  if (process.env.GITHUB_STEP_SUMMARY && odd.length) {
    const when = new Date().toISOString().slice(0, 10);
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, 'The weekly check on ' + when + ' found these different from verification/statutes.json.\n\n'
      + odd.map((r) => '### ' + (r.title || r.e.law_id) + ' ' + r.e.label + ' (' + r.state + ')\n\n'
        + (r.state === 'changed' ? '```diff\n' + diff(texts[r.key], r.text) + '\n```' : (r.note || ''))).join('\n\n')
      + '\n\nThe values are recorded again only after the changed text is read, and docs/legal-review.ja.md and the policies are checked.\n');
  }
  process.exit(odd.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
