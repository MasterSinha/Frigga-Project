const AppError = require('../utils/AppError');

/**
 * Validate req.body, req.params, and/or req.query using Zod schemas.
 * Note: Express 5 exposes req.query as a read-only getter, so parsed query
 * values are attached to req.validatedQuery and req.validated.query.
 */
function validate(schemas = {}) {
  return (req, res, next) => {
    const details = [];
    req.validated = req.validated || {};

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            location: 'params',
            field: issue.path.join('.'),
            message: issue.message,
          });
        }
      } else {
        req.params = result.data;
        req.validated.params = result.data;
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            location: 'query',
            field: issue.path.join('.'),
            message: issue.message,
          });
        }
      } else {
        req.validatedQuery = result.data;
        req.validated.query = result.data;
      }
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            location: 'body',
            field: issue.path.join('.'),
            message: issue.message,
          });
        }
      } else {
        req.body = result.data;
        req.validated.body = result.data;
      }
    }

    if (details.length > 0) {
      return next(
        new AppError('Validation failed', 400, 'VALIDATION_ERROR', details)
      );
    }

    return next();
  };
}

module.exports = validate;
