import axios from "axios";
import * as cheerio from "cheerio";
import { Monitor } from "../core/monitor.js";
import { Lead } from "../database/models.js";
import { InfluencerDetector } from "../core/InfluencerDetector.js";

interface TweetData {
  id: string;
  username: string;
  text: string;
  timestamp: string;
  link: string;
}

export class TwitterScraper extends Monitor {
  private cookies: string;
  private authToken: string;
  private influencerDetector: InfluencerDetector | null;
  private monitoringInterval: NodeJS.Timeout | null = null;
  private processedTweetIds: Set<string> = new Set();

  // Influencer Twitter handles to prioritize
  private readonly influencerHandles = [
    "cz_binance",
    "elonmusk",
    "realDonaldTrump",
  ];

  // Search keywords for ALL token launches
  protected keywords: string[] = [];

  constructor(influencerDetector?: InfluencerDetector) {
    super();
    this.cookies = process.env.TWITTER_COOKIES || "";
    this.authToken = process.env.TWITTER_AUTH_TOKEN || "";
    this.influencerDetector = influencerDetector || null;
    this.checkInterval = 120000; // 2 minutes

    // Build search keywords - cast wide net for ALL tokens
    this.keywords = [
      // Monitor influencer accounts (priority)
      ...this.influencerHandles.map((handle) => `from:${handle}`),
      // General token launch indicators
      "new token",
      "just launched",
      "token launch",
      "new coin",
      "fair launch",
      "stealth launch",
      "presale",
      "airdrop",
      "contract address",
      "CA:",
      "contract:",
      "0x",
      // DEX mentions
      "uniswap launch",
      "pancakeswap launch",
      "raydium launch",
      "dexscreener",
      "dextools",
      "new pair",
      // Token symbols
      "$", // Catches $TOKEN mentions
    ];

    console.log("🐦 Twitter Scraper initialized");
    console.log(`👑 Priority monitoring: ${this.influencerHandles.join(", ")}`);
    console.log("🌐 Also monitoring: ALL token launches");
  }

  async start(): Promise<void> {
    console.log("🚀 Starting Twitter Scraper...");

    if (!this.cookies && !this.authToken) {
      console.warn(
        "⚠️ No Twitter credentials provided. Scraping will be limited.",
      );
      console.warn(
        "💡 Set TWITTER_COOKIES or TWITTER_AUTH_TOKEN in .env for better results",
      );
    }

    this.isRunning = true;
    this.monitoringInterval = setInterval(
      () => this.check(),
      this.checkInterval,
    );

    // Run initial check
    await this.check();
  }

  async stop(): Promise<void> {
    console.log("🛑 Stopping Twitter Scraper...");
    this.isRunning = false;

    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }

  protected async check(): Promise<void> {
    if (!this.isRunning) return;

    console.log("🔍 Checking Twitter for token launches...");

    try {
      // 1. PRIORITY: Monitor influencer accounts
      console.log("👑 Checking influencer accounts...");
      for (const handle of this.influencerHandles) {
        await this.scrapeUserTimeline(handle);
        await this.sleep(2000); // Rate limiting
      }

      // 2. GENERAL: Search for any token launches
      console.log("🌐 Searching for all token launches...");
      await this.searchTokenLaunches();
    } catch (error) {
      const err = error as Error;
      console.error("Error during Twitter check:", err.message);
    }
  }

  private async scrapeUserTimeline(username: string): Promise<void> {
    try {
      console.log(`📡 Scraping @${username} timeline...`);

      const url = `https://twitter.com/${username}`;

      const response = await axios.get(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Cookie: this.cookies,
          Authorization: this.authToken
            ? `Bearer ${this.authToken}`
            : undefined,
        },
        timeout: 10000,
      });

      const $ = cheerio.load(response.data);
      const tweets = this.extractTweetsFromHTML($);

      console.log(`📨 Found ${tweets.length} tweets from @${username}`);

      for (const tweet of tweets) {
        if (!this.processedTweetIds.has(tweet.id)) {
          await this.processTweet(tweet);
          this.processedTweetIds.add(tweet.id);
        }
      }

      // Cleanup old processed IDs (keep last 1000)
      if (this.processedTweetIds.size > 1000) {
        const idsArray = Array.from(this.processedTweetIds);
        this.processedTweetIds = new Set(idsArray.slice(-1000));
      }
    } catch (error) {
      const err = error as Error;
      console.error(`Error scraping @${username}:`, err.message);
    }
  }

  private extractTweetsFromHTML($: cheerio.CheerioAPI): TweetData[] {
    const tweets: TweetData[] = [];

    $('article[data-testid="tweet"]').each((_, element) => {
      try {
        const $tweet = $(element);

        const username = $tweet
          .find('a[role="link"][href*="/"]')
          .first()
          .text()
          .replace("@", "")
          .trim();

        const text = $tweet.find('div[data-testid="tweetText"]').text().trim();

        const timestamp = $tweet.find("time").attr("datetime") || "";

        const link = $tweet.find('a[href*="/status/"]').attr("href") || "";

        const tweetId = link.split("/status/")[1]?.split("?")[0] || "";

        if (username && text && timestamp && tweetId) {
          tweets.push({
            id: tweetId,
            username,
            text,
            timestamp,
            link: `https://twitter.com${link}`,
          });
        }
      } catch (error) {
        // Skip malformed tweets
      }
    });

    return tweets;
  }

  private async searchTokenLaunches(): Promise<void> {
    // Search for general token launches (non-influencer)
    // This would use Twitter API search in production
    console.log("🔎 Searching for general token launches...");
    // Placeholder - implement with Twitter API
  }

  private async processTweet(tweet: TweetData): Promise<void> {
    try {
      const { username, text, timestamp, link, id } = tweet;

      // Check if tweet is recent (last 24 hours)
      const tweetTime = new Date(timestamp);
      const now = new Date();
      const hoursDiff =
        (now.getTime() - tweetTime.getTime()) / (1000 * 60 * 60);

      if (hoursDiff > 24) {
        return; // Skip old tweets
      }

      // Analyze tweet for token mentions using InfluencerDetector
      let tweetAnalysis = null;
      if (this.influencerDetector) {
        tweetAnalysis = this.influencerDetector.analyzeTweet(text, username);

        // Skip if NO token mention at all
        if (!tweetAnalysis.hasTokenMention) {
          return;
        }
      } else {
        // Fallback: basic token detection if no detector
        const hasToken = this.hasTokenIndicators(text);
        if (!hasToken) return;
      }

      // Extract data from tweet
      const links = this.extractLinks(text);
      const telegramLink = links.find((link) => link.includes("t.me/"));
      const tokenAddress =
        tweetAnalysis?.contractAddresses[0] || this.extractTokenAddress(text);
      const websiteUrl = this.extractWebsite(links);
      const tokenSymbol =
        tweetAnalysis?.tokenSymbols[0] || this.extractTokenSymbol(text);

      // Create base lead data
      const leadData: any = {
        telegram_group_id: `twitter_${id}`,
        telegram_group_name: `Tweet: @${username} - ${text.substring(0, 40)}...`,
        telegram_member_count: 0,
        telegram_description: text.substring(0, 500),
        telegram_link: telegramLink || "",
        twitter_username: username,
        twitter_link: link,
        token_address: tokenAddress?.toLowerCase() || "",
        token_symbol: tokenSymbol || "",
        has_website: !!websiteUrl,
        website_url: websiteUrl || "",
        source_tweet_id: id,
        source_tweet_text: text,
        raw_data: {
          source: "twitter",
          tweet: {
            id,
            text,
            timestamp,
            link,
            links,
            contract_addresses: tweetAnalysis?.contractAddresses || [],
            token_symbols: tweetAnalysis?.tokenSymbols || [],
          },
        },
      };

      // CATEGORIZATION LOGIC
      if (this.influencerDetector) {
        const influencerCheck =
          this.influencerDetector.detectInfluencer(leadData);

        if (influencerCheck.influencer) {
          // CATEGORY 1: INFLUENCER TOKEN (highest priority)
          leadData.influencer_related = influencerCheck.influencer;
          leadData.influencer_confidence = influencerCheck.confidence;
          leadData.influencer_reasons = influencerCheck.reasons.join("; ");
          leadData.score = Math.min(100, 80 + influencerCheck.confidence * 2);
          leadData.priority = "high";
          leadData.category = "INFLUENCER_TOKEN";

          console.log(
            `👑 INFLUENCER TOKEN: ${influencerCheck.influencer} - ${tokenSymbol || "Unknown"}`,
          );
          console.log(`   └─ Via: @${username}`);
          console.log(
            `   └─ Website: ${websiteUrl ? "✅" : "❌ NO WEBSITE - EVEN BETTER!"}`,
          );
        } else if (!websiteUrl) {
          // CATEGORY 2: REGULAR TOKEN WITHOUT WEBSITE (good pitch opportunity)
          leadData.score = 65;
          leadData.priority = "medium";
          leadData.category = "NO_WEBSITE_TOKEN";

          console.log(`💎 NO WEBSITE TOKEN: ${tokenSymbol || "Unknown"}`);
          console.log(`   └─ Via: @${username}`);
          console.log(`   └─ PITCH OPPORTUNITY!`);
        } else {
          // CATEGORY 3: REGULAR TOKEN WITH WEBSITE (lower priority)
          leadData.score = 45;
          leadData.priority = "low";
          leadData.category = "REGULAR_TOKEN";

          console.log(`ℹ️ Regular token: ${tokenSymbol || "Unknown"}`);
          console.log(`   └─ Via: @${username}`);
          console.log(`   └─ Has website: ${websiteUrl}`);
        }
      } else {
        // No detector - categorize by website status only
        if (!websiteUrl) {
          leadData.score = 60;
          leadData.priority = "medium";
          leadData.category = "NO_WEBSITE_TOKEN";
        } else {
          leadData.score = 40;
          leadData.priority = "low";
          leadData.category = "REGULAR_TOKEN";
        }
      }

      // Check if lead already exists
      const existingLead = await Lead.findOne({
        where: { telegram_group_id: leadData.telegram_group_id },
      });

      if (existingLead) {
        await existingLead.update(leadData);
        console.log(`   └─ Updated existing lead`);
      } else {
        await this.saveLead(leadData);
        console.log(`   └─ Saved new lead`);
      }

      // Send alert (AlertBot will format based on category)
      await this.sendLeadAlert(leadData);
    } catch (error) {
      const err = error as Error;
      console.error("Error processing tweet:", err.message);
    }
  }

  private hasTokenIndicators(text: string): boolean {
    const lowerText = text.toLowerCase();
    const indicators = [
      "0x",
      "contract",
      "ca:",
      "token address",
      "$",
      "new token",
      "just launched",
      "launch",
      "uniswap",
      "pancakeswap",
      "raydium",
    ];
    return indicators.some((indicator) => lowerText.includes(indicator));
  }

  private extractLinks(text: string): string[] {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    return text.match(urlRegex) || [];
  }

  private extractTokenAddress(text: string): string | null {
    // Ethereum/BSC address
    const ethRegex = /0x[a-fA-F0-9]{40}/;
    const ethMatch = text.match(ethRegex);
    if (ethMatch) return ethMatch[0];

    // Solana address (base58, 32-44 chars)
    const words = text.split(/\s+/);
    const base58Regex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
    for (const word of words) {
      const cleanWord = word.replace(/[^1-9A-HJ-NP-Za-km-z]/g, "");
      if (base58Regex.test(cleanWord) && !cleanWord.startsWith("0x")) {
        return cleanWord;
      }
    }

    return null;
  }

  private extractTokenSymbol(text: string): string | null {
    // Extract $SYMBOL format
    const symbolRegex = /\$([A-Z]{1,10})\b/;
    const match = text.match(symbolRegex);
    return match ? match[1] : null;
  }

  private extractWebsite(links: string[]): string | null {
    // Filter out social media and scan links
    const ignoreDomains = [
      "twitter.com",
      "x.com",
      "t.me",
      "telegram.org",
      "dexscreener.com",
      "dextools.io",
      "etherscan.io",
      "bscscan.com",
      "solscan.io",
    ];

    for (const link of links) {
      if (!ignoreDomains.some((domain) => link.includes(domain))) {
        return link;
      }
    }

    return null;
  }

  private async sendLeadAlert(leadData: any): Promise<void> {
    try {
      const { AlertBot } = await import("../bot/AlertBot.js");
      const alertBot = new AlertBot();
      await alertBot.sendLeadAlert(leadData);
    } catch (error) {
      const err = error as Error;
      console.error("Error sending Twitter alert:", err.message);
    }
  }
}
