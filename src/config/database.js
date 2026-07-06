const { Sequelize } = require('sequelize');
require('dotenv').config();

const isTest = process.env.NODE_ENV === 'test';
const dbName = isTest 
  ? (process.env.DB_NAME_TEST || 'durable_economy_test')
  : (process.env.DB_NAME || 'durable_economy');

const dbUser = process.env.DB_USER || 'postgres';
const dbPassword = process.env.DB_PASSWORD || 'postgres';
const dbHost = process.env.DB_HOST || 'localhost';
const dbPort = process.env.DB_PORT || 5432;

let sequelize;

if (process.env.DATABASE_URL && !isTest) {
  sequelize = new Sequelize(process.env.DATABASE_URL, {
    dialect: 'postgres',
    logging: false,
    pool: {
      max: 10,
      min: 2,
      acquire: 30000,
      idle: 10000,
    },
  });
} else {
  sequelize = new Sequelize(dbName, dbUser, dbPassword, {
    host: dbHost,
    port: dbPort,
    dialect: 'postgres',
    logging: false,
    pool: {
      max: isTest ? 50 : 10,
      min: 2,
      acquire: 30000,
      idle: 10000,
    },
  });
}

module.exports = sequelize;
