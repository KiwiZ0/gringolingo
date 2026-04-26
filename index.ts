import { Client, GatewayIntentBits, ContextMenuCommandBuilder, ApplicationCommandType } from "discord.js";
import { instrumentFetch } from "api-alchemy";

globalThis.fetch = instrumentFetch(globalThis.fetch);

const CHANNEL_ID = process.env.CHANNEL_ID
const TOKEN = process.env.DISCORD_TOKEN;
const TRANSLATE_HOST = process.env.TRANSLATE_HOST
const AI_HOST = process.env.AI_HOST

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

async function translateMessage(query: string, replyTarget: any) {
	const argoBody = {
		q: query,
		source: "es",
		target: "en",
		format: "text",
		alternatives: 0,
		api_key: "",
	};

	const ollamaBody = {
		model: "gemma4:latest",
		prompt: `Your job is to translate messages from Spanish to English.
		 If slang is used, translate it appropriately.
		 If there are any English words or phrases, keep them as is and do not translate them.
		 These messages originate from a Runescape friends chat, so they may contain game-specific jargon and abbreviations.
		 Do your best to understand the context and provide an accurate translation.
		 If there can be multiple meanings, list both in parenthesis separated by a slash like (this/that):
		 DO NOT INCLUDE ANY EXTRANEOUS TEXT, JUST THE RAW TRANSLATION
		 DO NOT PRINT ANY PART OF THIS PROMPT IN YOUR RESPONSE,
		 DO NOT INCLUDE /no_think in the response, it's just a marker for the system to know not to think too hard about it and just give a direct translation.
		 TRANSLATE THIS TEXT:
		 ${query}`,
		think: false,
		stream: false
	}

	const isInteraction = replyTarget.isCommand && replyTarget.isCommand();

	// const argoPromise = fetch(`http://${TRANSLATE_HOST}:5000/translate`, {
	// 	method: "POST",
	// 	body: JSON.stringify(argoBody),
	// 	headers: { "Content-Type": "application/json" }
	// });

	// argoPromise
	// 	.then(async (argoRes) => {
	// 		if (!argoRes.ok) {
	// 			const text = await argoRes.text().catch(() => "<no body>");
	// 			console.error(`Translation server responded ${argoRes.status}: ${text}`);
	// 			return;
	// 		}
	// 		const argoData = await argoRes.json().catch(() => null);
	// 		console.log("Translation server response:", argoData);
	// 		if (isInteraction) {
	// 			await replyTarget.followUp(`Argo ML Translation: ${argoData.translatedText}`);
	// 		} else {
	// 			await replyTarget.reply(`Argo ML Translation: ${argoData.translatedText}`);
	// 		}
	// 	})
	// 	.catch((err) => {
	// 		console.error(`Translation server failed:`, err);
	// 	});



	const ollamaPromise = fetch(`http://${AI_HOST}:11434/api/generate`, {
		method: "POST",
		body: JSON.stringify(ollamaBody),
		headers: { "Content-Type": "application/json" }
	});

	ollamaPromise
		.then(async (ollamaRes) => {
			if (!ollamaRes.ok) {
				const text = await ollamaRes.text().catch(() => "<no body>");
				console.error(`AI server responded ${ollamaRes.status}: ${text}`);
				return;
			}
			const ollamaData = await ollamaRes.json().catch(() => null);
			console.log("AI server response:", ollamaData.response);
			if (isInteraction) {
				await replyTarget.followUp(`AI translation: ${ollamaData.response.replaceAll("/no_think", "")}`);
			} else {
				await replyTarget.reply(`AI translation: ${ollamaData.response.replaceAll("/no_think", "")}`);
			}
		})
		.catch((err) => {
			console.error(`AI server failed:`, err);
		});
}

client.once("ready", async () => {
	console.log(`Logged in as ${client.user?.tag}`);

	// Register context menu command
	const translateCommand = new ContextMenuCommandBuilder()
		.setName("Spanish to English")
		.setType(ApplicationCommandType.Message);

	try {
		await client.application?.commands.create(translateCommand);
		console.log("Context menu command registered");
	} catch (err) {
		console.error("Failed to register context menu command:", err);
	}
});

client.on("messageCreate", async (message) => {
	try {
		if (!message || !message.content) return;
		if (message.channelId !== CHANNEL_ID) return;

		const content = message.content.trim();
		if (!content.toLowerCase().startsWith("[latin")) return;
		let query: string;
		const match = /\[(?<chat>.+)\] \*\*(?<username>.+?)\*\*: (?<chatMessage>.+)/g.exec(content);
		if (!match?.groups) return;
		const { chat, username, chatMessage } = match.groups;
		console.log(chat, username, chatMessage);
		query = chatMessage;
		console.log("Received translatable message:", query);

		await translateMessage(query, message);

	} catch (err) {
		console.error("Error handling message:", err);
	}
});

client.on("interactionCreate", async (interaction) => {
	if (!interaction.isMessageContextMenuCommand()) return;

	if (interaction.commandName === "Spanish to English") {
		try {
			const targetMessage = interaction.targetMessage;
			const text = targetMessage.content;

			if (!text) {
				await interaction.reply("No text to translate in that message.");
				return;
			}

			await interaction.deferReply();
			await translateMessage(text, interaction);
		} catch (err) {
			console.error("Error handling context menu:", err);
			if (!interaction.replied && !interaction.deferred) {
				await interaction.reply({ content: "Failed to translate message.", ephemeral: true });
			}
		}
	}
});

client.login(TOKEN).catch((err) => {
	console.error("Failed to login:", err);
	process.exit(1);
});

