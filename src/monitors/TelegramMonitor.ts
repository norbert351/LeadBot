// import { TelegramClient } from "telegram";
// import { Api } from "telegram";

// import { Monitor } from "../core/monitor.js";
// import { StringSession } from "telegram/sessions/StringSession.js";


// export class TelegramMonitor extends Monitor {
//   private client: TelegramClient;
//   private stringSession: StringSession;
//   private processedGroups: Set<string> = new Set();

//   private keywords: string[] = [
//     "memecoin",
//     "launch",
//     "presale",
//     "airdrop",
//     "new token",
//     "$",
//     "coin",
//     "moon",
//     "pump",
//     "gem",
//     "alpha",
//     "bsc",
//     "erc20",
//     "solana",
//     "base",
//     "arbitrum",
//   ];

//   constructor() {
//     super();

//     this.checkInterval = 300_000; // 5 minutes

//     const apiId = Number(process.env.TELEGRAM_API_ID);
//     const apiHash = process.env.TELEGRAM_API_HASH || "";
//     const sessionString = process.env.TELEGRAM_SESSION || "";

//     this.stringSession = new StringSession(sessionString);

//     this.client = new TelegramClient(
//       this.stringSession,
//       apiId,
//       apiHash,
//       {
//         connectionRetries: 5,
//       }
//     );
//   }

//   async start(): Promise<void> {
//     this.isRunning = true;
//     console.log("🚀 Starting Telegram monitor (GramJS)");

//     await this.connectAndAuth();
//     await this.startMonitoring();
//   }

//   async stop(): Promise<void> {
//     this.isRunning = false;
//     if (this.client.connected) {
//       await this.client.disconnect();
//     }
//     console.log("🛑 Telegram monitor stopped");
//   }

//   async checkForNewLeads(): Promise<void> {
//     await this.searchForNewGroups();
//   }

//   // ---------------- AUTH ----------------

//   private async connectAndAuth(): Promise<void> {
//     await this.client.start({
//       phoneNumber: async () => process.env.TELEGRAM_PHONE || "",
//       password: async () => process.env.TELEGRAM_PASSWORD || "",
//       phoneCode: async () => process.env.TELEGRAM_CODE || "",
//       onError: (err) => console.error("Telegram auth error:", err),
//     });

//     const session = this.client.session.save();
//     if (!process.env.TELEGRAM_SESSION) {
//       console.log("⚠️ Save this session string:");
//       console.log(`TELEGRAM_SESSION=${session}`);
//     }

//     console.log("✅ Telegram connected");
//   }

//   // ---------------- MAIN LOOP ----------------

//   private async startMonitoring(): Promise<void> {
//     while (this.isRunning) {
//       try {
//         await this.searchForNewGroups();
//         await this.sleep(this.checkInterval);
//       } catch (err) {
//         console.error("Monitoring error:", err);
//         await this.sleep(60_000);
//       }
//     }
//   }

//   private async searchForNewGroups(): Promise<void> {
//     for (const keyword of this.keywords) {
//       try {
//         const result = await this.client.invoke(
//           new Api.contacts.Search({
//             q: keyword,
//             limit: 20,
//           })
//         );

//         if (result instanceof Api.contacts.Found) {
//           for (const chat of result.chats) {
//             if (chat instanceof Api.Channel || chat instanceof Api.Chat) {
//               await this.processChat(chat);
//             }
//           }
//         }

//         await this.sleep(2_000);
//       } catch (err) {
//         console.error(`Search failed for "${keyword}":`, err);
//       }
//     }
//   }

//   // ---------------- CHAT PROCESSING ----------------

//   private async processChat(chat: Api.Channel | Api.Chat): Promise<void> {
//     const chatId = chat.id.toString();
//     if (this.processedGroups.has(chatId)) return;

//     if (!(chat instanceof Api.Channel && chat.username)) return;

//     try {
//       const inputEntity = await this.client.getInputEntity(chat);

//       const fullChat = await this.client.invoke(
//         new Api.channels.GetFullChannel({
//           channel: inputEntity,
//         })
//       );

//       if (!(fullChat instanceof Api.messages.ChatFull)) return;

//       await this.processFullChat(chat, fullChat);
//       this.processedGroups.add(chatId);

//     } catch (err) {
//       console.error("processChat error:", err);
//     }
//   }

//   private async processFullChat(
//     chat: Api.Channel,
//     fullChat: Api.messages.ChatFull
//   ): Promise<void> {
//     const chatId = chat.id.toString();
//     const title = chat.title || "Unknown";
//     const username = chat.username!;
//     const description = fullChat.fullChat.about || "";

//     // ----- MEMBER COUNT (FIXED) -----
//     let memberCount = 0;
//     if (fullChat.fullChat instanceof Api.ChannelFull) {
//       memberCount = fullChat.fullChat.participantsCount ?? 0;
//     } else {
//       memberCount = chat.participantsCount ?? 0;
//     }

//     // ----- PINNED MESSAGE -----
//     let pinnedMessage = "";
//     if (
//       fullChat.fullChat instanceof Api.ChannelFull &&
//       fullChat.fullChat.pinnedMsgId
//     ) {
//       try {
//         const messages = await this.client.getMessages(chat, {
//           ids: [fullChat.fullChat.pinnedMsgId],
//         });
//         pinnedMessage = messages[0]?.text || "";
//       } catch {}
//     }

//     const textBlob = `${description} ${pinnedMessage}`;
//     const links = this.extractLinks(textBlob);

//     const leadData = {
//       telegram_group_id: chatId,
//       telegram_group_name: title,
//       telegram_member_count: memberCount,
//       telegram_description: description,
//       telegram_link: `https://t.me/${username}`,
//       twitter_username: this.extractTwitterUsername(links),
//       twitter_link: this.extractTwitterLink(links),
//       website_url: this.extractWebsite(links),
//       raw_data: {
//         chat_id: chatId,
//         title,
//         username,
//         memberCount,
//         links,
//         pinnedMessage,
//         processed_at: new Date().toISOString(),
//       },
//     };

//     await this.saveLead(leadData);
//     console.log(`✅ Lead saved: ${title}`);
//   }

//   // ---------------- HELPERS ----------------

//   private extractLinks(text: string): string[] {
//     const regex = /(https?:\/\/[^\s]+)/g;
//     return text.match(regex) ?? [];
//   }

//   private extractTwitterUsername(links: string[]): string | null {
//   for (const link of links) {
//     const match =
//       link.match(/twitter\.com\/([^/?]+)/) ??
//       link.match(/x\.com\/([^/?]+)/);

//     const username = match?.[1];
//     if (username) {
//       return username.replace("@", "");
//     }
//   }
//   return null;
// }


//   private extractTwitterLink(links: string[]): string | null {
//     return (
//       links.find((l) => l.includes("twitter.com") || l.includes("x.com")) ??
//       null
//     );
//   }

//   private extractWebsite(links: string[]): string | null {
//     const banned = [
//       "twitter.com",
//       "x.com",
//       "t.me",
//       "telegram.me",
//       "discord",
//       "github.com",
//       "dexscreener",
//       "dextools",
//       "uniswap",
//     ];

//     for (const link of links) {
//       try {
//         const host = new URL(link).hostname;
//         if (!banned.some((b) => host.includes(b))) return link;
//       } catch {}
//     }
//     return null;
//   }

//   private sleep(ms: number): Promise<void> {
//     return new Promise((r) => setTimeout(r, ms));
//   }
// }
