'use strict';
/* Builds site/ from pages/*.{ja,en}.md and site.json. No dependencies.
 * The Markdown is a small subset: headings, paragraphs, lists, tables and links. Anything else is written as text.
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

const STYLE = [
  ':root{--bg:#f6f4ef;--fg:#1c2129;--muted:#58606c;--rule:#d6d1c4;--accent:#2b4f5e;color-scheme:light}',
  '@media (prefers-color-scheme:dark){:root{--bg:#13171c;--fg:#e4e0d6;--muted:#a2a8b2;--rule:#2d343d;--accent:#9cc4d2;color-scheme:dark}}',
  '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.7 Georgia,"Hiragino Mincho ProN","Yu Mincho",serif}',
  'a{color:var(--accent)}a:focus-visible{outline:3px solid var(--accent);outline-offset:2px}',
  '.wrap{max-width:44rem;margin:0 auto;padding:1.5rem max(16px,env(safe-area-inset-right,0px)) 4rem max(16px,env(safe-area-inset-left,0px))}',
  'header{border-bottom:1px solid var(--rule);margin-bottom:2rem}header .wrap{padding-bottom:1rem}',
  '.brand{font-size:1.5rem;letter-spacing:.05em;text-decoration:none;color:var(--fg)}.brand small{display:block;font-size:.85rem;color:var(--muted);letter-spacing:.04em}',
  '.draft{border-left:3px solid var(--accent);padding:.6rem 1rem;margin:0 0 1.5rem;font-size:.95rem}',
  'h1{font-size:1.8rem;font-weight:normal;line-height:1.3}h2{font-size:1.2rem;margin-top:2.2rem}',
  '.table{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.95rem}td,th{border-top:1px solid var(--rule);padding:.4rem .5rem .4rem 0;text-align:left;vertical-align:top}',
  'footer{border-top:1px solid var(--rule);margin-top:3rem;padding-top:1rem;color:var(--muted);font-size:.85rem}',
].join('\n');
const STYLE_HASH = crypto.createHash('sha256').update(STYLE).digest('base64');

function page(name, lang, body) {
  const ja = lang === 'ja';
  const file = (n, l) => (l === 'ja' ? `${n}.ja.html` : `${n}.html`);
  const title = (/^<h1>(.*?)<\/h1>/.exec(body) || [, SITE.name])[1].replace(/<[^>]+>/g, '');
  const draft = SITE.published === null
    ? `<p class="draft">${ja ? '下書きです。まだ公開していません。' : 'A draft. Not yet published.'}</p>\n`
    : '';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'sha256-${STYLE_HASH}'; base-uri 'none'; form-action 'none'">
${SITE.published === null ? '<meta name="robots" content="noindex, nofollow">\n' : ''}<title>${title === SITE.name ? SITE.name : title + ' · ' + SITE.name}</title>
${SITE.published ? `<link rel="canonical" href="${SITE.baseUrl}${name === 'index' && !ja ? '' : file(name, lang)}">\n` : ''}<link rel="alternate" hreflang="ja" href="./${file(name, 'ja')}">
<link rel="alternate" hreflang="en" href="./${file(name, 'en')}">
<style>
${STYLE}
</style>
</head>
<body>
<header><div class="wrap"><a class="brand" href="./${file('index', lang)}">${esc(SITE.name)}<small>${esc(SITE.subtitle[lang])}</small></a>
<p><a href="./${file(name, ja ? 'en' : 'ja')}" hreflang="${ja ? 'en' : 'ja'}">${ja ? 'English' : '日本語'}</a></p></div></header>
<main class="wrap">
${draft}${body}
</main>
<footer><div class="wrap">
<p>${ja ? `運営：${esc(SITE.operatorJa || SITE.operator)}（<a href="https://orcid.org/${SITE.orcid}">ORCID ${SITE.orcid}</a>）。任意団体で、法人格はありません。金銭も寄付も受け取りません。` : `Run by ${esc(SITE.operator)} (<a href="https://orcid.org/${SITE.orcid}">ORCID ${SITE.orcid}</a>). An unincorporated association with no legal personality. It accepts no money and no donations.`}</p>
<p>${ja ? 'Claude Code（Anthropic）を使って書いています。開示であって推薦ではなく、Claude は著者ではありません。文は CC BY 4.0、実装は MIT。' : 'Written with Claude Code (Anthropic), as a disclosure, not an endorsement; Claude is not an author. Text CC BY 4.0, code MIT.'}</p>
<p>${[['mission', '理念・声明', 'Statement of Purpose'], ['policy', '方針', 'Policy'], ['governance', '運営の決まり', 'Governance'], ['terms', '利用規約', 'Terms of Use'], ['privacy', '個人情報', 'Privacy'], ['takedown', '訂正と削除', 'Corrections and removal'], ['disclaimer', '免責事項', 'Disclaimer'], ['changes', '変更の告知', 'Changes'], ['contact', '連絡先', 'Contact']].map(([n, j, e]) => `<a href="./${file(n, lang)}">${ja ? j : e}</a>`).join(' · ')}</p>
<p>${ja ? '更新：不定期（史料を確かめるたびに加えます。頁と条文は毎週、機械で確かめています）。最終更新' : 'Updates: irregular (a record is added whenever it has been checked; the pages and the articles of law are checked by machine every week). Last updated'}${ja ? '：' : ': '}<time datetime="${SITE.updated}">${SITE.updated}</time></p>
</div></footer>
</body>
</html>
`;
}

/* {{published}} becomes the day of publication, or, in a draft, words that say it is not yet set. */
function fill(src, lang) {
  const day = SITE.published;
  return src.replace(/\{\{published\}\}/g, day ? (lang === 'ja' ? day + ' ' : day) : (lang === 'ja' ? '公開の日（まだ決めていません）' : 'the day of publication (not yet set)'));
}

function build() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  let n = 0;
  for (const name of SITE.pages) {
    for (const lang of ['ja', 'en']) {
      const src = fill(fs.readFileSync(path.join(ROOT, 'pages', `${name}.${lang}.md`), 'utf8'), lang);
      fs.writeFileSync(path.join(OUT, lang === 'ja' ? `${name}.ja.html` : `${name}.html`), page(name, lang, md(src)));
      n++;
    }
  }
  fs.writeFileSync(path.join(OUT, 'robots.txt'), SITE.published === null ? 'User-agent: *\nDisallow: /\n' : 'User-agent: *\nAllow: /\nSitemap: ' + SITE.baseUrl + 'sitemap.xml\n');
  if (SITE.published) {
    const urls = SITE.pages.flatMap((n) => ['en', 'ja'].map((l) => SITE.baseUrl + (n === 'index' && l === 'en' ? '' : (l === 'ja' ? n + '.ja.html' : n + '.html'))));
    fs.writeFileSync(path.join(OUT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + urls.map((u) => `<url><loc>${u}</loc><lastmod>${SITE.updated}</lastmod></url>`).join('\n') + '\n</urlset>\n');
  }
  return n;
}

if (require.main === module) console.log('wrote ' + build() + ' pages to ' + path.relative(process.cwd(), OUT));
module.exports = { md, inline, page, build, fill, STYLE, STYLE_HASH };
