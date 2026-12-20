import { Router } from "express";
import { locationRoutes } from "../modules/location/location.route";
import { userRoutes } from "../modules/user/user.route";

const router = Router();

router.use("/location", locationRoutes);
router.use("/users", userRoutes);

export default router;