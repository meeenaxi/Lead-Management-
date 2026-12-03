// ─────────────────────────────────────────────────────────────
// seed.js
// Populates the database with demo data so the API is actually usable
// out of the box: commission rules, employees, login users, marketing
// campaigns, customers (with acquisition attribution) and two months
// of performance logs.
//
// Usage:
//   node seed.js            # idempotent — skips records that already exist
//   node seed.js --reset    // wipes every collection first, then reseeds
//
// All data is fictional, for a fictional taxi-dispatch company ("Nova Cabs").
// ─────────────────────────────────────────────────────────────

require('dotenv').config();
const mongoose = require('mongoose');

const CommissionRule = require('./models/CommissionRule');
const Employee = require('./models/Employee');
const User = require('./models/User');
const Campaign = require('./models/Campaign');
const Customer = require('./models/Customer');
const PerformanceLog = require('./models/PerformanceLog');

const RESET = process.argv.includes('--reset');

// ── Small deterministic PRNG so re-running the seed produces the same
// demo numbers every time (easier to write a README walkthrough against). ──
let seedValue = 42;
function rand() {
  seedValue = (seedValue * 1103515245 + 12345) & 0x7fffffff;
  return seedValue / 0x7fffffff;
}
function randInt(min, max) {
  return Math.floor(rand() * (max - min + 1)) + min;
}
function pick(arr) {
  return arr[randInt(0, arr.length - 1)];
}

// ─────────────────────────────────────────────────────────────
// 1. Commission rules (one per role)
// ─────────────────────────────────────────────────────────────
const commissionRules = [
  { role: 'call_center_agent', tier_1_rate: 5, tier_2_rate: 8, target_bonus: 2000, excellent_multiplier: 1.1, tds_percent: 10, min_commission: 500, max_commission: null, notes: 'Based on revenue generated from bookings' },
  { role: 'dispatcher', tier_1_rate: 3, tier_2_rate: 5, target_bonus: 1500, excellent_multiplier: 1.1, tds_percent: 10, min_commission: 500, max_commission: null, notes: 'Based on successful assignments made' },
  { role: 'sales', tier_1_rate: 6, tier_2_rate: 10, target_bonus: 5000, excellent_multiplier: 1.15, tds_percent: 10, min_commission: 1000, max_commission: null, notes: 'Based on revenue from closed deals' },
  { role: 'manager', tier_1_rate: 2, tier_2_rate: 4, target_bonus: 3000, excellent_multiplier: 1.1, tds_percent: 10, min_commission: 1000, max_commission: null, notes: 'Based on team revenue performance' },
  { role: 'marketing', tier_1_rate: 3, tier_2_rate: 5, target_bonus: 2000, excellent_multiplier: 1.1, tds_percent: 10, min_commission: 500, max_commission: null, notes: 'Based on leads and revenue attributed to campaigns' },
];

// ─────────────────────────────────────────────────────────────
// 2. Employees (2 per role, 10 total)
// ─────────────────────────────────────────────────────────────
const employees = [
  { emp_id: 'EMP001', name: 'Aarav Mehta', email: 'aarav.mehta@novacabs.com', phone: '9810000001', role: 'call_center_agent', department: 'customer_support', joining_date: '2023-06-01', salary: { base: 28000 } },
  { emp_id: 'EMP002', name: 'Priya Nair', email: 'priya.nair@novacabs.com', phone: '9810000002', role: 'call_center_agent', department: 'customer_support', joining_date: '2023-09-15', salary: { base: 28000 } },
  { emp_id: 'EMP003', name: 'Rohan Gupta', email: 'rohan.gupta@novacabs.com', phone: '9810000003', role: 'dispatcher', department: 'operations', joining_date: '2022-11-10', salary: { base: 32000 } },
  { emp_id: 'EMP004', name: 'Sneha Reddy', email: 'sneha.reddy@novacabs.com', phone: '9810000004', role: 'dispatcher', department: 'operations', joining_date: '2024-01-20', salary: { base: 32000 } },
  { emp_id: 'EMP005', name: 'Karan Malhotra', email: 'karan.malhotra@novacabs.com', phone: '9810000005', role: 'sales', department: 'sales_marketing', joining_date: '2023-03-05', salary: { base: 35000 } },
  { emp_id: 'EMP006', name: 'Ishita Rao', email: 'ishita.rao@novacabs.com', phone: '9810000006', role: 'sales', department: 'sales_marketing', joining_date: '2024-04-18', salary: { base: 35000 } },
  { emp_id: 'EMP007', name: 'Vikram Sharma', email: 'vikram.sharma@novacabs.com', phone: '9810000007', role: 'manager', department: 'admin', joining_date: '2021-07-01', salary: { base: 55000 } },
  { emp_id: 'EMP008', name: 'Ananya Iyer', email: 'ananya.iyer@novacabs.com', phone: '9810000008', role: 'manager', department: 'operations', joining_date: '2022-02-14', salary: { base: 55000 } },
  { emp_id: 'EMP009', name: 'Aditya Kapoor', email: 'aditya.kapoor@novacabs.com', phone: '9810000009', role: 'marketing', department: 'sales_marketing', joining_date: '2023-08-22', salary: { base: 30000 } },
  { emp_id: 'EMP010', name: 'Meera Pillai', email: 'meera.pillai@novacabs.com', phone: '9810000010', role: 'marketing', department: 'sales_marketing', joining_date: '2024-05-30', salary: { base: 30000 } },
];

// ─────────────────────────────────────────────────────────────
// 3. Login users (for the admin console / Postman auth)
// ─────────────────────────────────────────────────────────────
const DEMO_PASSWORD = 'Password123!';
const users = [
  { username: 'admin', email: 'admin@novacabs.com', password_hash: DEMO_PASSWORD, role: 'admin', emp_id: null },
  { username: 'vikram.sharma', email: 'vikram.sharma@novacabs.com', password_hash: DEMO_PASSWORD, role: 'manager', emp_id: 'EMP007' },
];

// ─────────────────────────────────────────────────────────────
// 4. Marketing campaigns
// ─────────────────────────────────────────────────────────────
const campaigns = [
  { name: 'New Year Ride Blitz', type: 'digital', description: 'Google & Facebook ads around New Year travel season', budget: { total: 150000, spent: 92000 }, start_date: '2025-01-01', end_date: '2025-01-31', status: 'completed', channels: ['Google Ads', 'Facebook'], target_audience: 'City commuters aged 20-45', created_by: 'aditya.kapoor' },
  { name: 'Refer-a-Friend', type: 'referral', description: 'Existing riders refer friends for ride credit', budget: { total: 50000, spent: 18000 }, start_date: '2025-01-15', end_date: '2025-12-31', status: 'active', channels: ['In-app', 'SMS'], target_audience: 'Existing active riders', referral_code: 'FRIEND2025', created_by: 'aditya.kapoor' },
  { name: 'Instagram Reels Push', type: 'social_media', description: 'Short-form video ads targeting college students', budget: { total: 80000, spent: 41000 }, start_date: '2025-02-01', end_date: '2025-02-28', status: 'active', channels: ['Instagram'], target_audience: 'College students 18-24', created_by: 'meera.pillai' },
  { name: 'SMS Winback', type: 'sms', description: 'Win back customers who have not ridden in 60+ days', budget: { total: 20000, spent: 20000 }, start_date: '2024-12-01', end_date: '2024-12-31', status: 'completed', channels: ['SMS'], target_audience: 'Churned customers', created_by: 'meera.pillai' },
];

// ─────────────────────────────────────────────────────────────
// 5. Customers (acquisition attribution ties back to the campaigns above)
// ─────────────────────────────────────────────────────────────
const customerSeeds = [
  { customer_id: 'CUST001', name: 'Rahul Verma', phone: '9820000001', email: 'rahul.verma@example.com', source: 'google_ads' },
  { customer_id: 'CUST002', name: 'Simran Kaur', phone: '9820000002', email: 'simran.kaur@example.com', source: 'facebook' },
  { customer_id: 'CUST003', name: 'Arjun Nambiar', phone: '9820000003', email: 'arjun.nambiar@example.com', source: 'google_ads' },
  { customer_id: 'CUST004', name: 'Divya Menon', phone: '9820000004', email: 'divya.menon@example.com', referral_code: 'FRIEND2025' },
  { customer_id: 'CUST005', name: 'Farhan Sheikh', phone: '9820000005', email: 'farhan.sheikh@example.com', referral_code: 'FRIEND2025' },
  { customer_id: 'CUST006', name: 'Neha Joshi', phone: '9820000006', email: 'neha.joshi@example.com', source: 'instagram' },
  { customer_id: 'CUST007', name: 'Siddharth Rao', phone: '9820000007', email: 'siddharth.rao@example.com', source: 'instagram' },
  { customer_id: 'CUST008', name: 'Pooja Desai', phone: '9820000008', email: 'pooja.desai@example.com', source: 'walk_in' },
  { customer_id: 'CUST009', name: 'Manish Agarwal', phone: '9820000009', email: 'manish.agarwal@example.com', source: 'sms' },
  { customer_id: 'CUST010', name: 'Tanvi Bhatt', phone: '9820000010', email: 'tanvi.bhatt@example.com', source: 'walk_in' },
  { customer_id: 'CUST011', name: 'Kabir Chawla', phone: '9820000011', email: 'kabir.chawla@example.com', source: 'facebook' },
  { customer_id: 'CUST012', name: 'Riya Sen', phone: '9820000012', email: 'riya.sen@example.com', source: 'other' },
];

// ─────────────────────────────────────────────────────────────
// Performance log generation (2 months of weekday logs per employee)
// ─────────────────────────────────────────────────────────────
function monthsBack(n) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  return d;
}

function weekdaysOf(year, month /* 0-indexed */) {
  const days = [];
  const date = new Date(year, month, 1);
  while (date.getMonth() === month) {
    const dow = date.getDay();
    if (dow !== 0 && dow !== 6) days.push(new Date(date)); // skip Sat/Sun
    date.setDate(date.getDate() + 1);
  }
  return days;
}

function buildLogsForEmployee(emp) {
  const logs = [];
  const months = [monthsBack(2), monthsBack(1)]; // last two full months

  for (const monthStart of months) {
    const days = weekdaysOf(monthStart.getFullYear(), monthStart.getMonth());

    for (const date of days) {
      const isAbsent = rand() < 0.05; // ~5% chance of an absence
      const attendanceStatus = isAbsent ? 'absent' : (rand() < 0.03 ? 'half_day' : 'present');

      const log = {
        emp_id: emp.emp_id,
        date,
        shift: pick(['morning', 'evening']),
        work_hours: attendanceStatus === 'absent' ? 0 : attendanceStatus === 'half_day' ? 4 : 8,
        attendance: { status: attendanceStatus },
        call_center_metrics: {},
        dispatcher_metrics: {},
        sales_metrics: {},
        targets: {},
        incentives_earned: 0,
      };

      if (isAbsent) {
        log.targets = { target_value: 0, achieved_value: 0 };
        logs.push(log);
        continue;
      }

      // A performance "wobble" per employee (some people just do better than others).
      const perfFactor = 0.75 + rand() * 0.6; // 0.75x - 1.35x

      if (emp.role === 'call_center_agent') {
        const calls = randInt(25, 45);
        const bookings = Math.round(calls * (0.35 * perfFactor));
        log.call_center_metrics = {
          calls_handled: calls,
          calls_missed: randInt(0, 4),
          bookings_made: bookings,
          avg_call_duration_seconds: randInt(120, 300),
          customer_satisfaction: Math.min(5, parseFloat((3.2 * perfFactor).toFixed(1))),
          complaints_received: randInt(0, 2),
          revenue_generated: Math.round(bookings * randInt(180, 260)),
        };
        log.targets = { target_value: 15, achieved_value: bookings };
      } else if (emp.role === 'dispatcher') {
        const assignments = randInt(60, 100);
        const failed = Math.max(0, Math.round(assignments * (0.08 / perfFactor)));
        log.dispatcher_metrics = {
          assignments_made: assignments,
          failed_assignments: failed,
          avg_assignment_time_seconds: randInt(30, 90),
          eta_accuracy_percent: Math.min(100, parseFloat((82 * perfFactor).toFixed(1))),
          peak_hour_efficiency: Math.min(100, parseFloat((78 * perfFactor).toFixed(1))),
        };
        log.targets = { target_value: 80, achieved_value: assignments - failed };
      } else if (emp.role === 'sales') {
        const leads = randInt(8, 18);
        const deals = Math.round(leads * (0.3 * perfFactor));
        log.sales_metrics = {
          calls_made: randInt(15, 30),
          leads_generated: leads,
          meetings_done: randInt(2, 6),
          deals_closed: deals,
          revenue_generated: Math.round(deals * randInt(1500, 3000)),
          follow_ups_done: randInt(3, 10),
        };
        log.targets = { target_value: 4, achieved_value: deals };
      } else {
        // manager / marketing: attributed team or campaign revenue
        const revenue = Math.round(randInt(8000, 20000) * perfFactor);
        log.call_center_metrics = { revenue_generated: revenue };
        log.targets = { target_value: 12000, achieved_value: revenue };
      }

      log.incentives_earned = rand() < 0.15 ? randInt(100, 500) : 0;
      logs.push(log);
    }
  }
  return logs;
}

// ─────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────
async function upsertMany(Model, docs, keyField) {
  let created = 0, skipped = 0;
  for (const doc of docs) {
    const existing = await Model.findOne({ [keyField]: doc[keyField] });
    if (existing) { skipped++; continue; }
    await Model.create(doc);
    created++;
  }
  return { created, skipped };
}

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log(`Connected to MongoDB: ${process.env.MONGODB_URI}\n`);

  if (RESET) {
    console.log('⚠️  --reset passed: clearing existing demo collections...');
    await Promise.all([
      CommissionRule.deleteMany({}),
      Employee.deleteMany({}),
      User.deleteMany({}),
      Campaign.deleteMany({}),
      Customer.deleteMany({}),
      PerformanceLog.deleteMany({}),
    ]);
    console.log('Collections cleared.\n');
  }

  // 1. Commission rules
  const ruleResult = await upsertMany(CommissionRule, commissionRules, 'role');
  console.log(`Commission rules: ${ruleResult.created} created, ${ruleResult.skipped} already existed`);

  // 2. Employees
  const empResult = await upsertMany(Employee, employees, 'emp_id');
  console.log(`Employees: ${empResult.created} created, ${empResult.skipped} already existed`);

  // 3. Users (password_hash gets hashed by the pre-save hook automatically)
  let userCreated = 0, userSkipped = 0;
  for (const u of users) {
    const existing = await User.findOne({ username: u.username });
    if (existing) { userSkipped++; continue; }
    await User.create(u);
    userCreated++;
  }
  console.log(`Login users: ${userCreated} created, ${userSkipped} already existed`);
  if (userCreated > 0) {
    console.log(`  -> demo password for all seeded users: ${DEMO_PASSWORD}`);
  }

  // 4. Campaigns
  const campaignDocs = {};
  for (const c of campaigns) {
    let doc = await Campaign.findOne({ name: c.name });
    if (!doc) doc = await Campaign.create(c);
    campaignDocs[c.name] = doc;
  }
  console.log(`Campaigns: ${Object.keys(campaignDocs).length} available`);

  // 5. Customers (resolve acquisition.source / referral_code -> campaign)
  let custCreated = 0, custSkipped = 0;
  for (const c of customerSeeds) {
    const existing = await Customer.findOne({ customer_id: c.customer_id });
    if (existing) { custSkipped++; continue; }

    const acquisition = { acquired_on: new Date() };
    if (c.referral_code) {
      const campaign = await Campaign.findOne({ referral_code: c.referral_code });
      acquisition.source = 'referral';
      acquisition.referral_code = c.referral_code;
      if (campaign) acquisition.campaign_id = campaign._id;
    } else {
      acquisition.source = c.source || 'other';
    }

    await Customer.create({
      customer_id: c.customer_id,
      name: c.name,
      phone: c.phone,
      email: c.email,
      acquisition,
      ride_stats: {
        total_rides: randInt(1, 40),
        total_spent: randInt(500, 15000),
        last_ride_date: new Date(),
        avg_rating_given: parseFloat((3.5 + rand() * 1.5).toFixed(1)),
      },
    });
    custCreated++;
  }
  console.log(`Customers: ${custCreated} created, ${custSkipped} already existed`);

  // 6. Performance logs (skip if this employee already has any logs, to stay idempotent)
  let totalLogsCreated = 0;
  for (const emp of employees) {
    const existingCount = await PerformanceLog.countDocuments({ emp_id: emp.emp_id });
    if (existingCount > 0) continue;

    const logs = buildLogsForEmployee(emp).map((l) => ({
      ...l,
      employee_name: emp.name,
      role: emp.role,
      department: emp.department,
    }));
    // Saved one at a time (not insertMany) so the model's pre('save') hook
    // runs and fills in achievement_pct, conversion_rate and the auto flags.
    for (const logData of logs) {
      await new PerformanceLog(logData).save();
    }
    totalLogsCreated += logs.length;
  }
  console.log(`Performance logs: ${totalLogsCreated} created across ${employees.length} employees`);

  console.log('\n✅ Seed complete!');
  console.log('   Try:  GET  /api/employees              (auth required — see README)');
  console.log('         POST /api/auth/login              { "email": "admin@novacabs.com", "password": "Password123!" }');
  console.log('         POST /api/commission/calculate-all with the last full month, e.g. { "month": "' + monthsBack(1).toISOString().slice(0, 7) + '" }');

  process.exit(0);
}

// Only auto-run when executed directly (`node seed.js`), not when required
// elsewhere (e.g. a script that wants to reuse buildLogsForEmployee/weekdaysOf
// for a dry run without touching the database).
if (require.main === module) {
  seed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}

module.exports = { buildLogsForEmployee, weekdaysOf, monthsBack };
