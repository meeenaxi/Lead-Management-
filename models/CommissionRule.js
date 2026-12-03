const mongoose = require('mongoose');

// Defines commission calculation rules per role
// These rules are set by management and referenced during commission calculation

const commissionRuleSchema = new mongoose.Schema({

  // Which role this rule applies to
  role: {
    type: String,
    required: [true, 'Role is required'],
    enum: ['call_center_agent', 'dispatcher', 'sales', 'manager', 'marketing'],
    unique: true  // One rule set per role
  },

  // Tier-based commission rates (percentage of revenue generated)
  // Tier 1 = below target, Tier 2 = above target
  tier_1_rate: {
    type: Number,
    required: [true, 'Tier 1 rate is required'],
    min: 0,
    max: 100,
    comment: 'Commission % when achievement is below 100% of target'
  },

  tier_2_rate: {
    type: Number,
    required: [true, 'Tier 2 rate is required'],
    min: 0,
    max: 100,
    comment: 'Commission % when achievement is 100% or more of target'
  },

  // Bonus for hitting/exceeding target (flat amount in INR)
  target_bonus: {
    type: Number,
    default: 0,
    comment: 'Flat bonus in INR if achievement >= 100%'
  },

  // Extra multiplier for excellent performance (achievement >= 110%)
  excellent_multiplier: {
    type: Number,
    default: 1.0,
    comment: 'Multiply gross commission by this if achievement >= 110%'
  },

  // TDS (Tax Deducted at Source) percentage
  tds_percent: {
    type: Number,
    default: 10,
    min: 0,
    max: 30,
    comment: 'TDS percentage deducted from gross commission'
  },

  // Minimum commission guaranteed per month regardless of performance
  min_commission: {
    type: Number,
    default: 0,
    comment: 'Minimum commission guaranteed per month in INR'
  },

  // Maximum commission cap per month
  max_commission: {
    type: Number,
    default: null,
    comment: 'Maximum commission allowed per month in INR (null = no cap)'
  },

  // Flag if this rule is currently active
  is_active: {
    type: Boolean,
    default: true
  },

  // Notes for management reference
  notes: {
    type: String,
    trim: true
  }

}, {
  timestamps: true
});

// Note: role already has an index via unique:true above

const CommissionRule = mongoose.model('CommissionRule', commissionRuleSchema);

module.exports = CommissionRule;