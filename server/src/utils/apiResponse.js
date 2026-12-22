/**
 * Send a standardized API success response.
 */
function sendSuccess(
  res,
  { statusCode = 200, data = null, message = 'Success', meta = undefined } = {}
) {
  const payload = {
    success: true,
    message,
    data,
  };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}

module.exports = { sendSuccess };
