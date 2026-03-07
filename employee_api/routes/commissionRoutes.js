const express = require('express');
const router = express.Router();
const CommissionRule = require('../models/CommissionRule');
const CommissionPayment = require('../models/CommissionPayment');
const Employee = require('../models/Employee');
const PerformanceLog = require('../models/PerformanceLog');
const { protect } = require('../middleware/auth');

// ─────────────────────────────────────────────────────────────
// COMMISSION RULES MANAGEMENT
// ─────────────────────────────────────────────────────────────

// POST /api/commission/rules
// Create a commission rule for a role
// Body: { role, tier_1_rate, tier_2_rate, target_bonus, excellent_multiplier, tds_percent }
router.post('/rules', protect, async (req, res) => {
  try {
    const rule = new CommissionRule(req.body);
    const saved = await rule.save();
    res.status(201).json({
      success: true,
      message: 'Commission rule created',
      data: saved
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'A commission rule for this role already exists. Use PUT to update it.',
        error: error.message
      });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: 'Validation failed', error: error.message });
    }
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// GET /api/commission/rules
// Get all commission rules
router.get('/rules', protect, async (req, res) => {
  try {
    const rules = await CommissionRule.find().sort({ role: 1 });
    res.status(200).json({ success: true, count: rules.length, data: rules });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// GET /api/commission/rules/:role
// Get rule for a specific role
router.get('/rules/:role', protect, async (req, res) => {
  try {
    const rule = await CommissionRule.findOne({ role: req.params.role });
    if (!rule) {
      return res.status(404).json({ success: false, message: `No commission rule found for role: ${req.params.role}` });
    }
    res.status(200).json({ success: true, data: rule });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// PUT /api/commission/rules/:role
// Update commission rule for a role
router.put('/rules/:role', protect, async (req, res) => {
  try {
    const rule = await CommissionRule.findOneAndUpdate(
      { role: req.params.role },
      req.body,
      { new: true, runValidators: true }
    );
    if (!rule) {
      return res.status(404).json({ success: false, message: `No commission rule found for role: ${req.params.role}` });
    }
    res.status(200).json({ success: true, message: 'Commission rule updated', data: rule });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// COMMISSION CALCULATION
// ─────────────────────────────────────────────────────────────

// POST /api/commission/calculate
// Calculate commission for one employee for a given month
// Body: { emp_id, month } e.g. { "emp_id": "EMP001", "month": "2025-02" }
router.post('/calculate', protect, async (req, res) => {
  try {
    const { emp_id, month } = req.body;

    if (!emp_id || !month) {
      return res.status(400).json({ success: false, message: 'emp_id and month are required' });
    }

    // Validate month format
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ success: false, message: 'month must be in YYYY-MM format' });
    }

    // 1. Find employee
    const employee = await Employee.findOne({ emp_id });
    if (!employee) {
      return res.status(404).json({ success: false, message: `No employee found with emp_id: ${emp_id}` });
    }

    // 2. Find commission rule for this role
    const rule = await CommissionRule.findOne({ role: employee.role, is_active: true });
    if (!rule) {
      return res.status(404).json({
        success: false,
        message: `No active commission rule found for role: ${employee.role}. Please create one first at POST /api/commission/rules`
      });
    }

    // 3. Fetch all performance logs for this employee this month
    const [year, mon] = month.split('-');
    const startDate = new Date(year, mon - 1, 1);
    const endDate = new Date(year, mon, 0, 23, 59, 59);

    const logs = await PerformanceLog.find({
      emp_id,
      date: { $gte: startDate, $lte: endDate }
    });

    if (logs.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No performance logs found for ${emp_id} in ${month}`
      });
    }

    // 4. Calculate aggregates from logs
    const totalDays = logs.length;
    const presentDays = logs.filter(l => l.attendance.status === 'present').length;
    const avgAchievement = parseFloat(
      (logs.reduce((s, l) => s + l.targets.achievement_pct, 0) / totalDays).toFixed(1)
    );
    const totalRevenue = parseFloat(
      logs.reduce((s, l) =>
        s + l.call_center_metrics.revenue_generated + l.sales_metrics.revenue_generated
      , 0).toFixed(2)
    );
    const totalIncentives = logs.reduce((s, l) => s + l.incentives_earned, 0);

    // 5. Calculate commission
    const tierUsed = avgAchievement >= 100 ? 'tier_2' : 'tier_1';
    const rateApplied = tierUsed === 'tier_2' ? rule.tier_2_rate : rule.tier_1_rate;

    // Base commission = total revenue × rate %
    const baseCommission = parseFloat(((totalRevenue * rateApplied) / 100).toFixed(2));

    // Target bonus (flat) if avg achievement >= 100%
    const targetBonus = avgAchievement >= 100 ? rule.target_bonus : 0;

    // Gross before multiplier
    let grossBeforeMultiplier = baseCommission + targetBonus + totalIncentives;

    // Excellent performance multiplier if avg achievement >= 110%
    const multiplier = avgAchievement >= 110 ? rule.excellent_multiplier : 1.0;
    const excellentBonus = parseFloat(((grossBeforeMultiplier * multiplier) - grossBeforeMultiplier).toFixed(2));
    let grossCommission = parseFloat((grossBeforeMultiplier + excellentBonus).toFixed(2));

    // Apply min/max caps
    if (grossCommission < rule.min_commission) grossCommission = rule.min_commission;
    if (rule.max_commission !== null && grossCommission > rule.max_commission) {
      grossCommission = rule.max_commission;
    }

    // TDS deduction
    const tdsDeducted = parseFloat(((grossCommission * rule.tds_percent) / 100).toFixed(2));
    const netCommission = parseFloat((grossCommission - tdsDeducted).toFixed(2));

    // 6. Upsert commission payment record
    const commissionData = {
      emp_id,
      employee_name: employee.name,
      role: employee.role,
      month,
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
        gross_commission: grossCommission
      },
      gross_commission: grossCommission,
      tds_percent: rule.tds_percent,
      tds_deducted: tdsDeducted,
      net_commission: netCommission,
      status: 'calculated',
      calculated_by: req.user ? req.user.username : 'system'
    };

    // Use findOneAndUpdate with upsert to avoid duplicates
    const payment = await CommissionPayment.findOneAndUpdate(
      { emp_id, month },
      commissionData,
      { new: true, upsert: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: `Commission calculated for ${employee.name} (${month})`,
      data: payment
    });

  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: 'Validation failed', error: error.message });
    }
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// POST /api/commission/calculate-all
// Calculate commission for ALL employees for a given month
// Body: { month }
router.post('/calculate-all', protect, async (req, res) => {
  try {
    const { month } = req.body;
    if (!month) return res.status(400).json({ success: false, message: 'month is required' });
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ success: false, message: 'month must be in YYYY-MM format' });
    }

    const employees = await Employee.find({ status: 'active' });
    const results = { success: [], failed: [] };

    for (const emp of employees) {
      try {
        // Reuse the calculate logic by making an internal call
        const rule = await CommissionRule.findOne({ role: emp.role, is_active: true });
        if (!rule) {
          results.failed.push({ emp_id: emp.emp_id, reason: `No active rule for role: ${emp.role}` });
          continue;
        }

        const [year, mon] = month.split('-');
        const logs = await PerformanceLog.find({
          emp_id: emp.emp_id,
          date: { $gte: new Date(year, mon - 1, 1), $lte: new Date(year, mon, 0, 23, 59, 59) }
        });

        if (logs.length === 0) {
          results.failed.push({ emp_id: emp.emp_id, reason: 'No performance logs for this month' });
          continue;
        }

        const totalRevenue = logs.reduce((s, l) =>
          s + l.call_center_metrics.revenue_generated + l.sales_metrics.revenue_generated, 0);
        const avgAchievement = logs.reduce((s, l) => s + l.targets.achievement_pct, 0) / logs.length;
        const tierUsed = avgAchievement >= 100 ? 'tier_2' : 'tier_1';
        const rateApplied = tierUsed === 'tier_2' ? rule.tier_2_rate : rule.tier_1_rate;
        const baseCommission = (totalRevenue * rateApplied) / 100;
        const targetBonus = avgAchievement >= 100 ? rule.target_bonus : 0;
        const totalIncentives = logs.reduce((s, l) => s + l.incentives_earned, 0);
        let gross = baseCommission + targetBonus + totalIncentives;
        const multiplier = avgAchievement >= 110 ? rule.excellent_multiplier : 1.0;
        const excellentBonus = (gross * multiplier) - gross;
        gross = parseFloat((gross + excellentBonus).toFixed(2));
        if (gross < rule.min_commission) gross = rule.min_commission;
        if (rule.max_commission !== null && gross > rule.max_commission) gross = rule.max_commission;
        const tdsDeducted = parseFloat(((gross * rule.tds_percent) / 100).toFixed(2));
        const net = parseFloat((gross - tdsDeducted).toFixed(2));

        await CommissionPayment.findOneAndUpdate(
          { emp_id: emp.emp_id, month },
          {
            emp_id: emp.emp_id,
            employee_name: emp.name,
            role: emp.role,
            month,
            total_days_logged: logs.length,
            present_days: logs.filter(l => l.attendance.status === 'present').length,
            avg_target_achievement_pct: parseFloat(avgAchievement.toFixed(1)),
            total_revenue_generated: parseFloat(totalRevenue.toFixed(2)),
            breakdown: { tier_used: tierUsed, rate_applied: rateApplied, base_commission: parseFloat(baseCommission.toFixed(2)), target_bonus: targetBonus, excellent_bonus: parseFloat(excellentBonus.toFixed(2)), gross_commission: gross },
            gross_commission: gross,
            tds_percent: rule.tds_percent,
            tds_deducted: tdsDeducted,
            net_commission: net,
            status: 'calculated',
            calculated_by: req.user ? req.user.username : 'system'
          },
          { new: true, upsert: true }
        );

        results.success.push({ emp_id: emp.emp_id, name: emp.name, net_commission: net });
      } catch (err) {
        results.failed.push({ emp_id: emp.emp_id, reason: err.message });
      }
    }

    res.status(200).json({
      success: true,
      message: `Commission calculation complete for ${month}`,
      total_employees: employees.length,
      successful: results.success.length,
      failed: results.failed.length,
      data: results
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// COMMISSION HISTORY & QUERIES
// ─────────────────────────────────────────────────────────────

// GET /api/commission/:emp_id
// Get all commission records for a specific employee
router.get('/:emp_id', protect, async (req, res) => {
  try {
    const { emp_id } = req.params;

    const employee = await Employee.findOne({ emp_id });
    if (!employee) {
      return res.status(404).json({ success: false, message: `No employee found with emp_id: ${emp_id}` });
    }

    const commissions = await CommissionPayment.find({ emp_id }).sort({ month: -1 });

    const totalNet = commissions.reduce((s, c) => s + c.net_commission, 0);

    res.status(200).json({
      success: true,
      employee: { emp_id, name: employee.name, role: employee.role },
      total_records: commissions.length,
      total_net_commission_all_time: parseFloat(totalNet.toFixed(2)),
      data: commissions
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// GET /api/commission/month/:month
// Get all commission records for a given month (all employees)
// Example: /api/commission/month/2025-02
router.get('/month/:month', protect, async (req, res) => {
  try {
    const { month } = req.params;

    const commissions = await CommissionPayment.find({ month }).sort({ net_commission: -1 });

    const totalPayout = commissions.reduce((s, c) => s + c.net_commission, 0);
    const totalTDS = commissions.reduce((s, c) => s + c.tds_deducted, 0);

    res.status(200).json({
      success: true,
      month,
      total_employees: commissions.length,
      total_net_payout: parseFloat(totalPayout.toFixed(2)),
      total_tds_deducted: parseFloat(totalTDS.toFixed(2)),
      data: commissions
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// PUT /api/commission/status/:id
// Update commission payment status (calculated → approved → paid)
// Body: { status, paid_at }
router.put('/status/:id', protect, async (req, res) => {
  try {
    const { status, paid_at } = req.body;
    const allowed = ['calculated', 'approved', 'paid'];

    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: `status must be one of: ${allowed.join(', ')}` });
    }

    const updateData = { status };
    if (status === 'paid') {
      updateData.paid_at = paid_at ? new Date(paid_at) : new Date();
    }

    const payment = await CommissionPayment.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true }
    );

    if (!payment) {
      return res.status(404).json({ success: false, message: 'Commission record not found' });
    }

    res.status(200).json({
      success: true,
      message: `Commission status updated to ${status}`,
      data: payment
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

module.exports = router;
