const { Wallet, InventoryItem, ClaimedReward } = require('../models');
const { executeIdempotent } = require('../utils/idempotency');

async function creditWallet(req, res, next) {
  const { playerId } = req.params;
  const { amount, reason } = req.body;
  const idempotencyKey = req.headers['x-idempotency-key'];

  try {
    await executeIdempotent(idempotencyKey, res, async (t) => {
      let wallet = await Wallet.findOne({
        where: { playerId },
        lock: t.LOCK.UPDATE,
        transaction: t
      });

      if (!wallet) {
        wallet = await Wallet.create({ playerId, balance: 0 }, { transaction: t });
      }

      const newBalance = wallet.balance + amount;
      await wallet.update({ balance: newBalance }, { transaction: t });

      return {
        status: 200,
        body: {
          playerId,
          balance: wallet.balance,
          credited: amount,
          reason
        }
      };
    });
  } catch (error) {
    next(error);
  }
}

async function purchaseItem(req, res, next) {
  const { playerId } = req.params;
  const { itemId, price } = req.body;
  const idempotencyKey = req.headers['x-idempotency-key'];

  try {
    await executeIdempotent(idempotencyKey, res, async (t) => {
      const wallet = await Wallet.findOne({
        where: { playerId },
        lock: t.LOCK.UPDATE,
        transaction: t
      });

      if (!wallet) {
        const err = new Error('Player wallet not found. Must credit first.');
        err.status = 404;
        err.name = 'Not Found';
        throw err;
      }

      if (wallet.balance < price) {
        const err = new Error('Insufficient funds');
        err.status = 422;
        err.name = 'Unprocessable Entity';
        throw err;
      }

      const newBalance = wallet.balance - price;
      await wallet.update({ balance: newBalance }, { transaction: t });

      const item = await InventoryItem.create({
        playerId,
        itemId
      }, { transaction: t });

      if (req.headers['x-chaos-crash'] === 'true') {
        console.warn('⚡ CHAOS: Forcefully killing process (SIGKILL) mid-transaction!');
        process.kill(process.pid, 'SIGKILL');
      }

      return {
        status: 200,
        body: {
          playerId,
          itemId,
          price,
          newBalance: wallet.balance,
          inventoryItemId: item.id
        }
      };
    });
  } catch (error) {
    next(error);
  }
}

async function getWallet(req, res, next) {
  const { playerId } = req.params;

  try {
    const wallet = await Wallet.findOne({
      where: { playerId },
      include: [
        {
          model: InventoryItem,
          as: 'inventory',
          attributes: ['itemId']
        },
        {
          model: ClaimedReward,
          as: 'claimedRewards',
          attributes: ['rewardId']
        }
      ]
    });

    if (!wallet) {
      return res.status(404).json({
        error: 'Not Found',
        message: `Wallet for player ${playerId} was not found.`
      });
    }

    return res.status(200).json({
      balance: wallet.balance,
      inventory: wallet.inventory.map(item => item.itemId),
      claimedRewards: wallet.claimedRewards.map(reward => reward.rewardId)
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  creditWallet,
  purchaseItem,
  getWallet
};
