import { Client, GatewayIntentBits } from "discord.js";

const CHANNEL_ID = process.env.CHANNEL_ID
const TOKEN = process.env.DISCORD_TOKEN;
const TRANSLATE_HOST = process.env.TRANSLATE_HOST

if (!TOKEN) {
	console.error("Environment variable DISCORD_TOKEN is required.");
	process.exit(1);
}

const client = new Client({
	intents: [
		GatewayIntentBits.Guilds,
		GatewayIntentBits.GuildMessages,
		GatewayIntentBits.MessageContent,
	],
});

client.once("ready", () => {
	console.log(`Logged in as ${client.user?.tag}`);
});

client.on("messageCreate", async (message) => {
	try {
		if (!message || !message.content) return;
		if (message.channelId !== CHANNEL_ID) return;

		const content = message.content.trim();
		if (!content.toLowerCase().startsWith("[latin")) return;
		let q: string;
		console.log("Received message:", content);
		const match = /\[(?<chat>.+)\] \*\*(?<username>.+?)\*\*: (?<chatMessage>.+)/g.exec(content);
		if (!match?.groups) return;
		const { chat, username, chatMessage } = match.groups;
		console.log(chat, username, chatMessage);
		q = chatMessage;

		const body = {
			q,
			source: "es",
			target: "en",
			format: "text",
			alternatives: 0,
			api_key: "",
		};

		const res = await fetch(`http://${TRANSLATE_HOST}:5000/translate`, {
			method: "POST",
			body: JSON.stringify(body),
			headers: { "Content-Type": "application/json" },
		});

		if (!res.ok) {
			const text = await res.text().catch(() => "<no body>");
			console.error(`Translation server responded ${res.status}: ${text}`);
			return;
		}
		const data = await res.json().catch(() => null);
		console.log("Sent to translate:", body.q);
		console.log("Translation server response:", data);
		if(res.ok)
		{
			message.reply(data.translatedText)
		}
	} catch (err) {
		console.error("Error handling message:", err);
	}
});

client.login(TOKEN).catch((err) => {
	console.error("Failed to login:", err);
	process.exit(1);
});

