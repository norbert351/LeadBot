import { Lead } from "../database/models.js";
import { WebsiteVerifier } from "./WebsiteVerifier.js";
import { Op } from 'sequelize';

export class LeadScorer {
  private websiteVerifier = new WebsiteVerifier();
  
  /**
   * Score a lead based on multiple factors
   * Priority order:
   * 1. Influencer tokens (highest)
   * 2. No website tokens (pitch opportunity)
   * 3. Regular tokens (lowest)
   */
  async scoreLead(lead: Lead): Promise<void> {
    let score = 0;
    
    // ============================================
    // PRIORITY 1: INFLUENCER DETECTION (0-50 points)
    // ============================================
    if (lead.influencer_related) {
      // Base influencer bonus
      score += 50;
      
      // Confidence bonus (0-20 points based on 0-10 confidence)
      if (lead.influencer_confidence) {
        score += Math.floor(lead.influencer_confidence * 2);
      }
      
      // Specific influencer bonuses
      switch(lead.influencer_related) {
        case 'ELON_MUSK':
          score += 15; // Elon tweets = huge impact
          break;
        case 'DONALD_TRUMP':
          score += 12; // Trump mentions = strong impact
          break;
        case 'CZ':
          score += 10; // CZ mentions = solid impact
          break;
      }
      
      console.log(`  └─ Influencer bonus: +${score} points (${lead.influencer_related})`);
    }
    
    // ============================================
    // PRIORITY 2: NO WEBSITE = PITCH OPPORTUNITY (0-30 points)
    // ============================================
    if (!lead.has_website) {
      score += 30;
      console.log('  └─ No website bonus: +30 points (PITCH OPPORTUNITY!)');
    } else {
      // Has website = lower priority
      score -= 20;
      console.log('  └─ Has website penalty: -20 points');
    }
    
    // ============================================
    // AGE SCORING (0-25 points - fresher is better)
    // ============================================
    const now = new Date();
    const detectedAt = new Date(lead.detected_at);
    const ageHours = (now.getTime() - detectedAt.getTime()) / (1000 * 60 * 60);
    
    let ageScore = 0;
    if (ageHours < 1) ageScore = 25;        // Less than 1 hour
    else if (ageHours < 6) ageScore = 20;   // Less than 6 hours
    else if (ageHours < 12) ageScore = 15;  // Less than 12 hours
    else if (ageHours < 24) ageScore = 10;  // Less than 24 hours
    else if (ageHours < 48) ageScore = 5;   // Less than 48 hours
    else if (ageHours < 72) ageScore = 2;   // Less than 72 hours
    
    score += ageScore;
    console.log(`  └─ Age bonus: +${ageScore} points (${ageHours.toFixed(1)}h old)`);
    
    // ============================================
    // TELEGRAM METRICS (0-20 points)
    // ============================================
    let telegramScore = 0;
    if (lead.telegram_member_count > 10000) telegramScore = 20;
    else if (lead.telegram_member_count > 5000) telegramScore = 15;
    else if (lead.telegram_member_count > 2000) telegramScore = 12;
    else if (lead.telegram_member_count > 1000) telegramScore = 10;
    else if (lead.telegram_member_count > 500) telegramScore = 8;
    else if (lead.telegram_member_count > 100) telegramScore = 5;
    else if (lead.telegram_member_count > 50) telegramScore = 3;
    
    if (telegramScore > 0) {
      score += telegramScore;
      console.log(`  └─ Telegram bonus: +${telegramScore} points (${lead.telegram_member_count} members)`);
    }
    
    // ============================================
    // TWITTER METRICS (0-15 points)
    // ============================================
    let twitterScore = 0;
    if (lead.twitter_follower_count > 50000) twitterScore = 15;
    else if (lead.twitter_follower_count > 20000) twitterScore = 12;
    else if (lead.twitter_follower_count > 10000) twitterScore = 10;
    else if (lead.twitter_follower_count > 5000) twitterScore = 8;
    else if (lead.twitter_follower_count > 2000) twitterScore = 6;
    else if (lead.twitter_follower_count > 1000) twitterScore = 4;
    else if (lead.twitter_follower_count > 500) twitterScore = 2;
    
    if (twitterScore > 0) {
      score += twitterScore;
      console.log(`  └─ Twitter bonus: +${twitterScore} points (${lead.twitter_follower_count} followers)`);
    }
    
    // ============================================
    // TOKEN/BLOCKCHAIN DATA (0-15 points)
    // ============================================
    
    // Liquidity scoring (if available)
    if (lead.liquidity_amount) {
      let liquidityScore = 0;
      if (lead.liquidity_amount > 100000) liquidityScore = 15;
      else if (lead.liquidity_amount > 50000) liquidityScore = 12;
      else if (lead.liquidity_amount > 20000) liquidityScore = 10;
      else if (lead.liquidity_amount > 10000) liquidityScore = 8;
      else if (lead.liquidity_amount > 5000) liquidityScore = 5;
      else if (lead.liquidity_amount > 1000) liquidityScore = 3;
      
      score += liquidityScore;
      console.log(`  └─ Liquidity bonus: +${liquidityScore} points ($${lead.liquidity_amount})`);
    }
    
    // Contract address verification
    if (lead.token_address) {
      score += 5;
      console.log('  └─ Contract verified: +5 points');
    }
    
    // ============================================
    // SOCIAL PRESENCE (0-10 points)
    // ============================================
    let presenceScore = 0;
    if (lead.telegram_link && lead.twitter_link) {
      presenceScore = 10;
    } else if (lead.telegram_link || lead.twitter_link) {
      presenceScore = 5;
    }
    
    if (presenceScore > 0) {
      score += presenceScore;
      console.log(`  └─ Social presence: +${presenceScore} points`);
    }
    
    // ============================================
    // NEGATIVE SCORING (scam detection)
    // ============================================
    if (this.isLikelyScam(lead)) {
      score = Math.max(0, score - 100);
      console.log('  └─ ⚠️ SCAM DETECTED: -100 points');
    }
    
    // Ensure score is between 0-100
    score = Math.max(0, Math.min(100, score));
    
    // ============================================
    // DETERMINE PRIORITY AND CATEGORY
    // ============================================
    let priority: 'high' | 'medium' | 'low' = 'low';
    let category = lead.category || 'REGULAR_TOKEN';
    
    // Influencer tokens are ALWAYS high priority
    if (lead.influencer_related) {
      priority = 'high';
      category = 'INFLUENCER_TOKEN';
      score = Math.max(70, score); // Minimum 70 for influencer tokens
    }
    // No website = medium-high priority (pitch opportunity)
    else if (!lead.has_website) {
      category = 'NO_WEBSITE_TOKEN';
      if (score >= 50) priority = 'high';
      else priority = 'medium';
    }
    // Regular tokens
    else {
      category = 'REGULAR_TOKEN';
      if (score >= 60) priority = 'high';
      else if (score >= 40) priority = 'medium';
      else priority = 'low';
    }
    
    // ============================================
    // UPDATE LEAD
    // ============================================
    await lead.update({
      score,
      priority,
      category,
      age_hours: Math.floor(ageHours),
      is_processed: true
    });
    
    console.log(`  └─ FINAL SCORE: ${score}/100 | Priority: ${priority.toUpperCase()} | Category: ${category}`);
  }
  
  /**
   * Detect likely scam patterns
   */
  private isLikelyScam(lead: Lead): boolean {
    const scamPatterns = [
      // Guaranteed returns
      /guaranteed\s*(profit|returns?|gains?|100x|1000x)/i,
      /no\s*risk/i,
      /risk\s*free/i,
      
      // Money requests
      /send\s*(eth|bnb|sol|usdt|usdc)/i,
      /deposit\s*(eth|bnb|sol)/i,
      
      // Sketchy presales
      /private\s*sale\s*only/i,
      /whitelist\s*only/i,
      /presale\s*closed/i,
      
      // Pump signals
      /rug\s*pull/i,
      /honeypot/i,
      /scam/i,
      
      // Suspicious claims
      /safu/i,
      /dev\s*doxxed/i,
      /liquidity\s*locked\s*forever/i,
      /ownership\s*renounced/i,
      
      // Too good to be true
      /10000x/i,
      /moon\s*guaranteed/i,
      /next\s*bitcoin/i
    ];
    
    const texts = [
      lead.telegram_description || '',
      lead.twitter_bio || '',
      lead.source_tweet_text || '',
      lead.telegram_group_name || '',
      lead.token_name || '',
      lead.raw_data?.tweet?.text || ''
    ].join(' ').toLowerCase();
    
    const hasScamPattern = scamPatterns.some(pattern => pattern.test(texts));
    
    if (hasScamPattern) {
      console.log('  └─ ⚠️ Scam pattern detected in text!');
    }
    
    return hasScamPattern;
  }
  
  /**
   * Score all unprocessed leads
   */
  async scoreAllUnprocessed(): Promise<void> {
    try {
      const unprocessedLeads = await Lead.findAll({
        where: {
          is_processed: false
        },
        limit: 100,
        order: [['detected_at', 'DESC']]
      });
      
      if (unprocessedLeads.length === 0) {
        console.log('✅ No unprocessed leads found');
        return;
      }
      
      console.log(`📊 Processing ${unprocessedLeads.length} unprocessed leads...`);
      
      for (const lead of unprocessedLeads) {
        console.log(`\n🔍 Scoring: ${lead.token_symbol || lead.telegram_group_name}`);
        
        // Verify website first if URL exists but status unknown
        if (lead.website_url && !lead.has_website) {
          console.log('  └─ Verifying website...');
          await this.websiteVerifier.verifyWebsite(lead);
        }
        
        // Score the lead
        await this.scoreLead(lead);
        
        // Rate limiting
        await this.sleep(500);
      }
      
      console.log(`\n✅ Finished processing ${unprocessedLeads.length} leads`);
      
      // Show summary
      await this.showSummary();
      
    } catch (error) {
      const err = error as Error;
      console.error('Error scoring unprocessed leads:', err.message);
    }
  }
  
  /**
   * Show scoring summary
   */
  private async showSummary(): Promise<void> {
    try {
      const [total, high, medium, low, influencer, noWebsite] = await Promise.all([
        Lead.count({ where: { is_processed: true } }),
        Lead.count({ where: { priority: 'high' } }),
        Lead.count({ where: { priority: 'medium' } }),
        Lead.count({ where: { priority: 'low' } }),
        Lead.count({ where: { influencer_related: { [Op.ne]: null } } }),
        Lead.count({ where: { has_website: false } })
      ]);
      
      console.log('\n📊 SCORING SUMMARY:');
      console.log(`   Total Processed: ${total}`);
      console.log(`   👑 Influencer Tokens: ${influencer}`);
      console.log(`   💎 No Website (Pitch): ${noWebsite}`);
      console.log(`   🔥 High Priority: ${high}`);
      console.log(`   ⚡ Medium Priority: ${medium}`);
      console.log(`   ℹ️ Low Priority: ${low}`);
      
    } catch (error) {
      console.error('Error showing summary:', error);
    }
  }
  
  /**
   * Rescore all leads (useful after changing scoring algorithm)
   */
  async rescoreAll(): Promise<void> {
    try {
      const allLeads = await Lead.findAll({
        order: [['detected_at', 'DESC']]
      });
      
      console.log(`📊 Rescoring ${allLeads.length} leads...`);
      
      for (const lead of allLeads) {
        await this.scoreLead(lead);
        await this.sleep(200);
      }
      
      console.log('✅ Rescoring complete');
      await this.showSummary();
      
    } catch (error) {
      const err = error as Error;
      console.error('Error rescoring all leads:', err.message);
    }
  }
  
  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}