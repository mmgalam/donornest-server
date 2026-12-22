import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import routes from "./routes";
import { connectDB } from "./config/db";

const app = express();

app.set("trust proxy", 1);

// CLIENT_URL-এ কমা দিয়ে একাধিক ঠিকানা দেওয়া যাবে
const allowedOrigins = (process.env.CLIENT_URL ?? "")
  .split(",")
  .map((url) => url.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // origin না থাকলে (যেমন সরাসরি browser/curl) অনুমতি
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  }),
);

app.use(express.json());

app.get("/", (_req, res) => {
  res.send("DonorNest Server is running 🩸");
});

// Vercel-এ সার্ভার প্রতি request-এ জেগে ওঠে, তাই /api-এর আগে database সংযোগ নিশ্চিত করা হয়
app.use(
  "/api",
  async (_req, res, next) => {
    try {
      await connectDB();
      next();
    } catch (error) {
      console.error("Database connection failed:", error);
      return res.status(500).json({ message: "Database connection failed." });
    }
  },
  routes,
);

app.use((_req, res) => {
  res.status(404).json({ message: "Route not found." });
});

// Global error handler (malformed JSON বা unexpected error-এর জন্য)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({ message: "Invalid JSON payload." });
  }
  console.error("Unhandled server error:", err);
  return res.status(500).json({ message: "Internal server error." });
});

export default app;
