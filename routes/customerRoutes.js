const express = require('express');
const router = express.Router();
const Customer = require('../models/Customer');
const Campaign = require('../models/Campaign');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { body } = require('express-validator');

const customerValidators = [
  body('customer_id').trim().notEmpty().withMessage('customer_id is required'),
  body('name').trim().notEmpty().withMessage('name is required'),
  body('phone').trim().notEmpty().withMessage('phone is required'),
  body('email').optional({ checkFalsy: true }).isEmail().withMessage('email must be valid'),
];

// ─────────────────────────────────────────────────────────────
// POST /api/customers
// Register a new customer with attribution
// Body: { customer_id, name, phone, email, acquisition: { source, referral_code } }
// ─────────────────────────────────────────────────────────────
router.post('/', protect, customerValidators, validate, async (req, res) => {
  try {
    const { acquisition } = req.body;

    // If a referral_code is provided, find the campaign it belongs to
    if (acquisition?.referral_code) {
      const campaign = await Campaign.findOne({ referral_code: acquisition.referral_code.toUpperCase() });
      if (campaign) {
        req.body.acquisition.campaign_id = campaign._id;
        req.body.acquisition.source = 'referral';

        // Update campaign's leads_generated count
        await Campaign.findByIdAndUpdate(campaign._id, {
          $inc: { 'performance.leads_generated': 1 }
        });
      }
    }

    const customer = new Customer(req.body);
    const saved = await customer.save();

    res.status(201).json({ success: true, message: 'Customer created', data: saved });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'Customer ID already exists', error: error.message });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: 'Validation failed', error: error.message });
    }
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/customers
// Get all customers (with optional filters)
// Query: status, source
// ─────────────────────────────────────────────────────────────
router.get('/', protect, async (req, res) => {
  try {
    const { status, source, page = 1, limit = 50 } = req.query;
    let filter = {};
    if (status) filter.status = status;
    if (source) filter['acquisition.source'] = source;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Customer.countDocuments(filter);
    const customers = await Customer.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    res.status(200).json({
      success: true,
      count: customers.length,
      total,
      page: parseInt(page),
      total_pages: Math.ceil(total / parseInt(limit)),
      data: customers
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/customers/by-source/stats
// Breakdown of customers by acquisition source
//
// NOTE: this is registered before GET /:customer_id on purpose. Express
// matches routes in order, so if this came after /:customer_id, a request
// to /by-source/stats would be matched as a lookup for customer_id
// "by-source" and this route would never run.
// ─────────────────────────────────────────────────────────────
router.get('/by-source/stats', protect, async (req, res) => {
  try {
    const stats = await Customer.aggregate([
      {
        $group: {
          _id: '$acquisition.source',
          total_customers: { $sum: 1 },
          total_revenue: { $sum: '$ride_stats.total_spent' },
          total_rides: { $sum: '$ride_stats.total_rides' },
          avg_spent: { $avg: '$ride_stats.total_spent' }
        }
      },
      { $sort: { total_customers: -1 } }
    ]);

    res.status(200).json({ success: true, count: stats.length, data: stats });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/customers/:customer_id
// Get a single customer by their customer_id (not MongoDB _id)
// ─────────────────────────────────────────────────────────────
router.get('/:customer_id', protect, async (req, res) => {
  try {
    const customer = await Customer.findOne({ customer_id: req.params.customer_id });
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });
    res.status(200).json({ success: true, data: customer });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// PUT /api/customers/:customer_id
// Update customer data (e.g. ride_stats after a ride)
// ─────────────────────────────────────────────────────────────
router.put('/:customer_id', protect, async (req, res) => {
  try {
    const customer = await Customer.findOneAndUpdate(
      { customer_id: req.params.customer_id },
      req.body,
      { new: true, runValidators: true }
    );
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });
    res.status(200).json({ success: true, message: 'Customer updated', data: customer });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

module.exports = router;
