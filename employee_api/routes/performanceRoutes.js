const express = require('express');
const router = express.Router();
const PerformanceLog = require('../models/PerformanceLog');
const Employee = require('../models/Employee');

// ─────────────────────────────────────────────────────────────
// POST /api/performance
// Log a new daily performance entry
// ─────────────────────────────────────────────────────────────
router.post('/', async (req, res) => {
  try {
    const { emp_id } = req.body;

    // Step 1: Check if the employee actually exists
    const employee = await Employee.findOne({ emp_id });
    if (!employee) {
      return res.status(404).json({
        success: false,
        message: `No employee found with emp_id: ${emp_id}`
      });
    }

    // Step 2: Auto-fill name, role, department from employee record
    req.body.employee_name = employee.name;
    req.body.role          = employee.role;
    req.body.department    = employee.department;

    // Step 3: Create and save the log
    const log = new PerformanceLog(req.body);
    const savedLog = await log.save();

    res.status(201).json({
      success: true,
      message: 'Performance log created successfully',
      data: savedLog
    });

  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        error: error.message
      });
    }
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/performance
// Get ALL performance logs (with optional filters)
// Example: /api/performance?role=dispatcher&date=2025-02-10
// ─────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const { emp_id, role, department, date, shift } = req.query;

    // Build filter
    let filter = {};
    if (emp_id)     filter.emp_id     = emp_id;
    if (role)       filter.role       = role;
    if (department) filter.department = department;
    if (shift)      filter.shift      = shift;

    // Filter by specific date (e.g. 2025-02-10)
    if (date) {
      const start = new Date(date);
      start.setHours(0, 0, 0, 0);
      const end = new Date(date);
      end.setHours(23, 59, 59, 999);
      filter.date = { $gte: start, $lte: end };
    }

    const logs = await PerformanceLog.find(filter).sort({ date: -1 });

    res.status(200).json({
      success: true,
      count: logs.length,
      data: logs
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/performance/employee/:emp_id
// Get ALL logs for ONE specific employee
// ─────────────────────────────────────────────────────────────
router.get('/employee/:emp_id', async (req, res) => {
  try {
    const { emp_id } = req.params;

    // Check if employee exists
    const employee = await Employee.findOne({ emp_id });
    if (!employee) {
      return res.status(404).json({
        success: false,
        message: `No employee found with emp_id: ${emp_id}`
      });
    }

    const logs = await PerformanceLog.find({ emp_id }).sort({ date: -1 });

    res.status(200).json({
      success: true,
      employee: {
        emp_id: employee.emp_id,
        name: employee.name,
        role: employee.role,
        department: employee.department
      },
      total_logs: logs.length,
      data: logs
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/performance/summary/:emp_id
// Get a MONTHLY SUMMARY for one employee
// Example: /api/performance/summary/EMP001?month=2025-02
// ─────────────────────────────────────────────────────────────
router.get('/summary/:emp_id', async (req, res) => {
  try {
    const { emp_id } = req.params;
    const { month } = req.query; // format: "2025-02"

    // Check if employee exists
    const employee = await Employee.findOne({ emp_id });
    if (!employee) {
      return res.status(404).json({
        success: false,
        message: `No employee found with emp_id: ${emp_id}`
      });
    }

    // Build date filter for the month
    let dateFilter = {};
    if (month) {
      const [year, mon] = month.split('-');
      const start = new Date(year, mon - 1, 1);           // first day of month
      const end   = new Date(year, mon, 0, 23, 59, 59);   // last day of month
      dateFilter = { $gte: start, $lte: end };
    }

    const logs = await PerformanceLog.find({
      emp_id,
      ...(month && { date: dateFilter })
    });

    if (logs.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No performance logs found for this period'
      });
    }

    // ── Build Summary Based on Role ──────────────────────
    let summary = {
      emp_id,
      employee_name: employee.name,
      role: employee.role,
      period: month || 'all time',
      total_days_logged: logs.length,
      present_days: logs.filter(l => l.attendance.status === 'present').length,
      absent_days:  logs.filter(l => l.attendance.status === 'absent').length,
    };

    if (employee.role === 'call_center_agent') {
      const totalCalls    = logs.reduce((s, l) => s + l.call_center_metrics.calls_handled, 0);
      const totalBookings = logs.reduce((s, l) => s + l.call_center_metrics.bookings_made, 0);
      const totalRevenue  = logs.reduce((s, l) => s + l.call_center_metrics.revenue_generated, 0);
      const avgSatisfaction = logs.reduce((s, l) => s + l.call_center_metrics.customer_satisfaction, 0) / logs.length;

      summary.call_center_summary = {
        total_calls_handled: totalCalls,
        total_bookings_made: totalBookings,
        overall_conversion_rate: totalCalls > 0
          ? parseFloat(((totalBookings / totalCalls) * 100).toFixed(1))
          : 0,
        avg_customer_satisfaction: parseFloat(avgSatisfaction.toFixed(2)),
        total_revenue_generated: totalRevenue
      };
    }

    if (employee.role === 'dispatcher') {
      const totalAssignments = logs.reduce((s, l) => s + l.dispatcher_metrics.assignments_made, 0);
      const totalFailed      = logs.reduce((s, l) => s + l.dispatcher_metrics.failed_assignments, 0);
      const avgTime          = logs.reduce((s, l) => s + l.dispatcher_metrics.avg_assignment_time_seconds, 0) / logs.length;

      summary.dispatcher_summary = {
        total_assignments: totalAssignments,
        total_failed:      totalFailed,
        success_rate:      totalAssignments > 0
          ? parseFloat((((totalAssignments - totalFailed) / totalAssignments) * 100).toFixed(1))
          : 0,
        avg_assignment_time_seconds: parseFloat(avgTime.toFixed(1))
      };
    }

    if (employee.role === 'sales') {
      const totalLeads   = logs.reduce((s, l) => s + l.sales_metrics.leads_generated, 0);
      const totalDeals   = logs.reduce((s, l) => s + l.sales_metrics.deals_closed, 0);
      const totalRevenue = logs.reduce((s, l) => s + l.sales_metrics.revenue_generated, 0);

      summary.sales_summary = {
        total_leads:    totalLeads,
        total_deals:    totalDeals,
        conversion_rate: totalLeads > 0
          ? parseFloat(((totalDeals / totalLeads) * 100).toFixed(1))
          : 0,
        total_revenue_generated: totalRevenue
      };
    }

    // Target achievement overview
    const avgAchievement = logs.reduce((s, l) => s + l.targets.achievement_pct, 0) / logs.length;
    summary.avg_target_achievement_pct = parseFloat(avgAchievement.toFixed(1));
    summary.excellent_days = logs.filter(l => l.flags.excellent_performance).length;
    summary.missed_target_days = logs.filter(l => l.flags.missed_target).length;

    res.status(200).json({
      success: true,
      data: summary
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/performance/:id
// Get a single performance log by its MongoDB _id
// ─────────────────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const log = await PerformanceLog.findById(req.params.id);
    if (!log) {
      return res.status(404).json({ success: false, message: 'Log not found' });
    }
    res.status(200).json({ success: true, data: log });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// PUT /api/performance/:id
// Update a performance log
// ─────────────────────────────────────────────────────────────
router.put('/:id', async (req, res) => {
  try {
    const log = await PerformanceLog.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    if (!log) {
      return res.status(404).json({ success: false, message: 'Log not found' });
    }
    res.status(200).json({
      success: true,
      message: 'Performance log updated',
      data: log
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────
// DELETE /api/performance/:id
// Delete a performance log
// ─────────────────────────────────────────────────────────────
router.delete('/:id', async (req, res) => {
  try {
    const log = await PerformanceLog.findByIdAndDelete(req.params.id);
    if (!log) {
      return res.status(404).json({ success: false, message: 'Log not found' });
    }
    res.status(200).json({ success: true, message: 'Performance log deleted', data: log });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

module.exports = router;