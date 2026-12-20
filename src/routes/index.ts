import { Router } from "express";
import { locationRoutes } from "../modules/location/location.route";
import { userRoutes } from "../modules/user/user.route";
import { donationRoutes } from "../modules/donation/donation.route";

const router = Router();

router.use("/location", locationRoutes);
router.use("/users", userRoutes);
router.use("/donations", donationRoutes);

export default router;