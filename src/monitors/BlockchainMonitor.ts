import { ethers, JsonRpcProvider, Contract } from "ethers";
import { Connection, PublicKey } from "@solana/web3.js";
import { Monitor } from "../core/monitor.js";
import { Lead } from "../database/models.js";
import { InfluencerDetector } from "../core/InfluencerDetector.js";

interface TokenDetails {
  name: string;
  symbol: string;
  decimals: number;
  totalSupply?: string;
}

interface ChainConfig {
  name: string;
  rpcUrl: string;
  factories: Record<string, string>;
  type: "EVM" | "SOLANA";
}

export class BlockchainMonitor extends Monitor {
  private chains: Map<string, ChainConfig> = new Map();
  private evmProviders: Map<string, JsonRpcProvider> = new Map();
  private solanaConnection: Connection | null = null;
  private influencerDetector: InfluencerDetector | null;
  private monitoringInterval: NodeJS.Timeout | null = null;
  private lastProcessedBlocks: Map<string, number> = new Map();

  // Standard ERC20 ABI
  private readonly ERC20_ABI = [
    "function name() view returns (string)",
    "function symbol() view returns (string)",
    "function decimals() view returns (uint8)",
    "function totalSupply() view returns (uint256)",
  ];

  // Uniswap V2 Factory ABI
  private readonly FACTORY_ABI = [
    "event PairCreated(address indexed token0, address indexed token1, address pair, uint)",
    "function allPairsLength() view returns (uint)",
  ];

  constructor(influencerDetector?: InfluencerDetector) {
    super();
    this.checkInterval = 60000; // 1 minute
    this.influencerDetector = influencerDetector || null;

    this.initializeChains();
    console.log("🔗 Multi-Chain Blockchain Monitor initialized");
  }

  private initializeChains(): void {
    // Ethereum Configuration
    const ethRpc = process.env.ETH_RPC_URL || "https://eth.llamarpc.com";
    this.chains.set("ETHEREUM", {
      name: "ETHEREUM",
      rpcUrl: ethRpc,
      type: "EVM",
      factories: {
        UNISWAP_V2: "0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f",
        SUSHISWAP: "0xC0AEe478e3658e2610c5F7A4A2E1777cE9e4f2Ac",
      },
    });

    // BSC Configuration
    const bscRpc =
      process.env.BSC_RPC_URL || "https://bsc-dataseed.binance.org";
    this.chains.set("BSC", {
      name: "BSC",
      rpcUrl: bscRpc,
      type: "EVM",
      factories: {
        PANCAKESWAP_V2: "0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73",
        BISWAP: "0x858E3312ed3A876947EA49d572A7C42DE08af7EE",
      },
    });

    // Solana Configuration
    const solanaRpc =
      process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
    this.chains.set("SOLANA", {
      name: "SOLANA",
      rpcUrl: solanaRpc,
      type: "SOLANA",
      factories: {}, // Solana uses different approach
    });

    // Initialize EVM providers
    this.evmProviders.set("ETHEREUM", new JsonRpcProvider(ethRpc));
    this.evmProviders.set("BSC", new JsonRpcProvider(bscRpc));

    // Initialize Solana connection
    this.solanaConnection = new Connection(solanaRpc, "confirmed");

    console.log(`📡 ETH RPC: ${ethRpc}`);
    console.log(`📡 BSC RPC: ${bscRpc}`);
    console.log(`📡 SOL RPC: ${solanaRpc}`);
  }

  async start(): Promise<void> {
    console.log("🚀 Starting Multi-Chain Blockchain Monitor...");

    try {
      // Get starting blocks for each EVM chain
      for (const [chainName, provider] of this.evmProviders) {
        const blockNumber = await provider.getBlockNumber();
        this.lastProcessedBlocks.set(chainName, blockNumber);
        console.log(`📊 ${chainName} starting from block: ${blockNumber}`);
      }

      // Get starting slot for Solana
      if (this.solanaConnection) {
        const slot = await this.solanaConnection.getSlot();
        this.lastProcessedBlocks.set("SOLANA", slot);
        console.log(`📊 SOLANA starting from slot: ${slot}`);
      }

      this.isRunning = true;
      this.monitoringInterval = setInterval(
        () => this.check(),
        this.checkInterval,
      );

      // Run initial check
      await this.check();
    } catch (error) {
      console.error("❌ Failed to start Blockchain Monitor:", error);
      throw error;
    }
  }

  async stop(): Promise<void> {
    console.log("🛑 Stopping Multi-Chain Blockchain Monitor...");
    this.isRunning = false;

    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }

  protected async check(): Promise<void> {
    if (!this.isRunning) return;

    try {
      // Monitor EVM chains (Ethereum, BSC)
      for (const [chainName, provider] of this.evmProviders) {
        await this.checkEVMChain(chainName, provider);
      }

      // Monitor Solana
      await this.checkSolanaChain();
    } catch (error) {
      console.error("Error during blockchain check:", error);
    }
  }

  private async checkEVMChain(
    chainName: string,
    provider: JsonRpcProvider,
  ): Promise<void> {
    try {
      const currentBlock = await provider.getBlockNumber();
      const lastBlock = this.lastProcessedBlocks.get(chainName) || currentBlock;

      if (currentBlock <= lastBlock) {
        return; // No new blocks
      }

      console.log(
        `🔍 ${chainName}: Scanning blocks ${lastBlock + 1} to ${currentBlock}...`,
      );

      const chainConfig = this.chains.get(chainName);
      if (!chainConfig) return;

      // Scan each DEX factory
      for (const [dexName, factoryAddress] of Object.entries(
        chainConfig.factories,
      )) {
        await this.scanEVMFactory(
          chainName,
          provider,
          factoryAddress,
          dexName,
          lastBlock + 1,
          currentBlock,
        );
      }

      this.lastProcessedBlocks.set(chainName, currentBlock);
    } catch (error) {
      console.error(`Error checking ${chainName}:`, error);
    }
  }

  private async scanEVMFactory(
    chainName: string,
    provider: JsonRpcProvider,
    factoryAddress: string,
    dexName: string,
    fromBlock: number,
    toBlock: number,
  ): Promise<void> {
    try {
      const factory = new Contract(factoryAddress, this.FACTORY_ABI, provider);

      const filter = factory.filters.PairCreated();
      const events = await factory.queryFilter(filter, fromBlock, toBlock);

      if (events.length > 0) {
        console.log(
          `🎯 ${chainName} - ${dexName}: Found ${events.length} new pairs`,
        );
      }

      for (const event of events) {
        if (!("args" in event)) continue;

        const [token0, token1, pair] = event.args;
        const txHash = event.transactionHash;

        await this.processEVMToken(
          chainName,
          provider,
          token0,
          txHash,
          dexName,
        );
        await this.processEVMToken(
          chainName,
          provider,
          token1,
          txHash,
          dexName,
        );
      }
    } catch (error) {
      console.error(`Error scanning ${dexName} on ${chainName}:`, error);
    }
  }

  private async processEVMToken(
    chainName: string,
    provider: JsonRpcProvider,
    tokenAddress: string,
    txHash: string,
    dexPlatform: string,
  ): Promise<void> {
    try {
      // Skip common tokens
      const skipAddresses = [
        "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", // WETH
        "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", // WBNB
        "0xdAC17F958D2ee523a2206206994597C13D831ec7", // USDT
        "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", // USDC
        "0x6B175474E89094C44Da98b954EedeAC495271d0F", // DAI
        "0x55d398326f99059fF775485246999027B3197955", // USDT BSC
        "0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56", // BUSD
      ];

      if (skipAddresses.includes(tokenAddress)) {
        return;
      }

      // Check if exists
      const existingLead = await Lead.findOne({
        where: { token_address: tokenAddress.toLowerCase() },
      });

      if (existingLead) return;

      // Get token details
      const tokenDetails = await this.getEVMTokenDetails(
        provider,
        tokenAddress,
      );
      if (!tokenDetails) return;

      // Get token age
      const tx = await provider.getTransaction(txHash);
      if (!tx || !tx.blockNumber) return;

      const block = await provider.getBlock(tx.blockNumber);
      if (!block || !block.timestamp) return;

      const now = Math.floor(Date.now() / 1000);
      const ageHours = (now - Number(block.timestamp)) / 3600;

      if (ageHours > 72) {
        return; // Too old
      }

      await this.saveTokenLead(
        chainName,
        tokenAddress,
        tokenDetails,
        dexPlatform,
        ageHours,
        txHash,
      );
    } catch (error) {
      // Silent fail for individual tokens
    }
  }

  private async getEVMTokenDetails(
    provider: JsonRpcProvider,
    tokenAddress: string,
  ): Promise<TokenDetails | null> {
    try {
      const tokenContract = new Contract(
        tokenAddress,
        this.ERC20_ABI,
        provider,
      );

      const timeout = (ms: number) =>
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Timeout")), ms),
        );

      const [name, symbol, decimals] = (await Promise.race([
        Promise.all([
          tokenContract.name(),
          tokenContract.symbol(),
          tokenContract.decimals(),
        ]),
        timeout(5000),
      ])) as [string, string, number];

      if (!name || !symbol || symbol.length > 20) {
        return null;
      }

      return {
        name: name.trim(),
        symbol: symbol.trim(),
        decimals,
      };
    } catch (error) {
      return null;
    }
  }

  private async checkSolanaChain(): Promise<void> {
    if (!this.solanaConnection) return;

    try {
      const currentSlot = await this.solanaConnection.getSlot();
      const lastSlot = this.lastProcessedBlocks.get("SOLANA") || currentSlot;

      if (currentSlot <= lastSlot) return;

      console.log(
        `🔍 SOLANA: Checking slots ${lastSlot + 1} to ${currentSlot}...`,
      );

      // Get recent transactions
      const signatures = await this.solanaConnection.getSignaturesForAddress(
        new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"), // Token Program
        { limit: 10 },
      );

      for (const sig of signatures) {
        await this.processSolanaTransaction(sig.signature);
      }

      this.lastProcessedBlocks.set("SOLANA", currentSlot);
    } catch (error) {
      console.error("Error checking Solana:", error);
    }
  }

  private async processSolanaTransaction(signature: string): Promise<void> {
    try {
      if (!this.solanaConnection) return;

      const tx = await this.solanaConnection.getParsedTransaction(signature, {
        maxSupportedTransactionVersion: 0,
      });

      if (!tx || !tx.meta) return;

      // Look for token creation in instructions
      // This is a simplified version - you'd need more complex logic
      // to properly detect new Solana token launches

      // For now, just log that we're monitoring
      // Full Solana token detection would require monitoring Raydium, Jupiter, etc.
    } catch (error) {
      // Silent fail
    }
  }

  private async saveTokenLead(
    blockchain: string,
    tokenAddress: string,
    tokenDetails: TokenDetails,
    dexPlatform: string,
    ageHours: number,
    txHash: string,
  ): Promise<void> {
    const leadData: any = {
      telegram_group_id: `${blockchain.toLowerCase()}_${tokenAddress.toLowerCase()}`,
      telegram_group_name: `${tokenDetails.name} (${tokenDetails.symbol})`,
      telegram_member_count: 0,
      telegram_description: `New token on ${blockchain} - ${dexPlatform}`,
      telegram_link: "",
      token_address: tokenAddress.toLowerCase(),
      token_symbol: tokenDetails.symbol,
      token_name: tokenDetails.name,
      blockchain: blockchain,
      liquidity_amount: 0,
      dex_platform: dexPlatform,
      has_website: false,
      raw_data: {
        source: "blockchain",
        chain: blockchain,
        dex: dexPlatform,
        token: {
          address: tokenAddress,
          details: tokenDetails,
          transaction: txHash,
          age_hours: ageHours,
        },
      },
    };

    // Check for influencer relation
    let isInfluencerToken = false;
    if (this.influencerDetector) {
      const detector = this.influencerDetector;
      const influencerCheck = detector.detectInfluencer(leadData);

      if (influencerCheck.influencer) {
        leadData.influencer_related = influencerCheck.influencer;
        leadData.influencer_confidence = influencerCheck.confidence;
        leadData.influencer_reasons = influencerCheck.reasons.join("; ");
        leadData.score = Math.min(100, 70 + influencerCheck.confidence * 3);
        leadData.priority = "high";
        isInfluencerToken = true;

        console.log(
          `👑 ${blockchain} - INFLUENCER TOKEN: ${influencerCheck.influencer} - ${tokenDetails.symbol}`,
        );
      } else if (detector.isMemeToken(leadData)) {
        leadData.score = 60;
        leadData.priority = "medium";
        console.log(`🎭 ${blockchain} - Meme token: ${tokenDetails.symbol}`);
      } else {
        leadData.score = 50;
        leadData.priority = "low";
      }
    } else {
      leadData.score = 50;
      leadData.priority = "medium";
    }

    // Save to database
    await this.saveLead(leadData);

    const tokenAge =
      ageHours < 1
        ? `${(ageHours * 60).toFixed(0)}m`
        : `${ageHours.toFixed(1)}h`;
    console.log(
      `✅ ${blockchain} - New token: ${tokenDetails.symbol} | ${dexPlatform} | Age: ${tokenAge}${isInfluencerToken ? " | 👑 INFLUENCER" : ""}`,
    );

    // Send alert
    await this.sendLeadAlert(leadData);
  }

  private async sendLeadAlert(leadData: any): Promise<void> {
    try {
      const { AlertBot } = await import("../bot/AlertBot.js");
      const alertBot = new AlertBot();
      await alertBot.sendLeadAlert(leadData);
    } catch (error) {
      const err = error as Error;
      console.error("Error sending alert:", err.message);
    }
  }
}
