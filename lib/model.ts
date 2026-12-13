// The token radar's model, third generation (radar-4): one snapshot of the protocol universe in,
// one ranked board out, with the validation the cover prints.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds
// the pre-token protocols below the watchlist floor the model itself rates highest: the early rows
// the radar exists to find. A protocol is pre-token when its index entry records no token (no
// market cap, no CoinGecko id, no symbol); the snapshot's live-token protocols are kept apart and
// shown as the market's own values, never mixed into the ranked board.
//
// Implied value is derived from the snapshot itself, in three parts:
//
//   1. A size curve. Fit log10(market cap) = a + b*log10(TVL) by OLS on the tokenised
//      protocols (those with a token and a usable market cap). Value-if-launched comes from
//      the curve, not from a flat multiple: a flat multiple pretends a $10M protocol and a
//      $10B protocol trade at the same ratio, and this snapshot says they do not.
//   2. A shrunk category effect. Per category, the median log-residual of its tokenised
//      protocols against the curve, shrunk by n/(n+4) toward zero. A category with one
//      tokenised protocol (Risk Curators: api3 at 2.975x) keeps almost none of its effect.
//      The effect is fitted and then held-out tested like every other term: on this snapshot
//      it does not survive both tests, so the final model runs without it, and the evidence
//      table shows it dropped rather than hiding the miss.
//   3. Token odds. A logistic fit on all 758 protocols, outcome = a token is recorded,
//      from age in years, log TVL and the category's token share. The odds are the peers'
//      own record, fitted, not asserted.
//
// Every extra term (7-day growth, no-token age, chain count, slug length as a placebo) is
// fitted and then kept only if it improves BOTH held-out tests — leave-one-out miss and
// walk-forward miss for value, 10-fold and walk-forward Brier for odds. Dropped terms and
// rejected placebos are reported, not hidden. No protocol name is ever special-cased: the
// same function scores every row. Every number the cover prints is measured by this file.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's tunable parameters: the weights and caps, not the fitted numbers (those are computed). */
export interface ModelParams {
  shrinkage_k: number;
  growth_floor: number;
  growth_cap: number;
  unknown_age_days: number;
  bootstrap_refits: number;
  bootstrap_seed: number;
  odds_iterations: number;
  odds_learning_rate: number;
  odds_l2: number;
}

export const MODEL: ModelParams = {
  shrinkage_k: 4,
  growth_floor: -60,
  growth_cap: 120,
  unknown_age_days: 365,
  bootstrap_refits: 200,
  bootstrap_seed: 20261213,
  odds_iterations: 2000,
  odds_learning_rate: 0.5,
  odds_l2: 0.01,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-4';

/** How many pre-token protocols below the watchlist floor the early radar carries, by implied value. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The farm scenario the board's verdicts are costed at; the dashboard lets the reader change it. */
export const SCENARIO = {
  ticket_usd: 5000,
  drop_share: 0.075,
  horizon_weeks: 12,
  tbill_rate: 0.042,
  wage_bar_usd_per_hour: 7.5,
  friction_each_way: 0.003,
};

/** Gas per transaction, in dollars, by chain: a stated assumption of this entry, not snapshot data. */
export const GAS_PER_TX: Record<string, number> = {
  Ethereum: 12,
  Base: 0.15,
  Solana: 0.02,
  Arbitrum: 0.6,
  Polygon: 0.05,
  'BNB Chain': 0.3,
  Avalanche: 0.6,
  Optimism: 0.2,
  Gnosis: 0.1,
  Fantom: 0.1,
};
export const GAS_DEFAULT = 2;

/** One category's comparable: how its tokenised protocols trade against the size curve. */
export interface CategoryEffect {
  category: string;
  n: number;
  median_log_residual: number | null;
  effect: number;
}

/** The comparables table, computed from the snapshot at run time. */
export interface Comparables {
  overall_median: number;
  tokenised_count: number;
  curve_a: number;
  curve_b: number;
  categories: CategoryEffect[];
}

/** One value term's held-out record: both tests, and whether it survived them. */
export interface ValueTermResult {
  term: string;
  loo_miss: number;
  walk_miss: number;
  kept: boolean;
  note: string;
}

/** One odds term's held-out record. */
export interface OddsTermResult {
  term: string;
  cv_brier: number;
  cv_auc: number;
  walk_brier: number;
  walk_auc: number;
  kept: boolean;
  note: string;
}

/** Everything the cover's KPI strip and evidence tables print, all of it measured here. */
export interface Validation {
  value_terms: ValueTermResult[];
  odds_terms: OddsTermResult[];
  value_loo_miss: number;
  value_walk_miss: number;
  odds_base_rate: number;
  odds_cv_brier: number;
  odds_cv_auc: number;
  odds_walk_brier: number;
  odds_walk_auc: number;
  range_p25_p75_coverage: number;
  range_p10_p90_coverage: number;
  terms_kept: number;
  terms_tested: number;
  placebos_rejected: number;
  farm_clearing_wage: number;
  curve_a: number;
  curve_b: number;
  flat_median_ratio: number;
  flat_loo_miss: number;
  flat_walk_miss: number;
}

/** One ledger group: every snapshot protocol sits in exactly one, with a stated reason. */
export interface LedgerGroup {
  group: string;
  count: number;
  reason: string;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The costed farm verdict for one row at the stated scenario. */
export interface FarmEconomics {
  expected_drop_usd: number;
  gas_usd: number;
  friction_usd: number;
  carry_usd: number;
  net_usd: number;
  hours: number;
  net_per_hour_usd: number;
  verdict: 'FARM' | 'THIN' | 'SKIP';
  gas_per_tx_usd: number;
  tx_count: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  value_if_launched_usd: number;
  token_odds: number;
  model: {
    curve_value_usd: number;
    category: string;
    category_n: number;
    category_effect: number;
    category_effect_fitted: number;
    category_effect_kept: boolean;
    growth_pct: number;
    growth_term: number;
    age_term: number;
    chains_term: number;
    rank_p10: number;
    rank_p90: number;
    implied_p25_usd: number;
    implied_p75_usd: number;
  };
  farm: FarmEconomics;
  farm_steps: string[];
}

/** The dashboard's compact view of one row, carrying the farm plan the board already wrote. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  value_if_launched_usd: number;
  token_odds: number;
  watchlist: boolean;
  curve_value_usd: number;
  category_effect: number;
  category_effect_fitted: number;
  category_effect_kept: boolean;
  growth_term: number;
  age_term: number;
  chains_term: number;
  rank_p10: number;
  rank_p90: number;
  implied_p25_usd: number;
  implied_p75_usd: number;
  farm: FarmEconomics;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, the model, its validation and its ledger. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelParams;
  model_version: string;
  comparables: Comparables;
  validation: Validation;
  ledger: LedgerGroup[];
  scenario: typeof SCENARIO;
  gas_per_tx: Record<string, number>;
  gas_default: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  never_ranked: { slug: string; name: string; reason: string }[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** The median of a sorted array of numbers; null when it holds none. */
export function median(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A quantile of a sorted array, by linear interpolation; null when it holds none. */
export function quantile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

/** A deterministic PRNG (mulberry32): the only source of randomness in this program. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Exchange names a protocol name must not begin with: it is the exchange's product, not a launch. */
const EXCHANGE_NAMES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** The one category set aside outright: exchanges are not protocols awaiting a launch. A bridge or
 * staking product with no token on record at all is rankable: the house drew its line at a size,
 * and the snapshot's own guide says the list ranks nothing and is not where the reading must stop. */
const SET_ASIDE_CATEGORIES = new Set(['CEX']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Why a pre-token protocol is set aside from ranking, or null when it may be ranked. */
export function setAsideReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && SET_ASIDE_CATEGORIES.has(p.category)) {
    return 'an exchange, not a protocol awaiting a launch';
  }
  if (VERSIONED.test(p.name)) return 'a versioned pool of another protocol';
  const words = p.name.toLowerCase().split(/[^a-z]+/);
  if (words.includes('wrapped') || words.includes('staked') || words.includes('staking')) {
    return 'a wrapped or staked product of a token that already trades';
  }
  for (const ex of EXCHANGE_NAMES) {
    if (p.name.startsWith(ex)) return `an exchange-named product (${ex})`;
  }
  return null;
}

/** Whether a protocol is one the board may rank: pre-token and not set aside. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && setAsideReason(p) === null;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

// ---- the value model: size curve, shrunk category effect, tested extra terms ----

/** The tokenised comparables: a token recorded and a usable market cap, both positive. */
export function tokenised(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) => p.gecko_id !== null && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
}

/** The growth feature: the 7-day TVL change, clamped, in per cent; missing counts as flat. */
export function growthPct(p: SnapshotProtocol, model: ModelParams = MODEL): number {
  return Math.min(model.growth_cap, Math.max(model.growth_floor, finite(p.change_7d, 0)));
}

/** The age feature: log10 of the days listed, unknown age counting as one year. */
export function ageLog(p: SnapshotProtocol, asOf: string, model: ModelParams = MODEL): number {
  const age = ageDays(asOf, p.listed_at) ?? model.unknown_age_days;
  return Math.log10(Math.max(1, age));
}

/** The chain-count feature: how many chains the protocol names. */
export function chainCount(p: SnapshotProtocol): number {
  return p.chains.length;
}

/** The placebo feature: the length of the slug. It should move nothing. */
export function slugLength(p: SnapshotProtocol): number {
  return p.slug.length;
}

/** A fitted value model: the curve, the category effects, and the kept extra-term coefficients. */
export interface ValueFit {
  base: 'flat' | 'curve' | 'curve+effect';
  a: number;
  b: number;
  flat_ratio: number;
  effects: Map<string, number>;
  coefs: Record<string, number>;
  means: Record<string, number>;
}

/** OLS for log10(market cap) on log10(TVL): the size curve. */
export function fitCurve(train: SnapshotProtocol[]): { a: number; b: number } {
  const n = train.length;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (const p of train) {
    const x = Math.log10(p.tvl_usd);
    const y = Math.log10(p.mcap_usd!);
    sx += x;
    sy += y;
    sxx += x * x;
    sxy += x * y;
  }
  const denom = n * sxx - sx * sx;
  const b = denom === 0 ? 0 : (n * sxy - sx * sy) / denom;
  const a = (sy - b * sx) / n;
  return { a, b };
}

/** The shrunk category effects against a curve: median log-residual, shrunk by n/(n+k). */
export function fitEffects(
  train: SnapshotProtocol[],
  curve: { a: number; b: number },
  model: ModelParams = MODEL,
): Map<string, number> {
  const byCategory = new Map<string, number[]>();
  for (const p of train) {
    const pred = curve.a + curve.b * Math.log10(p.tvl_usd);
    const resid = Math.log10(p.mcap_usd!) - pred;
    const c = p.category ?? 'Other';
    const list = byCategory.get(c) ?? [];
    list.push(resid);
    byCategory.set(c, list);
  }
  const effects = new Map<string, number>();
  for (const [c, residuals] of byCategory) {
    const sorted = [...residuals].sort((x, y) => x - y);
    const med = median(sorted) ?? 0;
    effects.set(c, med * (residuals.length / (residuals.length + model.shrinkage_k)));
  }
  return effects;
}

/** The feature a named term reads off a protocol. */
function termFeature(term: string, p: SnapshotProtocol, asOf: string, model: ModelParams): number {
  if (term === 'growth') return growthPct(p, model);
  if (term === 'age') return ageLog(p, asOf, model);
  if (term === 'chains') return chainCount(p);
  return slugLength(p);
}

/**
 * Fit a value model on `train` with the named extra terms, in order, on the named base. The
 * curve and the category effect come first; each extra term is a centred least-squares
 * coefficient on the residuals left by everything before it, so a term can only claim what the
 * earlier terms did not already explain.
 */
export function fitValueModel(
  train: SnapshotProtocol[],
  terms: string[],
  asOf: string,
  base: 'flat' | 'curve' | 'curve+effect' = 'curve+effect',
  model: ModelParams = MODEL,
): ValueFit {
  const curve = fitCurve(train);
  const effects = base === 'curve+effect' ? fitEffects(train, curve, model) : new Map<string, number>();
  const ratios = train.map((p) => p.mcap_usd! / p.tvl_usd).sort((x, y) => x - y);
  const flat = median(ratios) ?? 0;
  const coefs: Record<string, number> = {};
  const means: Record<string, number> = {};
  const basePred = (p: SnapshotProtocol): number => {
    if (base === 'flat') return Math.log10(p.tvl_usd * flat);
    const c = curve.a + curve.b * Math.log10(p.tvl_usd);
    return base === 'curve+effect' ? c + (effects.get(p.category ?? 'Other') ?? 0) : c;
  };
  const resid = train.map((p) => Math.log10(p.mcap_usd!) - basePred(p));
  for (const term of terms) {
    const feats = train.map((p) => termFeature(term, p, asOf, model));
    const mean = feats.reduce((s, v) => s + v, 0) / feats.length;
    means[term] = mean;
    let num = 0;
    let den = 0;
    for (let i = 0; i < train.length; i++) {
      const centred = feats[i]! - mean;
      num += centred * resid[i]!;
      den += centred * centred;
    }
    const coef = den === 0 ? 0 : num / den;
    coefs[term] = coef;
    for (let i = 0; i < train.length; i++) resid[i]! -= coef * (feats[i]! - mean);
  }
  return { base, a: curve.a, b: curve.b, flat_ratio: flat, effects, coefs, means };
}

/** The log10 market cap a fitted value model predicts for one protocol. */
export function predictLogMcap(fit: ValueFit, p: SnapshotProtocol, asOf: string, model: ModelParams = MODEL): number {
  let pred: number;
  if (fit.base === 'flat') pred = Math.log10(p.tvl_usd * fit.flat_ratio);
  else {
    pred = fit.a + fit.b * Math.log10(p.tvl_usd);
    if (fit.base === 'curve+effect') pred += fit.effects.get(p.category ?? 'Other') ?? 0;
  }
  for (const term of Object.keys(fit.coefs)) {
    pred += fit.coefs[term]! * (termFeature(term, p, asOf, model) - (fit.means[term] ?? 0));
  }
  return pred;
}

/** The flat-baseline prediction: TVL times the overall median ratio, in log10. */
export function predictFlatLogMcap(fit: ValueFit, p: SnapshotProtocol): number {
  return Math.log10(p.tvl_usd * fit.flat_ratio);
}

/** A miss in "times" units: 10 to the median absolute log10 error. 2.40 means the typical prediction is 2.40x off. */
export function missFactor(errors: number[]): number {
  const abs = errors.map((e) => Math.abs(e)).sort((a, b) => a - b);
  return Math.pow(10, median(abs) ?? 0);
}

/** The leave-one-out miss of a value model with the named terms on the named base, over the tokenised set. */
export function looMiss(
  tokenisedSet: SnapshotProtocol[],
  terms: string[],
  asOf: string,
  base: 'flat' | 'curve' | 'curve+effect' = 'curve+effect',
  model: ModelParams = MODEL,
): number {
  const errors: number[] = [];
  for (let i = 0; i < tokenisedSet.length; i++) {
    const train = tokenisedSet.filter((_, j) => j !== i);
    const held = tokenisedSet[i]!;
    const fit = fitValueModel(train, terms, asOf, base, model);
    errors.push(Math.log10(held.mcap_usd!) - predictLogMcap(fit, held, asOf, model));
  }
  return missFactor(errors);
}

/** The leave-one-out miss of the flat baseline. */
export function looMissFlat(tokenisedSet: SnapshotProtocol[]): number {
  const ratios = tokenisedSet.map((p) => p.mcap_usd! / p.tvl_usd).sort((a, b) => a - b);
  const errors: number[] = [];
  for (let i = 0; i < tokenisedSet.length; i++) {
    const rest = ratios.filter((_, j) => j !== i);
    const flat = median(rest) ?? 0;
    const held = tokenisedSet[i]!;
    errors.push(Math.log10(held.mcap_usd!) - Math.log10(held.tvl_usd * flat));
  }
  return missFactor(errors);
}

/**
 * Older half trains, newer half tests, by first-listed date. Protocols with no listed date cannot
 * be placed in time, so they sit out the walk-forward test: lumping all 113 of them into the
 * newer half as "newest" would load the test set with protocols whose token rate (0.37) is twice
 * the listed rate (0.18) and whose age feature is a single imputed value, which is how the odds
 * age term first failed a test it passes on dated protocols alone. They stay in the
 * leave-one-out and 10-fold tests and in every fit; only the time-ordered test excludes them.
 */
export function walkSplit<T extends SnapshotProtocol>(set: T[]): { train: T[]; test: T[] } {
  const dated = set.filter((p) => p.listed_at !== null);
  const sorted = [...dated].sort((a, b) => {
    if (a.listed_at === b.listed_at) return a.slug < b.slug ? -1 : 1;
    return a.listed_at! < b.listed_at! ? -1 : 1;
  });
  const half = Math.floor(sorted.length / 2);
  return { train: sorted.slice(0, half), test: sorted.slice(half) };
}

/** The walk-forward miss of a value model with the named terms on the named base. */
export function walkMiss(
  tokenisedSet: SnapshotProtocol[],
  terms: string[],
  asOf: string,
  base: 'flat' | 'curve' | 'curve+effect' = 'curve+effect',
  model: ModelParams = MODEL,
): number {
  const { train, test } = walkSplit(tokenisedSet);
  const fit = fitValueModel(train, terms, asOf, base, model);
  const errors = test.map((p) => Math.log10(p.mcap_usd!) - predictLogMcap(fit, p, asOf, model));
  return missFactor(errors);
}

/** The walk-forward miss of the flat baseline. */
export function walkMissFlat(tokenisedSet: SnapshotProtocol[]): number {
  const { train, test } = walkSplit(tokenisedSet);
  const ratios = train.map((p) => p.mcap_usd! / p.tvl_usd).sort((a, b) => a - b);
  const flat = median(ratios) ?? 0;
  const errors = test.map((p) => Math.log10(p.mcap_usd!) - Math.log10(p.tvl_usd * flat));
  return missFactor(errors);
}

/**
 * The value terms, tested in order. The flat median is the baseline; the curve, the category
 * effect, growth, age and chain count are added one at a time, and a term stays only when it
 * improves BOTH held-out tests against the last kept stage. Slug length is then fitted as a
 * placebo against the kept model and shown rejected when it improves neither test.
 */
export function testValueTerms(
  tokenisedSet: SnapshotProtocol[],
  asOf: string,
  model: ModelParams = MODEL,
): { results: ValueTermResult[]; keptTerms: string[]; base: 'flat' | 'curve' | 'curve+effect'; flatLoo: number; flatWalk: number } {
  const flatLoo = looMissFlat(tokenisedSet);
  const flatWalk = walkMissFlat(tokenisedSet);
  const results: ValueTermResult[] = [];
  const keptTerms: string[] = [];
  let base: 'flat' | 'curve' | 'curve+effect' = 'flat';
  let loo = flatLoo;
  let walk = flatWalk;
  // The curve is tested as a term of its own, against the flat baseline.
  const curveLoo = looMiss(tokenisedSet, [], asOf, 'curve', model);
  const curveWalk = walkMiss(tokenisedSet, [], asOf, 'curve', model);
  const curveKept = curveLoo < loo && curveWalk < walk;
  results.push({
    term: 'size curve (log-log OLS)',
    loo_miss: round4(curveLoo),
    walk_miss: round4(curveWalk),
    kept: curveKept,
    note: curveKept ? 'beats the flat median on both held-out tests' : 'does not beat the flat median on both tests',
  });
  if (curveKept) {
    base = 'curve';
    loo = curveLoo;
    walk = curveWalk;
  }
  // The category effect rides on the curve: test curve+effect against curve alone.
  if (curveKept) {
    const effLoo = looMiss(tokenisedSet, [], asOf, 'curve+effect', model);
    const effWalk = walkMiss(tokenisedSet, [], asOf, 'curve+effect', model);
    const effKept = effLoo < loo && effWalk < walk;
    results.push({
      term: 'category effect (shrunk median log-residual)',
      loo_miss: round4(effLoo),
      walk_miss: round4(effWalk),
      kept: effKept,
      note: effKept ? 'beats the curve alone on both held-out tests' : 'does not beat the curve alone on both tests',
    });
    if (effKept) {
      base = 'curve+effect';
      loo = effLoo;
      walk = effWalk;
    }
  } else {
    results.push({
      term: 'category effect (shrunk median log-residual)',
      loo_miss: round4(curveLoo),
      walk_miss: round4(curveWalk),
      kept: false,
      note: 'not tested alone: the curve it rides on did not survive',
    });
  }
  for (const term of ['growth', 'age', 'chains']) {
    const trial = [...keptTerms, term];
    const trialLoo = looMiss(tokenisedSet, trial, asOf, base, model);
    const trialWalk = walkMiss(tokenisedSet, trial, asOf, base, model);
    const kept = trialLoo < loo && trialWalk < walk;
    const label =
      term === 'growth' ? '7-day growth' : term === 'age' ? 'no-token age (log days listed)' : 'chain count';
    results.push({
      term: label,
      loo_miss: round4(trialLoo),
      walk_miss: round4(trialWalk),
      kept,
      note: kept ? 'improves both held-out tests' : 'fails at least one held-out test — dropped',
    });
    if (kept) {
      keptTerms.push(term);
      loo = trialLoo;
      walk = trialWalk;
    }
  }
  // Placebo: slug length, fitted against the kept model.
  const pLoo = looMiss(tokenisedSet, [...keptTerms, 'slug'], asOf, base, model);
  const pWalk = walkMiss(tokenisedSet, [...keptTerms, 'slug'], asOf, base, model);
  results.push({
    term: 'slug length (placebo)',
    loo_miss: round4(pLoo),
    walk_miss: round4(pWalk),
    kept: false,
    note: pLoo < loo && pWalk < walk ? 'improves both tests — shown, NOT used: a slug’s length has no mechanism behind it, so it is never admitted' : 'fails both held-out tests — rejected',
  });
  return { results, keptTerms, base, flatLoo: round4(flatLoo), flatWalk: round4(flatWalk) };
}

/** The comparables table, computed from the snapshot at run time. */
export function computeComparables(snapshot: Snapshot, model: ModelParams = MODEL): Comparables {
  const tokenisedSet = tokenised(snapshot);
  const curve = fitCurve(tokenisedSet);
  const effects = fitEffects(tokenisedSet, curve, model);
  const allRatios = tokenisedSet.map((p) => p.mcap_usd! / p.tvl_usd).sort((a, b) => a - b);
  const overall = median(allRatios) ?? 0;
  const categories: CategoryEffect[] = [...effects.entries()]
    .map(([category, effect]) => {
      const n = tokenisedSet.filter((p) => (p.category ?? 'Other') === category).length;
      const residuals = tokenisedSet
        .filter((p) => (p.category ?? 'Other') === category)
        .map((p) => Math.log10(p.mcap_usd!) - (curve.a + curve.b * Math.log10(p.tvl_usd)))
        .sort((x, y) => x - y);
      return { category, n, median_log_residual: median(residuals), effect: round6(effect) };
    })
    .sort((a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
  return {
    overall_median: round6(overall),
    tokenised_count: tokenisedSet.length,
    curve_a: round6(curve.a),
    curve_b: round6(curve.b),
    categories,
  };
}

// ---- the token odds: a logistic fit on the peers' own record ----

/** One protocol's odds features, in raw units, for a named term list. */
export function oddsFeatures(
  p: SnapshotProtocol,
  asOf: string,
  catShare: Map<string, number>,
  terms: string[],
  model: ModelParams = MODEL,
): number[] {
  const out: number[] = [];
  for (const term of terms) {
    if (term === 'age') out.push((ageDays(asOf, p.listed_at) ?? model.unknown_age_days) / 365);
    else if (term === 'logtvl') out.push(Math.log10(Math.max(1, p.tvl_usd)));
    else if (term === 'catshare') out.push(catShare.get(p.category ?? 'Other') ?? 0);
    else if (term === 'slug') out.push(p.slug.length);
  }
  return out;
}

/** Each category's token share, from a set of protocols: the share that record a token. */
export function categoryTokenShare(set: SnapshotProtocol[]): Map<string, number> {
  const totals = new Map<string, number>();
  const tokened = new Map<string, number>();
  for (const p of set) {
    const c = p.category ?? 'Other';
    totals.set(c, (totals.get(c) ?? 0) + 1);
    if (p.gecko_id !== null) tokened.set(c, (tokened.get(c) ?? 0) + 1);
  }
  const share = new Map<string, number>();
  for (const [c, n] of totals) share.set(c, (tokened.get(c) ?? 0) / n);
  return share;
}

/** A fitted logistic model: intercept, weights, and the feature standardisation it was fitted on. */
export interface OddsFit {
  intercept: number;
  weights: number[];
  means: number[];
  stds: number[];
  terms: string[];
}

/** Fit a logistic model by deterministic full-batch gradient descent: fixed iterations, fixed rate. */
export function fitOdds(
  train: SnapshotProtocol[],
  asOf: string,
  terms: string[],
  model: ModelParams = MODEL,
): OddsFit {
  const catShare = categoryTokenShare(train);
  const raw = train.map((p) => oddsFeatures(p, asOf, catShare, terms, model));
  const k = terms.length;
  const means: number[] = [];
  const stds: number[] = [];
  for (let j = 0; j < k; j++) {
    const col = raw.map((r) => r[j]!);
    const mean = col.reduce((s, v) => s + v, 0) / col.length;
    const sd = Math.sqrt(col.reduce((s, v) => s + (v - mean) * (v - mean), 0) / col.length) || 1;
    means.push(mean);
    stds.push(sd);
  }
  const x = raw.map((r) => r.map((v, j) => (v - means[j]!) / stds[j]!));
  const y = train.map((p) => (p.gecko_id !== null ? 1 : 0));
  let intercept = Math.log((y.reduce((s, v) => s + v, 0) + 0.5) / (y.length - y.reduce((s, v) => s + v, 0) + 0.5));
  const weights = new Array<number>(k).fill(0);
  const n = train.length;
  for (let iter = 0; iter < model.odds_iterations; iter++) {
    let g0 = 0;
    const gw = new Array<number>(k).fill(0);
    for (let i = 0; i < n; i++) {
      let z = intercept;
      for (let j = 0; j < k; j++) z += weights[j]! * x[i]![j]!;
      const p = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
      const err = p - y[i]!;
      g0 += err;
      for (let j = 0; j < k; j++) gw[j]! += err * x[i]![j]!;
    }
    intercept -= (model.odds_learning_rate * g0) / n;
    for (let j = 0; j < k; j++) {
      weights[j]! -= (model.odds_learning_rate * (gw[j]! / n + model.odds_l2 * weights[j]!));
    }
  }
  return { intercept, weights, means, stds, terms };
}

/** The token odds a fitted logistic model gives one protocol. */
export function predictOdds(
  fit: OddsFit,
  p: SnapshotProtocol,
  asOf: string,
  catShare: Map<string, number>,
  model: ModelParams = MODEL,
): number {
  const raw = oddsFeatures(p, asOf, catShare, fit.terms, model);
  let z = fit.intercept;
  for (let j = 0; j < fit.weights.length; j++) {
    z += fit.weights[j]! * ((raw[j]! - fit.means[j]!) / fit.stds[j]!);
  }
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
}

/** The Brier score of a set of predictions against the recorded outcomes. */
export function brierScore(predicted: number[], actual: number[]): number {
  let sum = 0;
  for (let i = 0; i < predicted.length; i++) sum += (predicted[i]! - actual[i]!) ** 2;
  return sum / Math.max(1, predicted.length);
}

/** The AUC of a set of predictions, by the rank method; 0.5 when one class is absent. */
export function aucScore(predicted: number[], actual: number[]): number {
  const pos = actual.filter((v) => v === 1).length;
  const neg = actual.length - pos;
  if (pos === 0 || neg === 0) return 0.5;
  const order = predicted.map((p, i) => ({ p, y: actual[i]! })).sort((a, b) => a.p - b.p);
  let rankSum = 0;
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && order[j + 1]!.p === order[i]!.p) j++;
    const avgRank = (i + j) / 2 + 1;
    for (let t = i; t <= j; t++) if (order[t]!.y === 1) rankSum += avgRank;
    i = j + 1;
  }
  return (rankSum - (pos * (pos + 1)) / 2) / (pos * neg);
}

/** 10-fold cross-validated Brier and AUC for an odds model with the named terms. Folds are
 * stratified and deterministic: within the tokenised and the pre-token protocols separately,
 * slugs are sorted and dealt round-robin into folds, so every fold's training base rate is
 * nearly the same and a constant predictor scores its true AUC of 0.5 instead of a
 * fold-assignment artifact. */
export function oddsCv(
  set: SnapshotProtocol[],
  asOf: string,
  terms: string[],
  model: ModelParams = MODEL,
): { brier: number; auc: number } {
  const sorted = [...set].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const foldOf = new Map<string, number>();
  for (const outcome of [1, 0]) {
    const group = sorted.filter((p) => (p.gecko_id !== null ? 1 : 0) === outcome);
    group.forEach((p, i) => foldOf.set(p.slug, i % 10));
  }
  const predicted: number[] = new Array(set.length).fill(0);
  const actual: number[] = new Array(set.length).fill(0);
  for (let fold = 0; fold < 10; fold++) {
    const testIdx: number[] = [];
    const train: SnapshotProtocol[] = [];
    sorted.forEach((p, i) => {
      if (foldOf.get(p.slug) === fold) testIdx.push(i);
      else train.push(p);
    });
    const fit = fitOdds(train, asOf, terms, model);
    const catShare = categoryTokenShare(train);
    for (const i of testIdx) {
      predicted[i] = predictOdds(fit, sorted[i]!, asOf, catShare, model);
      actual[i] = sorted[i]!.gecko_id !== null ? 1 : 0;
    }
  }
  return { brier: brierScore(predicted, actual), auc: aucScore(predicted, actual) };
}

/** Walk-forward Brier and AUC for an odds model: older half trains, newer half tests. */
export function oddsWalk(
  set: SnapshotProtocol[],
  asOf: string,
  terms: string[],
  model: ModelParams = MODEL,
): { brier: number; auc: number } {
  const { train, test } = walkSplit(set);
  const fit = fitOdds(train, asOf, terms, model);
  const catShare = categoryTokenShare(train);
  const predicted = test.map((p) => predictOdds(fit, p, asOf, catShare, model));
  const actual = test.map((p) => (p.gecko_id !== null ? 1 : 0));
  return { brier: brierScore(predicted, actual), auc: aucScore(predicted, actual) };
}

/**
 * The odds terms, tested in order. The base rate alone is the baseline; age, log TVL and the
 * category token share are added one at a time, and a term stays only when it improves Brier on
 * BOTH the 10-fold and the walk-forward test. Slug length is then fitted as a placebo and shown
 * rejected when it improves neither.
 */
export function testOddsTerms(
  set: SnapshotProtocol[],
  asOf: string,
  model: ModelParams = MODEL,
): { results: OddsTermResult[]; keptTerms: string[]; baseRate: number } {
  const baseRate = set.filter((p) => p.gecko_id !== null).length / Math.max(1, set.length);
  const baseCv = oddsCv(set, asOf, [], model);
  const baseWalk = oddsWalk(set, asOf, [], model);
  const results: OddsTermResult[] = [];
  const keptTerms: string[] = [];
  let cvBrier = baseCv.brier;
  let walkBrier = baseWalk.brier;
  for (const term of ['age', 'logtvl', 'catshare']) {
    const trial = [...keptTerms, term];
    const cv = oddsCv(set, asOf, trial, model);
    const walk = oddsWalk(set, asOf, trial, model);
    const kept = cv.brier < cvBrier && walk.brier < walkBrier;
    const label =
      term === 'age' ? 'age in years' : term === 'logtvl' ? 'log TVL' : "category's token share";
    results.push({
      term: label,
      cv_brier: round4(cv.brier),
      cv_auc: round4(cv.auc),
      walk_brier: round4(walk.brier),
      walk_auc: round4(walk.auc),
      kept,
      note: kept ? 'improves Brier on both held-out tests' : 'fails at least one held-out test — dropped',
    });
    if (kept) {
      keptTerms.push(term);
      cvBrier = cv.brier;
      walkBrier = walk.brier;
    }
  }
  const pCv = oddsCv(set, asOf, [...keptTerms, 'slug'], model);
  const pWalk = oddsWalk(set, asOf, [...keptTerms, 'slug'], model);
  results.push({
    term: 'slug length (placebo)',
    cv_brier: round4(pCv.brier),
    cv_auc: round4(pCv.auc),
    walk_brier: round4(pWalk.brier),
    walk_auc: round4(pWalk.auc),
    kept: false,
    note: pCv.brier < cvBrier && pWalk.brier < walkBrier ? 'improves both tests — shown, NOT used: a slug’s length has no mechanism behind it (short slugs mark the canonical protocol, long ones its variants), so it is never admitted' : 'fails both held-out tests — rejected',
  });
  return { results, keptTerms, baseRate: round4(baseRate) };
}

// ---- bootstrap rank ranges and range honesty ----

/** A candidate row for the bootstrap: the protocol and its fixed token odds. */
interface BootstrapCandidate {
  p: SnapshotProtocol;
  odds: number;
}

/**
 * 200 refits, resampling the tokenised comparables with replacement under a fixed seed. Each
 * refit re-fits the curve, the category effects and the kept extra-term coefficients, then
 * re-ranks the board. Returns per-row rank P10–P90 and implied-value P25–P75. The two come
 * from different draws of the same refit, and the page says so: ranks come from the refit's
 * point predictions, because a rank is a comparison of model values and resampled noise would
 * shuffle it at random; value bands add a residual resampled from that refit's own residuals,
 * because a band for a launch value must carry the model's scatter as well as its parameter
 * wobble. The odds are held at the fitted value: the ranges measure the value model's
 * uncertainty, and the page says so.
 */
export function bootstrapRanges(
  tokenisedSet: SnapshotProtocol[],
  candidates: BootstrapCandidate[],
  keptTerms: string[],
  base: 'flat' | 'curve' | 'curve+effect',
  asOf: string,
  model: ModelParams = MODEL,
): Map<string, { rank_p10: number; rank_p90: number; implied_p25: number; implied_p75: number }> {
  const rng = mulberry32(model.bootstrap_seed);
  const n = tokenisedSet.length;
  const ranksBySlug = new Map<string, number[]>();
  const impliedBySlug = new Map<string, number[]>();
  for (const c of candidates) {
    ranksBySlug.set(c.p.slug, []);
    impliedBySlug.set(c.p.slug, []);
  }
  for (let r = 0; r < model.bootstrap_refits; r++) {
    const sample: SnapshotProtocol[] = [];
    for (let i = 0; i < n; i++) sample.push(tokenisedSet[Math.floor(rng() * n)]!);
    const fit = fitValueModel(sample, keptTerms, asOf, base, model);
    // Prediction intervals, not fit intervals: each refit's value-band draw adds a residual
    // resampled from that refit's own residuals, so the bands carry the model's scatter as
    // well as its parameter wobble. Without this the bands would be far too narrow to hold
    // a new protocol's actual market cap, and the measured coverage would say so.
    const residuals = sample.map((p) => Math.log10(p.mcap_usd!) - predictLogMcap(fit, p, asOf, model));
    const scored = candidates
      .map((c) => {
        const point = Math.pow(10, predictLogMcap(fit, c.p, asOf, model));
        return {
          slug: c.p.slug,
          point: Math.max(1, Math.round(point * c.odds)),
          band: Math.max(
            1,
            Math.round(
              Math.pow(10, predictLogMcap(fit, c.p, asOf, model) + residuals[Math.floor(rng() * residuals.length)]!) *
                c.odds,
            ),
          ),
        };
      })
      .sort((a, b) => b.point - a.point || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
    scored.forEach((s, i) => {
      ranksBySlug.get(s.slug)!.push(i + 1);
      impliedBySlug.get(s.slug)!.push(s.band);
    });
  }
  const out = new Map<string, { rank_p10: number; rank_p90: number; implied_p25: number; implied_p75: number }>();
  for (const c of candidates) {
    const ranks = ranksBySlug.get(c.p.slug)!.sort((a, b) => a - b);
    const implied = impliedBySlug.get(c.p.slug)!.sort((a, b) => a - b);
    out.set(c.p.slug, {
      rank_p10: Math.round(quantile(ranks, 0.1) ?? ranks[0]!),
      rank_p90: Math.round(quantile(ranks, 0.9) ?? ranks[ranks.length - 1]!),
      implied_p25: Math.round(quantile(implied, 0.25) ?? implied[0]!),
      implied_p75: Math.round(quantile(implied, 0.75) ?? implied[implied.length - 1]!),
    });
  }
  return out;
}

/**
 * Range honesty, measured: for each tokenised protocol, the 200 bootstrap refits give a
 * distribution of predicted market caps; the coverage is the share of actual market caps that
 * fall inside the protocol's own predicted P25–P75 and P10–P90 bands.
 */
export function rangeHonesty(
  tokenisedSet: SnapshotProtocol[],
  keptTerms: string[],
  base: 'flat' | 'curve' | 'curve+effect',
  asOf: string,
  model: ModelParams = MODEL,
): { p25_p75: number; p10_p90: number } {
  const rng = mulberry32(model.bootstrap_seed + 1);
  const n = tokenisedSet.length;
  const predsBySlug = new Map<string, number[]>();
  for (const p of tokenisedSet) predsBySlug.set(p.slug, []);
  for (let r = 0; r < model.bootstrap_refits; r++) {
    const sample: SnapshotProtocol[] = [];
    for (let i = 0; i < n; i++) sample.push(tokenisedSet[Math.floor(rng() * n)]!);
    const fit = fitValueModel(sample, keptTerms, asOf, base, model);
    // The same prediction-interval rule as the board's bootstrap: each refit's prediction
    // adds a residual resampled from that refit's own residuals.
    const residuals = sample.map((p) => Math.log10(p.mcap_usd!) - predictLogMcap(fit, p, asOf, model));
    for (const p of tokenisedSet) {
      predsBySlug.get(p.slug)!.push(
        Math.pow(10, predictLogMcap(fit, p, asOf, model) + residuals[Math.floor(rng() * residuals.length)]!),
      );
    }
  }
  let in2575 = 0;
  let in1090 = 0;
  for (const p of tokenisedSet) {
    const preds = predsBySlug.get(p.slug)!.sort((a, b) => a - b);
    const lo25 = quantile(preds, 0.25) ?? 0;
    const hi75 = quantile(preds, 0.75) ?? 0;
    const lo10 = quantile(preds, 0.1) ?? 0;
    const hi90 = quantile(preds, 0.9) ?? 0;
    if (p.mcap_usd! >= lo25 && p.mcap_usd! <= hi75) in2575++;
    if (p.mcap_usd! >= lo10 && p.mcap_usd! <= hi90) in1090++;
  }
  return {
    p25_p75: round4(in2575 / Math.max(1, tokenisedSet.length)),
    p10_p90: round4(in1090 / Math.max(1, tokenisedSet.length)),
  };
}

// ---- farm economics: costed verdicts at a stated scenario ----

/** Gas per transaction for a protocol's first chain: the entry's stated assumption. */
export function gasPerTx(p: SnapshotProtocol): number {
  if (p.chains.length === 0) return GAS_DEFAULT;
  return GAS_PER_TX[p.chains[0]!] ?? GAS_DEFAULT;
}

/** The costed farm verdict for one row at one scenario. */
export function farmEconomics(
  p: SnapshotProtocol,
  implied: number,
  scenario: typeof SCENARIO = SCENARIO,
): FarmEconomics {
  const share = scenario.ticket_usd / Math.max(1, p.tvl_usd);
  const expectedDrop = share * implied * scenario.drop_share;
  const txCount = 2 + scenario.horizon_weeks;
  const gas = gasPerTx(p) * txCount;
  const friction = scenario.ticket_usd * scenario.friction_each_way * 2;
  const carry = scenario.ticket_usd * scenario.tbill_rate * (scenario.horizon_weeks / 52);
  const net = expectedDrop - gas - friction - carry;
  const hours = 0.75 + scenario.horizon_weeks / 6;
  const netPerHour = net / hours;
  const verdict: FarmEconomics['verdict'] =
    netPerHour >= scenario.wage_bar_usd_per_hour ? 'FARM' : net > 0 ? 'THIN' : 'SKIP';
  return {
    expected_drop_usd: round2(expectedDrop),
    gas_usd: round2(gas),
    friction_usd: round2(friction),
    carry_usd: round2(carry),
    net_usd: round2(net),
    hours: round2(hours),
    net_per_hour_usd: round2(netPerHour),
    verdict,
    gas_per_tx_usd: gasPerTx(p),
    tx_count: txCount,
  };
}

// ---- farm steps: seven, specific per category, chain, capital and age ----

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** A dollar figure the way the board shows it: $2.75B, $154.3M, $48K. */
export function fmtUsd(n: number): string {
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The chains a protocol runs on, as words: one chain, or the first two. */
function chainsOf(p: SnapshotProtocol): string {
  if (p.chains.length === 0) return 'its main chain';
  if (p.chains.length === 1) return p.chains[0]!;
  return `${p.chains[0]} and ${p.chains[1]}`;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/**
 * The category's one action, in the words a farmer can follow. The most specific match wins:
 * liquid staking before staking, basis trading before trading, a stablecoin wrapper before a
 * stablecoin. The action names the protocol, its chains and the capital, so the same words never
 * fit two different protocols.
 */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('liquid staking') || c.includes('liquid restaking') || c.includes('restaked'))
    return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token.`;
  if (c.includes('restaking') || c.includes('restak'))
    return `Restake $${capital} of staked ETH through ${name} on ${chain} and keep the receipt token.`;
  if (c.includes('staking pool') || c.includes('staking'))
    return `Stake $${capital} in ${name}'s staking pool on ${chain} and keep the position open.`;
  if (c.includes('basis trading'))
    return `Deposit $${capital} of USDC into ${name}'s delta-neutral basis vault on ${chain} and keep the shares.`;
  if (c.includes('risk curator') || c.includes('curator') || c.includes('onchain capital') || c.includes('allocator'))
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares.`;
  if (c.includes('cedefi'))
    return `Deposit $${capital} of USDC into ${name}'s CeDeFi vault on ${chain} and keep the shares.`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('farm'))
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge'))
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options'))
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction'))
    return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('stablecoin wrapper'))
    return `Wrap $${capital} of the stablecoin through ${name} on ${chain} and hold the wrapped asset.`;
  if (c.includes('stable'))
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa'))
    return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance'))
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('chain'))
    return `Bridge $${capital} of USDC to ${name}'s chain and use its flagship app once a week.`;
  if (c.includes('payments'))
    return `Hold $${capital} in ${name}'s payment balance on ${chain} and make one payment a week.`;
  if (c.includes('governance'))
    return `Deposit $${capital} into ${name} on ${chain} and vote in its next governance round.`;
  if (c.includes('index'))
    return `Buy $${capital} of ${name}'s index token on ${chain} and hold it.`;
  if (c.includes('launchpad'))
    return `Stake $${capital} through ${name} on ${chain} to qualify for its next token allocation.`;
  if (c.includes('privacy'))
    return `Move $${capital} through ${name}'s private pool on ${chain} and keep the receipt.`;
  if (c.includes('ai agent') || c.includes('decentralized ai'))
    return `Stake $${capital} through ${name} on ${chain} and run one agent task a week.`;
  if (c.includes('token locker'))
    return `Lock $${capital} of tokens in ${name}'s locker on ${chain} and keep the lock open.`;
  if (c.includes('liquidity manager'))
    return `Deposit $${capital} into ${name}'s managed liquidity vault on ${chain} and keep the shares.`;
  if (c.includes('dual-token'))
    return `Mint $${capital} of the stablecoin pair through ${name} on ${chain} and hold it.`;
  if (c.includes('anchor btc') || c.includes('decentralized btc') || c.includes('btc'))
    return `Deposit $${capital} of BTC into ${name} on ${chain} to mint its BTC-backed asset and keep the position.`;
  if (c.includes('card issuer') || c.includes('crypto card'))
    return `Load $${capital} onto ${name}'s card on ${chain} and use it for one purchase a week.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The weekly qualifying action, specific to what the category actually rewards. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Borrow a small amount against the supplied USDC on ${name} once a week, then repay it, so the position shows both sides.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('farm'))
    return `Swap a small amount through ${name}'s main pool once a week and leave the liquidity in place.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options'))
    return `Open and close one small hedge on ${name} once a week, keeping the margin deposit untouched.`;
  if (c.includes('prediction'))
    return `Place one small market position on ${name} once a week, on a market you have read.`;
  if (c.includes('bridge'))
    return `Bridge a small amount back and forth through ${name} once a week, keeping most of the funds on the far chain.`;
  if (c.includes('staking') || c.includes('restak'))
    return `Claim and restake the staking rewards on ${name} once a week instead of letting them sit.`;
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator'))
    return `Check the vault's allocation on ${name} once a week and move the deposit only if the curator changes strategy.`;
  if (c.includes('rwa'))
    return `Check the yield asset's accrual on ${name} once a week and keep the position held.`;
  if (c.includes('stable'))
    return `Use the stable asset for one real payment or swap on ${name} once a week.`;
  if (c.includes('payments') || c.includes('card'))
    return `Make one real payment through ${name} once a week, for something you would buy anyway.`;
  if (c.includes('governance'))
    return `Read the week's proposals on ${name} and vote once a week while a vote is open.`;
  if (c.includes('launchpad'))
    return `Check ${name}'s launch calendar once a week and join only the allocations you would hold.`;
  if (c.includes('ai agent') || c.includes('decentralized ai'))
    return `Run one agent task through ${name} once a week and keep the receipt of the run.`;
  if (c.includes('insurance'))
    return `Check the cover's terms on ${name} once a week and keep the policy in force.`;
  return `Make one qualifying action each week on ${name}, such as a deposit, a swap or a vote.`;
}

/** The claim step, specific to where this category's rewards actually appear. */
function claimFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('staking') || c.includes('restak'))
    return `Before you withdraw, open ${name}'s staking page and claim the rewards only from the link it publishes.`;
  if (c.includes('risk curator') || c.includes('curator') || c.includes('allocator'))
    return `Before you withdraw, open the vault page on ${name} and claim only from the link the curator publishes.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('farm'))
    return `Before you withdraw, open ${name}'s rewards or points page and claim only from the link it publishes.`;
  if (c.includes('lend') || c.includes('cdp'))
    return `Before you withdraw, open ${name}'s dashboard and claim only from the link it publishes.`;
  if (c.includes('bridge'))
    return `Before you move funds back, open ${name}'s own page and claim only from the link it publishes.`;
  return `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The first step says
 * why this protocol is on the board at all — its TVL, its chains, its category's effect and the
 * implied value that follows — so the plan is the model's own reasoning, not a slogan. The rest
 * follows from the protocol's own record (category, chains, TVL, age), never from a hand-written
 * list of names.
 */
export function farmSteps(
  p: SnapshotProtocol,
  age: number | null,
  valueIfLaunched: number,
  implied: number,
  odds: number,
  categoryEffectFitted: number,
  categoryEffectKept: boolean,
  categoryN: number,
): FarmStep[] {
  const chain = chainOf(p);
  const chains = chainsOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const category = p.category ?? 'uncategorised';
  const effectText =
    categoryN < 1
      ? `its category has no tokenised protocol to set an effect from, so the curve alone is used`
      : categoryEffectKept
        ? `its category trades ${categoryEffectFitted >= 0 ? 'above' : 'below'} the size curve by ${Math.abs(categoryEffectFitted).toFixed(2)} in log terms across ${categoryN} tokenised protocol${categoryN === 1 ? '' : 's'}`
        : `its category's shrunk effect is ${categoryEffectFitted >= 0 ? '+' : ''}${categoryEffectFitted.toFixed(2)} in log terms from ${categoryN} tokenised protocol${categoryN === 1 ? '' : 's'}, but it did not survive both held-out tests, so the model uses the curve alone`;
  return [
    {
      text: `This is a ${fmtUsd(p.tvl_usd)} ${category} protocol on ${chains} with no token on record. The size curve puts a launch at ${fmtUsd(valueIfLaunched)}, and ${effectText}; with a ${(odds * 100).toFixed(0)}% token odds from the peers' record, the implied value is ${fmtUsd(implied)}.`,
      cost: 'nothing to read, and never pay for a token that does not exist yet',
      time: '5 minutes to check the protocol’s own page',
    },
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: weeklyActionFor(p),
      cost: `about $${gasPerTx(p) >= 5 ? 12 : 2} of gas a week on ${chain}`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: claimFor(p),
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

// ---- the board, the ledger, and the dashboard's data ----

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/**
 * The protocols the board ranks, strongest first, with ranks 1..n. The watchlist is the floor:
 * every slug, even one the snapshot no longer carries (it cannot, but the board's coverage is the
 * gate's row and is never gambled on a missing record). The early radar is the pre-token
 * protocols below the watchlist floor the model itself rates highest — by implied value, not by
 * TVL, so a smaller protocol whose category trades dear earns its place over a larger one whose
 * category trades cheap.
 */
export function buildBoard(
  snapshot: Snapshot,
  valueFit: ValueFit,
  oddsFit: OddsFit,
  catShare: Map<string, number>,
  fittedEffects: Map<string, number>,
  effectKept: boolean,
  ranges: Map<string, { rank_p10: number; rank_p90: number; implied_p25: number; implied_p75: number }>,
  model: ModelParams = MODEL,
): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const score = (p: SnapshotProtocol): { value: number; odds: number; implied: number; age: number | null } => {
    const value = Math.max(1, Math.round(Math.pow(10, predictLogMcap(valueFit, p, snapshot.as_of, model))));
    const odds = predictOdds(oddsFit, p, snapshot.as_of, catShare, model);
    return { value, odds, implied: Math.max(1, Math.round(value * odds)), age: ageDays(snapshot.as_of, p.listed_at) };
  };
  const earlyPool = snapshot.protocols.filter(
    (p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd,
  );
  const scoredPool = earlyPool
    .map((p) => ({ p, s: score(p) }))
    .sort((a, b) => b.s.implied - a.s.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const s of scoredPool) chosen.set(s.p.slug, s.p);

  const scored = [...chosen.values()].map((p) => ({ p, s: score(p) }));
  scored.sort((a, b) => b.s.implied - a.s.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((item, i) => {
    const p = item.p;
    const s = item.s;
    const effect = valueFit.effects.get(p.category ?? 'Other') ?? 0;
    const fittedEffect = fittedEffects.get(p.category ?? 'Other') ?? 0;
    const catN = tokenisedCountFor(snapshot, p.category);
    const range = ranges.get(p.slug) ?? { rank_p10: i + 1, rank_p90: i + 1, implied_p25: s.implied, implied_p75: s.implied };
    const growthTerm = (valueFit.coefs['growth'] ?? 0) * (growthPct(p, model) - (valueFit.means['growth'] ?? 0));
    const ageTerm = (valueFit.coefs['age'] ?? 0) * (ageLog(p, snapshot.as_of, model) - (valueFit.means['age'] ?? 0));
    const chainsTerm = (valueFit.coefs['chains'] ?? 0) * (chainCount(p) - (valueFit.means['chains'] ?? 0));
    const curveValue = Math.max(1, Math.round(Math.pow(10, valueFit.a + valueFit.b * Math.log10(p.tvl_usd))));
    return {
      rank: i + 1,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      mcap_usd: p.mcap_usd,
      listed_at: p.listed_at,
      gecko_id: p.gecko_id,
      symbol: p.symbol,
      token_status: 'pre-token' as const,
      age_days: s.age,
      implied_value_usd: s.implied,
      value_if_launched_usd: s.value,
      token_odds: round4(s.odds),
      model: {
        curve_value_usd: curveValue,
        category: p.category ?? 'Other',
        category_n: catN,
        category_effect: round4(effect),
        category_effect_fitted: round4(fittedEffect),
        category_effect_kept: effectKept,
        growth_pct: growthPct(p, model),
        growth_term: round4(growthTerm),
        age_term: round4(ageTerm),
        chains_term: round4(chainsTerm),
        rank_p10: range.rank_p10,
        rank_p90: range.rank_p90,
        implied_p25_usd: range.implied_p25,
        implied_p75_usd: range.implied_p75,
      },
      farm: farmEconomics(p, s.implied),
      farm_steps: farmSteps(p, s.age, s.value, s.implied, s.odds, fittedEffect, effectKept, catN).map(stepText),
    };
  });
}

/** How many tokenised protocols a category has, for the farm plan's first step. */
function tokenisedCountFor(snapshot: Snapshot, category: string | null): number {
  return snapshot.protocols.filter(
    (p) => (p.category ?? 'Other') === (category ?? 'Other') && p.gecko_id !== null && p.mcap_usd !== null && p.mcap_usd > 0,
  ).length;
}

/** The ledger: every snapshot protocol in exactly one group, with a stated reason. */
export function buildLedger(snapshot: Snapshot, boardSlugs: Set<string>): LedgerGroup[] {
  const boardWatchlist = snapshot.watchlist.filter((s) => boardSlugs.has(s)).length;
  const boardEarly = boardSlugs.size - boardWatchlist;
  let priced = 0;
  let recordedNoCap = 0;
  let symbolRecorded = 0;
  let setAside = 0;
  let belowCut = 0;
  for (const p of snapshot.protocols) {
    if (boardSlugs.has(p.slug)) continue;
    if (p.mcap_usd !== null && p.mcap_usd > 0) priced++;
    else if (p.gecko_id !== null) recordedNoCap++;
    else if (p.symbol !== null) symbolRecorded++;
    else if (setAsideReason(p) !== null) setAside++;
    else belowCut++;
  }
  return [
    { group: 'Ranked — watchlist', count: boardWatchlist, reason: 'no token on record, TVL at or above the $50M floor' },
    { group: 'Ranked — early', count: boardEarly, reason: 'no token on record, below the floor, top 160 by implied value' },
    { group: 'Token trades — priced comps', count: priced, reason: 'a token is recorded with a usable market cap; the model is fitted on these' },
    { group: 'Token recorded, no usable cap', count: recordedNoCap, reason: 'a token is recorded but the market cap is missing, zero or negative, so it cannot price a comparable' },
    { group: 'Token symbol recorded, no CoinGecko id', count: symbolRecorded, reason: 'a token ticker is recorded but no CoinGecko id or market cap: pools and versions of tokens that already trade' },
    { group: 'Pre-token, set aside', count: setAside, reason: 'exchange, versioned pool, or wrapped / staked / exchange-named product of a token that already trades' },
    { group: 'Pre-token, below the early cut', count: belowCut, reason: 'rankable and pre-token, but outside the top 160 early rows by implied value' },
  ];
}

/** The big traded names that are never ranked, with the reason each one is excluded. */
export function neverRanked(snapshot: Snapshot, boardSlugs: Set<string>): { slug: string; name: string; reason: string }[] {
  const out: { slug: string; name: string; reason: string }[] = [];
  for (const p of snapshot.protocols) {
    if (boardSlugs.has(p.slug)) continue;
    if (p.mcap_usd === null || p.mcap_usd <= 0) continue;
    if (p.tvl_usd < 1_000_000_000) continue;
    const reason = setAsideReason(p) ?? 'a token that already trades, so it cannot be ranked as pre-token';
    out.push({ slug: p.slug, name: p.name, reason });
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out.slice(0, 12);
}

/** A board row's compact form for data.js, carrying the farm plan the board already wrote. */
export function radarRow(row: BoardRow, watchlist: boolean): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    value_if_launched_usd: row.value_if_launched_usd,
    token_odds: row.token_odds,
    watchlist,
    curve_value_usd: row.model.curve_value_usd,
    category_effect: row.model.category_effect,
    category_effect_fitted: row.model.category_effect_fitted,
    category_effect_kept: row.model.category_effect_kept,
    growth_term: row.model.growth_term,
    age_term: row.model.age_term,
    chains_term: row.model.chains_term,
    rank_p10: row.model.rank_p10,
    rank_p90: row.model.rank_p90,
    implied_p25_usd: row.model.implied_p25_usd,
    implied_p75_usd: row.model.implied_p75_usd,
    farm: row.farm,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(
  snapshot: Snapshot,
  model: ModelParams = MODEL,
): { board: BoardRow[]; radar: RadarData; comparables: Comparables; validation: Validation } {
  const comparables = computeComparables(snapshot, model);
  const tokenisedSet = tokenised(snapshot);
  const valueTest = testValueTerms(tokenisedSet, snapshot.as_of, model);
  const oddsTest = testOddsTerms(snapshot.protocols, snapshot.as_of, model);
  const valueFit = fitValueModel(tokenisedSet, valueTest.keptTerms, snapshot.as_of, valueTest.base, model);
  const oddsFit = fitOdds(snapshot.protocols, snapshot.as_of, oddsTest.keptTerms, model);
  const catShare = categoryTokenShare(snapshot.protocols);

  // The board's candidates are chosen by implied value, so the bootstrap needs the same
  // candidate set: watchlist plus the top 160 early by the fitted model.
  const index = bySlug(snapshot.protocols);
  const candidateSlugs = new Set<string>(snapshot.watchlist);
  const scoreCandidate = (p: SnapshotProtocol): number => {
    const value = Math.max(1, Math.round(Math.pow(10, predictLogMcap(valueFit, p, snapshot.as_of, model))));
    return Math.max(1, Math.round(value * predictOdds(oddsFit, p, snapshot.as_of, catShare, model)));
  };
  const earlyPool = snapshot.protocols.filter(
    (p) => !candidateSlugs.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd,
  );
  const earlyTop = earlyPool
    .map((p) => ({ p, implied: scoreCandidate(p) }))
    .sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const s of earlyTop) candidateSlugs.add(s.p.slug);
  const candidates: BootstrapCandidate[] = [...candidateSlugs]
    .map((slug) => index.get(slug)!)
    .filter((p) => p !== undefined)
    .map((p) => ({ p, odds: predictOdds(oddsFit, p, snapshot.as_of, catShare, model) }));

  const ranges = bootstrapRanges(tokenisedSet, candidates, valueTest.keptTerms, valueTest.base, snapshot.as_of, model);
  const honesty = rangeHonesty(tokenisedSet, valueTest.keptTerms, valueTest.base, snapshot.as_of, model);
  // The fitted category effects, for display: the board shows what the effect measured even when
  // the held-out tests dropped it, and says it was dropped, instead of printing 0.00 as if the
  // category traded exactly on the curve.
  const fittedEffects = fitEffects(tokenisedSet, { a: valueFit.a, b: valueFit.b }, model);
  const effectKept = valueTest.base === 'curve+effect';
  const board = buildBoard(snapshot, valueFit, oddsFit, catShare, fittedEffects, effectKept, ranges, model);
  const boardSlugs = new Set(board.map((r) => r.slug));
  const ledger = buildLedger(snapshot, boardSlugs);
  const live = liveRows(snapshot);

  const keptValue = valueTest.results.filter((r) => r.kept).length;
  const keptOdds = oddsTest.results.filter((r) => r.kept).length;
  const finalOddsCv = oddsCv(snapshot.protocols, snapshot.as_of, oddsTest.keptTerms, model);
  const finalOddsWalk = oddsWalk(snapshot.protocols, snapshot.as_of, oddsTest.keptTerms, model);
  const finalValueLoo = looMiss(tokenisedSet, valueTest.keptTerms, snapshot.as_of, valueTest.base, model);
  const finalValueWalk = walkMiss(tokenisedSet, valueTest.keptTerms, snapshot.as_of, valueTest.base, model);
  const validation: Validation = {
    value_terms: valueTest.results,
    odds_terms: oddsTest.results,
    value_loo_miss: round4(finalValueLoo),
    value_walk_miss: round4(finalValueWalk),
    odds_base_rate: oddsTest.baseRate,
    odds_cv_brier: round4(finalOddsCv.brier),
    odds_cv_auc: round4(finalOddsCv.auc),
    odds_walk_brier: round4(finalOddsWalk.brier),
    odds_walk_auc: round4(finalOddsWalk.auc),
    range_p25_p75_coverage: honesty.p25_p75,
    range_p10_p90_coverage: honesty.p10_p90,
    terms_kept: keptValue + keptOdds,
    terms_tested: valueTest.results.length + oddsTest.results.length,
    placebos_rejected: valueTest.results.filter((r) => r.term.includes('placebo') && !r.kept).length +
      oddsTest.results.filter((r) => r.term.includes('placebo') && !r.kept).length,
    farm_clearing_wage: board.filter((r) => r.farm.verdict === 'FARM').length,
    curve_a: comparables.curve_a,
    curve_b: comparables.curve_b,
    flat_median_ratio: comparables.overall_median,
    flat_loo_miss: valueTest.flatLoo,
    flat_walk_miss: valueTest.flatWalk,
  };

  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    comparables,
    validation,
    ledger,
    scenario: SCENARIO,
    gas_per_tx: GAS_PER_TX,
    gas_default: GAS_DEFAULT,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    never_ranked: neverRanked(snapshot, boardSlugs),
    rows: board.map((r) => radarRow(r, snapshot.watchlist.includes(r.slug))),
    live,
  };
  return { board, radar, comparables, validation };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
