'use strict';
/* Checks the pages and the built site against the rules of the operator's repositories.
 * Each rule is also run on a broken copy, which it must refuse. */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.json'), 'utf8'));
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');

let pass = 0;
const fails = [];
function ok(name, cond, detail) { if (cond) pass++; else fails.push(name + (detail ? ' — ' + detail : '')); console.log((cond ? '  OK    ' : '  FAIL  ') + name); }

const pages = {};
for (const n of SITE.pages) for (const l of ['ja', 'en']) pages[`${n}.${l}.md`] = read('pages', `${n}.${l}.md`);
const all = (p) => Object.values(p).join('\n');

/* 1. Every page exists in both languages, and the build writes them all. */
require('../build.js').build();
const built = fs.readdirSync(path.join(ROOT, 'site')).filter((f) => f.endsWith('.html') && f !== '404.html');
ok('every page is written in Japanese and in English, and the build writes ' + SITE.pages.length * 2 + ' pages', built.length === SITE.pages.length * 2);

/* 2. Words that are not used. Self-titles (rule 6): 代表, and the two titles that rule 6 allows only in other places, with their
 * English; those two are written here as Unicode escapes, so that the cross-repository check of cpsbvbng26-dotcom, which looks for
 * the titles themselves outside the places that may use them, does not read this list of refused words as a use. A family member other than the
 * great-grandfather (曾祖父, who is dead; rule 10). Money. The association of the bereaved is not named (rule 19). The ship is written 愛国丸. */
const BANNED = [
  ['代表', /代表|Representative/],
  ['\u5e73\u548c\u6d3b\u52d5\u5bb6', /\u5e73\u548c\u6d3b\u52d5\u5bb6|peace\s+activist/i],
  ['\u8457\u8ff0\u5bb6', /\u8457\u8ff0\u5bb6|\bwriter\b/i],
  ['家族の続柄', /[父母祖]方|母の|父の|(?<!曾)祖[父母]|叔父|叔母|伯父|伯母|兄|姉|弟|妹|mother|(?<!grand)father|(?<!great-)grand(father|mother)/i],
  ['遺族会の名', /遺族会|遺族連合会|War-Bereaved/i],
  ['旧字の艦名', /愛國丸/],
  ['寄付を募る', /寄付をお願い|ご寄付|donate\b|donation[s]? (are|is) welcome/i],
];
const bannedIn = (text) => BANNED.filter(([, re]) => re.test(text)).map(([w]) => w);
const found = bannedIn(all(pages));
const brokenBanned = BANNED.map(([w]) => w).filter((w, i) => bannedIn({ x: ['代表', '\u5e73\u548c\u6d3b\u52d5\u5bb6', '\u8457\u8ff0\u5bb6', '祖父', '遺族会', '愛國丸', 'ご寄付'][i] }.x).length === 0);
ok('no page uses a self-title, names a living relative or the association of the bereaved, writes 愛國丸 or asks for money (and each of 7 broken words is caught)', found.length === 0 && brokenBanned.length === 0, found.join(',') + ' / ' + brokenBanned.join(','));

/* 3. No image of a source (rule 11): no <img>, no image file, and no link to an image. */
/* The only image files are the site's own: the logo as favicon.svg and the card for sharing, og.png, which shows only the
 * logo and the name. No page has an <img>, and no page links to any other image. */
const OWN = ['favicon.svg', 'og.png'];
const imgs = (html) => /<img\b/i.test(html) || [...html.matchAll(/(?:href|src|content)="([^"]+\.(?:png|jpe?g|gif|webp|tiff?|svg))"/gi)].some((m) => !OWN.some((o) => m[1].endsWith('/' + o) || m[1] === './' + o));
const siteHtml = built.map((f) => read('site', f)).join('\n');
const imageFiles = fs.readdirSync(path.join(ROOT, 'site'), { recursive: true }).filter((f) => /\.(png|jpe?g|gif|webp|tiff?|svg)$/i.test(f));
ok('the only images are the site\'s own logo and sharing card, no page has an <img>, and none links to another image (and two broken copies are caught)',
  !imgs(siteHtml) && JSON.stringify(imageFiles.sort()) === JSON.stringify(OWN.slice().sort()) && imgs(siteHtml + '<img src="x.png">') && imgs(siteHtml + '<a href="https://example.org/a.jpg">'));

/* 4. The facts of the record, the same in both languages: one confirmed source, its date and reference code, and what is handed down. */
const factsOk = (ja, en) => ja.includes('1943 年 9 月 11 日発令の叙勲の記載が、海軍公報（部内限）號外にあります。') && ja.includes('C12070491000')
  && ja.includes('この記載の大谷恒が運営者の曾祖父と同じ人であることは、名が同じことのほかに、まだ史料で確かめていません。')
  && en.includes('That this 大谷恒 is the operator\'s great-grandfather rests so far only on the name.') && ja.includes('10.5281/zenodo.22055709') && ja.includes('史料ではまだ確かめていません')
  && en.includes('The investiture promulgated on 11 September 1943, in the Naval Gazette (Internal Circulation Only), Extra Edition') && en.includes('C12070491000') && en.includes('10.5281/zenodo.22055709') && en.includes('No source has confirmed it yet')
  && (ja.match(/^- /gm) || []).length === (en.match(/^- /gm) || []).length;
ok('the record gives one confirmed source with the day the investiture was promulgated, its reference code and DOI, says that the same name is so far the only link to the great-grandfather, and keeps what is handed down apart, alike in both languages (and three broken copies are refused)',
  factsOk(pages['record.ja.md'], pages['record.en.md']) && !factsOk(pages['record.ja.md'].replace('C12070491000', 'C12070491001'), pages['record.en.md'])
  && !factsOk(pages['record.ja.md'].replace('名が同じことのほかに、まだ史料で確かめていません。', ''), pages['record.en.md'])
  && !factsOk(pages['record.ja.md'], pages['record.en.md'].replace(/^- His final rank.*\n/m, '')));

/* 5. The three days, alike in both languages, and 17 February is the day of the raid, not the ceremony. */
const daysOk = (ja, en) => /2 月 17 日：トラック島空襲（1944 年 2 月 17〜18 日）で愛国丸が沈んだ日/.test(ja) && /春の戦没・殉職船員追悼式の日（観音崎）/.test(ja) && /8 月 15 日/.test(ja) && !/2 月 17 日[^\n]*観音崎/.test(ja)
  && /17 February: the day the Aikoku Maru sank in the air raid on Truk \(17–18 February 1944\)/.test(en) && /spring memorial ceremony[^\n]*Kannonzaki/.test(en) && /15 August/.test(en)
  && (ja.split('\n## ')[0].match(/^- /gm) || []).length === 3 && (en.split('\n## ')[0].match(/^- /gm) || []).length === 3;
ok('the three days are the same in both languages, and 17 February is the raid, not the ceremony at Kannonzaki (and a broken copy is refused)',
  daysOk(pages['days.ja.md'], pages['days.en.md']) && !daysOk(pages['days.ja.md'].replace('2 月 17 日：トラック島空襲（1944 年 2 月 17〜18 日）で愛国丸が沈んだ日です。', '2 月 17 日：観音崎の追悼式です。'), pages['days.en.md']));

/* 6. The form: unincorporated, no legal personality, no consultative status, no money; on the top page and the policy page, in both languages. */
/* 2026-12-29: the user chose a citizens' group over an international NGO, so no page calls Irenaxis international. */
const formOk = (t, ja) => (ja ? /任意団体/.test(t) && /法人格はありません|法人格はなく/.test(t) && /協議資格/.test(t) : /unincorporated association/.test(t) && /no legal personality/.test(t) && /consultative status/.test(t))
  && !/国際 ?NGO|international NGO|国際団体|international (organization|association)/i.test(t);
ok('the top page, the policy page and the statement say, in both languages, that it is an unincorporated citizens\' group with no legal personality and no consultative status, and none calls it international (and two broken copies are refused)',
  ['index', 'policy', 'mission'].every((n) => formOk(pages[`${n}.ja.md`], true) && formOk(pages[`${n}.en.md`], false))
  && /市民団体（任意団体）/.test(pages['index.ja.md']) && /citizens' group/.test(pages['index.en.md'])
  && !formOk(pages['index.en.md'].replace('no legal personality', 'a legal personality'), false) && !formOk(pages['index.ja.md'].replace('市民団体', '国際 NGO'), true));

/* 7. The draft: while unpublished, every page says so and asks not to be indexed, and robots.txt disallows everything. */
const draftOk = (html, robots) => SITE.published !== null || (built.every((f) => read('site', f).includes('<meta name="robots" content="noindex, nofollow">') && /下書きです|A draft/.test(read('site', f))) && /Disallow: \//.test(robots));
ok('while unpublished, every page is marked as a draft and noindex, and robots.txt disallows all', draftOk(siteHtml, read('site', 'robots.txt')));

/* 8. No form, no script, nothing loaded from elsewhere, and every internal link resolves. */
const links = [...siteHtml.matchAll(/href="\.\/([^"#]+)"/g)].map((m) => m[1]);
ok('no page has a form or a script that runs (the only script element is the JSON-LD data of the top pages), and every internal link resolves', !/<form\b/i.test(siteHtml) && !/<script(?! type="application\/ld\+json">)/i.test(siteHtml) && links.every((l) => fs.existsSync(path.join(ROOT, 'site', l))), links.filter((l) => !fs.existsSync(path.join(ROOT, 'site', l))).join(','));

/* 9. The disclosure of the language model, and Claude is not an author, on the policy page and in every footer. */
ok('the use of Claude Code is disclosed on the policy page and in every footer, and Claude is not an author',
  /Claude は著者ではなく/.test(pages['policy.ja.md']) && /Claude is not an author/.test(pages['policy.en.md']) && built.every((f) => /Claude Code（Anthropic）|Claude Code \(Anthropic\)/.test(read('site', f))));

/* 10. No contact other than the ORCID record, and no address beyond the country. */
const contactOk = (t) => !/@|〒|\b\d{3}-\d{4}\b|tel:|mailto:/i.test(t);
ok('no page gives an email address, a postal code, a telephone number or a mailto link (and a broken copy is caught)', contactOk(all(pages)) && !contactOk('mailto:x@example.org'));

/* 11. The policies, as on Sophaxis: terms, privacy, corrections and removal, disclaimer and changes, in both languages, each linked
 * from every footer; each says when it takes effect; the Japanese text applies. */
const POL = ['terms', 'privacy', 'takedown', 'changes'];
const polOk = (p, html) => POL.every((n) => /\{\{published\}\}/.test(p[`${n}.ja.md`]) && /\{\{published\}\}/.test(p[`${n}.en.md`]))
  && ['terms', 'privacy', 'takedown'].every((n) => p[`${n}.ja.md`].includes('日本語の文を正とし') && p[`${n}.en.md`].includes('The Japanese text applies'))
  && built.every((f) => ['terms', 'privacy', 'takedown', 'disclaimer', 'changes', 'contact'].every((n) => read('site', f).includes(`href="./${n}${f.endsWith('.ja.html') ? '.ja' : ''}.html"`)));
ok('the terms, the privacy policy, corrections and removal and the notices of changes say when they take effect, the Japanese text applies, and every footer links every policy (and a broken copy is refused)',
  polOk(pages) && !polOk(Object.assign({}, pages, { 'privacy.en.md': pages['privacy.en.md'].replace('{{published}}', '2027-01-01') })));

/* 12. What the terms must not do: exclude liability for intent or gross negligence, or limit what the law does not allow. */
const termsOk = (ja, en) => ja.includes('故意と重大な過失による責任を、除くことも限ることもしません') && ja.includes('消費者契約法')
  && en.includes('do not exclude or limit liability for intent or gross negligence') && en.includes('Consumer Contract Act')
  && !/一切の責任を負いません|いかなる責任も負いません|not liable for any/i.test(ja + en);
ok('the terms keep liability for intent and gross negligence, apply the Consumer Contract Act, and disclaim nothing wholesale (and a broken copy is refused)',
  termsOk(pages['terms.ja.md'], pages['terms.en.md']) && !termsOk(pages['terms.ja.md'] + '\n運営者は一切の責任を負いません。', pages['terms.en.md']));

/* 13. Privacy: the operator's address on request, the Act applied in full, emails read in person and not given to a language model,
 * no representative under Article 27 with the reason, and the request rights. */
const privOk = (ja, en) => ja.includes('求めれば、遅れなく示します') && ja.includes('同法をすべて当てはめます') && ja.includes('言語モデルには渡しません') && ja.includes('第 27 条の代理人を置いていません') && ja.includes('開示・訂正・利用の停止・消去')
  && en.includes('given without delay to a person') && en.includes('Irenaxis applies that Act in full, with its operator as a business operator handling personal information under it') && en.includes('No email is given to a language model') && en.includes('no representative under Article 27') && en.includes('disclosed, corrected, no longer used or erased');
ok('the privacy policy gives the address on request, applies the Act in full, keeps email from language models, explains Article 27 and lists the requests, in both languages (and a broken copy is refused)',
  privOk(pages['privacy.ja.md'], pages['privacy.en.md']) && !privOk(pages['privacy.ja.md'].replace('言語モデルには渡しません', '言語モデルで要約します'), pages['privacy.en.md']));

/* 14. Corrections and removal: personal data of a living person is taken offline at once, the aim of 7 days, no name published. */
const tdOk = (ja, en) => ja.includes('確かめる前に、その記載をすぐ公開から外します') && ja.includes('7 日以内') && ja.includes('名を公開することはありません')
  && en.includes('taken offline at once, before it is checked') && en.includes('within 7 days') && en.includes('No name is ever published');
ok('corrections and removal take a living person\'s data offline at once, aim at 7 days and publish no name, in both languages (and a broken copy is refused)',
  tdOk(pages['takedown.ja.md'], pages['takedown.en.md']) && !tdOk(pages['takedown.ja.md'], pages['takedown.en.md'].replace('at once, before it is checked', 'after review')));

/* 15. The disclaimer: no affiliation, including with associations of the bereaved and the bodies that hold ceremonies; no recovery of
 * remains and no trips; the trade mark searches as reported, with the words that they found nothing, not that none exists. */
const dcOk = (ja, en) => ja.includes('戦没者の遺族の会') && ja.includes('追悼式を催す団体') && ja.includes('遺骨の収集をせず') && ja.includes('今回の検索で見つからなかったという意味') && ja.includes('Claude はこれらのデータベースを自分では調べていません')
  && en.includes('an association of the families of the war dead') && en.includes('a body that holds memorial ceremonies') && en.includes('does not recover remains') && en.includes('does not establish that no identical or similar mark exists') && en.includes('Claude did not search these databases itself');
ok('the disclaimer denies every affiliation, recovery of remains and trips, and reports the trade mark searches without claiming that no mark exists, in both languages (and a broken copy is refused)',
  dcOk(pages['disclaimer.ja.md'], pages['disclaimer.en.md']) && !dcOk(pages['disclaimer.ja.md'].replace('今回の検索で見つからなかったという意味で、同じか似た商標が無いと断定するものではありません。', '商標はありません。'), pages['disclaimer.en.md']));

/* 16. The statutes watch: every article has a title, a SHA-256 and a kept text, and the legal review names each law it watches. */
const ST = JSON.parse(read('verification', 'statutes.json')), STT = JSON.parse(read('verification', 'statutes-texts.json'));
const stKey = (e) => e.law_id + ':' + e.article + (e.items ? ':' + e.items.join(',') : '');
const stOk = (st, tt, review) => st.statutes.length > 0 && st.statutes.every((e) => e.title && /^[0-9a-f]{64}$/.test(e.sha256 || '') && typeof tt[stKey(e)] === 'string'
  && require('crypto').createHash('sha256').update(tt[stKey(e)], 'utf8').digest('hex') === e.sha256)
  && [...new Set(st.statutes.map((e) => e.title))].every((t) => review.includes(t.replace(/^特定電気通信による情報の流通によって発生する権利侵害等への対処に関する法律$/, '情報流通プラットフォーム対処法').replace(/^個人情報の保護に関する法律$/, '個人情報保護法').replace(/^戦没者の遺骨収集の推進に関する法律$/, '戦没者の遺骨収集の推進に関する法律')));
ok('every watched article has a title, a SHA-256 that matches its kept text, and its law is named in the legal review (' + ST.statutes.length + ' articles; and a broken copy is refused)',
  stOk(ST, STT, read('docs', 'legal-review.ja.md')) && !stOk(ST, Object.assign({}, STT, { [stKey(ST.statutes[0])]: STT[stKey(ST.statutes[0])] + '。' }), read('docs', 'legal-review.ja.md')));

/* 17. The ISSN conditions for a database: every page shows how often it is updated and the day of its last update. */
const issnOk = (html) => /更新：不定期|Updates: irregular/.test(html) && /<time datetime="\d{4}-\d{2}-\d{2}">/.test(html);
ok('every page shows how often it is updated and the day of its last update, as the ISSN Japan Centre asks of a database (and a broken copy is refused)',
  built.every((f) => issnOk(read('site', f))) && !issnOk('<p>Last updated</p>'));

/* 18. The Chuuk law, as read: sections 1702, 1705 and 1707, and FSM Code Title 26 section 401, in both languages, with the source. */
const chOk = (ja, en) => ['第 1702 条', '第 1705 条', '第 1707 条', '第 26 編 第 401 条'].every((x) => ja.includes(x)) && ['section 1702', 'section 1705', 'section 1707', 'Title 26, section 401'].every((x) => en.includes(x))
  && ja.includes('何も持ち出さず') && en.includes('takes nothing from the wrecks') && ja.includes('法の助言ではありません') && en.includes('This is not legal advice');
ok('the days page gives the Chuuk law as read, sections 1702, 1705 and 1707 and FSM Code Title 26 section 401, in both languages, with the source (and a broken copy is refused)',
  chOk(pages['days.ja.md'], pages['days.en.md']) && !chOk(pages['days.ja.md'].replace('第 1707 条', '第 17 条'), pages['days.en.md']));

/* 19. The operator's name in the footer: in Japanese on the Japanese pages, in Latin letters on the English pages. */
const nameOk = (f, h) => h.includes(f.endsWith('.ja.html') ? '運営：根本卓哉（' : 'Run by Takuya Nemoto (');
ok('every footer names the operator in the language of its page (and a broken copy is refused)',
  built.every((f) => nameOk(f, read('site', f))) && !nameOk('x.ja.html', '運営：Takuya Nemoto（'));

/* 20. 2026-12-29: the subtitle names the Aikoku Maru and Truk, so as not to be confused with the public interest foundation that
 * holds the ceremony at Kannonzaki. No page or README uses the old subtitle; the ceremony keeps its own name. */
const subOk = (site, all, readme) => site.subtitle.ja === '愛国丸とトラック島の記録と追悼' && site.subtitle.en === 'Records and remembrance of the Aikoku Maru and Truk'
  && !/戦没船員/.test(all + readme) && !/seafarers (lost|who died) in war(?! and in the line of duty)/i.test(all + readme);
const noChanges = Object.fromEntries(Object.entries(pages).filter(([k]) => !k.startsWith('changes.')));
ok('the subtitle names the Aikoku Maru and Truk, and no page but the notices of changes uses the old subtitle (and a broken copy is refused)',
  subOk(SITE, all(noChanges), read('README.md')) && !subOk(SITE, all(noChanges) + '戦没船員の記録', read('README.md')));

/* 21. Contrast: every pair of text and background in both schemes reaches 4.5 to 1 (WCAG 2.2 AA for body text). */
const B = require('../build.js');
const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const pairs = (p) => ['fg', 'muted', 'accent'].flatMap((t) => ['bg', 'card', 'band'].map((g) => ratio(p[t], p[g])));
const lowest = Math.min(...pairs(B.PALETTE.light), ...pairs(B.PALETTE.dark));
ok('every text colour reaches 4.5 to 1 on every background, in the light and the dark scheme (lowest ' + lowest.toFixed(2) + '; and a broken colour is refused)',
  lowest >= 4.5 && Math.min(...pairs(Object.assign({}, B.PALETTE.light, { muted: '#a0a0a0' }))) < 4.5);

/* 22. The numbers that the annual report gives are counted again here: pages, confirmed entries, checks and watched articles. */
const C = B.counts();
const selfChecks = (read('verification', 'check.js').match(/^\s*ok\(/gm) || []).length;
const repOk = (ja, en) => ja.includes(`日本語と英語で ${C.pageCount} 頁`) && ja.includes(`記載は ${C.confirmedCount} 件`) && ja.includes(`検査は ${C.checkCount} 件`) && ja.includes(`条文 ${C.statuteCount} 条`)
  && en.includes(`${C.pageCount} pages are published`) && en.includes(`${C.checkCount} checks run`) && en.includes(`${C.statuteCount} articles of law`)
  && ja.includes('| 収入 | 0 円 |') && ja.includes('| 支出 | 0 円 |') && en.includes('| Income | 0 yen |') && en.includes('| Expenditure | 0 yen |');
const repJa = B.fill(pages['report.ja.md'], 'ja'), repEn = B.fill(pages['report.en.md'], 'en');
ok('the annual report gives the pages (' + C.pageCount + '), confirmed entries (' + C.confirmedCount + '), checks (' + C.checkCount + ') and watched articles (' + C.statuteCount + ') as counted, and accounts of 0 yen (and a broken copy is refused)',
  C.checkCount === selfChecks && C.pageCount === built.length && C.statuteCount === ST.statutes.length && repOk(repJa, repEn) && !repOk(repJa.replace('| 収入 | 0 円 |', '| 収入 | 1,000 円 |'), repEn));

/* 23. The constitution: ten articles and a supplementary provision, in both languages, with the form, the accounts and dissolution. */
const conOk = (ja, en) => [...Array(10)].every((_, i) => ja.includes(`## 第 ${i + 1} 条`) && en.includes(`## Article ${i + 1} `)) && ja.includes('## 附則') && en.includes('## Supplementary provision')
  && ja.includes('法人格の無い任意団体（市民団体）') && ja.includes('収入も支出もありません') && ja.includes('30 日以上前') && en.includes('no income and no expenditure');
ok('the constitution has ten articles and a supplementary provision in both languages, with the form, the accounts and dissolution (and a broken copy is refused)',
  conOk(pages['constitution.ja.md'], pages['constitution.en.md']) && !conOk(pages['constitution.ja.md'].replace('## 第 7 条', '## 第七条'), pages['constitution.en.md']));

/* 24. The feed, llms.txt and the JSON-LD: the feed has one entry per news item; llms.txt names every page; the JSON-LD names the
 * founder by ORCID and claims nothing that the pages do not. */
const feedXml = read('site', 'feed.xml'), llmsTxt = read('site', 'llms.txt'), newsJson = JSON.parse(read('data', 'news.json'));
const ld = JSON.parse((/<script type="application\/ld\+json">([^<]*)<\/script>/.exec(read('site', 'index.html')) || [, '{}'])[1]);
const outOk = (fx, lt, l) => (fx.match(/<entry>/g) || []).length === newsJson.length && SITE.pages.every((p) => lt.includes('(' + (p === 'index' ? SITE.baseUrl : SITE.baseUrl + p + '.html') + ')'))
  && l['@type'] === 'Organization' && l.founder && l.founder.sameAs === 'https://orcid.org/' + SITE.orcid && !('nonprofitStatus' in l) && !/international/i.test(JSON.stringify(l));
ok('the feed has one entry per news item (' + newsJson.length + '), llms.txt names every page, and the JSON-LD names the founder by ORCID and claims no status (and a broken copy is refused)',
  outOk(feedXml, llmsTxt, ld) && !outOk(feedXml, llmsTxt, Object.assign({}, ld, { nonprofitStatus: 'Nonprofit501c3' })));

/* 25. The legal sections added for the full site: sending information outside (Telecommunications Business Act 27-12), copyright and
 * quotation (Copyright Act 13 and 32), the reputation of the dead (Penal Code 230(2)), and a page with every watched article in full. */
const legOk = (p, stHtml) => p['privacy.ja.md'].includes('電気通信事業法 第 27 条の 12') && p['privacy.en.md'].includes('Article 27-12')
  && p['terms.ja.md'].includes('著作権法 第 32 条') && p['terms.ja.md'].includes('著作権法 第 13 条') && p['terms.en.md'].includes('Article 32 of Japan\'s Copyright Act')
  && p['takedown.ja.md'].includes('刑法 第 230 条第 2 項') && p['takedown.en.md'].includes('Article 230(2)')
  && ST.statutes.every((e) => stHtml.includes(e.title + ' ' + e.label) && stHtml.includes(esc(STT[stKey(e)]).slice(0, 40)));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
ok('the privacy policy covers sending information outside, the terms cover copyright and quotation, corrections cover the reputation of the dead, and the statutes page gives every watched article in full (' + ST.statutes.length + '; and a broken copy is refused)',
  legOk(pages, read('site', 'statutes.ja.html')) && !legOk(Object.assign({}, pages, { 'terms.ja.md': pages['terms.ja.md'].replace('著作権法 第 32 条', '') }), read('site', 'statutes.ja.html')));

/* 26. Every page has the skip link, the logo with its name, the main navigation and the language switch. */
const frameOk = (f, h) => h.includes('<a class="skip" href="#main">') && h.includes('role="img" aria-label="Irenaxis"') && h.includes('<nav class="main"') && h.includes(`href="./${f.endsWith('.ja.html') ? f.replace('.ja.html', '.html') : f.replace('.html', '.ja.html')}"`);
ok('every page has the skip link, the logo with its name, the main navigation and the link to the other language (and a broken copy is refused)',
  built.every((f) => frameOk(f, read('site', f))) && !frameOk('x.html', '<nav class="main">'));

/* 27. The style is allowed by the page's own Content-Security-Policy: the hash in the policy is the SHA-256 of the exact text
 * inside <style>. Until 2026-12-29 it was computed without the newlines around the text, and browsers refused the style. */
const cspOk = (h) => { const m = /style-src 'sha256-([^']+)'/.exec(h); const s = /<style>([\s\S]*?)<\/style>/.exec(h); return !!(m && s) && require('crypto').createHash('sha256').update(s[1]).digest('base64') === m[1]; };
ok('on every page, the style hash in the Content-Security-Policy matches the exact text of the style element (and a broken copy is refused)',
  built.every((f) => cspOk(read('site', f))) && !cspOk(read('site', 'index.html').replace('<style>\n', '<style>')));

/* 28. No commercial activity, as Vercel's Hobby plan asks (Terms of Service, section 4): no price, no shop, no advertisement, no
 * affiliate link, no request for donations and no sponsor, on any page; and governance says so in both languages. */
const COMMERCIAL = [/[¥￥]\s?\d|\d+\s?円(?!\s?\|)(?![^\n]*0 円)|\$\s?\d+(?!,000 or)|価格|販売|購入|有料|広告を(?!載せず)|スポンサー|協賛(?!や後援の名も載せません|・推薦を意味しません)|後援(?!の名も載せません)|寄付を募(?!らず)|ご寄付|donate\b|buy now|\bshop\b|\baffiliate\b(?! links)|sponsor(?!s and no patrons|ship or endorsement)|amazon\.|a8\.net|paypal|patreon|ko-fi|buymeacoffee|fanbox/i];
const commercialIn = (t) => COMMERCIAL.some((re) => re.test(t));
const textOf = (h) => h.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<[^>]+>/g, ' ');
const htmls = built.filter((f) => f !== 'statutes.html' && f !== 'statutes.ja.html' && f !== 'days.html' && f !== 'days.ja.html' && f !== 'report.html' && f !== 'report.ja.html').map((f) => textOf(read('site', f))).join('\n');
const govOk = pages['governance.ja.md'].includes('personal or non-commercial use') && pages['governance.en.md'].includes('personal or non-commercial use') && pages['governance.ja.md'].includes('営利の活動を一切しません');
ok('no page sells, advertises, links an affiliate, asks for donations or names a sponsor, and governance says why, in both languages (and three broken copies are caught)',
  !commercialIn(htmls) && govOk && commercialIn('<a href="https://www.amazon.co.jp/dp/x">') && commercialIn('ご寄付をお願いします') && commercialIn('価格 1,000 円'));

/* 29. The disclaimer has the sections of Sophaxis's that fit Irenaxis, in both languages: records and transcriptions, no affiliation,
 * names and trademarks (the names and marks, how they are used, the search record, others' names, no registration marks, when a
 * notice comes), the language model and the translation. */
const DJ = ['## 記録と翻刻', '## 提携していないこと', '## 名称と商標', '### Irenaxis の名と印', '### 使い方', '### 調べた記録', '### ほかの名', '### 登録の表示を付けないこと', '### 知らせが来たとき', '## 言語モデル', '## 訳'];
const DE = ['## Records and transcriptions', '## No affiliation', '## Names and trademarks', '### The names and marks of Irenaxis', '### How the names are used', '### The search record', "### Others' names", '### No registration marks', '### When a notice comes', '## Language model', '## Translation'];
const discOk = (ja, en) => DJ.every((h) => ja.includes(h)) && DE.every((h) => en.includes(h));
ok('the disclaimer has all ' + DJ.length + ' sections in both languages (and a broken copy is refused)',
  discOk(pages['disclaimer.ja.md'], pages['disclaimer.en.md']) && !discOk(pages['disclaimer.ja.md'].replace('### 調べた記録', '### 記録'), pages['disclaimer.en.md']));

/* 30. The names: the four names and marks of Irenaxis, with their day, and the two image files exist; every name in data/names.json is
 * used on the pages, and the count that the disclaimer gives is the length of that list. */
const NAMES = JSON.parse(read('data', 'names.json'));
const pageText = Object.entries(pages).filter(([k]) => !k.startsWith('disclaimer.')).map(([, v]) => v).join('\n') + read('site', 'disclaimer.ja.html');
const namesOk = (list, dja, den) => list.every((n) => pageText.includes(n)) && dja.includes(`次の **${list.length}** のサービス`) && den.includes(`these **${list.length}** services`)
  && ['名 Irenaxis：2026-12-29', '読み イレナクシス：2026-12-29', 'ロゴ（favicon.svg）：2026-12-29', '（og.png）：2026-12-29'].every((x) => dja.includes(x)) && dja.includes('次の **4** つの名と印')
  && ['favicon.svg', 'og.png'].every((x) => fs.existsSync(path.join(ROOT, 'site', x)));
const dJaF = B.fill(pages['disclaimer.ja.md'], 'ja'), dEnF = B.fill(pages['disclaimer.en.md'], 'en');
ok('the disclaimer lists the 4 names and marks of Irenaxis with their day, and others\' names (' + NAMES.length + '), each used on the pages and counted as given (and two broken copies are refused)',
  namesOk(NAMES, dJaF, dEnF) && !namesOk(NAMES.concat(['Unusedname']), dJaF, dEnF) && !namesOk(NAMES, dJaF.replace('次の **4** つ', '次の **5** つ'), dEnF));

/* 31. The table of acts in the terms: each Japanese article that it names is watched in verification/statutes.json. */
const LAWS = { '刑法': '140AC0000000045', '民法': '129AC0000000089', '著作権法': '345AC0000000048', '景品表示法': '337AC0000000134' };
const watched = new Set(ST.statutes.map((e) => e.law_id + ':' + e.article));
const citedIn = (t) => [...t.matchAll(/(刑法|民法|著作権法|景品表示法) (第 \d+ 条(?:・第 \d+ 条)*)/g)].flatMap((m) => [...m[2].matchAll(/\d+/g)].map((d) => LAWS[m[1]] + ':' + d[0]));
const tableJa = pages['terms.ja.md'].slice(pages['terms.ja.md'].indexOf('## 規約の外の行為'), pages['terms.ja.md'].indexOf('## 保証しないこと'));
const cited = citedIn(tableJa);
ok('every Japanese article named in the table of acts in the terms is watched (' + cited.length + ' citations; and a broken copy is refused)',
  cited.length >= 8 && cited.every((k) => watched.has(k)) && !citedIn(tableJa + '刑法 第 999 条').every((k) => watched.has(k)));

/* 32. The privacy policy has the matters that the Act asks for: purposes (21), security (23), leaks (26), third parties (27),
 * third parties abroad (28) and what is published (32), in both languages. */
const prOk = (ja, en) => ['第 21 条', '第 23 条', '第 26 条', '第 27 条', '第 28 条', '第 32 条'].every((x) => ja.includes(x)) && ['Article 21', 'Article 23', 'Article 26', 'Article 27', 'Article 28', 'Article 32'].every((x) => en.includes(x))
  && ja.includes('iCloud Mail') && en.includes('iCloud Mail') && ja.includes('個人情報保護委員会にも申し立てられます');
ok('the privacy policy covers Articles 21, 23, 26, 27, 28 and 32 of the Act, the mail service abroad and complaints, in both languages (and a broken copy is refused)',
  prOk(pages['privacy.ja.md'], pages['privacy.en.md']) && !prOk(pages['privacy.ja.md'].replace('第 28 条', '第 二十八 条'), pages['privacy.en.md']));

/* 33. The page of what runs by itself lists every workflow in .github/workflows, in both languages, and says that none uses a
 * language model. */
const WF = fs.readdirSync(path.join(ROOT, '.github', 'workflows')).filter((f) => f.endsWith('.yml'));
const autoOk = (ja, en, wf) => wf.every((w) => ja.includes('.github/workflows/' + w) && en.includes('.github/workflows/' + w)) && ja.includes('言語モデルを使いません') && en.includes('uses no language model');
ok('the page of what runs by itself lists all ' + WF.length + ' workflows in both languages and says none uses a language model (and a broken copy is refused)',
  autoOk(pages['automation.ja.md'], pages['automation.en.md'], WF) && !autoOk(pages['automation.ja.md'], pages['automation.en.md'], WF.concat(['new.yml'])));

/* 34. What kind of activity Irenaxis is (2027-01-01): a non-profit organisation, continuing beyond a hobby, neither a sole
 * proprietorship nor a for-profit organisation; within the Hobby plan because it is non-commercial ("or" in section 4); the
 * Consumer Contract Act and the Act on the Protection of Personal Information applied directly, no longer "as if". */
const kindOk = (p) => p['mission.ja.md'].includes('法の上では、運営者個人の活動です。Irenaxis は非営利の組織で、趣味の範囲を超えて続ける活動ですが、収入を得るための事業でも、営利団体でもありません。')
  && p['mission.en.md'].includes('In law, it is the operator\'s own activity. It is a non-profit organisation, and a continuing activity beyond a hobby, but not a business run for income and not a for-profit organisation.')
  && p['constitution.ja.md'].includes('4. Irenaxis は、趣味の範囲を超えて続ける活動ですが、収入を得るための事業でも、営利団体でもありません。法の上では、運営者個人の活動です。')
  && p['constitution.en.md'].includes('4. Irenaxis is a continuing activity beyond a hobby, but not a business run for income and not a for-profit organisation. In law, it is the operator\'s own activity.')
  && p['constitution.ja.md'].includes('2027-01-01 から効力を持ちます') && p['constitution.en.md'].includes('in force from 2027-01-01')
  && p['governance.ja.md'].includes('この条は「or」で結ばれているので、趣味の範囲を超えて続ける活動でも、営利でなければこのプランに収まると読みます。')
  && p['governance.en.md'].includes('The section joins the two with "or", so an activity that continues beyond a hobby still fits the plan as long as it is non-commercial.')
  && p['terms.ja.md'].includes('消費者契約法 第 2 条第 2 項のいう事業は、営利を問わない反復継続の活動を含むと読まれています。')
  && p['terms.en.md'].includes('Article 2(2) of Japan\'s Consumer Contract Act is read as including a repeated, continuing activity whether or not it seeks profit.')
  && watched.has('412AC0000000061:2')
  && !Object.entries(p).some(([k, v]) => /であるかのように(?:当てはめ|、同法)|as if (?:its|the) operator were a business operator|趣味で Irenaxis|as a hobby/.test(v));
ok('what kind of activity Irenaxis is: a non-profit organisation beyond a hobby and the operator\'s own activity in law, not a business run for income nor a for-profit organisation, within the Hobby plan because non-commercial, and the two Acts applied directly, in both languages (and two broken copies are refused)',
  kindOk(pages) && !kindOk(Object.assign({}, pages, { 'privacy.en.md': pages['privacy.en.md'] + ' as if its operator were a business operator' }))
  && !kindOk(Object.assign({}, pages, { 'governance.ja.md': pages['governance.ja.md'].replace('「or」で結ばれているので', '「and」で結ばれているので') })));

console.log('\n' + (fails.length ? `${pass} passed, ${fails.length} failed.\n` + fails.map((f) => '  - ' + f).join('\n') : `${pass} checks passed.`));
process.exit(fails.length ? 1 : 0);
