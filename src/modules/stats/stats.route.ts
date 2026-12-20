import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT";
import { verifyRole } from "../../middlewares/verifyRole";
import { getStats } from "./stats.controller";

const router = Router();

router.get("/", verifyJWT, verifyRole("admin", "volunteer"), getStats);

export const statsRoutes = router;