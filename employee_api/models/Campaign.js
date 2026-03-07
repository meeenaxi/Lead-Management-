const mongoose = require('mongoose');

// Stores marketing campaigns — used to track which ad sources bring customers

const campaignSchema = new mongoose.Schema({

  // ── BASIC INFO ───────────────────────────────────────────
  name: {
    type: String,
    required: [true, 'Campaign name is required'],
    trim: true
  },

  type: {
    type: String,
    required: [true, 'Campaign type is required'],
    enum: ['digital', 'referral', 'offline', 'social_media', 'sms', 'email'],
    comment: 'Type of marketing campaign'
  },

  description: {
    type: String,
    trim: true
  },

  // ── BUDGET ───────────────────────────────────────────────
  budget: {
    total: {
      type: Number,
      required: [true, 'Total budget is required'],
      min: 0,
      comment: 'Total approved budget in INR'
    },
    spent: {
      type: Number,
      default: 0,
      min: 0,
      comment: 'Amount spent so far in INR'
    },
    currency: {
      type: String,
      default: 'INR'
    }
  },

  // ── TIMELINE ─────────────────────────────────────────────
  start_date: {
    type: Date,
    required: [true, 'Start date is required']
  },

  end_date: {
    type: Date,
    required: [true, 'End date is required']
  },

  status: {
    type: String,
    enum: ['draft', 'active', 'paused', 'completed', 'cancelled'],
    default: 'draft'
  },

  // ── CHANNELS ─────────────────────────────────────────────
  // e.g. ["Google Ads", "Facebook", "Instagram"]
  channels: [{
    type: String,
    trim: true
  }],

  // ── TARGET AUDIENCE ──────────────────────────────────────
  target_audience: {
    type: String,
    trim: true,
    comment: 'Description of who this campaign targets'
  },

  // ── PERFORMANCE METRICS (auto-updated as customers come in) ──
  performance: {
    impressions: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    leads_generated: { type: Number, default: 0, comment: 'Total leads from this campaign' },
    customers_acquired: { type: Number, default: 0, comment: 'Leads who became customers' },
    total_revenue_attributed: { type: Number, default: 0, comment: 'Revenue from these customers' },
  },

  // ── ROI (auto-calculated) ────────────────────────────────
  roi_percent: {
    type: Number,
    default: 0,
    comment: '((Revenue - Budget Spent) / Budget Spent) × 100'
  },

  // ── REFERRAL CODE (if referral campaign) ─────────────────
  referral_code: {
    type: String,
    trim: true,
    uppercase: true,
    sparse: true,
    unique: true
  },

  // ── CREATED BY ───────────────────────────────────────────
  created_by: {
    type: String,
    trim: true
  },

  notes: {
    type: String,
    trim: true
  }

}, {
  timestamps: true
});

campaignSchema.index({ status: 1 });
campaignSchema.index({ start_date: -1 });
campaignSchema.index({ type: 1 });

const Campaign = mongoose.model('Campaign', campaignSchema);

module.exports = Campaign;
