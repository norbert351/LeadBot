// setup-db.ts
import 'dotenv/config';
import { Sequelize } from 'sequelize';

async function setupDatabase() {
  console.log('🚀 Setting up database...\n');
  
  const dbUrl = process.env.DATABASE_URL || 'mysql://root:@localhost:3306/leads';
  
  try {
    // First, connect without database
    const tempSequelize = new Sequelize(dbUrl.replace(/\/[^/]+$/, '/'), {
      dialect: 'mysql',
      logging: false
    });
    
    await tempSequelize.authenticate();
    console.log('✅ Connected to MySQL server\n');
    
    // Check if database exists
    const [databases] = await tempSequelize.query('SHOW DATABASES') as [any[], any];
    const dbExists = databases.some((db: any) => db.Database === 'leads');
    
    if (!dbExists) {
      console.log('Creating database "leads"...');
      await tempSequelize.query('CREATE DATABASE leads CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
      console.log('✅ Database created!');
    } else {
      console.log('✅ Database "leads" already exists');
    }
    
    await tempSequelize.close();
    
    // Now connect to the actual database
    const sequelize = new Sequelize(dbUrl, {
      dialect: 'mysql',
      logging: false
    });
    
    // Test connection to the database
    await sequelize.authenticate();
    console.log('\n✅ Successfully connected to "leads" database');
    await sequelize.close();
    
    console.log('\n🎉 Database setup complete!');
    console.log('\nNext: Run "npm run dev" to start your bot');
    
  } catch (error: any) {
    console.error('\n❌ Setup failed:', error.message);
    console.log('\n🔧 Check:');
    console.log('1. MySQL is running');
    console.log('2. .env has: DATABASE_URL=mysql://root:@localhost:3306/leads');
    console.log('3. For XAMPP: Start MySQL in Control Panel');
  }
}

setupDatabase();