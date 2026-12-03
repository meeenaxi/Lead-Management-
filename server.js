// Load environment variables first
require('dotenv').config();

const app = require('./app');
const connectDB = require('./config/db');

// ── Connect to MongoDB, then start listening ───────────────────
connectDB();

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🌐 API URL: http://localhost:${PORT}`);
  console.log(`💓 Health check: http://localhost:${PORT}/api/health`);
  console.log(`\n✅ Active routes:`);
  console.log(`   GET  http://localhost:${PORT}/`);
  console.log(`   ---  CORE  ---`);
  console.log(`   POST http://localhost:${PORT}/api/employees`);
  console.log(`   GET  http://localhost:${PORT}/api/performance`);
  console.log(`   ---  ANALYTICS & COMMISSION  ---`);
  console.log(`   GET  http://localhost:${PORT}/api/analytics/top-performers`);
  console.log(`   GET  http://localhost:${PORT}/api/analytics/department-stats`);
  console.log(`   POST http://localhost:${PORT}/api/commission/calculate`);
  console.log(`   GET  http://localhost:${PORT}/api/commission/:emp_id`);
  console.log(`   ---  MARKETING & AUTH  ---`);
  console.log(`   POST http://localhost:${PORT}/api/auth/login`);
  console.log(`   POST http://localhost:${PORT}/api/campaigns`);
  console.log(`   GET  http://localhost:${PORT}/api/campaigns/:id/roi`);
  console.log(`   POST http://localhost:${PORT}/api/customers`);
});
