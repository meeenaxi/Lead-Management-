// ─────────────────────────────────────────────────────────────
// app.js
// Builds the Express app (middleware + routes) without connecting to
// MongoDB or starting a listener, so it can be imported and tested
// (e.g. with supertest) without a real database or open port.
//
// server.js is the actual entrypoint: it connects to MongoDB, then
// calls app.listen().
// ─────────────────────────────────────────────────────────────

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const app = express();

// ── Middleware ────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Rate limiting ─────────────────────────────────────────────
// Global limiter: 100 requests per 15 minutes per IP
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again after 15 minutes.'
  }
});

// Stricter limiter for auth endpoints (brute-force protection)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again after 15 minutes.'
  }
});

app.use('/api/', globalLimiter);
app.use('/api/auth/login', authLimiter);

// ── Routes ────────────────────────────────────────────────────
app.use('/api/employees', require('./routes/employeeRoutes'));
app.use('/api/performance', require('./routes/performanceRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));
app.use('/api/commission', require('./routes/commissionRoutes'));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/campaigns', require('./routes/campaignRoutes'));
app.use('/api/customers', require('./routes/customerRoutes'));

// ── Health check ──────────────────────────────────────────────
// Reports whether this process is actually connected to MongoDB,
// not just whether the HTTP server is up.
app.get('/api/health', (req, res) => {
  const mongoose = require('mongoose');
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  res.status(200).json({
    success: true,
    status: 'ok',
    database: states[mongoose.connection.readyState] || 'unknown',
    uptime_seconds: Math.round(process.uptime())
  });
});

// ── Root route ────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    message: 'Lead & Workforce Management API',
    version: '2.0.0',
    status: 'running',
    docs: 'See README.md for full API reference',
    health: '/api/health',
    endpoints: {
      employees: '/api/employees',
      performance: '/api/performance',
      analytics: '/api/analytics',
      commission: '/api/commission',
      auth: '/api/auth',
      campaigns: '/api/campaigns',
      customers: '/api/customers',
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

// ── Global error handler ─────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Error:', err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });
});

module.exports = app;
