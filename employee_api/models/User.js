const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Users who can log in to the management system (managers, admins)
// Separate from Employee — not all users are employees and vice versa

const userSchema = new mongoose.Schema({

  username: {
    type: String,
    required: [true, 'Username is required'],
    unique: true,
    trim: true,
    lowercase: true
  },

  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email']
  },

  password_hash: {
    type: String,
    required: [true, 'Password is required'],
    select: false  // Never return password in queries by default
  },

  // System role (controls what this user can access)
  role: {
    type: String,
    enum: ['admin', 'manager'],
    default: 'manager'
  },

  // Optional link to an Employee record
  emp_id: {
    type: String,
    trim: true,
    default: null,
    comment: 'Links to Employee.emp_id if this user is also an employee'
  },

  is_active: {
    type: Boolean,
    default: true
  },

  last_login: {
    type: Date
  }

}, {
  timestamps: true
});

// Hash password before saving
userSchema.pre('save', async function () {
  // Only hash if password was modified
  if (!this.isModified('password_hash')) return;
  const salt = await bcrypt.genSalt(10);
  this.password_hash = await bcrypt.hash(this.password_hash, salt);
});

// Instance method: compare entered password to hash
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password_hash);
};

// Note: username and email already have indexes via unique:true above

const User = mongoose.model('User', userSchema);

module.exports = User;