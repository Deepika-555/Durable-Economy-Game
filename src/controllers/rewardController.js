const { sequelize, Wallet, ClaimedReward } = require('../models');
const { executeIdempotent } = require('../utils/idempotency');

async function claimReward(req, res, next) {
  const { rewardId } = req.params;
  const { playerId } = req.body;
  const idempotencyKey = req.headers['x-idempotency-key'];

  try {
    const businessLogic = async (t) => {
      let wallet = await Wallet.findOne({
        where: { playerId },
        lock: t.LOCK.UPDATE,
        transaction: t
      });

      if (!wallet) {
        wallet = await Wallet.create({ playerId, balance: 0 }, { transaction: t });
      }

      const existing = await ClaimedReward.findOne({
        where: { playerId, rewardId },
        transaction: t
      });

      if (existing) {
        const err = new Error('Reward has already been claimed by this player.');
        err.status = 409;
        err.name = 'Conflict';
        throw err;
      }

      const claim = await ClaimedReward.create({
        playerId,
        rewardId
      }, { transaction: t });

      return {
        status: 200,
        body: {
          playerId,
          rewardId,
          claimedAt: claim.createdAt
        }
      };
    };

    if (idempotencyKey) {
      await executeIdempotent(idempotencyKey, res, businessLogic);
    } else {
      const t = await sequelize.transaction();
      try {
        const result = await businessLogic(t);
        await t.commit();
        return res.status(result.status).json(result.body);
      } catch (err) {
        await t.rollback();
        throw err;
      }
    }
  } catch (error) {
    next(error);
  }
}

module.exports = {
  claimReward
};
