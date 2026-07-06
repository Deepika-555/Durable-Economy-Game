const request = require('supertest');
const app = require('../src/app');
const { sequelize, Wallet, InventoryItem, IdempotencyKey } = require('../src/models');
const { v4: uuidv4 } = require('uuid');

beforeAll(async () => {
  await sequelize.sync({ force: true });
});

afterAll(async () => {
  await sequelize.close();
});

describe('Durable Game Economy Concurrency Tests', () => {
  const playerId = 'concurrent-player-999';

  beforeEach(async () => {
    await InventoryItem.destroy({ where: {} });
    await Wallet.destroy({ where: {} });
    await IdempotencyKey.destroy({ where: {} });
  });

  it('should handle concurrent races on a single wallet and prevent double-spending', async () => {
    await Wallet.create({ playerId, balance: 10 });

    const concurrentRequestsCount = 10;
    const pricePerItem = 6;
    const requests = [];

    for (let i = 0; i < concurrentRequestsCount; i++) {
      const idempotencyKey = uuidv4();
      requests.push(
        request(app)
          .post(`/v1/wallets/${playerId}/purchase`)
          .set('X-Idempotency-Key', idempotencyKey)
          .send({ itemId: `potion-${i}`, price: pricePerItem })
      );
    }

    const responses = await Promise.all(requests);

    let successCount = 0;
    let insufficientFundsCount = 0;
    let conflictCount = 0;
    let otherErrorCount = 0;

    responses.forEach(res => {
      if (res.status === 200) {
        successCount++;
      } else if (res.status === 422 && res.body.message.includes('Insufficient funds')) {
        insufficientFundsCount++;
      } else if (res.status === 409) {
        conflictCount++;
      } else {
        otherErrorCount++;
        console.error('Unexpected response status:', res.status, res.body);
      }
    });

    console.log(`Concurrency Results: Success: ${successCount}, Insufficient: ${insufficientFundsCount}, Conflict: ${conflictCount}, Other: ${otherErrorCount}`);

    expect(successCount).toBe(1);
    expect(insufficientFundsCount + conflictCount).toBe(9);
    expect(otherErrorCount).toBe(0);

    const wallet = await Wallet.findByPk(playerId);
    expect(wallet.balance).toBe(4);

    const items = await InventoryItem.findAll({ where: { playerId } });
    expect(items.length).toBe(1);
  });

  it('should handle identical concurrent retries and complete exactly once', async () => {
    await Wallet.create({ playerId, balance: 100 });

    const idempotencyKey = uuidv4();
    const requests = [];

    for (let i = 0; i < 5; i++) {
      requests.push(
        request(app)
          .post(`/v1/wallets/${playerId}/purchase`)
          .set('X-Idempotency-Key', idempotencyKey)
          .send({ itemId: 'master-sword', price: 30 })
      );
    }

    const responses = await Promise.all(requests);

    let status200 = 0;
    let status409 = 0;

    responses.forEach(res => {
      if (res.status === 200) {
        status200++;
      } else if (res.status === 409) {
        status409++;
      }
    });

    expect(status200).toBeGreaterThanOrEqual(1);
    expect(status200 + status409).toBe(5);

    const wallet = await Wallet.findByPk(playerId);
    expect(wallet.balance).toBe(70);

    const items = await InventoryItem.findAll({ where: { playerId } });
    expect(items.length).toBe(1);
    expect(items[0].itemId).toBe('master-sword');
  });
});
