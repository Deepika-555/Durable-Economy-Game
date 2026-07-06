# Durable Game Economy Service

A runnable, highly consistent wallet and economy service built with Node.js, Express, and PostgreSQL (Sequelize ORM). The service enforces **exactly-once semantics** and **strict crash resilience** (durability under `kill -9` conditions) using PostgreSQL row-level locks and database transaction isolation.

## Core Features
- **Exactly-Once Execution**: Mutating requests are fully deduplicated and return cached response payloads on retries.
- **Race Condition Prevention**: Employs explicit `SELECT ... FOR UPDATE` row locking during wallet transactions to serialize concurrent purchases and prevent double-spending.
- **Crash Durability**: Leverages ACID transactions to ensure that if a process terminates mid-execution, PostgreSQL rolls back all partial states automatically.
- **Input Boundaries**: Enforces strict payload validation via Zod schemas to reject negative amounts, overflows, and malformed structures.

---

## Prerequisites
Ensure you have the following installed:
- [Docker & Docker Compose](https://www.docker.com/)
- [Node.js v18+](https://nodejs.org/) (for running tests/simulation scripts locally)

---

## Quick Start: Build & Run

### 1. Launch the Service
To spin up the PostgreSQL database and the Express application in Docker containers, run:
```bash
docker-compose up --build
```
The service will wait for PostgreSQL to boot, execute migrations, and start listening on port `3000`.

### 2. Verify Health
Open a terminal and run:
```bash
curl -i http://localhost:3000/health
```

---

## Exercising the API (curl Examples)

For all mutating requests (`/credit`, `/purchase`), you must supply an **`X-Idempotency-Key`** header.

### 1. Credit a Player's Wallet (Earning Currency)
```bash
curl -X POST http://localhost:3000/v1/wallets/player1/credit \
  -H "Content-Type: application/json" \
  -H "X-Idempotency-Key: cred-key-001" \
  -d '{"amount": 500, "reason": "battle_payout_victory"}'
```

### 2. Retrieve Wallet State
```bash
curl -X GET http://localhost:3000/v1/wallets/player1
```

### 3. Purchase an Item
```bash
curl -X POST http://localhost:3000/v1/wallets/player1/purchase \
  -H "Content-Type: application/json" \
  -H "X-Idempotency-Key: purch-key-001" \
  -d '{"itemId": "fire-sword", "price": 120}'
```

### 4. Claim a One-Time Reward
Reward claims do not require an `X-Idempotency-Key` (they fallback to a natural derived key `claim:playerId:rewardId` ensuring claim-once):
```bash
curl -X POST http://localhost:3000/v1/rewards/starter-bonus/claim \
  -H "Content-Type: application/json" \
  -d '{"playerId": "player1"}'
```

---

## Running Automated Tests

We provide a Jest test suite that validates basic endpoints, validation boundaries, idempotency, and concurrent racing conditions.

### Option A: Running on Local Host (Requires local Postgres)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start a local Postgres server, update database parameters in `.env` (or copy `.env.example` to `.env`), and run:
   ```bash
   npm test
   ```

### Option B: Running Tests inside Docker (Recommended)
You can run the test suite inside a transient container that connects directly to the postgres container:
```bash
docker-compose run --entrypoint "npm test" app
```

---

## Running the Crash & Resilience Simulation

We have written a special test script (`tests/crash-simulation.js`) to test the `kill -9` durability requirement. 
The test follows these steps:
1. Seeds a player wallet with $100.
2. Sends a purchase request with an `X-Chaos-Crash: true` header.
3. The server begins the transaction, updates the DB, and is **forcefully terminated with `SIGKILL` mid-transaction**.
4. The script detects the server crash and waits.
5. The Docker container restarts automatically.
6. The script verifies that the transaction was **fully rolled back** (balance is still $100, item was not granted).
7. The script retries the purchase with the **same idempotency key** and verifies it succeeds.
8. The script retries again with the same key and verifies it returns the cached response.

### How to execute the Crash Simulation:
1. Ensure the app is running in Docker:
   ```bash
   docker-compose up -d --build
   ```
2. On your host machine, run:
   ```bash
   node tests/crash-simulation.js
   ```
   *(Note: This uses Node's native `fetch` module, requiring Node.js 18+ on the host environment)*.
