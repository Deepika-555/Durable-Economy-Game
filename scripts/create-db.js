const { Client } = require('pg');
require('dotenv').config();

async function createDatabases() {
  const dbUser = process.env.DB_USER || 'postgres';
  const dbPassword = process.env.DB_PASSWORD || 'postgres';
  const dbHost = process.env.DB_HOST || 'localhost';
  const dbPort = process.env.DB_PORT || 5432;

  const client = new Client({
    user: dbUser,
    password: dbPassword,
    host: dbHost,
    port: dbPort,
    database: 'postgres'
  });

  try {
    await client.connect();
    console.log('Connected to local PostgreSQL server.');

    const resDev = await client.query("SELECT 1 FROM pg_database WHERE datname='durable_economy'");
    if (resDev.rowCount === 0) {
      await client.query("CREATE DATABASE durable_economy");
      console.log("✓ Database 'durable_economy' created successfully.");
    } else {
      console.log("- Database 'durable_economy' already exists.");
    }

    const resTest = await client.query("SELECT 1 FROM pg_database WHERE datname='durable_economy_test'");
    if (resTest.rowCount === 0) {
      await client.query("CREATE DATABASE durable_economy_test");
      console.log("✓ Database 'durable_economy_test' created successfully.");
    } else {
      console.log("- Database 'durable_economy_test' already exists.");
    }

  } catch (err) {
    console.error('❌ Error executing database creation script:', err.message);
  } finally {
    await client.end();
  }
}

createDatabases();
