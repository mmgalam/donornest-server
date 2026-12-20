import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT";
import { createCheckout, verifyPayment, getFundings } from "./funding.controller";

const router = Router();

router.get("/", verifyJWT, getFundings);
router.post("/checkout", verifyJWT, createCheckout);
router.post("/verify", verifyJWT, verifyPayment);

export const fundingRoutes = router;