import { EventEmitter } from 'events';
import { Lead } from '../database/models.js';

/**
 * Base class for all monitoring components
 * Provides common functionality for TwitterScraper, BlockchainMonitor, etc.
 */
export abstract class Monitor extends EventEmitter {
  protected isRunning: boolean = false;
  protected checkInterval: number = 60000; // 1 minute default
  protected keywords: string[] = [];
  
  /**
   * Start the monitor
   */
  abstract start(): Promise<void>;
  
  /**
   * Stop the monitor
   */
  abstract stop(): Promise<void>;
  
  /**
   * Main check loop - implemented by child classes
   */
  protected abstract check(): Promise<void>;
  
  /**
   * Save or update a lead in the database
   * Handles duplicate detection and merging
   */
  protected async saveLead(data: any): Promise<Lead | null> {
    try {
      // Validate required fields
      if (!data.telegram_group_id) {
        console.error('❌ Cannot save lead: missing telegram_group_id');
        return null;
      }
      
      // Check if lead already exists
      const existing = await Lead.findOne({
        where: { telegram_group_id: data.telegram_group_id }
      });
      
      if (existing) {
        // Update existing lead with new data
        const updatedData = this.mergeLeadData(existing, data);
        
        await existing.update({
          ...updatedData,
          updated_at: new Date()
        });
        
        console.log(`🔄 Updated existing lead: ${existing.telegram_group_name}`);
        this.emit('lead_updated', existing);
        
        return existing;
      }
      
      // Create new lead with defaults
      const lead = await Lead.create({
        ...data,
        detected_at: data.detected_at || new Date(),
        age_hours: data.age_hours || 0,
        score: data.score || 0,
        priority: data.priority || 'low',
        category: data.category || null,
        is_processed: data.is_processed || false,
        is_contacted: false,
        has_website: data.has_website || false
      });
      
      console.log(`✅ New lead saved: ${lead.telegram_group_name || lead.token_symbol || 'Unknown'}`);
      
      // Emit event for new lead
      this.emit('new_lead', lead);
      
      return lead;
      
    } catch (error) {
      const err = error as Error;
      console.error('❌ Error saving lead:', err.message);
      console.error('Data:', JSON.stringify(data, null, 2));
      return null;
    }
  }
  
  /**
   * Merge existing lead data with new data
   * Preserves important fields like is_contacted, notes
   */
  private mergeLeadData(existing: Lead, newData: any): any {
    return {
      // Update with new data
      ...newData,
      
      // Preserve these fields from existing
      is_contacted: existing.is_contacted,
      notes: existing.notes || newData.notes,
      
      // Keep higher score
      score: Math.max(existing.score, newData.score || 0),
      
      // Upgrade priority if new data is higher
      priority: this.getHigherPriority(existing.priority, newData.priority),
      
      // Merge raw_data
      raw_data: {
        ...existing.raw_data,
        ...newData.raw_data
      }
    };
  }
  
  /**
   * Compare priorities and return the higher one
   */
  private getHigherPriority(
    p1: 'high' | 'medium' | 'low', 
    p2: 'high' | 'medium' | 'low' | undefined
  ): 'high' | 'medium' | 'low' {
    if (!p2) return p1;
    
    const priorityOrder = { high: 3, medium: 2, low: 1 };
    return priorityOrder[p1] >= priorityOrder[p2] ? p1 : p2;
  }
  
  /**
   * Check if monitor is currently running
   */
  public isMonitorRunning(): boolean {
    return this.isRunning;
  }
  
  /**
   * Set custom check interval
   */
  public setCheckInterval(milliseconds: number): void {
    if (milliseconds < 10000) {
      console.warn('⚠️ Check interval should be at least 10 seconds to avoid rate limits');
      milliseconds = 10000;
    }
    this.checkInterval = milliseconds;
    console.log(`⏱️ Check interval set to ${milliseconds / 1000}s`);
  }
  
  /**
   * Get current configuration
   */
  public getConfig(): { isRunning: boolean; checkInterval: number; keywords: string[] } {
    return {
      isRunning: this.isRunning,
      checkInterval: this.checkInterval,
      keywords: this.keywords
    };
  }
  
  /**
   * Utility: Sleep for specified milliseconds
   */
  protected async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  
  /**
   * Utility: Safe JSON parse with fallback
   */
  protected safeJsonParse(text: string, fallback: any = {}): any {
    try {
      return JSON.parse(text);
    } catch {
      return fallback;
    }
  }
  
  /**
   * Utility: Extract URLs from text
   */
  protected extractUrls(text: string): string[] {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    return text.match(urlRegex) || [];
  }
  
  /**
   * Utility: Clean and normalize text
   */
  protected cleanText(text: string): string {
    return text
      .replace(/\s+/g, ' ')
      .replace(/[^\x00-\x7F]/g, '') // Remove non-ASCII
      .trim();
  }
}