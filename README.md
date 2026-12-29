# Irenaxis

愛国丸とトラック島の記録と追悼

Irenaxis は、トラック島空襲で沈んだ特設巡洋艦 愛国丸と、そこで亡くなった人の記録と追悼のための、運営者一人の市民団体（任意団体）です。法人格はありません。国際連合の協議資格は持っていません。金銭も寄付も受け取りません。どの団体・会・機関とも提携していません。

サイト：https://irenaxis.vercel.app/

## していること

- 史料の所在の目録を作ります。請求番号とレファレンスコードを書き、史料の画像は置きません。
- 史料を翻刻し、史料で確定できることと、確定できないことを分けて書きます。
- 手を合わせる日を、暦として示します。2 月 17 日（トラック島空襲の日）、春の観音崎の戦没・殉職船員追悼式の日、8 月 15 日の三つです。

最初の仕事は、運営者の曾祖父、大谷恒の記録を、国の記録と照らすことです。海軍公報の翻刻（[10.5281/zenodo.22055709](https://doi.org/10.5281/zenodo.22055709)）の続きにあたります。

## していないこと

- 遺骨の収集をしません。慰霊の旅行を手配しません。沈んだ船から何も持ち出さず、潜ることも手配しません。
- 他人の証言・寄稿・投稿を受け付けません。求めや知らせは issue では受けず、ORCID の記録にあるメールで受けます。他人が開いた issue を、言語モデルに渡しません。
- 特定の宗教の形式に寄せません。政党と選挙には触れません。

## 作り方と確かめ方

```
node build.js               # pages/*.md と site.json から site/ を作る
node verification/check.js  # 頁の決まりを確かめる（壊した写しも試す）
node tools/statutes.js      # 法務の点検が頼る条文を e-Gov から取り寄せ、記録した値と照らす
```

依存はありません。Node.js 22 だけで動きます。生成物は `site/` で、手で直しません。

検査は言語モデルを使いません。数え、照らし、決まった語を探すだけです。GitHub Actions で次の三つが動きます。

- `.github/workflows/check.yml`：push と PR のたびと毎週、頁を作り直して検査します。生成物が元の頁とずれていないかも見ます。
- `.github/workflows/statutes.yml`：毎週、法令の条文を e-Gov から取り寄せて照らします。
- `.github/workflows/live.yml`：main に入るたびと毎週、配っているサイトが作った頁と同じかを照らします（`tools/live.js`）。入ったあとは、IndexNow に頁の URL を知らせます（`tools/indexnow.js`）。

## 定めと記録

- 頁：[会則](https://irenaxis.vercel.app/constitution.ja.html)、[年次報告](https://irenaxis.vercel.app/report.ja.html)、[運営理念・声明](https://irenaxis.vercel.app/mission.ja.html)、[運営の決まり](https://irenaxis.vercel.app/governance.ja.html)、[利用規約](https://irenaxis.vercel.app/terms.ja.html)、[個人情報の取り扱いについて](https://irenaxis.vercel.app/privacy.ja.html)、[訂正と削除](https://irenaxis.vercel.app/takedown.ja.html)、[免責事項](https://irenaxis.vercel.app/disclaimer.ja.html)、[変更の告知](https://irenaxis.vercel.app/changes.ja.html)、[法令の本文](https://irenaxis.vercel.app/statutes.ja.html)
- 法務の点検：[docs/legal-review.ja.md](docs/legal-review.ja.md)
- 商標：2026-12-29 に、Muse（Meta）が運営者の求めで J-PlatPat（「Irenaxis」「イレナクシス」、称呼の検索も）、WIPO Global Brand Database、EUIPO eSearch で調べ、どれも 0 件でした。今回の検索で見つからなかった、という意味です。

## 連絡

運営者は根本卓哉です（[ORCID 0009-0000-1406-0547](https://orcid.org/0009-0000-1406-0547)）。連絡は、ORCID の記録にあるメールで受けます。安全の問題は [SECURITY.md](SECURITY.md) のとおりです。

## 権利

文は CC BY 4.0、実装は MIT です（[LICENSE](LICENSE)）。史料そのものの権利は、所蔵する機関の定めによります。

## 言語モデルの利用

このリポジトリと頁は、Claude Code（Anthropic）を使って書いています。開示であって、推薦ではありません。Claude は著者ではなく、責任は運営者が負います。
