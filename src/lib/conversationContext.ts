import { getServerSession } from "next-auth";
import { Types } from "mongoose";
import { authOptions } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import Chat from "@/models/Chat";
import Message from "@/models/Message";
import { recordTelemetry } from "@/lib/aiTelemetry";
import { findCanonicalDestination } from "@/lib/destinationRegistry";

type ChatMessage = { content: string; role: "user" | "assistant" };
const constraint = /\b(?:budget|travellers?|travelers?|people|children|family|friends|vegetarian|vegan|accessible|wheelchair|prefer|avoid|must|booked|confirmed|pending|days?|nights?|january|february|march|april|may|june|july|august|september|october|november|december)\b|[₹$€]|\d{4}-\d{2}-\d{2}/i;
export function extractContextNote(content: unknown) {
  if (typeof content !== "string" || !constraint.test(content)) return null;
  return content.replace(/\s+/g, " ").trim().slice(0, 400);
}

const estimate = (text: string) => Math.ceil(text.length / 4);

export function compactMessages(messages: ChatMessage[], prompt: string, limit: number) {
  const collected = new Set<string>();
  const terms = new Set(prompt.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
  for (const message of messages) {
    if (message.role !== "user" || typeof message.content !== "string") continue;
    const line = message.content.replace(/\s+/g, " ").trim().slice(0, 400);
    if (line && line !== prompt && (constraint.test(line) || line.toLowerCase().split(/\W+/).some(word => terms.has(word)))) collected.add(line);
    if (collected.size >= limit) break;
  }
  return [...collected];
}

export async function getConversationContext(options: { chatId?: unknown; destination?: string; prompt: string }) {
  const { chatId, prompt, destination } = options;
  const destinationName = destination && findCanonicalDestination(destination)?.name;
  if (!chatId && !destinationName) return "";
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId || !Types.ObjectId.isValid(userId)) return "";
  const activeId = typeof chatId === "string" && Types.ObjectId.isValid(chatId) ? new Types.ObjectId(chatId) : undefined;
  if (chatId && !activeId) return "";
  const started = Date.now();
  try {
    await connectDB();
    const active = activeId ? await Chat.findOne({ _id: activeId, userId }).select("_id title +contextNotes").lean() : null;
    if (activeId && !active) return "";
    const escaped = destinationName?.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const recent = escaped ? await Chat.find({
      userId, ...(activeId ? { _id: { $ne: activeId } } : {}),
      title: { $regex: "^" + escaped + "$", $options: "i" },
    }).sort({ updatedAt: -1 }).limit(3).select("_id title +contextNotes").lean() : [];
    const chats = active ? [active, ...recent] : recent;
    const batch = await Promise.all(chats.map((chat, index) => {
      const notes = [...(chat.contextNotes ?? [])].reverse().map((content: string): ChatMessage => ({ role: "user", content }));
      if (notes.length && (!active || index > 0)) return notes;
      return Message.find({ chatId: chat._id, role: "user" }).sort({ createdAt: -1 })
        .limit(notes.length ? 4 : 12).select("content role -_id").lean<ChatMessage[]>()
        .then(messages => [...messages, ...notes]);
    }));
    const lines = [...new Set(batch.flatMap((messages, index) =>
      compactMessages(messages, prompt, active && index === 0 ? 4 : 2),
    ))];
    const summary = lines.join("\n").slice(0, 1600);
    const sampledTokens = batch.flat().reduce((sum, row) => sum + estimate(row.content), 0);
    recordTelemetry({ kind: "context", feature: "conversation", durationMs: Date.now() - started,
      estimatedTokensSaved: Math.max(0, sampledTokens - estimate(summary)) });
    return summary;
  } catch {
    return "";
  }
}
