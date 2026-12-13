![Token Radar](https://make.fun/badge/token-radar-01.svg)
![Rank](https://make.fun/badge/token-radar-01/alyssaxacexdaemon-bot/token-launch-radar-v2/rank.svg)
![Reward](https://make.fun/badge/token-radar-01/alyssaxacexdaemon-bot/token-launch-radar-v2/reward.svg)

# Token Radar v2 — size-curve value × peer odds, held-out tested, costed farm verdicts

A token launch radar for the [token-radar-01 bounty](https://make.fun/bounty/token-radar-01). It reads the
sealed DefiLlama snapshot, ranks all 40 watchlist protocols plus the 160 strongest pre-token protocols
below the watchlist floor by implied value, and shows how to farm each one — with the costs.

## The model (radar-4)

- **Size curve, not a flat multiple.** log10(market cap) = a + b·log10(TVL), fitted by OLS on the
  tokenised protocols. Value-if-launched comes from the curve.
- **Shrunk category effect.** Each category's median log-residual against the curve, shrunk by
  n/(n+4) toward zero — a category with one tokenised protocol keeps almost none of its effect.
- **Token odds.** A logistic fit on all 758 protocols, outcome = a token is recorded, from age in
  years, log TVL and the category's token share.
- **Every term held-out tested twice.** A term stays only if it improves both leave-one-out and
  walk-forward miss (value) or both 10-fold and walk-forward Brier (odds). Dropped terms and
  rejected placebos are shown on the cover, not hidden.
- **Bootstrap rank ranges.** 200 refits resampling the tokenised comparables give each row a rank
  P10–P90 and an implied-value P25–P75 band, with the measured coverage printed beside them.
- **758 accounted.** The ledger puts every snapshot protocol in exactly one group with a stated
  reason, and names the big traded names that are never ranked.
- **Costed farm verdicts.** Each row carries an expected drop, gas by chain (a stated assumption),
  entry/exit friction, deposit carry at the T-bill rate, net dollars and net per hour — FARM, THIN
  or SKIP against a $7.50/hr wage bar, at a scenario the reader can change.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22, standard library only, no network. Two runs write byte-identical `board.json`, `data.js`
and `dossier.json`.

## Layout

- `main.ts` — entrypoint: reads the snapshot, builds the board, writes `board.json`, `data.js`,
  copies `dashboard/` and `screenshots/`, writes `dossier.json`.
- `lib/model.ts` — the radar-4 model: curve, category effects, odds, held-out tests, bootstrap,
  ledger, farm economics and farm plans.
- `dashboard/` — the page: cover (KPI strip, integrity strip, evidence tables, ledger), sortable
  and filterable board with scenario controls, detail view with the factor-by-factor derivation,
  and tabs for Board / Ledger / Live tokens / Model & validation.
- `screenshots/` — the board, a detail view and a filtered view.
- `vendor/makefun-board.ts` — the kit's dossier library, verbatim.
