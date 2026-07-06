const app = require('./app');
const { sequelize } = require('./models');
require('dotenv').config();

const PORT = process.env.PORT || 3000;

async function startServer(maxRetries = 15, delay = 2000) {
  console.log('Connecting to database...');
  for (let i = 0; i < maxRetries; i++) {
    try {
      await sequelize.authenticate();
      console.log('Successfully connected to PostgreSQL.');

      await sequelize.sync({ force: false });
      console.log('Database schemas synchronized successfully.');

      app.listen(PORT, () => {
        console.log(`Durable Game Economy Service running on port ${PORT}`);
      });
      return;
    } catch (err) {
      console.error(
        `Failed to connect to database (attempt ${i + 1}/${maxRetries}): ${err.message}`
      );
      if (i < maxRetries - 1) {
        console.log(`Retrying in ${delay / 1000} seconds...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
  console.error('Could not start server: database connection failed.');
  process.exit(1);
}

startServer();
