'use strict';
/* Builds site/ from pages/*.{ja,en}.md, data/news.json and site.json. No dependencies.
 * The Markdown is a small subset: headings, paragraphs, lists (- and 1.), tables and links. Anything else is written as text.
 * Besides the pages it writes the logo, the sitemap, robots.txt, the Atom feed of the news, llms.txt and a 404 page.
 * While site.json "published" is null, every page carries a draft notice and asks not to be indexed. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.json'), 'utf8'));
const OUT = process.env.IRENAXIS_OUT || path.join(ROOT, 'site');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s) {
  /* Links: [text](url). A link to ./x.ja.html stays as written. */
  let out = '';
  let i = 0;
  const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let m;
  while ((m = re.exec(s))) {
    out += esc(s.slice(i, m.index)) + `<a href="${esc(m[2])}">${esc(m[1])}</a>`;
    i = m.index + m[0].length;
  }
  return out + esc(s.slice(i));
}

function md(src) {
  const lines = src.replace(/\r/g, '').split('\n');
  const html = [];
  let para = [];
  const flush = () => { if (para.length) { html.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } };
  for (let k = 0; k < lines.length; k++) {
    const l = lines[k];
    if (!l.trim()) { flush(); continue; }
    /* A line that starts with an element is written as it is. Only build.js puts such lines in (fill), never a page. */
    if (/^<(div|p) class="/.test(l)) { flush(); html.push(l); continue; }
    const h = /^(#{1,3}) (.+)$/.exec(l);
    if (h) { flush(); html.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); continue; }
    if (/^- /.test(l)) {
      flush();
      const items = [];
      while (k < lines.length && /^- /.test(lines[k])) items.push('<li>' + inline(lines[k++].slice(2)) + '</li>');
      k--;
      html.push('<ul>' + items.join('') + '</ul>');
      continue;
    }
    if (/^\d+\. /.test(l)) {
      flush();
      const items = [];
      while (k < lines.length && /^\d+\. /.test(lines[k])) items.push('<li>' + inline(lines[k++].replace(/^\d+\. /, '')) + '</li>');
      k--;
      html.push('<ol>' + items.join('') + '</ol>');
      continue;
    }
    if (/^\|/.test(l)) {
      flush();
      const rows = [];
      while (k < lines.length && /^\|/.test(lines[k])) rows.push(lines[k++]);
      k--;
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(rows[0]);
      const body = rows.slice(2).map(cells);
      html.push('<div class="table"><table><thead><tr>' + head.map((c) => `<th scope="col">${inline(c)}</th>`).join('') + '</tr></thead><tbody>'
        + body.map((r) => '<tr>' + r.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>');
      continue;
    }
    para.push(l.trim());
  }
  flush();
  return html.join('\n');
}


/* The palette. Each pair of text and background is checked for its WCAG contrast ratio (verification/check.js). */
const PALETTE = {
  light: { bg: '#f7f5f0', card: '#fffdf8', fg: '#1b2028', muted: '#545c68', rule: '#d8d2c4', accent: '#24505f', band: '#e9eef0' },
  dark: { bg: '#12161b', card: '#181e25', fg: '#e5e1d7', muted: '#a4abb5', rule: '#2c343e', accent: '#9ccbd9', band: '#1a232b' },
};
const vars = (p) => Object.entries(p).map(([k, v]) => `--${k}:${v}`).join(';');
const STYLE = [
  `:root{${vars(PALETTE.light)};color-scheme:light}`,
  `@media (prefers-color-scheme:dark){:root{${vars(PALETTE.dark)};color-scheme:dark}}`,
  '*{box-sizing:border-box}html{background:var(--bg)}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.75 Georgia,"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif;font-kerning:normal}',
  ':lang(ja){line-break:strict}h1,h2,h3{text-wrap:balance;font-weight:normal}p,li{text-wrap:pretty}',
  'a{color:var(--accent);text-decoration-thickness:1px;text-underline-offset:.2em}a:hover{text-decoration-thickness:2px}a:focus-visible{outline:3px solid var(--accent);outline-offset:2px}',
  '.skip{position:absolute;left:-9999px;top:0;padding:.5rem 1rem;background:var(--card);color:var(--fg)}.skip:focus{left:max(16px,env(safe-area-inset-left,0px));z-index:10}',
  '.wrap{max-width:46rem;margin:0 auto;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}',
  'header.top{background:var(--card);border-bottom:1px solid var(--rule)}header.top .wrap{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.6rem 1.5rem;padding-block:1rem}',
  '.brand{display:inline-flex;align-items:center;gap:.7rem;text-decoration:none;color:var(--fg)}.brand svg{width:2.6rem;height:2.6rem;flex:none}.brand b{display:block;font-weight:normal;font-size:1.45rem;letter-spacing:.06em}.brand small{display:block;font:.8rem/1.4 system-ui,"Hiragino Sans","Yu Gothic UI",sans-serif;color:var(--muted);letter-spacing:.03em}',
  'nav.main{display:flex;flex-wrap:wrap;gap:.2rem 1.2rem;font:.9rem/1.6 system-ui,"Hiragino Sans","Yu Gothic UI",sans-serif;letter-spacing:.04em}nav.main a{text-decoration:none}nav.main a[aria-current]{color:var(--fg);text-decoration:underline}nav.main a:hover{text-decoration:underline}',
  'main.wrap{padding-block:2rem 4rem}h1{font-size:clamp(1.7rem,1.2rem + 1.8vw,2.3rem);line-height:1.25;margin:.3rem 0 1rem}h2{font-size:1.25rem;margin:2.6rem 0 .6rem;padding-bottom:.25rem;border-bottom:1px solid var(--rule)}h3{font-size:1.05rem;margin:1.6rem 0 .3rem}',
  '.lead{font-size:1.15rem;line-height:1.7;color:var(--fg)}.subtitle{font:.95rem/1.5 system-ui,"Hiragino Sans","Yu Gothic UI",sans-serif;color:var(--muted);letter-spacing:.04em;margin:-.6rem 0 1.2rem}',
  '.fact{background:var(--card);border:1px solid var(--rule);border-left:4px solid var(--accent);padding:1rem 1.25rem;margin:1.5rem 0}.fact p{margin:.2rem 0}',
  '.band{background:var(--band);border-radius:3px;padding:.8rem 1.1rem;margin:1.2rem 0;font-size:.95rem}',
  '.draft{border-left:3px solid var(--accent);padding:.6rem 1rem;margin:0 0 1.5rem;font-size:.95rem}',
  'ul,ol{padding-left:1.4rem}li{margin:.25rem 0}',
  '.table{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.95rem;font-variant-numeric:tabular-nums}td,th{border-top:1px solid var(--rule);padding:.45rem .6rem .45rem 0;text-align:left;vertical-align:top}th{font:600 .85rem/1.5 system-ui,"Hiragino Sans","Yu Gothic UI",sans-serif;color:var(--muted)}',
  'footer{border-top:1px solid var(--rule);background:var(--card);color:var(--muted);font-size:.85rem}footer .wrap{padding-block:1.5rem 2.5rem}footer nav{display:flex;flex-wrap:wrap;gap:.2rem 1rem;margin:.6rem 0}',
  '.lang{margin:0;font:.9rem system-ui,"Hiragino Sans","Yu Gothic UI",sans-serif}',
  '@media print{header.top nav,.skip,footer nav{display:none}body{font-size:11pt}header.top,footer{background:none}}',
].join('\n');
/* The hash is of the exact text inside <style>, with the newline before and after it, as the browser hashes it. */
const STYLE_HASH = crypto.createHash('sha256').update('\n' + STYLE + '\n').digest('base64');

/* The logo: three waves crossed by one axis, drawn for Irenaxis. currentColor follows the page's accent. */
const LOGO_PATHS = '<path d="M8 24c4-4 8-4 12 0s8 4 12 0 8-4 12 0 8 4 12 0" /><path d="M8 34c4-4 8-4 12 0s8 4 12 0 8-4 12 0 8 4 12 0" /><path d="M8 44c4-4 8-4 12 0s8 4 12 0 8-4 12 0 8 4 12 0" /><path d="M32 8v48" />';
const logoSvg = (label) => `<svg viewBox="0 0 64 64" role="img" aria-label="${esc(label)}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">${LOGO_PATHS}</svg>`;
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#24505f"/><g fill="none" stroke="#f7f5f0" stroke-width="3.5" stroke-linecap="round">${LOGO_PATHS}</g></svg>\n`;

const NAV = [['record', '大谷恒の記録', 'The record'], ['sources', '史料の所在', 'Sources'], ['days', '手を合わせる日', 'Days'], ['news', 'お知らせ', 'News'], ['mission', '理念', 'Purpose'], ['constitution', '会則', 'Constitution'], ['report', '年次報告', 'Report']];
const FOOT = [['history', '沿革と名前', 'History'], ['statutes', '法令の本文', 'Statutes'], ['governance', '運営の決まり', 'Governance'], ['policy', '方針', 'Policy'], ['terms', '利用規約', 'Terms of Use'], ['privacy', '個人情報', 'Privacy'], ['takedown', '訂正と削除', 'Corrections and removal'], ['disclaimer', '免責事項', 'Disclaimer'], ['design', 'デザインと名前', 'Design and name'], ['automation', '自動で動く手順', 'What runs by itself'], ['changes', '変更の告知', 'Changes'], ['faq', 'よくある質問', 'FAQ'], ['accessibility', 'アクセシビリティ', 'Accessibility'], ['contact', '連絡先', 'Contact']];
const file = (n, l) => (l === 'ja' ? `${n}.ja.html` : `${n}.html`);
const url = (n, l) => SITE.baseUrl + (n === 'index' && l === 'en' ? '' : file(n, l));

const ST = JSON.parse(fs.readFileSync(path.join(ROOT, 'verification', 'statutes.json'), 'utf8'));
const STT = JSON.parse(fs.readFileSync(path.join(ROOT, 'verification', 'statutes-texts.json'), 'utf8'));
const NAMES = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'names.json'), 'utf8'));
const NEWS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'news.json'), 'utf8'));

/* JSON-LD for the top pages: an organization with its founder, as the pages say. No claim beyond them. */
function jsonld(lang) {
  const o = {
    '@context': 'https://schema.org', '@type': 'Organization', name: SITE.name, url: url('index', lang), logo: SITE.baseUrl + 'favicon.svg',
    description: lang === 'ja' ? SITE.subtitle.ja + 'を担う、運営者一人の市民団体（任意団体）。法人格なし。' : SITE.subtitle.en + '. A citizens\' group (an unincorporated association) run by one person, with no legal personality.',
    foundingDate: SITE.published || undefined, areaServed: undefined,
    founder: { '@type': 'Person', name: lang === 'ja' ? SITE.operatorJa : SITE.operator, sameAs: 'https://orcid.org/' + SITE.orcid },
    nonprofitStatus: undefined,
  };
  return '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>\n';
}

function page(name, lang, body) {
  const ja = lang === 'ja';
  const title = (/^<h1>(.*?)<\/h1>/.exec(body) || [, SITE.name])[1].replace(/<[^>]+>/g, '');
  const draft = SITE.published === null ? `<p class="draft">${ja ? '下書きです。まだ公開していません。' : 'A draft. Not yet published.'}</p>\n` : '';
  const desc = ja ? `${SITE.name}：${SITE.subtitle.ja}。運営者一人の市民団体（任意団体）です。` : `${SITE.name}: ${SITE.subtitle.en}. A citizens' group run by one person.`;
  const nav = NAV.map(([n, j, e]) => `<a href="./${file(n, lang)}"${n === name ? ' aria-current="page"' : ''}>${ja ? j : e}</a>`).join('');
  const foot = FOOT.map(([n, j, e]) => `<a href="./${file(n, lang)}">${ja ? j : e}</a>`).join('');
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'sha256-${STYLE_HASH}'; img-src 'self'; base-uri 'none'; form-action 'none'">
${SITE.published === null ? '<meta name="robots" content="noindex, nofollow">\n' : ''}<title>${title === SITE.name ? SITE.name + (ja ? '：' + SITE.subtitle.ja : ': ' + SITE.subtitle.en) : title + ' · ' + SITE.name}</title>
<meta name="description" content="${esc(desc)}">
${SITE.published ? `<link rel="canonical" href="${url(name, lang)}">\n` : ''}<link rel="alternate" hreflang="ja" href="./${file(name, 'ja')}">
<link rel="alternate" hreflang="en" href="./${file(name, 'en')}">
<link rel="alternate" type="application/atom+xml" title="${esc(SITE.name)}" href="./feed.xml">
<link rel="icon" href="./favicon.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url(name, lang)}">
<meta property="og:image" content="${SITE.baseUrl}og.png">
<style>
${STYLE}
</style>
${name === 'index' ? jsonld(lang) : ''}</head>
<body>
<a class="skip" href="#main">${ja ? '本文へ' : 'Skip to content'}</a>
<header class="top"><div class="wrap">
<a class="brand" href="./${file('index', lang)}">${logoSvg(SITE.name)}<span><b>${esc(SITE.name)}</b><small>${esc(SITE.subtitle[lang])}</small></span></a>
<p class="lang"><a href="./${file(name, ja ? 'en' : 'ja')}" hreflang="${ja ? 'en' : 'ja'}" lang="${ja ? 'en' : 'ja'}">${ja ? 'English' : '日本語'}</a></p>
<nav class="main" aria-label="${ja ? '主な頁' : 'Main pages'}">${nav}</nav>
</div></header>
<main class="wrap" id="main">
${draft}${body}
</main>
<footer><div class="wrap">
<p>${ja ? `運営：${esc(SITE.operatorJa || SITE.operator)}（<a href="https://orcid.org/${SITE.orcid}">ORCID ${SITE.orcid}</a>）。任意団体で、法人格はありません。金銭も寄付も受け取りません。` : `Run by ${esc(SITE.operator)} (<a href="https://orcid.org/${SITE.orcid}">ORCID ${SITE.orcid}</a>). An unincorporated association with no legal personality. It accepts no money and no donations.`}</p>
<nav aria-label="${ja ? '定めと記録' : 'Policies and records'}">${foot}</nav>
<p>${ja ? 'Claude Code（Anthropic）を使って書いています。開示であって推薦ではなく、Claude は著者ではありません。文は <a href="https://creativecommons.org/licenses/by/4.0/deed.ja">CC BY 4.0</a>、実装は MIT。クッキーも解析も使わず、ほかのサーバーから何も読み込みません。' : 'Written with Claude Code (Anthropic), as a disclosure, not an endorsement; Claude is not an author. Text <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, code MIT. No cookies, no analytics, and nothing loaded from other servers.'} <a href="https://github.com/cpsbvbng26-dotcom/irenaxis">${ja ? 'ソース' : 'Source'}</a></p>
<p>${ja ? '更新：不定期（史料を確かめるたびに加えます。頁と条文は毎週、機械で確かめています）。最終更新' : 'Updates: irregular (a record is added whenever it has been checked; the pages and the articles of law are checked by machine every week). Last updated'}${ja ? '：' : ': '}<time datetime="${SITE.updated}">${SITE.updated}</time></p>
</div></footer>
</body>
</html>
`;
}

/* Counts that the pages give, all computed here: the pages built, the confirmed entries in data/confirmed.json, the checks in
 * verification/check.js and the watched articles in verification/statutes.json. */
function counts() {
  const checks = (fs.readFileSync(path.join(ROOT, 'verification', 'check.js'), 'utf8').match(/^\s*ok\(/gm) || []).length;
  const statutes = JSON.parse(fs.readFileSync(path.join(ROOT, 'verification', 'statutes.json'), 'utf8')).statutes.length;
  const confirmed = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'confirmed.json'), 'utf8')).length;
  return { pageCount: SITE.pages.length * 2, checkCount: checks, statuteCount: statutes, confirmedCount: confirmed };
}

/* The box on the top pages: what the sources establish so far, from data/confirmed.json. */
function factBox(lang) {
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'confirmed.json'), 'utf8'));
  const ja = lang === 'ja';
  const items = c.map((x) => ja
    ? `<p>${esc(x.date.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1 年 $2 月 $3 日'))}発令の叙勲（${esc(x.source)}）：${esc(x.what)}（${esc(x.holder)}、${esc(x.ref)}。<a href="https://doi.org/${esc(x.doi)}">翻刻</a>）</p>`
    : `<p>The investiture promulgated on ${esc(new Date(x.date + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }))} (Naval Gazette, Internal Circulation Only, Extra Edition): a Lieutenant 大谷恒 with the Order of the Sacred Treasure, Fourth Class; that he is the great-grandfather rests so far only on the name (${esc(x.ref)}; <a href="https://doi.org/${esc(x.doi)}">transcription</a>)</p>`).join('');
  return `<div class="fact"><p><b>${ja ? `史料で確かめられていること（${c.length} 件）` : `What the sources establish (${c.length})`}</b></p>${items}<p>${ja ? 'ほかのことは、家の伝えと報道によるもので、まだ史料で確かめていません。' : 'Everything else comes from what the family hands down and from press reports, and is not yet confirmed.'}</p></div>`;
}

function newsLines(lang, n) {
  return NEWS.slice(0, n).map((x) => `- ${x.date}：[${x[lang]}](./${file(x.page, lang)})`.replace('：', lang === 'ja' ? '：' : ': ')).join('\n');
}

/* {{published}} becomes the day of publication, or, in a draft, words that say it is not yet set; {{news}} and {{newsLatest}}
 * become lists from data/news.json; the counts come from counts(). */
function fill(src, lang) {
  const day = SITE.published;
  const c = counts();
  return src.replace(/\{\{published\}\}/g, day ? (lang === 'ja' ? day + ' ' : day) : (lang === 'ja' ? '公開の日（まだ決めていません）' : 'the day of publication (not yet set)'))
    .replace(/\{\{news\}\}/g, newsLines(lang, NEWS.length)).replace(/\{\{newsLatest\}\}/g, newsLines(lang, 3))
    .replace(/\{\{(pageCount|checkCount|statuteCount|confirmedCount)\}\}/g, (m, k) => String(c[k]))
    .replace(/\{\{statutesRecorded\}\}/g, ST.recorded || '')
    .replace(/\{\{statutes\}\}/g, ST.statutes.map((e) => `## ${e.title} ${e.label}\n\n${STT[e.law_id + ':' + e.article + (e.items ? ':' + e.items.join(',') : '')]}\n\nhttps://laws.e-gov.go.jp/law/${e.law_id}`).join('\n\n'))
    .replace(/\{\{nameCount\}\}/g, String(NAMES.length)).replace(/\{\{names\}\}/g, NAMES.join(lang === 'ja' ? '、' : ', '))
    .replace(/\{\{fact\}\}/g, factBox(lang)).replace(/\{\{subtitle\}\}/g, `<p class="subtitle">${esc(SITE.subtitle[lang])}</p>`);
}

function feed() {
  const x = (s) => esc(s);
  return '<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">\n'
    + `<title>${x(SITE.name)}</title>\n<link href="${SITE.baseUrl}"/>\n<link rel="self" href="${SITE.baseUrl}feed.xml"/>\n<id>${SITE.baseUrl}</id>\n<updated>${(NEWS[0] || {}).date || SITE.updated}T00:00:00+09:00</updated>\n<author><name>${x(SITE.operator)}</name><uri>https://orcid.org/${SITE.orcid}</uri></author>\n`
    + NEWS.map((n, i) => `<entry><title>${x(n.en)}</title><link href="${url(n.page, 'en')}"/><id>${SITE.baseUrl}news.html#${n.date}-${NEWS.length - i}</id><updated>${n.date}T00:00:00+09:00</updated><summary>${x(n.ja)} / ${x(n.en)}</summary></entry>`).join('\n')
    + '\n</feed>\n';
}

function llms() {
  return `# ${SITE.name}\n\n> ${SITE.subtitle.en}. ${SITE.subtitle.ja}。A citizens' group (an unincorporated association) run by one person, ${SITE.operator} (https://orcid.org/${SITE.orcid}). No legal personality, no consultative status with the United Nations, no money and no donations. It accepts no testimonies or submissions from others.\n\n`
    + 'What the sources establish and what is handed down are written apart. One entry is confirmed from the sources so far. Where this file and a page differ, the page applies.\n\n## Pages\n\n'
    + SITE.pages.map((n) => `- [${n}](${url(n, 'en')}) / [${n} (ja)](${url(n, 'ja')})`).join('\n') + '\n';
}

function build() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  let n = 0;
  for (const name of SITE.pages) {
    for (const lang of ['ja', 'en']) {
      const src = fill(fs.readFileSync(path.join(ROOT, 'pages', `${name}.${lang}.md`), 'utf8'), lang);
      fs.writeFileSync(path.join(OUT, file(name, lang)), page(name, lang, md(src)));
      n++;
    }
  }
  /* The 404 page is served at any missing address, however deep, so its links are root-absolute. It names no canonical
   * address and no other language, is not indexed, and marks its English line as English. */
  const notFound = page('404', 'ja', md('# 頁が見つかりません\n\nこの頁はありません。[トップの頁](./index.ja.html)からたどれます。\n\nThis page does not exist. See [the top page](./index.html).'))
    .replace(/<link rel="(?:canonical|alternate)" hreflang="[^"]*" href="[^"]*">\n|<link rel="canonical" href="[^"]*">\n/g, '')
    .replace('<meta name="description"', '<meta name="robots" content="noindex">\n<meta name="description"')
    .replace(/(href|src)="\.\/404(?:\.ja)?\.html"/g, '$1="/index.html"')
    .replace(/(href|src)="\.\//g, '$1="/')
    .replace(/<meta property="og:url" content="[^"]*">\n/, '')
    .replace('<p>This page does not exist.', '<p lang="en">This page does not exist.');
  fs.writeFileSync(path.join(OUT, '404.html'), notFound);
  fs.writeFileSync(path.join(OUT, 'favicon.svg'), FAVICON);
  fs.copyFileSync(path.join(ROOT, 'static', 'og.png'), path.join(OUT, 'og.png'));
  fs.writeFileSync(path.join(OUT, 'feed.xml'), feed());
  /* The IndexNow key file: a random key, published on purpose, that shows search engines this site is the one asking. */
  if (SITE.indexnowKey) fs.writeFileSync(path.join(OUT, SITE.indexnowKey + '.txt'), SITE.indexnowKey + '\n');
  fs.writeFileSync(path.join(OUT, 'llms.txt'), llms());
  fs.writeFileSync(path.join(OUT, 'robots.txt'), SITE.published === null ? 'User-agent: *\nDisallow: /\n' : 'User-agent: *\nAllow: /\nSitemap: ' + SITE.baseUrl + 'sitemap.xml\n');
  if (SITE.published) {
    const urls = SITE.pages.flatMap((p) => ['en', 'ja'].map((l) => url(p, l)));
    fs.writeFileSync(path.join(OUT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + urls.map((u) => `<url><loc>${u}</loc><lastmod>${SITE.updated}</lastmod></url>`).join('\n') + '\n</urlset>\n');
  }
  return n;
}

if (require.main === module) console.log('wrote ' + build() + ' pages to ' + path.relative(process.cwd(), OUT));
module.exports = { md, inline, page, build, fill, counts, feed, llms, PALETTE, STYLE, STYLE_HASH, LOGO_PATHS, NAV, FOOT };
