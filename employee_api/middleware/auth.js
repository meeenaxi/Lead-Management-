const jwt = require('jsonwebtoken');
const User = require('../models/User');

// ─────────────────────────────────────────────────────────────
// protect middleware
// Validates the JWT token on protected routes
// Usage: router.get('/some-route', protect, handler)
// ─────────────────────────────────────────────────────────────
const protect = async (req, res, next) => {
  try {
    let token;

    // Token must be sent as: Authorization: Bearer <token>
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized. No token provided. Please login at POST /api/auth/login'
      });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Attach user to request object
    const user = await User.findById(decoded.id);
    if (!user || !user.is_active) {
      return res.status(401).json({
        success: false,
        message: 'Token is no longer valid. Please login again.'
      });
    }

    req.user = {
      id: user._id,
      username: user.username,
      role: user.role,
      emp_id: user.emp_id
    };

    next();

  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ success: false, message: 'Invalid token. Please login again.' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Token expired. Please login again.' });
    }
    res.status(500).json({ success: false, message: 'Auth middleware error', error: error.message });
  }
};

// ─────────────────────────────────────────────────────────────
// adminOnly middleware
// Use after protect: router.delete('/...', protect, adminOnly, handler)
// ─────────────────────────────────────────────────────────────
const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    return next();
  }
  res.status(403).json({
    success: false,
    message: 'Access denied. Admin role required.'
  });
};

module.exports = { protect, adminOnly };
