const { UniqueConstraintError, ValidationError } = require('sequelize');

function errorHandler(err, req, res, next) {
  if (process.env.NODE_ENV !== 'test') {
    console.error('API Error:', err);
  }

  if (err instanceof UniqueConstraintError) {
    const isIdempotencyKey = err.errors.some(e => e.path === 'key');
    if (isIdempotencyKey) {
      return res.status(409).json({
        error: 'Conflict',
        message: 'Request is already in progress or has been processed.'
      });
    }

    const isRewardClaim = err.errors.some(e => e.model === 'ClaimedReward');
    if (isRewardClaim) {
      return res.status(409).json({
        error: 'Conflict',
        message: 'Reward has already been claimed by this player.'
      });
    }

    return res.status(409).json({
      error: 'Conflict',
      message: err.errors.map(e => e.message).join(', ')
    });
  }

  if (err instanceof ValidationError) {
    return res.status(422).json({
      error: 'Unprocessable Entity',
      message: err.errors.map(e => e.message).join(', ')
    });
  }

  if (err.status && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({
      error: err.name || 'Bad Request',
      message: err.message
    });
  }

  return res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'production' 
      ? 'An unexpected error occurred.' 
      : err.message
  });
}

module.exports = errorHandler;
