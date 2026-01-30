// test-db.ts
import 'dotenv/config';
import { Sequelize } from 'sequelize';

async function testMySQL() {
  console.log('🔍 Testing MySQL connection...\n');
  
  // Get DATABASE_URL from .env or use default
  const dbUrl = process.env.DATABASE_URL || 'mysql://root:@localhost:3306/leads';
  console.log(`Connecting to: ${dbUrl.replace(/:[^:]*@/, ':****@')}\n`);
  
  try {
    const sequelize = new Sequelize(dbUrl, {
      dialect: 'mysql',
      logging: false,
      dialectOptions: {
        connectTimeout: 10000
      }
    });
    
    await sequelize.authenticate();
    console.log('✅ MySQL connection successful!\n');
    
    // Check if database exists
    const [databases] = await sequelize.query('SHOW DATABASES') as [any[], any];
    const dbExists = databases.some((db: any) => db.Database === 'leads');
    
    if (dbExists) {
      console.log('✅ Database "leads" exists\n');
      
      // Check tables
      await sequelize.query('USE leads');
      const [tables] = await sequelize.query('SHOW TABLES') as [any[], any];
      console.log(`✅ Found ${tables.length} table(s)`);
      
      if (tables.length > 0) {
        console.log('Tables:');
        tables.forEach((table: any, index: number) => {
          const tableName = Object.values(table)[0];
          console.log(`  ${index + 1}. ${tableName}`);
        });
      }
    } else {
      console.log('⚠️ Database "leads" does not exist\n');
      console.log('To create it:');
      console.log('1. Run: mysql -u root -p');
      console.log('2. Enter SQL: CREATE DATABASE leads CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;');
    }
    
    await sequelize.close();
    console.log('\n✅ Database test complete!');
    
  } catch (error: any) {
    console.error('\n❌ Connection failed:', error.message, '\n');
    
    console.log('🔧 Troubleshooting:');
    console.log('1. Is MySQL running? (Check XAMPP or Services)');
    console.log('2. Check .env: DATABASE_URL=mysql://root:@localhost:3306/leads');
    console.log('3. Try: mysql -u root -p -e "SHOW DATABASES;"');
    
    process.exit(1);
  }
}

// Run test
testMySQL();