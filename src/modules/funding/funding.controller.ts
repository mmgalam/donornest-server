import { Request, Response } from "express";
import Stripe from "stripe";
import { getDB } from "../../config/db";

const fundings = () => getDB().collection("fundings");

const getStripe = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY .env ফাইলে নেই");
  return new Stripe(key);
};

// POST /api/funding/checkout   body: { amount }   (amount ডলারে)
export const createCheckout = async (req: Request, res: Response) => {
  try {
    const amount = Number(req.body?.amount);
    if (!Number.isInteger(amount) || amount < 1 || amount > 10000) {
      return res
        .status(400)
        .json({
          message:
            "Amount ১ থেকে ১০,০০০ ডলারের মধ্যে একটি পূর্ণ সংখ্যা হতে হবে",
        });
    }

    const user = await getDB()
      .collection("user")
      .findOne(
        { email: req.user!.email },
        { projection: { name: 1, email: 1 } },
      );

    if (!user) return res.status(404).json({ message: "User পাওয়া যায়নি" });

    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      customer_email: user.email as string,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: amount * 100,
            product_data: { name: "DonorNest funding" },
          },
        },
      ],
      metadata: {
        userEmail: user.email as string,
        userName: user.name as string,
      },
      success_url: `${process.env.CLIENT_URL}/funding?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.CLIENT_URL}/funding?canceled=1`,
    });

    res.json({ url: session.url });
  } catch (error) {
    console.error("createCheckout error:", error);
    res.status(500).json({ message: "Payment শুরু করা যায়নি" });
  }
};

// POST /api/funding/verify   body: { sessionId }
export const verifyPayment = async (req: Request, res: Response) => {
  try {
    const sessionId = String(req.body?.sessionId ?? "");
    if (!sessionId.startsWith("cs_")) {
      return res.status(400).json({ message: "Session ID অবৈধ" });
    }

    // সত্য উৎস Stripe নিজে। client-এর কথা বিশ্বাস করা হয় না
    const session = await getStripe().checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== "paid") {
      return res.status(400).json({ message: "Payment সম্পন্ন হয়নি" });
    }

    if (session.metadata?.userEmail !== req.user!.email) {
      return res.status(403).json({ message: "এই payment আপনার নয়" });
    }

    try {
      await fundings().insertOne({
        sessionId,
        name: session.metadata?.userName ?? "Anonymous",
        email: session.metadata?.userEmail,
        amount: (session.amount_total ?? 0) / 100,
        currency: "usd",
        createdAt: new Date(),
      });
    } catch (err) {
      // একই session আগেই রেকর্ড হয়ে থাকলে সমস্যা নেই
      if ((err as { code?: number }).code === 11000) {
        return res.json({ message: "Payment আগেই রেকর্ড করা হয়েছে" });
      }
      throw err;
    }

    res.status(201).json({ message: "ধন্যবাদ! Payment রেকর্ড হয়েছে" });
  } catch (error) {
    console.error("verifyPayment error:", error);
    res.status(500).json({ message: "Payment যাচাই করা যায়নি" });
  }
};

// GET /api/funding?page=1&limit=10
export const getFundings = async (req: Request, res: Response) => {
  const page = Math.max(parseInt(String(req.query.page ?? "1")) || 1, 1);
  const limit = Math.min(
    Math.max(parseInt(String(req.query.limit ?? "10")) || 10, 1),
    50,
  );

  const [funds, total] = await Promise.all([
    fundings()
      .find({}, { projection: { name: 1, amount: 1, createdAt: 1 } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    fundings().countDocuments(),
  ]);

  res.json({
    funds,
    total,
    page,
    totalPages: Math.max(Math.ceil(total / limit), 1),
  });
};
