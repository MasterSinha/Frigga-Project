/**
 * Wraps async route handlers/middleware so rejected promises are forwarded to next(err).
 */
function asyncHandler(fn) {
  return function wrappedHandler(req, res, next) {
    return Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;
