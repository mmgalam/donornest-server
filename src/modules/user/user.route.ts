import { Router } from "express";

const router = Router();

router.get("/health", (req, res) => {
  res.json({ module: "user", ok: true });
});

export const userRoutes = router;