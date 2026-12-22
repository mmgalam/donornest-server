import { Request, Response } from "express";

type ChatMessage = { role: "user" | "assistant"; text: string };

const MAX_MESSAGES = 10; // কতটি পুরোনো বার্তা মনে রাখা হবে
const MAX_LENGTH = 500; // এক বার্তায় সর্বোচ্চ অক্ষর
const REQUEST_TIMEOUT_MS = 20_000;

const SYSTEM_PROMPT = `You are DonorNest Assistant, a friendly guide that gives basic, general knowledge about blood donation to people in Bangladesh.

You can help with: who is generally eligible to donate, how to prepare before donating, what happens during donation, aftercare and recovery, how often people can donate, and blood group compatibility.

Rules:
- Reply in the same language the user writes in (Bangla or English).
- Keep answers short, simple and easy to understand. Use plain text only, no markdown symbols like ** or #. Short lists with a dash are fine.
- You give general education only. You are not a doctor. For anything about the user's own health, medicines, illness, pregnancy or whether they personally can donate, give the general rule and clearly tell them to ask a doctor or the staff at a blood bank.
- If the user describes an emergency or serious symptoms (for example fainting, chest pain, heavy bleeding, trouble breathing), tell them to seek medical help immediately and call 999.
- If you are not sure about a fact, say so instead of guessing. Never invent statistics, rules or numbers.
- If a question is not about blood donation or blood health, politely say you can only help with blood donation topics and suggest a related question.
- Do not ask for or store personal information.`;

// AI প্রদানকারী বদলাতে চাইলে শুধু এই ফাংশনটি বদলালেই হবে
const callModel = async (history: ChatMessage[]): Promise<string> => {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;

  if (!apiKey || !model) {
    throw new Error("GEMINI_API_KEY or GEMINI_MODEL is not configured.");
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: history.map((m) => ({
          role: m.role === "user" ? "user" : "model",
          parts: [{ text: m.text }],
        })),
        generationConfig: { temperature: 0.4, maxOutputTokens: 1024 },
      }),
    },
  );

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`AI API error ${response.status}: ${detail}`);
  }

  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  return parts
    .map((p) => p.text ?? "")
    .join("")
    .trim();
};

// POST /api/chatbot   body: { messages: [{ role, text }] }
export const chat = async (req: Request, res: Response) => {
  try {
    const raw = req.body?.messages;

    if (!Array.isArray(raw) || raw.length === 0) {
      return res.status(400).json({ message: "No message provided." });
    }

    // ব্রাউজার থেকে আসা তথ্য যাচাই ও পরিষ্কার করা
    const cleaned: ChatMessage[] = raw
      .filter(
        (m): m is { role: string; text: string } =>
          Boolean(m) &&
          typeof m.text === "string" &&
          (m.role === "user" || m.role === "assistant"),
      )
      .map((m) => ({
        role: m.role as "user" | "assistant",
        text: m.text.trim().slice(0, MAX_LENGTH),
      }))
      .filter((m) => m.text.length > 0)
      .slice(-MAX_MESSAGES);

    // পরপর একই role-এর বার্তা থাকলে মার্জ করা (Gemini strict turn alternation)
    const history: ChatMessage[] = [];
    for (const msg of cleaned) {
      const prev = history[history.length - 1];
      if (prev && prev.role === msg.role) {
        prev.text = `${prev.text}\n${msg.text}`;
      } else {
        history.push({ ...msg });
      }
    }

    // কথোপকথন অবশ্যই user দিয়ে শুরু ও user দিয়ে শেষ হতে হবে
    while (history.length > 0 && history[0]!.role !== "user") {
      history.shift();
    }

    if (history.length === 0 || history[history.length - 1]!.role !== "user") {
      return res.status(400).json({ message: "Invalid message format." });
    }

    const reply = await callModel(history);

    return res.json({
      reply:
        reply ||
        "Sorry, I couldn't generate a response right now. Please try rephrasing your question.",
    });
  } catch (error) {
    console.error("chatbot error:", error);
    return res.status(502).json({
      message: "Chatbot is temporarily unavailable. Please try again shortly.",
    });
  }
};
