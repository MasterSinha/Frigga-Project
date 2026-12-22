function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildPagination(page = 1, limit = 20) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  return {
    page: safePage,
    limit: safeLimit,
    skip: (safePage - 1) * safeLimit,
  };
}

function buildPaginationMeta(page, limit, total) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

function buildSort(sortBy, sortOrder = 'desc', fieldMap = {}, defaultSort = { createdAt: -1 }) {
  if (!sortBy || !fieldMap[sortBy]) {
    return defaultSort;
  }
  const direction = sortOrder === 'asc' ? 1 : -1;
  return { [fieldMap[sortBy]]: direction, _id: direction };
}

module.exports = {
  escapeRegex,
  buildPagination,
  buildPaginationMeta,
  buildSort,
};
