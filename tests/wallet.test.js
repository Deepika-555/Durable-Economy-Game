const request = require('supertest');
const app = require('../src/app');
const { sequelize, Wallet, InventoryItem, ClaimedReward, IdempotencyKey } = require('../src/models');
const { v4: uuidv4 } = require('uuid');

beforeAll(async () => {
  await sequelize.sync({ force: true });
});

afterAll(async () => {
  await sequelize.close();
});

describe('Durable Game Economy API Tests', () => {
  const playerId = 'test-player-123';

  beforeEach(async () => {
    await ClaimedReward.destroy({ where: {} });
    await InventoryItem.destroy({ where: {} });
    await Wallet.destroy({ where: {} });
    await IdempotencyKey.destroy({ where: {} });
  });

  describe('POST /v1/wallets/:playerId/credit', () => {
    it('should successfully credit a new player wallet and register it', async () => {
      const key = uuidv4();
      const res = await request(app)
        .post(`/v1/wallets/${playerId}/credit`)
        .set('X-Idempotency-Key', key)
        .send({ amount: 100, reason: 'First battle payout' });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('balance', 100);
      expect(res.body).toHaveProperty('credited', 100);
      expect(res.body).toHaveProperty('reason', 'First battle payout');

      const wallet = await Wallet.findByPk(playerId);
      expect(wallet.balance).toBe(100);
    });

    it('should reject requests without X-Idempotency-Key header', async () => {
      const res = await request(app)
        .post(`/v1/wallets/${playerId}/credit`)
        .send({ amount: 50, reason: 'No key' });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation Error');
    });

    it('should return exactly same cached response on retry with same X-Idempotency-Key', async () => {
      const key = uuidv4();
      const payload = { amount: 150, reason: 'Duplicate test' };

      const res1 = await request(app)
        .post(`/v1/wallets/${playerId}/credit`)
        .set('X-Idempotency-Key', key)
        .send(payload);

      expect(res1.status).toBe(200);
      expect(res1.body.balance).toBe(150);

      const res2 = await request(app)
        .post(`/v1/wallets/${playerId}/credit`)
        .set('X-Idempotency-Key', key)
        .send({ amount: 9999, reason: 'Hack attempt' });

      expect(res2.status).toBe(200);
      expect(res2.body.balance).toBe(150);
      expect(res2.body.credited).toBe(150);

      const wallet = await Wallet.findByPk(playerId);
      expect(wallet.balance).toBe(150);
    });

    it('should reject invalid, negative, or overflow amounts', async () => {
      const key = uuidv4();
      const res1 = await request(app)
        .post(`/v1/wallets/${playerId}/credit`)
        .set('X-Idempotency-Key', key)
        .send({ amount: -10, reason: 'Negative credit' });

      expect(res1.status).toBe(400);

      const res2 = await request(app)
        .post(`/v1/wallets/${playerId}/credit`)
        .set('X-Idempotency-Key', uuidv4())
        .send({ amount: 99999999999999999, reason: 'Overflow credit' });

      expect(res2.status).toBe(400);
    });
  });

  describe('POST /v1/wallets/:playerId/purchase', () => {
    beforeEach(async () => {
      await Wallet.create({ playerId, balance: 50 });
    });

    it('should purchase an item successfully and decrease balance', async () => {
      const key = uuidv4();
      const res = await request(app)
        .post(`/v1/wallets/${playerId}/purchase`)
        .set('X-Idempotency-Key', key)
        .send({ itemId: 'iron-sword', price: 20 });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('newBalance', 30);
      expect(res.body).toHaveProperty('itemId', 'iron-sword');
      expect(res.body).toHaveProperty('inventoryItemId');

      const wallet = await Wallet.findByPk(playerId);
      expect(wallet.balance).toBe(30);

      const items = await InventoryItem.findAll({ where: { playerId } });
      expect(items.length).toBe(1);
      expect(items[0].itemId).toBe('iron-sword');
    });

    it('should reject purchase with insufficient funds and do nothing', async () => {
      const key = uuidv4();
      const res = await request(app)
        .post(`/v1/wallets/${playerId}/purchase`)
        .set('X-Idempotency-Key', key)
        .send({ itemId: 'epic-dragon-armor', price: 100 });

      expect(res.status).toBe(422);
      expect(res.body.error).toBe('Unprocessable Entity');
      expect(res.body.message).toContain('Insufficient funds');

      const wallet = await Wallet.findByPk(playerId);
      expect(wallet.balance).toBe(50);

      const items = await InventoryItem.findAll({ where: { playerId } });
      expect(items.length).toBe(0);
    });

    it('should return identical cached response on purchase retry', async () => {
      const key = uuidv4();
      const res1 = await request(app)
        .post(`/v1/wallets/${playerId}/purchase`)
        .set('X-Idempotency-Key', key)
        .send({ itemId: 'health-potion', price: 15 });

      expect(res1.status).toBe(200);
      expect(res1.body.newBalance).toBe(35);
      const originalItemId = res1.body.inventoryItemId;

      const res2 = await request(app)
        .post(`/v1/wallets/${playerId}/purchase`)
        .set('X-Idempotency-Key', key)
        .send({ itemId: 'health-potion', price: 15 });

      expect(res2.status).toBe(200);
      expect(res2.body.newBalance).toBe(35);
      expect(res2.body.inventoryItemId).toBe(originalItemId);

      const wallet = await Wallet.findByPk(playerId);
      expect(wallet.balance).toBe(35);

      const items = await InventoryItem.findAll({ where: { playerId } });
      expect(items.length).toBe(1);
    });
  });

  describe('POST /v1/rewards/:rewardId/claim', () => {
    const rewardId = 'welcome-pack';

    it('should successfully claim a reward once per player', async () => {
      const res = await request(app)
        .post(`/v1/rewards/${rewardId}/claim`)
        .send({ playerId });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('rewardId', rewardId);
      expect(res.body).toHaveProperty('playerId', playerId);

      const claims = await ClaimedReward.findAll({ where: { playerId, rewardId } });
      expect(claims.length).toBe(1);
    });

    it('should reject duplicate claim with a different request (natural key enforcement)', async () => {
      await request(app)
        .post(`/v1/rewards/${rewardId}/claim`)
        .send({ playerId });

      const res = await request(app)
        .post(`/v1/rewards/${rewardId}/claim`)
        .send({ playerId });

      expect(res.status).toBe(409);
      expect(res.body.error).toBe('Conflict');
      expect(res.body.message).toContain('Reward has already been claimed');
    });

    it('should return cached response on retry with same idempotency key', async () => {
      const key = uuidv4();
      const res1 = await request(app)
        .post(`/v1/rewards/${rewardId}/claim`)
        .set('X-Idempotency-Key', key)
        .send({ playerId });

      expect(res1.status).toBe(200);

      const res2 = await request(app)
        .post(`/v1/rewards/${rewardId}/claim`)
        .set('X-Idempotency-Key', key)
        .send({ playerId });

      expect(res2.status).toBe(200);
      expect(res2.body.claimedAt).toBe(res1.body.claimedAt);
    });
  });

  describe('GET /v1/wallets/:playerId', () => {
    it('should return 404 for non-existent player wallets', async () => {
      const res = await request(app).get(`/v1/wallets/non-existent-player`);
      expect(res.status).toBe(404);
    });

    it('should return full state of a player wallet (balance, inventory, claimed rewards)', async () => {
      await Wallet.create({ playerId, balance: 150 });
      await InventoryItem.create({ playerId, itemId: 'shield' });
      await InventoryItem.create({ playerId, itemId: 'sword' });
      await ClaimedReward.create({ playerId, rewardId: 'newbie-reward' });

      const res = await request(app).get(`/v1/wallets/${playerId}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        balance: 150,
        inventory: ['shield', 'sword'],
        claimedRewards: ['newbie-reward']
      });
    });
  });
});
