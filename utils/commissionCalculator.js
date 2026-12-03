// ─────────────────────────────────────────────────────────────
// commissionCalculator.js
// Pure calculation logic shared by POST /api/commission/calculate
// and POST /api/commission/calculate-all, so the two endpoints can
// never drift out of sync with each other.
//
// Pulled out on purpose: no Mongoose/DB calls in here, so this is
// cheap to unit test (see tests/commissionCalculator.test.js).
// ─────────────────────────────────────────────────────────────

const round2 = (n) => parseFloat(n.toFixed(2));
const round1 = (n) => parseFloat(n.toFixed(1));

/**
 * Compute the commission breakdown for one employee for one month,
 * from their performance logs and the commission rule for their role.
 *
 * @param {object}   rule - a CommissionRule document (or plain object with the same shape)
 * @param {object[]} logs - PerformanceLog documents for that employee/month (must be non-empty)
 * @returns {object} commission breakdown, ready to spread into a CommissionPayment
 */
function calculateCommission(rule, logs) {
  if (!logs || logs.length === 0) {
    throw new Error('calculateCommission requires at least one performance log');
  }

  const totalDays = logs.length;
  const presentDays = logs.filter((l) => l.attendance.status === 'present').length;

  const avgAchievement = round1(
    logs.reduce((s, l) => s + l.targets.achievement_pct, 0) / totalDays
  );

  const totalRevenue = round2(
    logs.reduce(
      (s, l) => s + l.call_center_metrics.revenue_generated + l.sales_metrics.revenue_generated,
      0
    )
  );

  const totalIncentives = logs.reduce((s, l) => s + l.incentives_earned, 0);

  // Tier 2 applies once the employee hits (or exceeds) 100% of target.
  const tierUsed = avgAchievement >= 100 ? 'tier_2' : 'tier_1';
  const rateApplied = tierUsed === 'tier_2' ? rule.tier_2_rate : rule.tier_1_rate;

  const baseCommission = round2((totalRevenue * rateApplied) / 100);
  const targetBonus = avgAchievement >= 100 ? rule.target_bonus : 0;

  const grossBeforeMultiplier = baseCommission + targetBonus + totalIncentives;

  // Extra multiplier for exceptional performance (>= 110% of target).
  const multiplier = avgAchievement >= 110 ? rule.excellent_multiplier : 1.0;
  const excellentBonus = round2(grossBeforeMultiplier * multiplier - grossBeforeMultiplier);

  let grossCommission = round2(grossBeforeMultiplier + excellentBonus);

  // Apply the rule's min/max guardrails.
  if (grossCommission < rule.min_commission) grossCommission = rule.min_commission;
  if (rule.max_commission !== null && rule.max_commission !== undefined && grossCommission > rule.max_commission) {
    grossCommission = rule.max_commission;
  }

  const tdsDeducted = round2((grossCommission * rule.tds_percent) / 100);
  const netCommission = round2(grossCommission - tdsDeducted);

  return {
    total_days_logged: totalDays,
    present_days: presentDays,
    avg_target_achievement_pct: avgAchievement,
    total_revenue_generated: totalRevenue,
    breakdown: {
      tier_used: tierUsed,
      rate_applied: rateApplied,
      base_commission: baseCommission,
      target_bonus: targetBonus,
      excellent_bonus: excellentBonus,
      gross_commission: grossCommission,
    },
    gross_commission: grossCommission,
    tds_percent: rule.tds_percent,
    tds_deducted: tdsDeducted,
    net_commission: netCommission,
  };
}

module.exports = { calculateCommission };
