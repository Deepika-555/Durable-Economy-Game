const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Wallet = sequelize.define('Wallet', {
  playerId: {
    type: DataTypes.STRING,
    primaryKey: true,
    allowNull: false,
  },
  balance: {
    type: DataTypes.BIGINT,
    allowNull: false,
    defaultValue: 0,
    get() {
      const value = this.getDataValue('balance');
      return value === null ? null : Number(value);
    },
    validate: {
      min: {
        args: [0],
        msg: 'Balance cannot be negative'
      }
    }
  }
}, {
  tableName: 'wallets',
  timestamps: true,
});

const InventoryItem = sequelize.define('InventoryItem', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  playerId: {
    type: DataTypes.STRING,
    allowNull: false,
    references: {
      model: 'wallets',
      key: 'playerId',
    },
    onDelete: 'CASCADE',
  },
  itemId: {
    type: DataTypes.STRING,
    allowNull: false,
  }
}, {
  tableName: 'inventory_items',
  timestamps: true,
  updatedAt: false,
});

const ClaimedReward = sequelize.define('ClaimedReward', {
  playerId: {
    type: DataTypes.STRING,
    primaryKey: true,
    references: {
      model: 'wallets',
      key: 'playerId',
    },
    onDelete: 'CASCADE',
  },
  rewardId: {
    type: DataTypes.STRING,
    primaryKey: true,
  }
}, {
  tableName: 'claimed_rewards',
  timestamps: true,
  updatedAt: false,
});

const IdempotencyKey = sequelize.define('IdempotencyKey', {
  key: {
    type: DataTypes.STRING,
    primaryKey: true,
    allowNull: false,
  },
  responseStatus: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  responseBody: {
    type: DataTypes.JSONB,
    allowNull: true,
  }
}, {
  tableName: 'idempotency_keys',
  timestamps: true,
});

Wallet.hasMany(InventoryItem, { foreignKey: 'playerId', as: 'inventory' });
InventoryItem.belongsTo(Wallet, { foreignKey: 'playerId' });

Wallet.hasMany(ClaimedReward, { foreignKey: 'playerId', as: 'claimedRewards' });
ClaimedReward.belongsTo(Wallet, { foreignKey: 'playerId' });

module.exports = {
  sequelize,
  Wallet,
  InventoryItem,
  ClaimedReward,
  IdempotencyKey,
};
