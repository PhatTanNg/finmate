// Bot COO cho Discord: nhận link trong kênh inbox, nghiên cứu bằng Claude, giao việc, theo dõi việc.
import fs from "node:fs";
import { Client, EmbedBuilder, Events, GatewayIntentBits, Partials } from "discord.js";
import Anthropic from "@anthropic-ai/sdk";
import { analyzeSubmission } from "./analyze.js";
import { Store } from "./store.js";

const CONFIG_FILE = process.env.CONFIG_FILE || "config.json";
if (!fs.existsSync(CONFIG_FILE)) {
  console.error(`Thiếu ${CONFIG_FILE}. Copy config.example.json thành config.json rồi điền team.`);
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
const store = new Store(process.env.DATA_FILE || "data/coo.json");
const inboxIds = new Set(
  (process.env.INBOX_CHANNEL_IDS || "").split(",").map((s) => s.trim()).filter(Boolean),
);
const PREFIX = "!";
const URL_RE = /https?:\/\/[^\s<>]+/g;
const COLORS = { cao: 0x2ecc71, trung_binh: 0xf1c40f, thap: 0x95a5a6 };
const LABEL = { cao: "Cao", trung_binh: "Trung bình", thap: "Thấp" };

const memberName = (id) => config.team.find((m) => m.discordId === id)?.name ?? "chưa giao";
const due = (days) => {
  const d = new Date(Date.now() + Math.max(0, days) * 86400000);
  return d.toISOString().slice(0, 10);
};
const fmtTask = (t) =>
  `**#${t.id}** ${t.title} — ${t.assigneeId ? `<@${t.assigneeId}>` : "_chưa giao_"} · hạn ${t.due} · ưu tiên ${LABEL[t.priority] ?? t.priority}`;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // phải bật "Message Content Intent" trong Discord Developer Portal
  ],
  partials: [Partials.Channel],
});

client.once(Events.ClientReady, (c) => {
  console.log(`COO đã online: ${c.user.tag}. Kênh inbox: ${[...inboxIds].join(", ") || "(chưa đặt)"}`);
});

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot) return;
  try {
    if (message.content.startsWith(PREFIX)) return await handleCommand(message);

    const inInbox = inboxIds.has(message.channelId);
    const mentioned = message.mentions.has(client.user);
    if (!inInbox && !mentioned) return;

    const urls = message.content.match(URL_RE) ?? [];
    const imageUrls = [...message.attachments.values()]
      .filter((a) => a.contentType?.startsWith("image/"))
      .map((a) => a.url);
    const text = message.content.replace(`<@${client.user.id}>`, "").trim();
    // Trong kênh inbox: chỉ xử lý tin có link hoặc ảnh, để mọi người vẫn chat bình thường được.
    if (!urls.length && !imageUrls.length && !mentioned) return;

    await handleSubmission(message, { text, urls, imageUrls });
  } catch (err) {
    console.error(err);
    await message.reply(`⚠️ COO gặp lỗi: ${describeError(err)}`).catch(() => {});
  }
});

async function handleSubmission(message, input) {
  await message.react("👀").catch(() => {});
  await message.channel.sendTyping().catch(() => {});

  const result = await analyzeSubmission({ ...input, team: config.team, studio: config.studio });

  if (!result.doc_duoc_noi_dung) {
    await message.reactions.cache.get("👀")?.users.remove(client.user).catch(() => {});
    await message.react("❓").catch(() => {});
    return message.reply(
      `Mình chưa đọc được nội dung link này (Facebook/Instagram/TikTok thường bắt đăng nhập).\n` +
        `${result.can_bo_sung || "Bạn dán đoạn chữ chính hoặc gửi ảnh chụp bài viết vào lại kênh này nhé."}`,
    );
  }

  const item = store.addItem({
    title: result.tieu_de,
    summary: result.tom_tat,
    keyPoints: result.y_chinh,
    usefulness: result.muc_do_huu_ich,
    tags: result.tags,
    urls: input.urls,
    submittedBy: message.author.id,
    messageUrl: message.url,
  });

  const validIds = new Set(config.team.map((m) => m.discordId));
  const tasks = result.viec_can_lam.map((v) =>
    store.addTask({
      itemId: item.id,
      title: v.tieu_de,
      description: v.mo_ta,
      reason: v.ly_do_giao,
      assigneeId: validIds.has(v.nguoi_nhan_id) ? v.nguoi_nhan_id : "",
      priority: v.uu_tien,
      due: due(v.han_ngay),
      messageUrl: message.url,
    }),
  );

  const embed = new EmbedBuilder()
    .setColor(COLORS[result.muc_do_huu_ich] ?? 0x3498db)
    .setTitle(`📚 #${item.id} · ${result.tieu_de}`.slice(0, 256))
    .setDescription(result.tom_tat.slice(0, 4000))
    .addFields(
      { name: "Ý chính", value: result.y_chinh.map((y) => `• ${y}`).join("\n").slice(0, 1024) || "—" },
      {
        name: `Mức hữu ích: ${LABEL[result.muc_do_huu_ich]}`,
        value: result.ly_do_danh_gia.slice(0, 1024) || "—",
      },
    )
    .setFooter({ text: result.tags.map((t) => `#${t}`).join(" ").slice(0, 2048) || "COO" });

  const taskText = tasks.length
    ? "**Việc cần làm:**\n" +
      tasks.map((t) => `${fmtTask(t)}\n> ${t.description}\n> _Vì sao giao:_ ${t.reason}`).join("\n")
    : "_Không có việc cần làm ngay — đã lưu vào kho kiến thức._";

  // Mở thread riêng cho mỗi link để cả team bàn luận gọn gàng.
  let target = message;
  if (message.channel.isTextBased() && !message.channel.isThread() && message.guild) {
    const thread = await message
      .startThread({ name: result.tieu_de.slice(0, 90) || `Nghiên cứu #${item.id}` })
      .catch(() => null);
    if (thread) target = thread;
  }
  const payload = {
    embeds: [embed],
    content: taskText.slice(0, 2000),
    allowedMentions: { users: tasks.map((t) => t.assigneeId).filter(Boolean) },
  };
  if (target === message) await message.reply(payload);
  else await target.send(payload);

  await message.reactions.cache.get("👀")?.users.remove(client.user).catch(() => {});
  await message.react("✅").catch(() => {});
}

async function handleCommand(message) {
  const [cmd, ...args] = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const mentionId = message.mentions.users.first()?.id;
  const noPing = { allowedMentions: { parse: [] } };

  switch (cmd?.toLowerCase()) {
    case "help":
    case "huongdan":
      return message.reply(
        [
          "**COO — cách dùng**",
          "• Dán link (kèm đoạn chữ hoặc ảnh chụp nếu là Facebook) vào kênh inbox, hoặc tag @COO ở kênh bất kỳ.",
          "• `!viec` — việc của bạn · `!viec @ai-đó` · `!viec tatca`",
          "• `!xong 12` — đánh dấu xong việc #12",
          "• `!giao 12 @ai-đó` — giao lại việc #12",
          "• `!tim từ khoá` — tìm trong kho kiến thức",
        ].join("\n"),
      );

    case "viec": {
      const all = args[0]?.toLowerCase() === "tatca";
      const who = all ? undefined : mentionId ?? message.author.id;
      const list = store.openTasks(who);
      if (!list.length) return message.reply({ content: "Không có việc nào đang mở 🎉", ...noPing });
      const head = all ? "**Tất cả việc đang mở:**" : `**Việc đang mở của ${memberName(who)}:**`;
      const body = list.map((t) => `${fmtTask(t)} · [nguồn](${t.messageUrl})`).join("\n");
      return message.reply({ content: `${head}\n${body}`.slice(0, 2000), ...noPing });
    }

    case "xong": {
      const id = Number(args[0]?.replace("#", ""));
      const task = store.getTask(id);
      if (!task) return message.reply("Không tìm thấy việc đó. Ví dụ: `!xong 12`");
      store.updateTask(id, { status: "done", doneAt: new Date().toISOString(), doneBy: message.author.id });
      return message.reply({ content: `✅ Xong việc **#${id}** ${task.title}`, ...noPing });
    }

    case "giao": {
      const id = Number(args[0]?.replace("#", ""));
      if (!store.getTask(id) || !mentionId) return message.reply("Ví dụ: `!giao 12 @Tên`");
      const task = store.updateTask(id, { assigneeId: mentionId });
      return message.reply({ content: `🔁 ${fmtTask(task)}`, allowedMentions: { users: [mentionId] } });
    }

    case "tim": {
      const keyword = args.join(" ");
      if (!keyword) return message.reply("Ví dụ: `!tim reels`");
      const found = store.searchItems(keyword);
      if (!found.length) return message.reply(`Chưa có gì trong kho về "${keyword}".`);
      return message.reply({
        content: found
          .map((i) => `**#${i.id}** ${i.title} — ${i.summary.slice(0, 150)} · [xem](${i.messageUrl})`)
          .join("\n")
          .slice(0, 2000),
        ...noPing,
      });
    }
  }
}

function describeError(err) {
  if (err instanceof Anthropic.AuthenticationError) return "sai ANTHROPIC_API_KEY.";
  if (err instanceof Anthropic.RateLimitError) return "Claude đang quá tải, thử lại sau ít phút.";
  if (err instanceof Anthropic.APIError) return `Claude API lỗi ${err.status}.`;
  return err.message ?? "không rõ";
}

client.login(process.env.DISCORD_TOKEN);
