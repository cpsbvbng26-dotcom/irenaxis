# What runs by itself

Every step of Irenaxis that runs by itself is listed here. Each runs as GitHub Actions and uses no language model. It only counts, compares and looks for set words, and decides nothing about a person. None reads personal data, and none holds a key but the token GitHub gives each run.

| Step | File | When it runs | What it reads | What it writes |
| --- | --- | --- | --- | --- |
| Checks of the pages | .github/workflows/check.yml | On every push and pull request, and every Monday | This repository | Nothing. It fails if the built pages differ from their source |
| Watch of the statutes | .github/workflows/statutes.yml | Every Monday, and on a pull request that changes the record of the statutes | The e-Gov law API | Nothing. On a difference, it writes the difference of each article to the run's summary and fails |
| Comparison with the served site, and IndexNow | .github/workflows/live.yml | On every change to main, and every Monday | The pages of the served site | Nothing. It fails if they differ. After a change to main, if they match, it tells IndexNow the addresses of the pages |

GitHub tells the operator of a failed run. The operator fixes it; no automatic step changes a page or a record.

Numbers counted again: {{checkCount}} checks of the pages, and {{statuteCount}} watched articles.
