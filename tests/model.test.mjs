// Token Radar model tests: boundary conditions of the radar-2 model.
// Run: node --test tests/
// (Node 22.18+ runs the TypeScript import as-is; nothing is installed.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODEL,
  ageDays,
  boardIssue,
  buildBoard,
  farmSteps,
  impliedValue,
  isPreToken,
  isRankable,
  radarRow,
  riskOf,
  stepText,
} from '../lib/model.ts';

function proto(over = {}) {
  return {
    slug: 'test-proto',
    name: 'Test Protocol',
    category: 'Lending',
    chains: ['Ethereum'],
    tvl_usd: 100_000_000,
    change_7d: 10,
    mcap_usd: null,
    listed_at: '2025-11-14',
    gecko_id: null,
    symbol: null,
    ...over,
  };
}

test('growth clamps at the floor and the cap', () => {
  assert.equal(impliedValue(proto({ change_7d: -100 }), '2026-11-14', MODEL).growthPct, -50);
  assert.equal(impliedValue(proto({ change_7d: 200 }), '2026-11-14', MODEL).growthPct, 150);
  assert.equal(impliedValue(proto({ change_7d: null }), '2026-11-14', MODEL).growthPct, 0);
});

test('maturity runs 0.70 at day zero to 1.00 at 1460 days', () => {
  assert.equal(impliedValue(proto({ listed_at: '2026-11-14' }), '2026-11-14', MODEL).maturityMult, 0.7);
  assert.equal(impliedValue(proto({ listed_at: '2020-01-01' }), '2026-11-14', MODEL).maturityMult, 1);
  assert.equal(impliedValue(proto({ listed_at: null }), '2026-11-14', MODEL).age, null);
});

test('breadth is 1.00 on one chain and 1.15 on six or more', () => {
  assert.equal(impliedValue(proto({ chains: ['Ethereum'] }), '2026-11-14', MODEL).breadthMult, 1);
  assert.equal(
    impliedValue(proto({ chains: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }), '2026-11-14', MODEL).breadthMult,
    1.15,
  );
});

test('implied value is base times the three multipliers', () => {
  const v = impliedValue(proto(), '2026-11-14', MODEL);
  assert.equal(v.implied, Math.round(v.base * v.growthMult * v.maturityMult * v.breadthMult));
});

test('ageDays counts whole days and tolerates a missing date', () => {
  assert.equal(ageDays('2026-11-14', '2026-11-04'), 10);
  assert.equal(ageDays('2026-11-14', null), null);
});

test('isPreToken and isRankable enforce the exclusion rules', () => {
  assert.equal(isPreToken(proto()), true);
  assert.equal(isPreToken(proto({ mcap_usd: 1 })), false);
  assert.equal(isRankable(proto()), true);
  assert.equal(isRankable(proto({ category: 'Bridge' })), false);
  assert.equal(isRankable(proto({ category: 'Cross Chain Bridge' })), false);
  assert.equal(isRankable(proto({ category: 'Staking Pool' })), false);
  assert.equal(isRankable(proto({ name: 'Test Protocol V2' })), false);
  assert.equal(isRankable(proto({ name: 'Binance Staked Thing' })), false);
  assert.equal(isRankable(proto({ name: 'Wrapped Test' })), false);
  assert.equal(isRankable(proto({ category: 'CEX' })), false);
});

test('riskOf bands youth, cooling, single-chain and thin TVL', () => {
  const young = riskOf(proto({ listed_at: '2026-10-01' }), 44);
  assert.equal(young.band, 'High');
  assert.ok(young.flags.some((f) => f.startsWith('Young protocol')));
  const calm = riskOf(proto({ listed_at: '2020-01-01', chains: ['A', 'B'], change_7d: 5 }), 2000);
  assert.equal(calm.band, 'Low');
  assert.equal(calm.score, 15);
});

test('farmSteps always yields seven steps inside the gate limits', () => {
  for (const category of ['Lending', 'Dexs', 'Bridge', 'RWA', null]) {
    const steps = farmSteps(proto({ category }), 400).map(stepText);
    assert.equal(steps.length, 7);
    for (const s of steps) {
      assert.ok(s.length >= 20 && s.length <= 600, `${category}: ${s.length} chars`);
      assert.ok(!s.endsWith('...'), `${category}: truncated step`);
    }
  }
});

test('buildBoard covers the watchlist with ranks 1..N and passes boardIssue', () => {
  const snapshot = {
    as_of: '2026-11-14',
    source: 'test',
    floor_usd: 50_000_000,
    protocols: [
      proto({ slug: 'alpha', name: 'Alpha', tvl_usd: 80_000_000 }),
      proto({ slug: 'beta', name: 'Beta', tvl_usd: 60_000_000, change_7d: -20 }),
      proto({ slug: 'gamma', name: 'Gamma', tvl_usd: 5_000_000, category: 'Dexs' }),
      proto({ slug: 'delta', name: 'Delta', tvl_usd: 200_000_000, mcap_usd: 1, gecko_id: 'x', symbol: 'D' }),
    ],
    watchlist: ['alpha', 'beta'],
  };
  const board = buildBoard(snapshot);
  assert.equal(board.length, 3); // delta has a token; gamma is below the floor but rankable
  assert.deepEqual(
    board.map((r) => r.slug).sort(),
    ['alpha', 'beta', 'gamma'],
  );
  assert.deepEqual(
    board.map((r) => r.rank),
    [1, 2, 3],
  );
  assert.equal(boardIssue(board, snapshot), null);
});

test('radarRow carries the clamped growth_pct the dashboard displays', () => {
  const snapshot = {
    as_of: '2026-11-14',
    source: 'test',
    floor_usd: 50_000_000,
    protocols: [
      proto({ slug: 'spike', name: 'Spike', tvl_usd: 100_000_000, change_7d: 4448.4747 }),
    ],
    watchlist: ['spike'],
  };
  const board = buildBoard(snapshot);
  assert.equal(board.length, 1);
  assert.equal(board[0].model.growth_pct, 150);
  const row = radarRow(board[0]);
  assert.equal(row.growth_pct, 150); // dashboard shows +150%, not the raw +4448%
  assert.equal(row.change_7d, 4448.4747); // raw figure kept for the "(capped from …)" note
  assert.equal(row.growth_multiplier, 1.9);
});
