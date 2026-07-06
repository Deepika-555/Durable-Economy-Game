const { sequelize, IdempotencyKey } = require('../models');

async function executeIdempotent(key, res, businessLogicFn) {
  if (!key) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Idempotency key is required for this operation.'
    });
  }

  const t = await sequelize.transaction();
  
  try {
    let record = await IdempotencyKey.findOne({
      where: { key },
      lock: t.LOCK.UPDATE,
      transaction: t
    });

    if (record) {
      if (record.responseStatus !== null) {
        await t.rollback();
        return res.status(record.responseStatus).json(record.responseBody);
      } else {
        await t.rollback();
        return res.status(409).json({
          error: 'Conflict',
          message: 'Request is already in progress or has been processed.'
        });
      }
    }

    record = await IdempotencyKey.create({
      key,
      responseStatus: null,
      responseBody: null
    }, { transaction: t });

    const result = await businessLogicFn(t);

    await record.update({
      responseStatus: result.status,
      responseBody: result.body
    }, { transaction: t });

    await t.commit();

    return res.status(result.status).json(result.body);

  } catch (error) {
    try {
      await t.rollback();
    } catch (rollbackError) {
    }
    throw error;
  }
}

module.exports = {
  executeIdempotent
};
