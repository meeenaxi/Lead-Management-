// ─────────────────────────────────────────────────────────────
// pagination.js
// Middleware that parses and validates pagination/sorting/filtering
// query params and attaches them to req.pagination
//
// Usage: router.get('/', protect, paginate, handler)
//
// Supported query params:
//   page     - page number (default: 1)
//   limit    - results per page (default: 20, max: 100)
//   sort     - field to sort by (default: -createdAt)
//   search   - text search string (handled in route)
// ─────────────────────────────────────────────────────────────

const paginate = (req, res, next) => {
  // Parse page
  const page = Math.max(1, parseInt(req.query.page) || 1);

  // Parse limit (cap at 100)
  let limit = parseInt(req.query.limit) || 20;
  if (limit > 100) limit = 100;
  if (limit < 1) limit = 1;

  // Parse sort (e.g. sort=name or sort=-createdAt for descending)
  const sort = req.query.sort || '-createdAt';

  // Calculate skip
  const skip = (page - 1) * limit;

  // Attach to request
  req.pagination = { page, limit, skip, sort };

  next();
};

// Helper: wrap a query result with pagination metadata
// Usage in routes:
//   const { data, meta } = await paginatedResponse(Model, filter, req.pagination);
//   res.json({ success: true, ...meta, data });
const paginatedResponse = async (Model, filter, pagination, populateFields = null) => {
  const { page, limit, skip, sort } = pagination;

  const total = await Model.countDocuments(filter);

  let query = Model.find(filter).sort(sort).skip(skip).limit(limit);
  if (populateFields) query = query.populate(populateFields);

  const data = await query;

  return {
    data,
    meta: {
      total,
      count: data.length,
      page,
      limit,
      total_pages: Math.ceil(total / limit),
      has_next: page < Math.ceil(total / limit),
      has_prev: page > 1
    }
  };
};

module.exports = { paginate, paginatedResponse };
