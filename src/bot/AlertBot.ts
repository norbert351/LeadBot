import TelegramBot from "node-telegram-bot-api";
import { Lead } from "../database/models.js";
import { Op } from "sequelize";

export class AlertBot {
  private bot: TelegramBot;
  private chatId: string;
  private isRunning: boolean = false;

  constructor() {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!token) {
      throw new Error("TELEGRAM_BOT_TOKEN not found in environment variables");
    }

    if (!chatId) {
      throw new Error("TELEGRAM_CHAT_ID not found in environment variables");
    }

    this.chatId = chatId;
    this.bot = new TelegramBot(token, { polling: false });

    console.log("🤖 AlertBot initialized");
  }

  /**
   * Start the bot and set up commands
   */
  async start(): Promise<void> {
    try {
      // Enable polling for commands
      await this.bot.startPolling();
      this.isRunning = true;

      // Set up bot commands
      this.setupCommands();

      console.log("✅ Telegram AlertBot started successfully");
    } catch (error) {
      const err = error as Error;
      console.error("❌ Failed to start AlertBot:", err.message);
      throw error;
    }
  }

  /**
   * Stop the bot
   */
  async stop(): Promise<void> {
    try {
      await this.bot.stopPolling();
      this.isRunning = false;
      console.log("🛑 AlertBot stopped");
    } catch (error) {
      const err = error as Error;
      console.error("Error stopping AlertBot:", err.message);
    }
  }

  /**
   * Set up bot commands
   */
  private setupCommands(): void {
    // /start command
    this.bot.onText(/\/start/, async (msg: TelegramBot.Message) => {
      const chatId = msg.chat.id;
      await this.bot.sendMessage(
        chatId,
        `🤖 <b>Lead Discovery Bot Active!</b>\n\n` +
          `I'll send you alerts for:\n` +
          `👑 Influencer tokens (CZ, Elon, Trump)\n` +
          `💎 Tokens without websites (pitch opportunities)\n` +
          `ℹ️ Regular new tokens\n\n` +
          `<b>Commands:</b>\n` +
          `/stats - View statistics\n` +
          `/top - Top leads\n` +
          `/influencer - Influencer tokens\n` +
          `/pitch - Pitch opportunities\n` +
          `/help - Show this message`,
        { parse_mode: "HTML" },
      );
    });

    // /help command
    this.bot.onText(/\/help/, async (msg: TelegramBot.Message) => {
      await this.bot.sendMessage(msg.chat.id, this.getHelpMessage(), {
        parse_mode: "HTML",
      });
    });

    // /stats command
    this.bot.onText(/\/stats/, async (msg: TelegramBot.Message) => {
      await this.sendStats(msg.chat.id);
    });

    // /top command - show top leads
    this.bot.onText(/\/top/, async (msg: TelegramBot.Message) => {
      await this.sendTopLeads(msg.chat.id);
    });

    // /influencer command - show influencer tokens
    this.bot.onText(/\/influencer/, async (msg: TelegramBot.Message) => {
      await this.sendInfluencerTokens(msg.chat.id);
    });

    // /pitch command - show pitch opportunities
    this.bot.onText(/\/pitch/, async (msg: TelegramBot.Message) => {
      await this.sendPitchOpportunities(msg.chat.id);
    });

    // Handle callback queries (button clicks)
    this.bot.on("callback_query", async (query: TelegramBot.CallbackQuery) => {
      await this.handleCallback(query);
    });
  }

  /**
   * Send alert for a new lead
   */
  async sendLeadAlert(leadData: any): Promise<void> {
    try {
      const message = this.formatLeadMessage(leadData);
      const keyboard = this.getLeadKeyboard(leadData);

      await this.bot.sendMessage(this.chatId, message, {
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: keyboard,
      });

      console.log(
        `📨 Alert sent for: ${leadData.token_symbol || leadData.telegram_group_name}`,
      );
    } catch (error) {
      const err = error as Error;
      console.error("Error sending lead alert:", err.message);
    }
  }

  /**
   * Format lead message based on category
   */
  private formatLeadMessage(leadData: any): string {
    const isInfluencer = leadData.influencer_related;
    const hasWebsite = leadData.has_website;
    const category = leadData.category || "";

    let header = "";
    let priority = "";

    // Determine header and priority based on category
    if (isInfluencer) {
      header = "👑 <b>INFLUENCER TOKEN ALERT!</b>";
      priority = "🔥 PRIORITY: HIGHEST";

      const influencerName = this.getInfluencerDisplayName(
        leadData.influencer_related,
      );
      header += `\n🎭 <b>Related to:</b> ${influencerName}`;

      if (leadData.influencer_confidence) {
        header += `\n📊 <b>Confidence:</b> ${leadData.influencer_confidence}/10`;
      }

      if (leadData.influencer_reasons) {
        header += `\n💡 <b>Reason:</b> ${leadData.influencer_reasons.split(";")[0]}`;
      }
    } else if (!hasWebsite) {
      header = "💎 <b>NO WEBSITE TOKEN!</b>";
      priority = "⚡ PITCH OPPORTUNITY";
    } else {
      header = "ℹ️ <b>New Token Detected</b>";
      priority = "ℹ️ Info Only";
    }

    // Build message
    let message = `${header}\n`;
    message += `${priority}\n`;
    message += `━━━━━━━━━━━━━━━━━━\n\n`;

    // Token info
    if (leadData.token_name) {
      message += `📛 <b>Name:</b> ${leadData.token_name}\n`;
    }
    if (leadData.token_symbol) {
      message += `💠 <b>Symbol:</b> $${leadData.token_symbol}\n`;
    }

    // Blockchain
    if (leadData.blockchain) {
      message += `⛓️ <b>Chain:</b> ${leadData.blockchain}\n`;
    }

    // Contract address (with copy button will be added via keyboard)
    if (leadData.token_address) {
      const shortAddr = this.shortenAddress(leadData.token_address);
      message += `📍 <b>CA:</b> <code>${shortAddr}</code>\n`;
    }

    // DEX platform
    if (leadData.dex_platform) {
      message += `🔄 <b>DEX:</b> ${leadData.dex_platform}\n`;
    }

    message += `\n`;

    // Website status
    if (hasWebsite && leadData.website_url) {
      message += `🌐 <b>Website:</b> ✅ <a href="${leadData.website_url}">Visit</a>\n`;
    } else {
      message += `🌐 <b>Website:</b> ❌ NO WEBSITE\n`;
      if (isInfluencer) {
        message += `   └─ <i>Even better for influencer token!</i>\n`;
      } else {
        message += `   └─ <i>Perfect for pitching!</i>\n`;
      }
    }

    // Social links
    if (leadData.telegram_link) {
      message += `💬 <b>Telegram:</b> <a href="${leadData.telegram_link}">Join Group</a>\n`;
    }
    if (leadData.twitter_link) {
      message += `🐦 <b>Twitter:</b> <a href="${leadData.twitter_link}">View Tweet</a>\n`;
    }

    // Metrics
    message += `\n`;
    if (leadData.telegram_member_count > 0) {
      message += `👥 <b>Members:</b> ${this.formatNumber(leadData.telegram_member_count)}\n`;
    }
    if (leadData.twitter_follower_count > 0) {
      message += `👤 <b>Followers:</b> ${this.formatNumber(leadData.twitter_follower_count)}\n`;
    }
    if (leadData.liquidity_amount > 0) {
      message += `💰 <b>Liquidity:</b> $${this.formatNumber(leadData.liquidity_amount)}\n`;
    }

    // Score and age
    message += `\n`;
    message += `📊 <b>Score:</b> ${leadData.score || 0}/100\n`;
    if (leadData.age_hours !== undefined) {
      message += `⏰ <b>Age:</b> ${this.formatAge(leadData.age_hours)}\n`;
    }

    // Source
    const source = leadData.raw_data?.source || "unknown";
    message += `📡 <b>Source:</b> ${source.toUpperCase()}\n`;

    message += `\n━━━━━━━━━━━━━━━━━━`;

    return message;
  }

  /**
   * Get inline keyboard for lead
   */
  private getLeadKeyboard(leadData: any): any {
    const buttons = [];

    // Row 1: Contract address copy button
    if (leadData.token_address) {
      buttons.push([
        {
          text: "📋 Copy Contract Address",
          callback_data: `copy_ca_${leadData.token_address}`,
        },
      ]);
    }

    // Row 2: Quick actions
    const row2 = [];

    if (leadData.token_address) {
      // DexScreener link
      const chain = leadData.blockchain?.toLowerCase() || "ethereum";
      row2.push({
        text: "📊 DexScreener",
        url: `https://dexscreener.com/${chain}/${leadData.token_address}`,
      });
    }

    if (leadData.telegram_link) {
      row2.push({
        text: "💬 Telegram",
        url: leadData.telegram_link,
      });
    }

    if (row2.length > 0) {
      buttons.push(row2);
    }

    // Row 3: Mark as contacted
    buttons.push([
      {
        text: "✅ Mark as Contacted",
        callback_data: `contact_${leadData.telegram_group_id}`,
      },
    ]);

    return {
      inline_keyboard: buttons,
    };
  }

  /**
   * Handle callback queries (button clicks)
   */
  private async handleCallback(
    query: TelegramBot.CallbackQuery,
  ): Promise<void> {
    const data = query.data || "";
    const chatId = query.message?.chat.id;

    if (!chatId) return;

    try {
      if (data.startsWith("copy_ca_")) {
        // Copy contract address
        const address = data.replace("copy_ca_", "");
        await this.bot.sendMessage(
          chatId,
          `📋 <b>Contract Address:</b>\n<code>${address}</code>\n\n<i>Tap to copy</i>`,
          { parse_mode: "HTML" },
        );
        await this.bot.answerCallbackQuery(query.id, {
          text: "Contract address sent! Tap to copy.",
        });
      } else if (data.startsWith("contact_")) {
        // Mark as contacted
        const groupId = data.replace("contact_", "");
        const lead = await Lead.findOne({
          where: { telegram_group_id: groupId },
        });

        if (lead) {
          await lead.update({
            is_contacted: true,
            notes: `Contacted on ${new Date().toISOString()}`,
          });

          await this.bot.answerCallbackQuery(query.id, {
            text: "✅ Marked as contacted!",
          });

          // Update message
          if (query.message) {
            await this.bot.editMessageText(
              query.message.text + "\n\n✅ <b>STATUS: CONTACTED</b>",
              {
                chat_id: chatId,
                message_id: query.message.message_id,
                parse_mode: "HTML",
              },
            );
          }
        }
      }
    } catch (error) {
      const err = error as Error;
      console.error("Error handling callback:", err.message);
      await this.bot.answerCallbackQuery(query.id, {
        text: "❌ Error processing action",
      });
    }
  }

  /**
   * Send database statistics
   */
  private async sendStats(chatId: number): Promise<void> {
    try {
      const [total, influencer, noWebsite, high, medium, low, uncontacted] =
        await Promise.all([
          Lead.count(),
          Lead.count({ where: { influencer_related: { [Op.ne]: null } } }),
          Lead.count({ where: { has_website: false } }),
          Lead.count({ where: { priority: "high" } }),
          Lead.count({ where: { priority: "medium" } }),
          Lead.count({ where: { priority: "low" } }),
          Lead.count({ where: { is_contacted: false } }),
        ]);

      const message =
        `📊 <b>DATABASE STATISTICS</b>\n` +
        `━━━━━━━━━━━━━━━━━━\n\n` +
        `📈 <b>Total Leads:</b> ${total}\n\n` +
        `<b>By Category:</b>\n` +
        `👑 Influencer Tokens: ${influencer}\n` +
        `💎 No Website: ${noWebsite}\n\n` +
        `<b>By Priority:</b>\n` +
        `🔥 High: ${high}\n` +
        `⚡ Medium: ${medium}\n` +
        `ℹ️ Low: ${low}\n\n` +
        `<b>Status:</b>\n` +
        `📝 Uncontacted: ${uncontacted}\n` +
        `✅ Contacted: ${total - uncontacted}`;

      await this.bot.sendMessage(chatId, message, { parse_mode: "HTML" });
    } catch (error) {
      const err = error as Error;
      await this.bot.sendMessage(
        chatId,
        `❌ Error fetching stats: ${err.message}`,
      );
    }
  }

  /**
   * Send top leads
   */
  private async sendTopLeads(chatId: number, limit = 5): Promise<void> {
    try {
      const leads = await Lead.findAll({
        where: { is_contacted: false },
        order: [
          ["score", "DESC"],
          ["detected_at", "DESC"],
        ],
        limit,
      });

      if (leads.length === 0) {
        await this.bot.sendMessage(chatId, "No uncontacted leads found.");
        return;
      }

      let message = `🏆 <b>TOP ${limit} LEADS</b>\n━━━━━━━━━━━━━━━━━━\n\n`;

      leads.forEach((lead, index) => {
        const emoji =
          index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : "📍";
        message += `${emoji} <b>${lead.token_symbol || lead.telegram_group_name}</b>\n`;
        message += `   Score: ${lead.score}/100 | ${lead.priority.toUpperCase()}\n`;
        if (lead.influencer_related) {
          message += `   👑 ${this.getInfluencerDisplayName(lead.influencer_related)}\n`;
        }
        if (!lead.has_website) {
          message += `   💎 No Website\n`;
        }
        message += `\n`;
      });

      await this.bot.sendMessage(chatId, message, { parse_mode: "HTML" });
    } catch (error) {
      const err = error as Error;
      await this.bot.sendMessage(chatId, `❌ Error: ${err.message}`);
    }
  }

  /**
   * Send influencer tokens
   */
  private async sendInfluencerTokens(chatId: number): Promise<void> {
    try {
      const leads = await Lead.findAll({
        where: { influencer_related: { [Op.ne]: null } },
        order: [
          ["influencer_confidence", "DESC"],
          ["detected_at", "DESC"],
        ],
        limit: 10,
      });

      if (leads.length === 0) {
        await this.bot.sendMessage(chatId, "No influencer tokens found yet.");
        return;
      }

      let message = `👑 <b>INFLUENCER TOKENS</b>\n━━━━━━━━━━━━━━━━━━\n\n`;

      leads.forEach((lead) => {
        const influencer = this.getInfluencerDisplayName(
          lead.influencer_related!,
        );
        message += `🎭 <b>${lead.token_symbol || "Unknown"}</b>\n`;
        message += `   Influencer: ${influencer}\n`;
        message += `   Confidence: ${lead.influencer_confidence}/10\n`;
        message += `   Website: ${lead.has_website ? "✅" : "❌ NO"}\n`;
        message += `\n`;
      });

      await this.bot.sendMessage(chatId, message, { parse_mode: "HTML" });
    } catch (error) {
      const err = error as Error;
      await this.bot.sendMessage(chatId, `❌ Error: ${err.message}`);
    }
  }

  /**
   * Send pitch opportunities
   */
  private async sendPitchOpportunities(chatId: number): Promise<void> {
    try {
      const leads = await Lead.findAll({
        where: {
          has_website: false,
          is_contacted: false,
        },
        order: [
          ["score", "DESC"],
          ["detected_at", "DESC"],
        ],
        limit: 10,
      });

      if (leads.length === 0) {
        await this.bot.sendMessage(chatId, "No pitch opportunities found.");
        return;
      }

      let message = `💎 <b>PITCH OPPORTUNITIES</b>\n━━━━━━━━━━━━━━━━━━\n\n`;

      leads.forEach((lead) => {
        message += `💰 <b>${lead.token_symbol || lead.telegram_group_name}</b>\n`;
        message += `   Score: ${lead.score}/100\n`;
        message += `   Age: ${this.formatAge(lead.age_hours)}\n`;
        if (lead.token_address) {
          message += `   CA: <code>${this.shortenAddress(lead.token_address)}</code>\n`;
        }
        message += `\n`;
      });

      await this.bot.sendMessage(chatId, message, { parse_mode: "HTML" });
    } catch (error) {
      const err = error as Error;
      await this.bot.sendMessage(chatId, `❌ Error: ${err.message}`);
    }
  }

  /**
   * Utility: Get help message
   */
  private getHelpMessage(): string {
    return (
      `🤖 <b>BOT COMMANDS</b>\n` +
      `━━━━━━━━━━━━━━━━━━\n\n` +
      `<b>Information:</b>\n` +
      `/stats - Database statistics\n` +
      `/top - Top scoring leads\n` +
      `/influencer - Influencer tokens\n` +
      `/pitch - Pitch opportunities\n\n` +
      `<b>Categories:</b>\n` +
      `👑 Influencer - Tokens related to CZ, Elon, Trump\n` +
      `💎 No Website - Perfect for pitching\n` +
      `ℹ️ Regular - General new tokens\n\n` +
      `Use buttons in alerts for quick actions!`
    );
  }

  /**
   * Utility: Get influencer display name
   */
  private getInfluencerDisplayName(influencer: string): string {
    switch (influencer) {
      case "CZ":
        return "CZ (Binance)";
      case "ELON_MUSK":
        return "Elon Musk";
      case "DONALD_TRUMP":
        return "Donald Trump";
      default:
        return influencer;
    }
  }

  /**
   * Utility: Shorten address
   */
  private shortenAddress(address: string): string {
    if (address.length <= 12) return address;
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  }

  /**
   * Utility: Format number with commas
   */
  private formatNumber(num: number): string {
    return num.toLocaleString();
  }

  /**
   * Utility: Format age in human-readable format
   */
  private formatAge(hours: number): string {
    if (hours < 1) return `${Math.floor(hours * 60)}m`;
    if (hours < 24) return `${Math.floor(hours)}h`;
    const days = Math.floor(hours / 24);
    return `${days}d ${Math.floor(hours % 24)}h`;
  }
}
