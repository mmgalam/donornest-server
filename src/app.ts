import express from "express";
import cors from "cors";
import routes from "./routes";
import { connectDB } from "./config/db";

const app = express();

app.set("trust proxy", 1);

// CLIENT_URL-এ কমা দিয়ে একাধিক ঠিকানা দেওয়া যাবে
const allowedOrigins = (process.env.CLIENT_URL ?? "")
  .split(",")
  .map((url) => url.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // origin না থাকলে (যেমন সরাসরি browser/curl) অনুমতি
      if (!origin || allowedOrigins.includes(origin))
        return callback(null, true);
      callback(null, false);
    },
    credentials: true,
  }),
);

app.use(express.json());

// Vercel-এ সার্ভার প্রতি request-এ জেগে ওঠে, তাই database সংযোগ এখানে নিশ্চিত করা হয়
// connectDB আগের সংযোগ ক্যাশ করে রাখে, তাই বারবার নতুন সংযোগ হয় না
app.use(async (_req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("Database connection failed:", error);
    res.status(500).json({ message: "Database সংযোগ ব্যর্থ হয়েছে" });
  }
});

app.use("/api", routes);

app.get("/", (_req, res) => {
  res.send("DonorNest Server is running 🩸");
});

app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

export default app;
