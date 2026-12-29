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
const built = fs.readdirSync(path.join(ROOT, 'site')).filter((f) => f.endsWith('.html'));
ok('every page is written in Japanese and in English, and the build writes ' + SITE.pages.length * 2 + ' pages', built.length === SITE.pages.length * 2);

/* 2. Words that are not used. Self-titles (rule 6): 代表, 平和活動家, 著述家, and their English. A family member other than the
 * great-grandfather (曾祖父, who is dead; rule 10). Money. The association of the bereaved is not named (rule 19). The ship is written 愛国丸. */
const BANNED = [
  ['代表', /代表|Representative/],
  ['平和活動家', /平和活動家|peace activist/i],
  ['著述家', /著述家|\bwriter\b/i],
  ['家族の続柄', /[父母祖]方|母の|父の|(?<!曾)祖[父母]|叔父|叔母|伯父|伯母|兄|姉|弟|妹|mother|(?<!grand)father|(?<!great-)grand(father|mother)/i],
  ['遺族会の名', /遺族会|遺族連合会|War-Bereaved/i],
  ['旧字の艦名', /愛國丸/],
  ['寄付を募る', /寄付をお願い|ご寄付|donate\b|donation[s]? (are|is) welcome/i],
];
const bannedIn = (text) => BANNED.filter(([, re]) => re.test(text)).map(([w]) => w);
const found = bannedIn(all(pages));
const brokenBanned = BANNED.map(([w]) => w).filter((w, i) => bannedIn({ x: ['代表', '平和活動家', '著述家', '祖父', '遺族会', '愛國丸', 'ご寄付'][i] }.x).length === 0);
ok('no page uses a self-title, names a living relative or the association of the bereaved, writes 愛國丸 or asks for money (and each of 7 broken words is caught)', found.length === 0 && brokenBanned.length === 0, found.join(',') + ' / ' + brokenBanned.join(','));

/* 3. No image of a source (rule 11): no <img>, no image file, and no link to an image. */
const imgs = (html) => /<img\b|\.(png|jpe?g|gif|webp|tiff?)(["')\s]|$)/i.test(html);
const siteHtml = built.map((f) => read('site', f)).join('\n');
ok('the site has no image and links to none (and a broken copy is caught)', !imgs(siteHtml) && !fs.readdirSync(path.join(ROOT, 'site')).some((f) => /\.(png|jpe?g|gif|webp|tiff?)$/i.test(f)) && imgs(siteHtml + '<img src="x.png">'));

/* 4. The facts of the record, the same in both languages: one confirmed source, its date and reference code, and what is handed down. */
const factsOk = (ja, en) => ja.includes('1943 年 9 月 11 日の海軍公報') && ja.includes('C12070491000') && ja.includes('10.5281/zenodo.22055709') && ja.includes('史料ではまだ確かめていません')
  && en.includes('11 September 1943') && en.includes('C12070491000') && en.includes('10.5281/zenodo.22055709') && en.includes('No source has confirmed it yet')
  && (ja.match(/^- /gm) || []).length === (en.match(/^- /gm) || []).length;
ok('the record gives one confirmed source with its date, reference code and DOI, and keeps what is handed down apart, alike in both languages (and two broken copies are refused)',
  factsOk(pages['record.ja.md'], pages['record.en.md']) && !factsOk(pages['record.ja.md'].replace('C12070491000', 'C12070491001'), pages['record.en.md'])
  && !factsOk(pages['record.ja.md'], pages['record.en.md'].replace(/^- His final rank.*\n/m, '')));

/* 5. The three days, alike in both languages, and 17 February is the day of the raid, not the ceremony. */
const daysOk = (ja, en) => /2 月 17 日：トラック島空襲の日/.test(ja) && /春の戦没・殉職船員追悼式の日（観音崎）/.test(ja) && /8 月 15 日/.test(ja) && !/2 月 17 日[^\n]*観音崎/.test(ja)
  && /17 February: the day of the air raid on Truk/.test(en) && /spring memorial ceremony[^\n]*Kannonzaki/.test(en) && /15 August/.test(en)
  && (ja.split('\n## ')[0].match(/^- /gm) || []).length === 3 && (en.split('\n## ')[0].match(/^- /gm) || []).length === 3;
ok('the three days are the same in both languages, and 17 February is the raid, not the ceremony at Kannonzaki (and a broken copy is refused)',
  daysOk(pages['days.ja.md'], pages['days.en.md']) && !daysOk(pages['days.ja.md'].replace('2 月 17 日：トラック島空襲の日です。', '2 月 17 日：観音崎の追悼式です。'), pages['days.en.md']));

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
ok('no page has a form or a script, and every internal link resolves', !/<form\b|<script\b/i.test(siteHtml) && links.every((l) => fs.existsSync(path.join(ROOT, 'site', l))), links.filter((l) => !fs.existsSync(path.join(ROOT, 'site', l))).join(','));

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
  && en.includes('given without delay to a person') && en.includes('applies Japan\'s Act on the Protection of Personal Information in full') && en.includes('No email is given to a language model') && en.includes('no representative under Article 27') && en.includes('disclosed, corrected, no longer used or erased');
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

console.log('\n' + (fails.length ? `${pass} passed, ${fails.length} failed.\n` + fails.map((f) => '  - ' + f).join('\n') : `${pass} checks passed.`));
process.exit(fails.length ? 1 : 0);
