const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema({
  emp_id: {
    type: String,
    required: [true, 'Employee ID is required'],
    unique: true,
    trim: true
  },
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email']
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    trim: true
  },
  role: {
    type: String,
    required: [true, 'Role is required'],
    enum: ['call_center_agent', 'dispatcher', 'sales', 'manager', 'marketing'],
    default: 'call_center_agent'
  },
  department: {
    type: String,
    required: [true, 'Department is required'],
    enum: ['customer_support', 'operations', 'sales_marketing', 'admin'],
    default: 'customer_support'
  },
  joining_date: {
    type: Date,
    required: [true, 'Joining date is required'],
    default: Date.now
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'on_leave', 'terminated'],
    default: 'active'
  },
  salary: {
    base: {
      type: Number,
      required: false
    },
    currency: {
      type: String,
      default: 'INR'
    }
  },
  address: {
    city: String,
    state: String,
    pincode: String
  }
}, {
  timestamps: true // Automatically adds createdAt and updatedAt fields
});

// Note: emp_id already has an index via unique:true above
employeeSchema.index({ role: 1 });
employeeSchema.index({ department: 1 });

const Employee = mongoose.model('Employee', employeeSchema);

module.exports = Employee;