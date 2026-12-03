// ─────────────────────────────────────────────────────────────
// validate.js
// Input validation middleware using express-validator
// Usage: add validators to a route array, then call validate as middleware
//
// Example:
//   const { body } = require('express-validator');
//   const { validate } = require('../middleware/validate');
//
//   router.post('/', [
//     body('emp_id').notEmpty().withMessage('emp_id is required'),
//     body('email').isEmail().withMessage('Valid email required'),
//     validate
//   ], handler);
// ─────────────────────────────────────────────────────────────

const { validationResult } = require('express-validator');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(err => ({
        field: err.path,
        message: err.msg,
        value: err.value
      }))
    });
  }
  next();
};

module.exports = { validate };
