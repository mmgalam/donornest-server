import { Router } from "express";
import { rateLimit } from "../../middlewares/rateLimit";
import { chat } from "./chatbot.controller";

const router = Router();

// প্রতি IP থেকে ১ মিনিটে সর্বোচ্চ ১৫টি প্রশ্ন
router.post("/", rateLimit(15, 60 * 1000), chat);

export const chatbotRoutes = router;
