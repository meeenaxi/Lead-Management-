const express = require('express');
const router = express.Router();
const PerformanceLog = require('../models/PerformanceLog');
const Employee = require('../models/Employee');
const { protect } = require('../middleware/auth');

// ─────────────────────────────────────────────────────────────
// GET /api/analytics/top-performers
// Returns top N employees by role for a given month/period
// Query params: role, month (YYYY-MM), limit (default 10)
// Example: /api/analytics/top-performers?role=call_center_agent&month=2025-02&limit=5
// ─────────────────────────────────────────────────────────────
router.get('/top-performers', protect, async (req, res) => {
  try {
    const { role, month, limit = 10 } = req.query;

    // Build date range filter
    let dateFilter = {};
    if (month) {
      const [year, mon] = month.split('-');
      dateFilter = {
        $gte: new Date(year, mon - 1, 1),
        $lte: new Date(year, mon, 0, 23, 59, 59)
      };
    }

    // Build match stage
    let matchStage = {};
    if (role) matchStage.role = role;
    if (month) matchStage.date = dateFilter;

    // Aggregation pipeline
    const results = await PerformanceLog.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$emp_id',
          employee_name: { $first: '$employee_name' },
          role: { $first: '$role' },
          department: { $first: '$department' },
          total_days: { $sum: 1 },
          present_days: {
            $sum: { $cond: [{ $eq: ['$attendance.status', 'present'] }, 1, 0] }
          },
          avg_target_achievement: { $avg: '$targets.achievement_pct' },
          total_revenue: {
            $sum: {
              $add: [
                '$call_center_metrics.revenue_generated',
                '$sales_metrics.revenue_generated'
              ]
            }
          },
          total_calls_handled: { $sum: '$call_center_metrics.calls_handled' },
          total_bookings: { $sum: '$call_center_metrics.bookings_made' },
          avg_customer_satisfaction: { $avg: '$call_center_metrics.customer_satisfaction' },
          total_assignments: { $sum: '$dispatcher_metrics.assignments_made' },
          total_leads: { $sum: '$sales_metrics.leads_generated' },
          total_deals: { $sum: '$sales_metrics.deals_closed' },
          excellent_days: {
            $sum: { $cond: ['$flags.excellent_performance', 1, 0] }
          },
          total_incentives: { $sum: '$incentives_earned' }
        }
      },
      {
        $sort: { avg_target_achievement: -1 }
      },
      {
        $limit: parseInt(limit)
      },
      {
        $addFields: {
          rank: { $add: [{ $indexOfArray: [[], null] }, 1] } // rank is set via JS below
        }
      }
    ]);

    // Add rank manually (aggregation doesn't have a native rank function without $setWindowFields)
    const ranked = results.map((item, index) => ({
      rank: index + 1,
      ...item
    }));

    res.status(200).json({
      success: true,
      period: month || 'all time',
      role_filter: role || 'all roles',
      count: ranked.length,
      data: ranked
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/analytics/department-stats
// Average performance per department for a given month
// Query params: month (YYYY-MM)
// Example: /api/analytics/department-stats?month=2025-02
// ─────────────────────────────────────────────────────────────
router.get('/department-stats', protect, async (req, res) => {
  try {
    const { month } = req.query;

    let matchStage = {};
    if (month) {
      const [year, mon] = month.split('-');
      matchStage.date = {
        $gte: new Date(year, mon - 1, 1),
        $lte: new Date(year, mon, 0, 23, 59, 59)
      };
    }

    const stats = await PerformanceLog.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$department',
          total_employees: { $addToSet: '$emp_id' },
          total_logs: { $sum: 1 },
          avg_target_achievement: { $avg: '$targets.achievement_pct' },
          total_revenue: {
            $sum: {
              $add: [
                '$call_center_metrics.revenue_generated',
                '$sales_metrics.revenue_generated'
              ]
            }
          },
          avg_customer_satisfaction: { $avg: '$call_center_metrics.customer_satisfaction' },
          excellent_days: { $sum: { $cond: ['$flags.excellent_performance', 1, 0] } },
          missed_target_days: { $sum: { $cond: ['$flags.missed_target', 1, 0] } },
          present_days: { $sum: { $cond: [{ $eq: ['$attendance.status', 'present'] }, 1, 0] } },
          absent_days: { $sum: { $cond: [{ $eq: ['$attendance.status', 'absent'] }, 1, 0] } }
        }
      },
      {
        $addFields: {
          total_unique_employees: { $size: '$total_employees' },
          attendance_rate: {
            $cond: [
              { $gt: ['$total_logs', 0] },
              {
                $round: [
                  { $multiply: [{ $divide: ['$present_days', '$total_logs'] }, 100] },
                  1
                ]
              },
              0
            ]
          }
        }
      },
      {
        $project: {
          total_employees: 0  // remove raw set, keep total_unique_employees
        }
      },
      { $sort: { avg_target_achievement: -1 } }
    ]);

    res.status(200).json({
      success: true,
      period: month || 'all time',
      count: stats.length,
      data: stats
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/analytics/attendance-report
// Overall attendance summary by month
// Query params: month (YYYY-MM)
// ─────────────────────────────────────────────────────────────
router.get('/attendance-report', protect, async (req, res) => {
  try {
    const { month } = req.query;

    let matchStage = {};
    if (month) {
      const [year, mon] = month.split('-');
      matchStage.date = {
        $gte: new Date(year, mon - 1, 1),
        $lte: new Date(year, mon, 0, 23, 59, 59)
      };
    }

    const report = await PerformanceLog.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$emp_id',
          employee_name: { $first: '$employee_name' },
          role: { $first: '$role' },
          department: { $first: '$department' },
          total_days: { $sum: 1 },
          present: { $sum: { $cond: [{ $eq: ['$attendance.status', 'present'] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ['$attendance.status', 'absent'] }, 1, 0] } },
          half_day: { $sum: { $cond: [{ $eq: ['$attendance.status', 'half_day'] }, 1, 0] } },
          on_leave: { $sum: { $cond: [{ $eq: ['$attendance.status', 'leave'] }, 1, 0] } },
          total_work_hours: { $sum: '$work_hours' }
        }
      },
      {
        $addFields: {
          attendance_pct: {
            $round: [
              { $multiply: [{ $divide: ['$present', '$total_days'] }, 100] },
              1
            ]
          }
        }
      },
      { $sort: { attendance_pct: -1 } }
    ]);

    res.status(200).json({
      success: true,
      period: month || 'all time',
      count: report.length,
      data: report
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/analytics/revenue-trend
// Monthly revenue trend across all employees
// Query params: year (e.g. 2025)
// ─────────────────────────────────────────────────────────────
router.get('/revenue-trend', protect, async (req, res) => {
  try {
    const { year } = req.query;

    let matchStage = {};
    if (year) {
      matchStage.date = {
        $gte: new Date(year, 0, 1),
        $lte: new Date(year, 11, 31, 23, 59, 59)
      };
    }

    const trend = await PerformanceLog.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' }
          },
          total_revenue: {
            $sum: {
              $add: [
                '$call_center_metrics.revenue_generated',
                '$sales_metrics.revenue_generated'
              ]
            }
          },
          total_bookings: { $sum: '$call_center_metrics.bookings_made' },
          total_deals: { $sum: '$sales_metrics.deals_closed' },
          avg_achievement: { $avg: '$targets.achievement_pct' },
          log_count: { $sum: 1 }
        }
      },
      {
        $sort: { '_id.year': 1, '_id.month': 1 }
      },
      {
        $addFields: {
          month_label: {
            $concat: [
              { $toString: '$_id.year' },
              '-',
              {
                $cond: [
                  { $lt: ['$_id.month', 10] },
                  { $concat: ['0', { $toString: '$_id.month' }] },
                  { $toString: '$_id.month' }
                ]
              }
            ]
          }
        }
      }
    ]);

    res.status(200).json({
      success: true,
      year_filter: year || 'all years',
      count: trend.length,
      data: trend
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

module.exports = router;
