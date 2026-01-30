interface InfluencerData {
  names: string[];
  twitterHandles: string[];
  weight: number;
}

interface TokenData {
  token_name?: string;
  token_symbol?: string;
  contract_address?: string;
  has_website?: boolean;
  chain?: string;
  telegram_description?: string;
  twitter_bio?: string;
  twitter_username?: string;
  created_at?: Date;
  source_tweet_id?: string;
  source_tweet_text?: string;
}

interface TweetAnalysis {
  hasTokenMention: boolean;
  contractAddresses: string[];
  tokenSymbols: string[];
  isFromInfluencer: boolean;
  influencerName: string | null;
  confidence: number;
}

interface DetectionResult {
  influencer: string | null;
  confidence: number;
  reasons: string[];
}

export class InfluencerDetector {
  // Track these influencers
  private readonly influencers: Record<string, InfluencerData> = {
    CZ: {
      names: ["cz", "changpeng zhao"],
      twitterHandles: ["cz_binance", "binance"],
      weight: 10,
    },
    ELON_MUSK: {
      names: ["elon musk", "elon", "musk"],
      twitterHandles: ["elonmusk"],
      weight: 10,
    },
    DONALD_TRUMP: {
      names: ["donald trump", "trump"],
      twitterHandles: ["realDonaldTrump", "POTUS"],
      weight: 9,
    },
  };

  constructor() {
    console.log("👑 Influencer Detector initialized");
    console.log("📡 Monitoring: CZ, Elon Musk, Donald Trump");
  }

  /**
   * Analyze a tweet to detect token mentions and contract addresses
   */
  analyzeTweet(tweetText: string, username: string): TweetAnalysis {
    const contractAddresses = this.extractContractAddresses(tweetText);
    const tokenSymbols = this.extractTokenSymbols(tweetText);
    const hasTokenMention =
      contractAddresses.length > 0 ||
      tokenSymbols.length > 0 ||
      this.hasTokenLaunchIndicators(tweetText);

    // Check if tweet is from a monitored influencer
    const { isInfluencer, influencerName } = this.checkIfInfluencer(username);

    return {
      hasTokenMention,
      contractAddresses,
      tokenSymbols,
      isFromInfluencer: isInfluencer,
      influencerName,
      confidence: hasTokenMention ? (isInfluencer ? 10 : 5) : 0,
    };
  }

  /**
   * Check if a token is related to an influencer based on token data
   */
  detectInfluencer(tokenData: TokenData): DetectionResult {
    const reasons: string[] = [];
    let bestMatch: string | null = null;
    let highestScore = 0;

    // If token came from an influencer's tweet, that's the strongest signal
    if (tokenData.source_tweet_text) {
      const tweetAnalysis = this.analyzeTweet(
        tokenData.source_tweet_text,
        tokenData.twitter_username || "",
      );
      if (tweetAnalysis.isFromInfluencer && tweetAnalysis.influencerName) {
        return {
          influencer: tweetAnalysis.influencerName,
          confidence: 10,
          reasons: [
            `Token mentioned in ${tweetAnalysis.influencerName}'s tweet`,
          ],
        };
      }
    }

    // Fallback: Check token name/symbol for influencer references
    const textToAnalyze = this.getAnalysisText(tokenData);

    for (const [name, data] of Object.entries(this.influencers)) {
      let score = 0;
      const influencerReasons: string[] = [];

      // Check if token name/symbol contains influencer name
      for (const influencerName of data.names) {
        if (this.containsWord(textToAnalyze, influencerName)) {
          score += data.weight * 2;
          influencerReasons.push(`Token name references: "${influencerName}"`);
        }
      }

      // Check Twitter association
      if (tokenData.twitter_username) {
        for (const handle of data.twitterHandles) {
          if (
            tokenData.twitter_username
              .toLowerCase()
              .includes(handle.toLowerCase())
          ) {
            score += data.weight * 3;
            influencerReasons.push(`Twitter handle matches: ${handle}`);
          }
        }
      }

      if (score > highestScore) {
        highestScore = score;
        bestMatch = name;
        reasons.length = 0;
        reasons.push(...influencerReasons);
      }
    }

    const confidence = Math.min(highestScore / 10, 10);

    return {
      influencer: highestScore >= 5 ? bestMatch : null,
      confidence: parseFloat(confidence.toFixed(2)),
      reasons,
    };
  }

  /**
   * Check if token is a meme token
   */
  isMemeToken(tokenData: TokenData): boolean {
    // Meme-related keywords
    const memeKeywords = [
      "meme",
      "memecoin",
      "dog",
      "cat",
      "pepe",
      "wojak",
      "shiba",
      "floki",
      "bonk",
      "wif",
      "doge",
      "dogelon",
      "satoshi",
    ];

    const textToAnalyze = this.getAnalysisText(tokenData);

    // Check for meme keywords
    for (const keyword of memeKeywords) {
      if (this.containsWord(textToAnalyze, keyword)) {
        return true;
      }
    }

    // Check token symbol/name for meme patterns
    if (tokenData.token_symbol) {
      const symbol = tokenData.token_symbol.toLowerCase();
      const memePatterns = ["doge", "pepe", "shib", "floki", "bonk", "wif"];

      if (memePatterns.some((pattern) => symbol.includes(pattern))) {
        return true;
      }
    }

    return false;
  }

  /**
   * Check if username belongs to a monitored influencer
   */
  checkIfInfluencer(username: string): {
    isInfluencer: boolean;
    influencerName: string | null;
  } {
    const lowerUsername = username.toLowerCase();

    for (const [name, data] of Object.entries(this.influencers)) {
      for (const handle of data.twitterHandles) {
        if (
          lowerUsername === handle.toLowerCase() ||
          lowerUsername.includes(handle.toLowerCase())
        ) {
          return { isInfluencer: true, influencerName: name };
        }
      }
    }

    return { isInfluencer: false, influencerName: null };
  }

  /**
   * Extract contract addresses from text
   */
  private extractContractAddresses(text: string): string[] {
    const addresses: string[] = [];

    // Ethereum/BSC addresses (0x followed by 40 hex chars)
    const ethRegex = /0x[a-fA-F0-9]{40}/g;
    const ethMatches = text.match(ethRegex);
    if (ethMatches) {
      addresses.push(...ethMatches);
    }

    // Solana addresses (base58, 32-44 chars, usually standalone)
    // Look for words that match Solana address pattern
    const words = text.split(/\s+/);
    const base58Regex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
    for (const word of words) {
      const cleanWord = word.replace(/[^1-9A-HJ-NP-Za-km-z]/g, "");
      if (base58Regex.test(cleanWord) && !cleanWord.startsWith("0x")) {
        addresses.push(cleanWord);
      }
    }

    return [...new Set(addresses)]; // Remove duplicates
  }

  /**
   * Extract token symbols from text (e.g., $TRUMP, $DOGE)
   */
  private extractTokenSymbols(text: string): string[] {
    const symbols: string[] = [];

    // Pattern: $SYMBOL (1-10 uppercase letters)
    const symbolRegex = /\$([A-Z]{1,10})\b/g;
    let match;

    while ((match = symbolRegex.exec(text)) !== null) {
      symbols.push(match[1]);
    }

    return [...new Set(symbols)];
  }

  /**
   * Check if tweet has indicators of a token launch
   */
  private hasTokenLaunchIndicators(text: string): boolean {
    const lowerText = text.toLowerCase();

    const launchIndicators = [
      "launch",
      "launched",
      "new token",
      "new coin",
      "just dropped",
      "now live",
      "contract address",
      "CA:",
      "token address",
      "buy now",
      "presale",
      "fair launch",
      "stealth launch",
      "airdrop",
    ];

    return launchIndicators.some((indicator) => lowerText.includes(indicator));
  }

  /**
   * Get influencer-specific alert message
   */
  getInfluencerAlertMessage(influencer: string, tokenData: TokenData): string {
    const baseMessage = `🎭 <b>INFLUENCER TOKEN ALERT!</b>\n\n`;

    let influencerInfo = "";
    switch (influencer) {
      case "CZ":
        influencerInfo = "👑 <b>Posted by:</b> CZ (Binance Founder)\n";
        break;
      case "ELON_MUSK":
        influencerInfo = "🚀 <b>Posted by:</b> Elon Musk\n";
        break;
      case "DONALD_TRUMP":
        influencerInfo = "🇺🇸 <b>Posted by:</b> Donald Trump\n";
        break;
      default:
        influencerInfo = "👑 <b>Influencer-related token</b>\n";
    }

    const websiteStatus = tokenData.has_website
      ? "🌐 <b>Website:</b> ✅ Has website\n"
      : "💎 <b>Website:</b> ❌ NO WEBSITE - EARLY OPPORTUNITY!\n";

    return baseMessage + influencerInfo + websiteStatus;
  }

  /**
   * Get regular token alert message (non-influencer)
   */
  getRegularAlertMessage(tokenData: TokenData): string {
    const websiteStatus = tokenData.has_website
      ? "🌐 <b>Website:</b> ✅ Has website\n"
      : "💎 <b>Website:</b> ❌ NO WEBSITE - PITCH OPPORTUNITY!\n";

    return `🎯 <b>NEW TOKEN DETECTED!</b>\n\n${websiteStatus}`;
  }

  /**
   * Extract all text for analysis
   */
  private getAnalysisText(tokenData: TokenData): string {
    return [
      tokenData.token_name || "",
      tokenData.token_symbol || "",
      tokenData.telegram_description || "",
      tokenData.twitter_bio || "",
    ]
      .join(" ")
      .toLowerCase();
  }

  /**
   * Check if text contains a word (whole word match)
   */
  private containsWord(text: string, word: string): boolean {
    const escapedWord = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escapedWord}\\b`, "i");
    return regex.test(text);
  }

  /**
   * Get blockchain network from contract address
   */
  detectBlockchain(tokenAddress: string): string {
    if (!tokenAddress) {
      return "UNKNOWN";
    }

    const cleanAddress = tokenAddress.trim();

    // Solana addresses (base58, 32-44 chars, no 0x)
    if (
      !cleanAddress.startsWith("0x") &&
      cleanAddress.length >= 32 &&
      cleanAddress.length <= 44
    ) {
      const base58Regex = /^[1-9A-HJ-NP-Za-km-z]+$/;
      if (base58Regex.test(cleanAddress)) {
        return "SOLANA";
      }
    }

    // Ethereum/BSC addresses (0x prefix, 42 chars)
    if (cleanAddress.startsWith("0x") && cleanAddress.length === 42) {
      const hexRegex = /^0x[a-fA-F0-9]{40}$/;
      if (hexRegex.test(cleanAddress)) {
        return "ETHEREUM/BSC";
      }
    }

    return "UNKNOWN";
  }

  /**
   * Check if address is valid for specific chain
   */
  isValidAddress(
    address: string,
    chain?: "SOLANA" | "ETHEREUM" | "BSC",
  ): boolean {
    if (!address) return false;

    const cleanAddress = address.trim();

    if (chain === "SOLANA") {
      const base58Regex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
      return base58Regex.test(cleanAddress) && !cleanAddress.startsWith("0x");
    }

    if (chain === "ETHEREUM" || chain === "BSC") {
      const ethRegex = /^0x[a-fA-F0-9]{40}$/;
      return ethRegex.test(cleanAddress);
    }

    return this.detectBlockchain(cleanAddress) !== "UNKNOWN";
  }

  /**
   * Get monitored influencer handles for Twitter scraping
   */
  getMonitoredHandles(): string[] {
    const handles: string[] = [];
    for (const data of Object.values(this.influencers)) {
      handles.push(...data.twitterHandles);
    }
    return [...new Set(handles)];
  }
}
