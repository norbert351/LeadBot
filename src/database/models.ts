// src/database/models.ts
import { Sequelize, DataTypes, Model, Op, type Optional } from 'sequelize';

// Use your working connection string
const sequelize = new Sequelize(
  process.env.DATABASE_URL || 'mysql://root:@localhost:3306/leads',
  {
    dialect: 'mysql',
    logging: false, // Set to console.log for debugging
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000
    }
  }
);

// Define the interface for TypeScript
interface LeadAttributes {
  id: string;
  telegram_group_id: string;
  telegram_group_name: string;
  telegram_member_count: number;
  telegram_description: string;
  telegram_link: string;
  twitter_username: string | null;
  twitter_follower_count: number;
  twitter_bio: string;
  twitter_link: string | null;
  token_address: string | null;
  token_symbol: string | null;
  token_name: string | null;
  blockchain: string | null;
  liquidity_amount: number | null;
  dex_platform: string | null;
  website_url: string | null;
  has_website: boolean;
  detected_at: Date;
  age_hours: number;
  score: number;
  priority: 'high' | 'medium' | 'low';
  category: string | null;
  is_processed: boolean;
  is_contacted: boolean;
  notes: string | null;
  // Influencer-specific fields
  influencer_related: string | null;
  influencer_confidence: number | null;
  influencer_reasons: string | null;
  source_tweet_id: string | null;
  source_tweet_text: string | null;
  raw_data: any;
  created_at?: Date;
  updated_at?: Date;
}

interface LeadCreationAttributes extends Optional<LeadAttributes, 'id' | 'created_at' | 'updated_at'> {}

// Lead model
export class Lead extends Model<LeadAttributes, LeadCreationAttributes> implements LeadAttributes {
  public id!: string;
  public telegram_group_id!: string;
  public telegram_group_name!: string;
  public telegram_member_count!: number;
  public telegram_description!: string;
  public telegram_link!: string;
  public twitter_username!: string | null;
  public twitter_follower_count!: number;
  public twitter_bio!: string;
  public twitter_link!: string | null;
  public token_address!: string | null;
  public token_symbol!: string | null;
  public token_name!: string | null;
  public blockchain!: string | null;
  public liquidity_amount!: number | null;
  public dex_platform!: string | null;
  public website_url!: string | null;
  public has_website!: boolean;
  public detected_at!: Date;
  public age_hours!: number;
  public score!: number;
  public priority!: 'high' | 'medium' | 'low';
  public category!: string | null;
  public is_processed!: boolean;
  public is_contacted!: boolean;
  public notes!: string | null;
  // Influencer fields
  public influencer_related!: string | null;
  public influencer_confidence!: number | null;
  public influencer_reasons!: string | null;
  public source_tweet_id!: string | null;
  public source_tweet_text!: string | null;
  public raw_data!: any;
  
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

Lead.init({
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  telegram_group_id: {
    type: DataTypes.STRING(255),
    allowNull: false,
    unique: true,
    comment: 'Unique identifier for the Telegram group or token'
  },
  telegram_group_name: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  telegram_member_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  telegram_description: {
    type: DataTypes.TEXT,
    defaultValue: '',
  },
  telegram_link: {
    type: DataTypes.STRING(500),
    allowNull: false,
    defaultValue: '',
  },
  twitter_username: {
    type: DataTypes.STRING(100),
    allowNull: true,
    comment: 'Twitter username that posted about the token'
  },
  twitter_follower_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  twitter_bio: {
    type: DataTypes.TEXT,
    defaultValue: '',
  },
  twitter_link: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
  token_address: {
    type: DataTypes.STRING(100),
    allowNull: true,
    comment: 'Smart contract address'
  },
  token_symbol: {
    type: DataTypes.STRING(50),
    allowNull: true,
  },
  token_name: {
    type: DataTypes.STRING(200),
    allowNull: true,
  },
  blockchain: {
    type: DataTypes.STRING(50),
    allowNull: true,
    comment: 'ETHEREUM, BSC, SOLANA, etc.'
  },
  liquidity_amount: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: true,
  },
  dex_platform: {
    type: DataTypes.STRING(100),
    allowNull: true,
    comment: 'Uniswap, PancakeSwap, Raydium, etc.'
  },
  website_url: {
    type: DataTypes.STRING(500),
    allowNull: true,
  },
  has_website: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    comment: 'False = pitch opportunity'
  },
  detected_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  age_hours: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    comment: 'Token age in hours since creation'
  },
  score: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    comment: 'Priority score 0-100'
  },
  priority: {
    type: DataTypes.ENUM('high', 'medium', 'low'),
    defaultValue: 'low',
  },
  category: {
    type: DataTypes.STRING(50),
    allowNull: true,
    comment: 'INFLUENCER_TOKEN, NO_WEBSITE_TOKEN, REGULAR_TOKEN'
  },
  is_processed: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  is_contacted: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    comment: 'True if already pitched to this token'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  // INFLUENCER DETECTION FIELDS
  influencer_related: {
    type: DataTypes.STRING(50),
    allowNull: true,
    comment: 'CZ, ELON_MUSK, DONALD_TRUMP, etc.'
  },
  influencer_confidence: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: true,
    comment: 'Confidence score 0-10'
  },
  influencer_reasons: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: 'Reasons for influencer detection'
  },
  source_tweet_id: {
    type: DataTypes.STRING(100),
    allowNull: true,
    comment: 'Original tweet ID if from Twitter'
  },
  source_tweet_text: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: 'Original tweet text for analysis'
  },
  raw_data: {
    type: DataTypes.JSON,
    defaultValue: {},
    comment: 'Full raw data from source'
  }
}, {
  sequelize,
  tableName: 'leads',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    {
      name: 'idx_detected_at',
      fields: ['detected_at']
    },
    {
      name: 'idx_score',
      fields: ['score']
    },
    {
      name: 'idx_has_website',
      fields: ['has_website']
    },
    {
      name: 'idx_priority',
      fields: ['priority']
    },
    {
      name: 'idx_is_contacted',
      fields: ['is_contacted']
    },
    {
      name: 'idx_category',
      fields: ['category']
    },
    {
      name: 'idx_influencer',
      fields: ['influencer_related']
    },
    {
      name: 'idx_token_address',
      fields: ['token_address']
    },
    {
      name: 'idx_blockchain',
      fields: ['blockchain']
    }
  ]
});

// Initialize database
export async function initDatabase(): Promise<boolean> {
  try {
    console.log('📊 Connecting to database...');
    await sequelize.authenticate();
    console.log('✅ MySQL connection established successfully.');
    
    // Create tables if they don't exist (alter will update schema)
    await sequelize.sync({ alter: true });
    console.log('✅ Database tables synchronized.');
    
    // Test query
    const count = await Lead.count();
    console.log(`📈 Current leads in database: ${count}`);
    
    return true;
  } catch (error) {
    const err = error as Error;
    console.error('❌ Database initialization failed:', err.message);
    console.error('Stack:', err.stack);
    return false;
  }
}

// Helper function to get database stats
export async function getDatabaseStats() {
  try {
    const [totalLeads, influencerLeads, noWebsiteLeads, uncontacted] = await Promise.all([
      Lead.count(),
      Lead.count({ where: { influencer_related: { [Op.ne]: null } } }),
      Lead.count({ where: { has_website: false } }),
      Lead.count({ where: { is_contacted: false } })
    ]);
    
    return {
      total: totalLeads,
      influencerTokens: influencerLeads,
      noWebsite: noWebsiteLeads,
      uncontacted
    };
  } catch (error) {
    console.error('Error getting database stats:', error);
    return null;
  }
}

// Helper function to get top leads
export async function getTopLeads(limit = 10) {
  try {
    return await Lead.findAll({
      where: { is_contacted: false },
      order: [
        ['score', 'DESC'],
        ['detected_at', 'DESC']
      ],
      limit
    });
  } catch (error) {
    console.error('Error getting top leads:', error);
    return [];
  }
}

// Helper to get influencer tokens
export async function getInfluencerTokens(influencer?: string) {
  try {
    const where: any = {
      influencer_related: { [Op.ne]: null }
    };
    
    if (influencer) {
      where.influencer_related = influencer;
    }
    
    return await Lead.findAll({
      where,
      order: [
        ['influencer_confidence', 'DESC'],
        ['detected_at', 'DESC']
      ]
    });
  } catch (error) {
    console.error('Error getting influencer tokens:', error);
    return [];
  }
}

// Helper to get pitch opportunities (no website, not contacted)
export async function getPitchOpportunities(limit = 20) {
  try {
    return await Lead.findAll({
      where: {
        has_website: false,
        is_contacted: false
      },
      order: [
        ['score', 'DESC'],
        ['detected_at', 'DESC']
      ],
      limit
    });
  } catch (error) {
    console.error('Error getting pitch opportunities:', error);
    return [];
  }
}

export { sequelize };