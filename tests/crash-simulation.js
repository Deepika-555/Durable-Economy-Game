const { v4: uuidv4 } = require('uuid');

const API_URL = 'http://localhost:3000';
const PLAYER_ID = `crash-test-player-${Date.now()}`;
const ITEM_ID = 'epic-shield';
const PRICE = 40;
const INITIAL_BALANCE = 100;
const IDEMPOTENCY_KEY = uuidv4();

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForServer(maxAttempts = 15) {
  console.log('Waiting for server to become healthy...');
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch(`${API_URL}/health`);
      if (res.ok) {
        console.log('Server is online and healthy!');
        return true;
      }
    } catch (e) {
    }
    await delay(1000);
  }
  throw new Error('Server did not recover in time.');
}

async function run() {
  console.log('=== STARTING CRASH & RESILIENCE SIMULATION ===');

  try {
    await waitForServer();

    console.log(`\n1. Seeding wallet with ${INITIAL_BALANCE} coins...`);
    const creditRes = await fetch(`${API_URL}/v1/wallets/${PLAYER_ID}/credit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Idempotency-Key': uuidv4()
      },
      body: JSON.stringify({ amount: INITIAL_BALANCE, reason: 'Crash test seeding' })
    });
    
    if (!creditRes.ok) {
      throw new Error(`Failed to seed wallet: ${await creditRes.text()}`);
    }
    const creditData = await creditRes.json();
    console.log(`Wallet seeded. Balance: ${creditData.balance}`);

    console.log(`\n2. Sending purchase request (Price: ${PRICE}) with chaos crash header...`);
    let purchaseFailed = false;
    try {
      await fetch(`${API_URL}/v1/wallets/${PLAYER_ID}/purchase`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': IDEMPOTENCY_KEY,
          'X-Chaos-Crash': 'true'
        },
        body: JSON.stringify({ itemId: ITEM_ID, price: PRICE })
      });
    } catch (err) {
      console.log('✓ Request interrupted as expected: Server process terminated mid-transaction.');
      purchaseFailed = true;
    }

    if (!purchaseFailed) {
      throw new Error('FAIL: Server did not crash as expected.');
    }

    console.log('\n3. Waiting for server to auto-restart (Docker restart policy: always)...');
    await delay(2000);
    await waitForServer();

    console.log('\n4. Asserting that the partial transaction was fully rolled back...');
    const walletRes = await fetch(`${API_URL}/v1/wallets/${PLAYER_ID}`);
    const walletState = await walletRes.json();
    
    console.log('Current Wallet State:', walletState);
    
    if (walletState.balance !== INITIAL_BALANCE) {
      throw new Error(`FAIL: Balance was modified! Expected ${INITIAL_BALANCE}, got ${walletState.balance}`);
    }
    if (walletState.inventory.includes(ITEM_ID)) {
      throw new Error(`FAIL: Item was granted despite transaction failure!`);
    }
    console.log('✓ Success: Database successfully rolled back all partial changes.');

    console.log(`\n5. Retrying the purchase with the SAME idempotency key: ${IDEMPOTENCY_KEY}`);
    const retryRes = await fetch(`${API_URL}/v1/wallets/${PLAYER_ID}/purchase`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Idempotency-Key': IDEMPOTENCY_KEY
      },
      body: JSON.stringify({ itemId: ITEM_ID, price: PRICE })
    });

    if (!retryRes.ok) {
      throw new Error(`FAIL: Retry failed: ${await retryRes.text()}`);
    }
    const retryData = await retryRes.json();
    console.log('Retry Response:', retryData);
    
    if (retryData.newBalance !== INITIAL_BALANCE - PRICE) {
      throw new Error(`FAIL: Incorrect balance after retry! Expected ${INITIAL_BALANCE - PRICE}, got ${retryData.newBalance}`);
    }
    console.log('✓ Success: Purchase succeeded on retry.');

    console.log('\n6. Checking final wallet state...');
    const finalWalletRes = await fetch(`${API_URL}/v1/wallets/${PLAYER_ID}`);
    const finalWalletState = await finalWalletRes.json();
    console.log('Final Wallet State:', finalWalletState);

    if (finalWalletState.balance !== INITIAL_BALANCE - PRICE) {
      throw new Error('FAIL: Balance mismatch in final state.');
    }
    if (finalWalletState.inventory.length !== 1 || finalWalletState.inventory[0] !== ITEM_ID) {
      throw new Error('FAIL: Inventory state incorrect.');
    }
    console.log('✓ Success: Exactly one item was granted and balance is correct.');

    console.log(`\n7. Sending a second retry with the same key (should return cached response)...`);
    const duplicateRes = await fetch(`${API_URL}/v1/wallets/${PLAYER_ID}/purchase`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Idempotency-Key': IDEMPOTENCY_KEY
      },
      body: JSON.stringify({ itemId: ITEM_ID, price: PRICE })
    });

    const duplicateData = await duplicateRes.json();
    if (duplicateData.inventoryItemId !== retryData.inventoryItemId) {
      throw new Error('FAIL: Duplicate retry returned a different response / created a new item.');
    }
    console.log('✓ Success: Cached response successfully returned on duplicate retry.');

    console.log('\n=============================================');
    console.log('🎉 ALL RESILIENCE & CRASH TESTS PASSED SUCCESSFULLY! 🎉');
    console.log('=============================================');
  } catch (error) {
    console.error('\n❌ CRASH TEST FAILED:', error.message);
    process.exit(1);
  }
}

run();
