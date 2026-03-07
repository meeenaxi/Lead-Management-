const mongoose = require('mongoose');

// Stores customers with attribution — tracks how they were acquired

const customerSchema = new mongoose.Schema({

  // ── IDENTITY ─────────────────────────────────────────────
  customer_id: {
    type: String,
    required: [true, 'Customer ID is required'],
    unique: true,
    trim: true,
    comment: 'e.g. CUST001'
  },

  name: {
    type: String,
    required: [true, 'Customer name is required'],
    trim: true
  },

  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    trim: true
  },

  email: {
    type: String,
    lowercase: true,
    trim: true,
    match: [/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email']
  },

  // ── ACQUISITION / ATTRIBUTION ────────────────────────────
  acquisition: {
    source: {
      type: String,
      enum: ['google_ads', 'facebook', 'instagram', 'referral', 'walk_in', 'sms', 'email', 'other'],
      default: 'other',
      comment: 'Which channel this customer came from'
    },
    campaign_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      default: null,
      comment: 'Links to Campaign if acquired via a campaign'
    },
    referral_code: {
      type: String,
      trim: true,
      uppercase: true,
      comment: 'Referral code used during signup (if any)'
    },
    acquired_on: {
      type: Date,
      default: Date.now,
      comment: 'When the customer first registered/appeared'
    }
  },

  // ── RIDE STATS ───────────────────────────────────────────
  ride_stats: {
    total_rides: { type: Number, default: 0 },
    total_spent: { type: Number, default: 0, comment: 'Total INR spent by this customer' },
    last_ride_date: { type: Date },
    avg_rating_given: { type: Number, default: 0, min: 0, max: 5 }
  },

  // ── STATUS ───────────────────────────────────────────────
  status: {
    type: String,
    enum: ['active', 'inactive', 'churned'],
    default: 'active'
  },

  // ── ADDRESS ──────────────────────────────────────────────
  address: {
    city: String,
    state: String,
    pincode: String
  },

  notes: {
    type: String,
    trim: true
  }

}, {
  timestamps: true
});

// Note: customer_id already has an index via unique:true above
customerSchema.index({ 'acquisition.campaign_id': 1 });
customerSchema.index({ 'acquisition.source': 1 });
customerSchema.index({ status: 1 });

const Customer = mongoose.model('Customer', customerSchema);

module.exports = Customer;