import { Router } from "express";
import { locationRoutes } from "../modules/location/location.route";
import { userRoutes } from "../modules/user/user.route";
import { donationRoutes } from "../modules/donation/donation.route";
import { statsRoutes } from "../modules/stats/stats.route";

const router = Router();

router.use("/location", locationRoutes);
router.use("/users", userRoutes);
router.use("/donations", donationRoutes);
router.use("/stats", statsRoutes);

export default router;
