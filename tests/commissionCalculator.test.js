const { calculateCommission } = require('../utils/commissionCalculator');

const rule = {
  tier_1_rate: 5,
  tier_2_rate: 8,
  target_bonus: 2000,
  excellent_multiplier: 1.1,
  tds_percent: 10,
  min_commission: 500,
  max_commission: null,
};

function makeLog({ status = 'present', achievement = 100, revenue = 10000, incentives = 0 } = {}) {
  return {
    attendance: { status },
    targets: { achievement_pct: achievement },
    call_center_metrics: { revenue_generated: revenue },
    sales_metrics: { revenue_generated: 0 },
    incentives_earned: incentives,
  };
}

describe('calculateCommission', () => {
  test('throws on an empty log list', () => {
    expect(() => calculateCommission(rule, [])).toThrow();
  });

  test('uses tier_1 rate when average achievement is below 100%', () => {
    const logs = [makeLog({ achievement: 80, revenue: 10000 })];
    const result = calculateCommission(rule, logs);

    expect(result.breakdown.tier_used).toBe('tier_1');
    expect(result.breakdown.rate_applied).toBe(5);
    expect(result.breakdown.base_commission).toBe(500); // 10000 * 5%
    expect(result.breakdown.target_bonus).toBe(0); // below 100%, no bonus
  });

  test('uses tier_2 rate and awards the target bonus at exactly 100% achievement', () => {
    const logs = [makeLog({ achievement: 100, revenue: 10000 })];
    const result = calculateCommission(rule, logs);

    expect(result.breakdown.tier_used).toBe('tier_2');
    expect(result.breakdown.rate_applied).toBe(8);
    expect(result.breakdown.base_commission).toBe(800); // 10000 * 8%
    expect(result.breakdown.target_bonus).toBe(2000);
    expect(result.breakdown.excellent_bonus).toBe(0); // below 110%, no multiplier
  });

  test('applies the excellent-performance multiplier at >= 110% achievement', () => {
    const logs = [makeLog({ achievement: 120, revenue: 10000 })];
    const result = calculateCommission(rule, logs);

    // gross before multiplier = 800 (base) + 2000 (target bonus) = 2800
    // excellent bonus = 2800 * 0.1 = 280
    expect(result.breakdown.excellent_bonus).toBe(280);
    expect(result.gross_commission).toBe(3080);
  });

  test('averages achievement and sums revenue across multiple logs', () => {
    const logs = [
      makeLog({ achievement: 90, revenue: 5000 }),
      makeLog({ achievement: 110, revenue: 7000 }),
    ];
    const result = calculateCommission(rule, logs);

    expect(result.avg_target_achievement_pct).toBe(100); // (90 + 110) / 2
    expect(result.total_revenue_generated).toBe(12000);
    expect(result.total_days_logged).toBe(2);
  });

  test('counts present days correctly', () => {
    const logs = [
      makeLog({ status: 'present' }),
      makeLog({ status: 'present' }),
      makeLog({ status: 'absent' }),
    ];
    const result = calculateCommission(rule, logs);
    expect(result.present_days).toBe(2);
    expect(result.total_days_logged).toBe(3);
  });

  test('enforces the minimum commission guarantee', () => {
    const lowRule = { ...rule, min_commission: 5000 };
    const logs = [makeLog({ achievement: 50, revenue: 100 })]; // tiny commission
    const result = calculateCommission(lowRule, logs);
    expect(result.gross_commission).toBe(5000);
  });

  test('enforces the maximum commission cap', () => {
    const cappedRule = { ...rule, max_commission: 1000 };
    const logs = [makeLog({ achievement: 120, revenue: 100000 })]; // huge commission
    const result = calculateCommission(cappedRule, logs);
    expect(result.gross_commission).toBe(1000);
  });

  test('deducts TDS to produce the net commission', () => {
    const logs = [makeLog({ achievement: 100, revenue: 10000 })];
    const result = calculateCommission(rule, logs);
    // gross = 800 + 2000 = 2800; TDS 10% = 280; net = 2520
    expect(result.gross_commission).toBe(2800);
    expect(result.tds_deducted).toBe(280);
    expect(result.net_commission).toBe(2520);
  });

  test('includes incentives in the gross commission', () => {
    const logs = [makeLog({ achievement: 80, revenue: 10000, incentives: 300 })];
    const result = calculateCommission(rule, logs);
    // base 500 (tier 1) + 0 bonus + 300 incentive = 800 gross
    expect(result.gross_commission).toBe(800);
  });
});
