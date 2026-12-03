const express = require('express');
const router = express.Router();
const Campaign = require('../models/Campaign');
const Customer = require('../models/Customer');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { body } = require('express-validator');

const campaignValidators = [
  body('name').trim().notEmpty().withMessage('name is required'),
  body('type').isIn(['digital', 'referral', 'offline', 'social_media', 'sms', 'email']).withMessage('invalid campaign type'),
  body('budget.total').isFloat({ min: 0 }).withMessage('budget.total must be a non-negative number'),
  body('start_date').isISO8601().withMessage('start_date must be a valid date'),
  body('end_date').isISO8601().withMessage('end_date must be a valid date'),
];

// ─────────────────────────────────────────────────────────────
// POST /api/campaigns
// Create a new marketing campaign
// ─────────────────────────────────────────────────────────────
router.post('/', protect, campaignValidators, validate, async (req, res) => {
  try {
    const campaign = new Campaign({ ...req.body, created_by: req.user?.username });
    const saved = await campaign.save();
    res.status(201).json({ success: true, message: 'Campaign created', data: saved });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'Referral code already exists', error: error.message });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, message: 'Validation failed', error: error.message });
    }
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/campaigns
// Get all campaigns (with optional filters)
// Query: status, type
// ─────────────────────────────────────────────────────────────
router.get('/', protect, async (req, res) => {
  try {
    const { status, type } = req.query;
    let filter = {};
    if (status) filter.status = status;
    if (type) filter.type = type;

    const campaigns = await Campaign.find(filter).sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: campaigns.length, data: campaigns });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/campaigns/:id
// Get a single campaign by MongoDB _id
// ─────────────────────────────────────────────────────────────
router.get('/:id', protect, async (req, res) => {
  try {
    const campaign = await Campaign.findById(req.params.id);
    if (!campaign) return res.status(404).json({ success: false, message: 'Campaign not found' });
    res.status(200).json({ success: true, data: campaign });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/campaigns/:id/roi
// Get a full ROI report for a campaign
// Calculates ROI from the customers attributed to this campaign
// ─────────────────────────────────────────────────────────────
router.get('/:id/roi', protect, async (req, res) => {
  try {
    const campaign = await Campaign.findById(req.params.id);
    if (!campaign) return res.status(404).json({ success: false, message: 'Campaign not found' });

    // Get all customers attributed to this campaign
    const customers = await Customer.find({ 'acquisition.campaign_id': campaign._id });

    const totalRevenue = customers.reduce((s, c) => s + c.ride_stats.total_spent, 0);
    const totalCustomers = customers.length;
    const totalRides = customers.reduce((s, c) => s + c.ride_stats.total_rides, 0);
    const budgetSpent = campaign.budget.spent || 0;

    // ROI = ((Revenue - Cost) / Cost) * 100
    const roi = budgetSpent > 0
      ? parseFloat((((totalRevenue - budgetSpent) / budgetSpent) * 100).toFixed(1))
      : 0;

    // Cost Per Acquisition
    const cpa = totalCustomers > 0
      ? parseFloat((budgetSpent / totalCustomers).toFixed(2))
      : 0;

    // Customer Lifetime Value (avg)
    const avgRevPerCustomer = totalCustomers > 0
      ? parseFloat((totalRevenue / totalCustomers).toFixed(2))
      : 0;

    // Update roi_percent on the campaign itself
    campaign.roi_percent = roi;
    campaign.performance.customers_acquired = totalCustomers;
    campaign.performance.total_revenue_attributed = parseFloat(totalRevenue.toFixed(2));
    await campaign.save();

    res.status(200).json({
      success: true,
      data: {
        campaign_id: campaign._id,
        campaign_name: campaign.name,
        campaign_type: campaign.type,
        status: campaign.status,
        budget_total: campaign.budget.total,
        budget_spent: budgetSpent,
        total_customers_acquired: totalCustomers,
        total_revenue_attributed: parseFloat(totalRevenue.toFixed(2)),
        total_rides: totalRides,
        roi_percent: roi,
        cost_per_acquisition: cpa,
        avg_revenue_per_customer: avgRevPerCustomer,
        // Funnel
        funnel: {
          impressions: campaign.performance.impressions,
          clicks: campaign.performance.clicks,
          leads: campaign.performance.leads_generated,
          customers: totalCustomers,
          click_through_rate: campaign.performance.impressions > 0
            ? parseFloat(((campaign.performance.clicks / campaign.performance.impressions) * 100).toFixed(2))
            : 0,
          lead_conversion_rate: campaign.performance.clicks > 0
            ? parseFloat(((campaign.performance.leads_generated / campaign.performance.clicks) * 100).toFixed(2))
            : 0,
          customer_conversion_rate: campaign.performance.leads_generated > 0
            ? parseFloat(((totalCustomers / campaign.performance.leads_generated) * 100).toFixed(2))
            : 0
        }
      }
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// PUT /api/campaigns/:id
// Update a campaign (e.g., update budget_spent, status, performance metrics)
// ─────────────────────────────────────────────────────────────
router.put('/:id', protect, async (req, res) => {
  try {
    const campaign = await Campaign.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    if (!campaign) return res.status(404).json({ success: false, message: 'Campaign not found' });
    res.status(200).json({ success: true, message: 'Campaign updated', data: campaign });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// DELETE /api/campaigns/:id
// Delete a campaign
// ─────────────────────────────────────────────────────────────
router.delete('/:id', protect, async (req, res) => {
  try {
    const campaign = await Campaign.findByIdAndDelete(req.params.id);
    if (!campaign) return res.status(404).json({ success: false, message: 'Campaign not found' });
    res.status(200).json({ success: true, message: 'Campaign deleted', data: campaign });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

module.exports = router;
