// seed.js
// Run this ONCE to create commission rules for all 5 roles
// Usage: node seed.js
// Run from inside employee-api/ folder

require('dotenv').config();
const mongoose = require('mongoose');
const CommissionRule = require('./models/CommissionRule');

const rules = [
  {
    role: 'call_center_agent',
    tier_1_rate: 5,
    tier_2_rate: 8,
    target_bonus: 2000,
    excellent_multiplier: 1.1,
    tds_percent: 10,
    min_commission: 500,
    max_commission: null,
    notes: 'Based on revenue generated from bookings'
  },
  {
    role: 'dispatcher',
    tier_1_rate: 3,
    tier_2_rate: 5,
    target_bonus: 1500,
    excellent_multiplier: 1.1,
    tds_percent: 10,
    min_commission: 500,
    max_commission: null,
    notes: 'Based on successful assignments made'
  },
  {
    role: 'sales',
    tier_1_rate: 6,
    tier_2_rate: 10,
    target_bonus: 5000,
    excellent_multiplier: 1.15,
    tds_percent: 10,
    min_commission: 1000,
    max_commission: null,
    notes: 'Based on revenue from closed deals'
  },
  {
    role: 'manager',
    tier_1_rate: 2,
    tier_2_rate: 4,
    target_bonus: 3000,
    excellent_multiplier: 1.1,
    tds_percent: 10,
    min_commission: 1000,
    max_commission: null,
    notes: 'Based on team revenue performance'
  },
  {
    role: 'marketing',
    tier_1_rate: 3,
    tier_2_rate: 5,
    target_bonus: 2000,
    excellent_multiplier: 1.1,
    tds_percent: 10,
    min_commission: 500,
    max_commission: null,
    notes: 'Based on leads and revenue attributed to campaigns'
  }
];

const seed = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB:', process.env.MONGODB_URI);

    for (const rule of rules) {
      const existing = await CommissionRule.findOne({ role: rule.role });
      if (existing) {
        console.log(`⏭️  Skipping ${rule.role} — rule already exists`);
        continue;
      }
      await CommissionRule.create(rule);
      console.log(`Created rule for: ${rule.role}`);
    }

    console.log('\nAll commission rules are set up!');
    console.log('You can verify at: GET http://localhost:5000/api/commission/rules');
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
};

seed();