import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT";
import { verifyRole } from "../../middlewares/verifyRole";
import { getStats, getChartData } from "./stats.controller";

const router = Router();

router.get("/", verifyJWT, verifyRole("admin", "volunteer"), getStats);
router.get(
  "/charts",
  verifyJWT,
  verifyRole("admin", "volunteer"),
  getChartData,
);

export const statsRoutes = router;
