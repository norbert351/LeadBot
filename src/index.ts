import "dotenv/config";
import { initDatabase } from "./database/models.js";
import { AlertBot } from "./bot/AlertBot.js";
import { TwitterScraper } from "./monitors/TwitterScraper.js";
import { BlockchainMonitor } from "./monitors/BlockchainMonitor.js";
import { InfluencerDetector } from "./core/InfluencerDetector.js";

async function main() {
  console.log("🚀 Starting Enhanced Lead Discovery Bot...\n");

  try {
    // 1. Initialize database
    console.log("📊 Initializing database...");
    const dbConnected = await initDatabase();

    if (!dbConnected) {
      console.log("❌ Cannot start without database connection");
      process.exit(1);
    }

    console.log("✅ Database: Connected ✓\n");

    // 2. Initialize Alert Bot
    console.log("🤖 Initializing Telegram Bot...");
    let alertBot: AlertBot | null = null;

    try {
      alertBot = new AlertBot();
      console.log("✅ AlertBot created");

      // Start the bot (non-blocking)
      alertBot
        .start()
        .then(() => {
          console.log("✅ Telegram Bot: Started ✓");
        })
        .catch((error: Error) => {
          console.error("❌ Telegram Bot failed to start:", error.message);
        });
    } catch (error) {
      const err = error as Error;
      console.error("❌ Failed to create AlertBot:", err.message);
      console.error("Check your TELEGRAM_BOT_TOKEN in .env file");
      process.exit(1);
    }

    // 3. Initialize Influencer Detector
    console.log("\n👑 Initializing Influencer Detector...");
    let influencerDetector: InfluencerDetector | null = null;

    try {
      influencerDetector = new InfluencerDetector();
      console.log("✅ Influencer Detector: Ready");
    } catch (error) {
      const err = error as Error;
      console.warn("⚠️ Influencer Detector failed:", err.message);
    }

    // 4. Initialize other monitors
    console.log("\n📡 Initializing monitoring services...");

    let twitterScraper: TwitterScraper | null = null;
    let blockchainMonitor: BlockchainMonitor | null = null;

    try {
      // Twitter Monitor with influencer detector (pass null if detector failed)
      twitterScraper = new TwitterScraper(influencerDetector || undefined);
      console.log("✅ Twitter Monitor: Ready");
    } catch (error) {
      const err = error as Error;
      console.warn("⚠️ Twitter Monitor failed:", err.message);
    }

    try {
      // Blockchain Monitor with influencer detector (pass null if detector failed)
      blockchainMonitor = new BlockchainMonitor(
        influencerDetector || undefined,
      );
      console.log("✅ Blockchain Monitor: Ready");
    } catch (error) {
      const err = error as Error;
      console.warn("⚠️ Blockchain Monitor failed:", err.message);
    }

    // 5. Start monitoring services with delays
    setTimeout(async () => {
      try {
        if (twitterScraper) {
          console.log("\n🐦 Starting Twitter Monitor...");
          await twitterScraper.start();
          console.log("✅ Twitter Monitor: Running");
        }
      } catch (error) {
        const err = error as Error;
        console.error("❌ Twitter Monitor startup error:", err.message);
      }
    }, 5000); // Start after 5 seconds

    setTimeout(async () => {
      try {
        if (blockchainMonitor) {
          console.log("\n🔗 Starting Blockchain Monitor...");
          await blockchainMonitor.start();
          console.log("✅ Blockchain Monitor: Running");
        }
      } catch (error) {
        const err = error as Error;
        console.error("❌ Blockchain Monitor startup error:", err.message); // ✅ Use err, not error
      }
    }, 10000);
    
    // 6. Display enhanced status
    console.log("\n✨ ======================================");
    console.log("✅ ENHANCED Lead Discovery Bot Initialized!");
    console.log("📊 System Status:");
    console.log(`   • Database: ✅ Connected`);
    console.log(
      `   • Telegram Bot: ${alertBot ? "✅" : "❌"} ${alertBot ? "Ready" : "Failed"}`,
    );
    console.log(
      `   • Influencer Detector: ${influencerDetector ? "✅ Ready" : "⚠️ Disabled"}`,
    );
    console.log(
      `   • Twitter Monitor: ${twitterScraper ? "✅ Ready" : "⚠️ Disabled"}`,
    );
    console.log(
      `   • Blockchain Monitor: ${blockchainMonitor ? "✅ Ready" : "⚠️ Disabled"}`,
    );
    console.log("✨ ======================================\n");

    console.log("🎯 Enhanced Features:");
    console.log("• Identifies tokens related to CZ, Elon Musk, and Trump");
    console.log(
      "• Special alerts for influencer tokens (with/without website)",
    );
    console.log("• Normal alerts for regular tokens (without website)");
    console.log("• Easy copy contract address feature");
    console.log("• Monitors Solana, BNB, and Ethereum chains\n");

    console.log("⚡ Bot is now monitoring for:");
    console.log("1. 🎭 Influencer tokens (with/without website)");
    console.log("2. 💎 Regular tokens (without website - GOOD opportunity)");
    console.log("3. 📝 Easy CA copy buttons in alerts\n");

    // 7. Keep process alive
    let minutesRunning = 0;
    setInterval(() => {
      minutesRunning++;
      const now = new Date();
      console.log(
        `⏰ [${now.toLocaleTimeString()}] Running for ${minutesRunning} minutes...`,
      );

      // Periodic status update
      if (minutesRunning % 15 === 0) {
        console.log("🔍 Active monitoring: Blockchain & Twitter");
        console.log("👑 Influencer watch: CZ, Elon Musk, Trump");
      }
    }, 60000); // Log every minute

    // 8. Handle graceful shutdown
    process.on("SIGINT", async () => {
      console.log("\n🛑 Shutdown signal received...");

      console.log("Stopping monitors...");
      if (blockchainMonitor) await blockchainMonitor.stop();
      if (twitterScraper) await twitterScraper.stop();

      console.log("Stopping Telegram bot...");
      if (alertBot) await alertBot.stop();

      console.log("👋 Bot shutdown complete");
      process.exit(0);
    });
  } catch (error) {
    const err = error as Error;
    console.error("❌ Fatal error during startup:", err.message);
    console.error("Stack:", err.stack);
    process.exit(1);
  }
}

main();
