const express = require('express');
const router = express.Router();
const CommissionRule = require('../models/CommissionRule');
const CommissionPayment = require('../models/CommissionPayment');
const Employee = require('../models/Employee');
const PerformanceLog = require('../models/PerformanceLog');
const { protect } = require('../middleware/auth');
const { calculateCommission } = require('../utils/commissionCalculator');

const MONTH_FORMAT = /^\d{4}-\d{2}$/;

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
    if (!MONTH_FORMAT.test(month)) {
      return res.status(400).json({ success: false, message: 'month must be in YYYY-MM format' });
    }

    const employee = await Employee.findOne({ emp_id });
    if (!employee) {
      return res.status(404).json({ success: false, message: `No employee found with emp_id: ${emp_id}` });
    }

    const rule = await CommissionRule.findOne({ role: employee.role, is_active: true });
    if (!rule) {
      return res.status(404).json({
        success: false,
        message: `No active commission rule found for role: ${employee.role}. Please create one first at POST /api/commission/rules`
      });
    }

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

    const result = calculateCommission(rule, logs);

    const commissionData = {
      emp_id,
      employee_name: employee.name,
      role: employee.role,
      month,
      ...result,
      status: 'calculated',
      calculated_by: req.user ? req.user.username : 'system'
    };

    // Upsert so re-calculating the same employee+month never creates duplicates.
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
// Calculate commission for ALL active employees for a given month
// Body: { month }
router.post('/calculate-all', protect, async (req, res) => {
  try {
    const { month } = req.body;
    if (!month) return res.status(400).json({ success: false, message: 'month is required' });
    if (!MONTH_FORMAT.test(month)) {
      return res.status(400).json({ success: false, message: 'month must be in YYYY-MM format' });
    }

    const [year, mon] = month.split('-');
    const startDate = new Date(year, mon - 1, 1);
    const endDate = new Date(year, mon, 0, 23, 59, 59);

    const employees = await Employee.find({ status: 'active' });
    const results = { success: [], failed: [] };

    for (const emp of employees) {
      try {
        const rule = await CommissionRule.findOne({ role: emp.role, is_active: true });
        if (!rule) {
          results.failed.push({ emp_id: emp.emp_id, reason: `No active rule for role: ${emp.role}` });
          continue;
        }

        const logs = await PerformanceLog.find({
          emp_id: emp.emp_id,
          date: { $gte: startDate, $lte: endDate }
        });

        if (logs.length === 0) {
          results.failed.push({ emp_id: emp.emp_id, reason: 'No performance logs for this month' });
          continue;
        }

        const result = calculateCommission(rule, logs);

        const payment = await CommissionPayment.findOneAndUpdate(
          { emp_id: emp.emp_id, month },
          {
            emp_id: emp.emp_id,
            employee_name: emp.name,
            role: emp.role,
            month,
            ...result,
            status: 'calculated',
            calculated_by: req.user ? req.user.username : 'system'
          },
          { new: true, upsert: true, runValidators: true }
        );

        results.success.push({ emp_id: emp.emp_id, name: emp.name, net_commission: payment.net_commission });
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

// GET /api/commission/month/:month
// Get all commission records for a given month (all employees)
// Example: /api/commission/month/2025-02
//
// NOTE: registered before GET /:emp_id below, or Express would match
// "/month/2025-02" as a lookup for emp_id "month".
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

module.exports = router;
