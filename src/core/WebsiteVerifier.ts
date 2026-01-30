import axios from 'axios';
import * as cheerio from 'cheerio';
import { Lead } from '../database/models.js';
import { Op } from 'sequelize';

export class WebsiteVerifier {
  private userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  
  /**
   * Verify if a lead has a real, functional website
   * Returns true if website exists and is real, false otherwise
   */
  async verifyWebsite(lead: Lead): Promise<boolean> {
    const websiteUrl = lead.website_url;
    
    if (!websiteUrl || websiteUrl.trim() === '') {
      await lead.update({ has_website: false });
      return false;
    }
    
    try {
      // Normalize URL
      let url = websiteUrl.trim();
      if (!url.startsWith('http')) {
        url = `https://${url}`;
      }
      
      console.log(`🌐 Verifying website: ${url}`);
      
      const response = await axios.get(url, {
        headers: {
          'User-Agent': this.userAgent,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
        },
        timeout: 15000,
        maxRedirects: 5,
        validateStatus: (status) => status >= 200 && status < 500,
      });
      
      // Check if response is HTML
      const contentType = response.headers['content-type'] || '';
      if (!contentType.includes('text/html')) {
        console.log(`   └─ Not HTML content: ${contentType}`);
        await this.updateLeadWebsiteStatus(lead, false, {
          error: 'Not HTML content',
          content_type: contentType
        });
        return false;
      }
      
      // Parse HTML
      const $ = cheerio.load(response.data);
      const title = $('title').text().trim();
      const description = $('meta[name="description"]').attr('content') || 
                         $('meta[property="og:description"]').attr('content') || '';
      const bodyText = $('body').text().trim();
      
      // Check if it's a real website
      const isRealWebsite = this.isRealWebsite(title, description, bodyText, url);
      const isCryptoRelated = this.isCryptoRelated(title, description, bodyText);
      const isParkedDomain = this.isParkedDomain(title, description, bodyText);
      const isUnderConstruction = this.isUnderConstruction(title, description, bodyText);
      
      // Website is only considered "real" if it's not parked or under construction
      const hasRealWebsite = isRealWebsite && !isParkedDomain && !isUnderConstruction;
      
      console.log(`   └─ Status: ${hasRealWebsite ? '✅ HAS WEBSITE' : '❌ NO REAL WEBSITE'}`);
      if (isParkedDomain) console.log('   └─ ⚠️ Parked domain detected');
      if (isUnderConstruction) console.log('   └─ ⚠️ Under construction');
      if (isCryptoRelated) console.log('   └─ 🪙 Crypto-related content');
      
      await this.updateLeadWebsiteStatus(lead, hasRealWebsite, {
        status: response.status,
        title,
        description,
        is_real: isRealWebsite,
        is_crypto_related: isCryptoRelated,
        is_parked: isParkedDomain,
        is_under_construction: isUnderConstruction,
        checked_at: new Date().toISOString()
      });
      
      return hasRealWebsite;
      
    } catch (error) {
      const err = error as Error;
      console.log(`   └─ ❌ Error: ${err.message}`);
      
      await this.updateLeadWebsiteStatus(lead, false, {
        error: err.message,
        checked_at: new Date().toISOString()
      });
      
      return false;
    }
  }
  
  /**
   * Update lead's website status
   */
  private async updateLeadWebsiteStatus(lead: Lead, hasWebsite: boolean, checkData: any): Promise<void> {
    await lead.update({
      has_website: hasWebsite,
      raw_data: {
        ...lead.raw_data,
        website_check: checkData
      }
    });
  }
  
  /**
   * Check if website has real content
   */
  private isRealWebsite(title: string, description: string, bodyText: string, url: string): boolean {
    const hasTitle = title.length > 3 && title.length < 200;
    const hasBodyText = bodyText.length > 100;
    
    const placeholderIndicators = [
      'page not found',
      '404',
      'coming soon',
      'under construction',
      'site not found',
      'default web site page',
      'it works!',
      'apache',
      'nginx',
      'welcome to'
    ];
    
    const combined = `${title} ${bodyText}`.toLowerCase();
    const hasPlaceholder = placeholderIndicators.some(indicator => 
      combined.includes(indicator)
    );
    
    return hasTitle && hasBodyText && !hasPlaceholder;
  }
  
  /**
   * Check if domain is parked (domain for sale)
   */
  private isParkedDomain(title: string, description: string, bodyText: string): boolean {
    const parkedIndicators = [
      'domain for sale',
      'buy this domain',
      'parked domain',
      'this domain is for sale',
      'domain parking',
      'sedoparking',
      'godaddy',
      'namecheap parking',
      'domain name is for sale',
      'purchase this domain',
      'expired domain'
    ];
    
    const combined = `${title} ${description} ${bodyText}`.toLowerCase();
    
    return parkedIndicators.some(indicator => combined.includes(indicator));
  }
  
  /**
   * Check if site is under construction
   */
  private isUnderConstruction(title: string, description: string, bodyText: string): boolean {
    const constructionIndicators = [
      'under construction',
      'coming soon',
      'website coming soon',
      'site under construction',
      'check back soon',
      'launching soon',
      'under development',
      'work in progress'
    ];
    
    const combined = `${title} ${description} ${bodyText}`.toLowerCase();
    
    return constructionIndicators.some(indicator => combined.includes(indicator));
  }
  
  /**
   * Check if website is crypto-related
   */
  private isCryptoRelated(title: string, description: string, bodyText: string): boolean {
    const cryptoKeywords = [
      'crypto', 'cryptocurrency', 'blockchain', 'token', 'coin',
      'nft', 'defi', 'web3', 'wallet', 'exchange', 'dex',
      'staking', 'airdrop', 'presale', 'launch', 'meme',
      'ethereum', 'bitcoin', 'solana', 'binance', 'uniswap',
      'pancakeswap', 'raydium', 'dao', 'yield', 'liquidity'
    ];
    
    const combined = `${title} ${description} ${bodyText}`.toLowerCase();
    
    return cryptoKeywords.some(keyword => combined.includes(keyword));
  }
  
  /**
   * Verify all leads that have a website URL but haven't been checked yet
   */
  async verifyAllUnchecked(): Promise<void> {
    try {
      // Simpler query - get all leads with website_url that haven't been processed
      const uncheckedLeads = await Lead.findAll({
        where: {
          website_url: {
            [Op.ne]: null
          },
          is_processed: false
        },
        limit: 50,
        order: [['detected_at', 'DESC']]
      });
      
      if (uncheckedLeads.length === 0) {
        console.log('✅ No unchecked websites found');
        return;
      }
      
      console.log(`🌐 Verifying ${uncheckedLeads.length} websites...`);
      
      let verified = 0;
      let hasWebsite = 0;
      let noWebsite = 0;
      
      for (const lead of uncheckedLeads) {
        // Skip if website_url is empty string
        if (!lead.website_url || lead.website_url.trim() === '') {
          continue;
        }
        
        const result = await this.verifyWebsite(lead);
        verified++;
        
        if (result) {
          hasWebsite++;
        } else {
          noWebsite++;
        }
        
        await this.sleep(2000);
      }
      
      console.log('\n📊 VERIFICATION SUMMARY:');
      console.log(`   Total Verified: ${verified}`);
      console.log(`   ✅ Has Website: ${hasWebsite}`);
      console.log(`   💎 No Website: ${noWebsite} (PITCH OPPORTUNITIES!)`);
      
    } catch (error) {
      const err = error as Error;
      console.error('Error verifying unchecked websites:', err.message);
    }
  }
  
  /**
   * Re-verify all websites (useful for testing or updating old data)
   */
  async reverifyAll(): Promise<void> {
    try {
      const allLeadsWithWebsites = await Lead.findAll({
        where: {
          website_url: {
            [Op.ne]: null
          }
        },
        order: [['detected_at', 'DESC']]
      });
      
      console.log(`🌐 Re-verifying ${allLeadsWithWebsites.length} websites...`);
      
      for (const lead of allLeadsWithWebsites) {
        if (!lead.website_url || lead.website_url.trim() === '') {
          continue;
        }
        
        await this.verifyWebsite(lead);
        await this.sleep(2000);
      }
      
      console.log('✅ Re-verification complete');
      
    } catch (error) {
      const err = error as Error;
      console.error('Error re-verifying websites:', err.message);
    }
  }
  
  /**
   * Get summary of website verification status
   */
  async getVerificationStats(): Promise<any> {
    try {
      const [total, hasWebsite, noWebsite, unprocessed] = await Promise.all([
        Lead.count({
          where: {
            website_url: {
              [Op.ne]: null
            }
          }
        }),
        Lead.count({
          where: {
            website_url: {
              [Op.ne]: null
            },
            has_website: true
          }
        }),
        Lead.count({
          where: {
            website_url: {
              [Op.ne]: null
            },
            has_website: false
          }
        }),
        Lead.count({
          where: {
            website_url: {
              [Op.ne]: null
            },
            is_processed: false
          }
        })
      ]);
      
      return {
        total,
        hasWebsite,
        noWebsite,
        unprocessed,
        pitchOpportunities: noWebsite
      };
      
    } catch (error) {
      console.error('Error getting verification stats:', error);
      return null;
    }
  }
  
  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}