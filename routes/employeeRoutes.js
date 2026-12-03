const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const Employee = require('../models/Employee');
const { protect, adminOnly } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const ROLES = ['call_center_agent', 'dispatcher', 'sales', 'manager', 'marketing'];
const DEPARTMENTS = ['customer_support', 'operations', 'sales_marketing', 'admin'];

const employeeValidators = [
  body('emp_id').trim().notEmpty().withMessage('emp_id is required'),
  body('name').trim().notEmpty().withMessage('name is required'),
  body('email').isEmail().withMessage('A valid email is required'),
  body('phone').trim().notEmpty().withMessage('phone is required'),
  body('role').optional().isIn(ROLES).withMessage(`role must be one of: ${ROLES.join(', ')}`),
  body('department').optional().isIn(DEPARTMENTS).withMessage(`department must be one of: ${DEPARTMENTS.join(', ')}`),
];

// @route   POST /api/employees
// @desc    Create a new employee
// @access  Public (will add auth later)
router.post('/', protect, employeeValidators, validate, async (req, res) => {
  try {
    // Create new employee from request body
    const employee = new Employee(req.body);
    
    // Save to database
    const savedEmployee = await employee.save();
    
    res.status(201).json({
      success: true,
      message: 'Employee created successfully',
      data: savedEmployee
    });
  } catch (error) {
    // Handle duplicate key error (emp_id or email already exists)
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Employee ID or Email already exists',
        error: error.message
      });
    }
    
    // Handle validation errors
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        error: error.message
      });
    }
    
    // Handle other errors
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/employees
// @desc    Get all employees
// @access  Public
router.get('/', protect, async (req, res) => {
  try {
    // Get query parameters for filtering
    const { role, department, status } = req.query;
    
    // Build filter object
    let filter = {};
    if (role) filter.role = role;
    if (department) filter.department = department;
    if (status) filter.status = status;
    
    // Fetch employees from database
    const employees = await Employee.find(filter).sort({ createdAt: -1 });
    
    res.status(200).json({
      success: true,
      count: employees.length,
      data: employees
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   GET /api/employees/:id
// @desc    Get single employee by ID
// @access  Public
router.get('/:id', protect, async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);
    
    // Check if employee exists
    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }
    
    res.status(200).json({
      success: true,
      data: employee
    });
  } catch (error) {
    // Handle invalid MongoDB ID format
    if (error.kind === 'ObjectId') {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

// @route   PUT /api/employees/:id
// @desc    Update employee
// @access  Public
router.put('/:id', protect, async (req, res) => {
  try {
    const employee = await Employee.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true, // Return updated document
        runValidators: true // Run model validators
      }
    );
    
    // Check if employee exists
    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }
    
    res.status(200).json({
      success: true,
      message: 'Employee updated successfully',
      data: employee
    });
  } catch (error) {
    // Handle validation errors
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

// @route   DELETE /api/employees/:id
// @desc    Delete employee
// @access  Public
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const employee = await Employee.findByIdAndDelete(req.params.id);
    
    // Check if employee exists
    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found'
      });
    }
    
    res.status(200).json({
      success: true,
      message: 'Employee deleted successfully',
      data: employee
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

module.exports = router;