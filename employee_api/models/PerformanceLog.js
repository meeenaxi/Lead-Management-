const mongoose = require('mongoose');

const performanceLogSchema = new mongoose.Schema({

  // ── WHO & WHEN ───────────────────────────────────────────
  emp_id: {
    type: String,
    required: [true, 'Employee ID is required'],
    trim: true
  },
  employee_name: {
    type: String,
    required: [true, 'Employee name is required'],
    trim: true
  },
  role: {
    type: String,
    required: [true, 'Role is required'],
    enum: ['call_center_agent', 'dispatcher', 'sales', 'manager', 'marketing']
  },
  department: {
    type: String,
    required: [true, 'Department is required'],
    enum: ['customer_support', 'operations', 'sales_marketing', 'admin']
  },

  // ── DATE & SHIFT ─────────────────────────────────────────
  date: {
    type: Date,
    required: [true, 'Date is required'],
    default: Date.now
  },
  shift: {
    type: String,
    enum: ['morning', 'evening', 'night'],
    default: 'morning'
  },
  work_hours: {
    type: Number,
    default: 8
  },

  // ── ATTENDANCE ───────────────────────────────────────────
  attendance: {
    status: {
      type: String,
      enum: ['present', 'absent', 'half_day', 'leave'],
      default: 'present'
    },
    check_in_time: { type: String },   // "09:05 AM"
    check_out_time: { type: String }   // "06:02 PM"
  },

  // ── ROLE-SPECIFIC METRICS ─────────────────────────────────

  // FOR CALL CENTER AGENTS
  call_center_metrics: {
    calls_handled:    { type: Number, default: 0 },
    calls_missed:     { type: Number, default: 0 },
    bookings_made:    { type: Number, default: 0 },
    conversion_rate:  { type: Number, default: 0 },   // auto-calculated
    avg_call_duration_seconds: { type: Number, default: 0 },
    customer_satisfaction:     { type: Number, default: 0, min: 0, max: 5 },
    complaints_received:       { type: Number, default: 0 },
    revenue_generated:         { type: Number, default: 0 }
  },

  // FOR DISPATCHERS
  dispatcher_metrics: {
    assignments_made:            { type: Number, default: 0 },
    failed_assignments:          { type: Number, default: 0 },
    avg_assignment_time_seconds: { type: Number, default: 0 },
    eta_accuracy_percent:        { type: Number, default: 0 },
    peak_hour_efficiency:        { type: Number, default: 0 }
  },

  // FOR SALES TEAM
  sales_metrics: {
    calls_made:        { type: Number, default: 0 },
    leads_generated:   { type: Number, default: 0 },
    meetings_done:     { type: Number, default: 0 },
    deals_closed:      { type: Number, default: 0 },
    revenue_generated: { type: Number, default: 0 },
    follow_ups_done:   { type: Number, default: 0 }
  },

  // ── TARGETS ──────────────────────────────────────────────
  targets: {
    target_value:     { type: Number, default: 0 },
    achieved_value:   { type: Number, default: 0 },
    achievement_pct:  { type: Number, default: 0 }   // auto-calculated
  },

  // ── INCENTIVES & FEEDBACK ────────────────────────────────
  incentives_earned: { type: Number, default: 0 },

  manager_feedback: {
    rating:   { type: Number, min: 1, max: 5 },
    comment:  { type: String, trim: true },
    added_by: { type: String }
  },

  notes: { type: String, trim: true },

  // ── AUTO FLAGS ───────────────────────────────────────────
  flags: {
    excellent_performance: { type: Boolean, default: false },
    missed_target:         { type: Boolean, default: false },
    needs_attention:       { type: Boolean, default: false }
  }

}, {
  timestamps: true
});

// ── INDEXES for fast queries ──────────────────────────────
performanceLogSchema.index({ emp_id: 1 });
performanceLogSchema.index({ date: -1 });
performanceLogSchema.index({ emp_id: 1, date: -1 });
performanceLogSchema.index({ role: 1 });

// ── AUTO-CALCULATE fields before saving ──────────────────
performanceLogSchema.pre('save', function (next) {

  // Conversion rate for call center agents
  if (this.call_center_metrics.calls_handled > 0) {
    this.call_center_metrics.conversion_rate = parseFloat(
      ((this.call_center_metrics.bookings_made / this.call_center_metrics.calls_handled) * 100).toFixed(1)
    );
  }

  // Target achievement percentage
  if (this.targets.target_value > 0) {
    this.targets.achievement_pct = parseFloat(
      ((this.targets.achieved_value / this.targets.target_value) * 100).toFixed(1)
    );
  }

  // Auto flags
  this.flags.excellent_performance = this.targets.achievement_pct >= 110;
  this.flags.missed_target         = this.targets.achievement_pct < 80;
  this.flags.needs_attention       = this.targets.achievement_pct < 60;

});

const PerformanceLog = mongoose.model('PerformanceLog', performanceLogSchema);

module.exports = PerformanceLog;