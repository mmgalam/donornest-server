import { Request, Response } from "express";
import Stripe from "stripe";
import { connectDB } from "../../config/db";

let stripeClient: Stripe | null = null;

const getStripe = () => {
  if (stripeClient) return stripeClient;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not configured.");
  }
  stripeClient = new Stripe(key);
  return stripeClient;
};

// POST /api/funding/checkout   body: { amount }   (amount ডলারে)
export const createCheckout = async (req: Request, res: Response) => {
  try {
    const amount = Number(req.body?.amount);
    if (!Number.isInteger(amount) || amount < 1 || amount > 10000) {
      return res.status(400).json({
        message: "Amount must be a whole number between $1 and $10,000.",
      });
    }

    const clientUrl = process.env.CLIENT_URL?.replace(/\/+$/, "");
    if (!clientUrl) {
      console.error("CLIENT_URL is not configured.");
      return res.status(500).json({ message: "Payment configuration error." });
    }

    const db = await connectDB();
    const user = await db
      .collection("user")
      .findOne(
        { email: req.user!.email },
        { projection: { name: 1, email: 1 } },
      );

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      customer_email: user.email as string,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: amount * 100,
            product_data: { name: "DonorNest Funding" },
          },
        },
      ],
      metadata: {
        userEmail: user.email as string,
        userName: user.name as string,
      },
      success_url: `${clientUrl}/funding?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl}/funding?canceled=1`,
    });

    return res.json({ url: session.url });
  } catch (error) {
    console.error("createCheckout error:", error);
    return res.status(500).json({ message: "Failed to initiate payment." });
  }
};

// POST /api/funding/verify   body: { sessionId }
export const verifyPayment = async (req: Request, res: Response) => {
  try {
    const sessionId = String(req.body?.sessionId ?? "").trim();
    if (!sessionId.startsWith("cs_")) {
      return res.status(400).json({ message: "Invalid session ID." });
    }

    // সত্য উৎস Stripe নিজে। client-এর কথা বিশ্বাস করা হয় না
    const session = await getStripe().checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== "paid") {
      return res.status(400).json({ message: "Payment is not completed." });
    }

    if (session.metadata?.userEmail !== req.user!.email) {
      return res
        .status(403)
        .json({ message: "This payment does not belong to your account." });
    }

    const db = await connectDB();
    try {
      await db.collection("fundings").insertOne({
        sessionId,
        name: session.metadata?.userName ?? "Anonymous",
        email: session.metadata?.userEmail,
        amount: (session.amount_total ?? 0) / 100,
        currency: session.currency ?? "usd",
        createdAt: new Date(),
      });
    } catch (err) {
      // একই session আগেই রেকর্ড হয়ে থাকলে সমস্যা নেই
      if ((err as { code?: number }).code === 11000) {
        return res.json({ message: "Payment was already recorded." });
      }
      throw err;
    }

    return res.status(201).json({ message: "Thank you! Payment recorded." });
  } catch (error) {
    console.error("verifyPayment error:", error);
    return res.status(500).json({ message: "Failed to verify payment." });
  }
};

// GET /api/funding?page=1&limit=10
export const getFundings = async (req: Request, res: Response) => {
  try {
    const page = Math.max(parseInt(String(req.query.page ?? "1"), 10) || 1, 1);
    const limit = Math.min(
      Math.max(parseInt(String(req.query.limit ?? "10"), 10) || 10, 1),
      50,
    );

    const col = (await connectDB()).collection("fundings");
    const [funds, total] = await Promise.all([
      col
        .find({}, { projection: { name: 1, amount: 1, createdAt: 1 } })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      col.countDocuments(),
    ]);

    return res.json({
      funds,
      total,
      page,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    });
  } catch (error) {
    console.error("getFundings error:", error);
    return res.status(500).json({ message: "Failed to load fundings." });
  }
};
