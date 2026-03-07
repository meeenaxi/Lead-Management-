const mongoose = require('mongoose');

// Stores the calculated monthly commission for each employee
// Created when POST /api/commission/calculate is called

const commissionPaymentSchema = new mongoose.Schema({

  // ── WHO ──────────────────────────────────────────────────
  emp_id: {
    type: String,
    required: [true, 'Employee ID is required'],
    trim: true
  },

  employee_name: {
    type: String,
    required: true,
    trim: true
  },

  role: {
    type: String,
    required: true,
    enum: ['call_center_agent', 'dispatcher', 'sales', 'manager', 'marketing']
  },

  // ── PERIOD ───────────────────────────────────────────────
  // e.g. "2025-02"
  month: {
    type: String,
    required: [true, 'Month is required'],
    match: [/^\d{4}-\d{2}$/, 'Month must be in YYYY-MM format']
  },

  // ── PERFORMANCE SUMMARY (snapshot at time of calculation) ─
  total_days_logged: { type: Number, default: 0 },
  present_days: { type: Number, default: 0 },
  avg_target_achievement_pct: { type: Number, default: 0 },
  total_revenue_generated: { type: Number, default: 0 },

  // ── COMMISSION BREAKDOWN ─────────────────────────────────
  breakdown: {
    // The rule used (snapshot of rates at time of calculation)
    tier_used: {
      type: String,
      enum: ['tier_1', 'tier_2'],
      comment: 'Which tier was applied based on achievement'
    },
    rate_applied: { type: Number, default: 0, comment: 'Commission rate % applied' },
    base_commission: { type: Number, default: 0, comment: 'Revenue × rate' },
    target_bonus: { type: Number, default: 0, comment: 'Flat bonus if target met' },
    excellent_bonus: { type: Number, default: 0, comment: 'Extra if achievement >= 110%' },
    gross_commission: { type: Number, default: 0, comment: 'Sum before TDS' },
  },

  // ── FINAL AMOUNTS ────────────────────────────────────────
  gross_commission: { type: Number, default: 0 },
  tds_percent: { type: Number, default: 0 },
  tds_deducted: { type: Number, default: 0 },
  net_commission: { type: Number, default: 0, comment: 'Gross - TDS, final payout' },

  // ── STATUS ───────────────────────────────────────────────
  status: {
    type: String,
    enum: ['calculated', 'approved', 'paid'],
    default: 'calculated'
  },

  paid_at: { type: Date },

  // ── META ─────────────────────────────────────────────────
  notes: { type: String, trim: true },
  calculated_by: { type: String, trim: true }  // manager/admin who triggered this

}, {
  timestamps: true
});

// Prevent duplicate commission records for the same employee+month
commissionPaymentSchema.index({ emp_id: 1, month: 1 }, { unique: true });
commissionPaymentSchema.index({ month: 1 });
commissionPaymentSchema.index({ status: 1 });

const CommissionPayment = mongoose.model('CommissionPayment', commissionPaymentSchema);

module.exports = CommissionPayment;
