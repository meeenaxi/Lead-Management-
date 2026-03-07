// Load environment variables first
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');

const app = express();

// ── Connect to MongoDB ────────────────────────────────────────
connectDB();

// ── Middleware ────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Rate Limiting (Week 4) ────────────────────────────────────
// Global limiter: 100 requests per 15 minutes per IP
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again after 15 minutes.'
  }
});

// Stricter limiter for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minutes
  max: 10,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again after 15 minutes.'
  }
});

app.use('/api/', globalLimiter);
app.use('/api/auth/login', authLimiter);

// ── Routes ────────────────────────────────────────────────────

// Week 1 - Core APIs (no auth required for now — Week 3 adds auth)
app.use('/api/employees',   require('./routes/employeeRoutes'));
app.use('/api/performance', require('./routes/performanceRoutes'));

// Week 2 - Analytics & Commission
app.use('/api/analytics',   require('./routes/analyticsRoutes'));
app.use('/api/commission',  require('./routes/commissionRoutes'));

// Week 3 - Marketing & Auth
app.use('/api/auth',        require('./routes/authRoutes'));
app.use('/api/campaigns',   require('./routes/campaignRoutes'));
app.use('/api/customers',   require('./routes/customerRoutes'));

// ── Root route ────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    message: '🚕 Welcome to Taxi Management API',
    version: '2.0.0',
    status: 'running',
    docs: 'See TaxiManagement_Documentation.docx for full API reference',
    endpoints: {
      // Week 1
      employees:          '/api/employees',
      performance:        '/api/performance',
      // Week 2
      analytics:          '/api/analytics',
      commission:         '/api/commission',
      // Week 3
      auth:               '/api/auth',
      campaigns:          '/api/campaigns',
      customers:          '/api/customers',
    }
  });
});

// ── 404 handler ───────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
});

// ── Global Error handler ──────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('💥 Error:', err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });
});

// ── Start server ──────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📝 Environment: ${process.env.NODE_ENV}`);
  console.log(`🌐 API URL: http://localhost:${PORT}`);
  console.log(`\n✅ Active routes:`);
  console.log(`   GET  http://localhost:${PORT}/`);
  console.log(`   ---  WEEK 1  ---`);
  console.log(`   POST http://localhost:${PORT}/api/employees`);
  console.log(`   GET  http://localhost:${PORT}/api/performance`);
  console.log(`   ---  WEEK 2  ---`);
  console.log(`   GET  http://localhost:${PORT}/api/analytics/top-performers`);
  console.log(`   GET  http://localhost:${PORT}/api/analytics/department-stats`);
  console.log(`   POST http://localhost:${PORT}/api/commission/calculate`);
  console.log(`   GET  http://localhost:${PORT}/api/commission/:emp_id`);
  console.log(`   ---  WEEK 3  ---`);
  console.log(`   POST http://localhost:${PORT}/api/auth/login`);
  console.log(`   POST http://localhost:${PORT}/api/campaigns`);
  console.log(`   GET  http://localhost:${PORT}/api/campaigns/:id/roi`);
  console.log(`   POST http://localhost:${PORT}/api/customers`);
});
