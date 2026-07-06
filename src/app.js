const express = require('express');
const morgan = require('morgan');
const errorHandler = require('./middleware/error');
const { 
  validate, 
  creditSchema, 
  purchaseSchema, 
  claimRewardSchema, 
  getWalletSchema 
} = require('./middleware/validation');
const { 
  creditWallet, 
  purchaseItem, 
  getWallet 
} = require('./controllers/walletController');
const { claimReward } = require('./controllers/rewardController');

const app = express();

app.use(express.json());

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'healthy', timestamp: new Date() });
});

app.post(
  '/v1/wallets/:playerId/credit',
  validate(creditSchema, true),
  creditWallet
);

app.post(
  '/v1/wallets/:playerId/purchase',
  validate(purchaseSchema, true),
  purchaseItem
);

app.post(
  '/v1/rewards/:rewardId/claim',
  validate(claimRewardSchema, false),
  claimReward
);

app.get(
  '/v1/wallets/:playerId',
  validate(getWalletSchema, false),
  getWallet
);

app.use((req, res, next) => {
  res.status(404).json({ error: 'Not Found', message: 'Route not found' });
});

app.use(errorHandler);

module.exports = app;
