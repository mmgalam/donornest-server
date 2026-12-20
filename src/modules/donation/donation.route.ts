import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT";
import { verifyRole, verifyActive } from "../../middlewares/verifyRole";
import {
  createDonation,
  getMyDonations,
  getDonationById,
  updateDonation,
  deleteDonation,
  updateDonationStatus,
} from "./donation.controller";

const router = Router();

// blocked user তৈরি করতে পারবে না (verifyActive)
router.post("/", verifyJWT, verifyRole(), verifyActive, createDonation);

// "/my" অবশ্যই "/:id"-এর আগে থাকতে হবে
router.get("/my", verifyJWT, verifyRole(), getMyDonations);

router.get("/:id", verifyJWT, getDonationById);
router.patch("/:id/status", verifyJWT, verifyRole(), updateDonationStatus);
router.patch("/:id", verifyJWT, verifyRole(), updateDonation);
router.delete("/:id", verifyJWT, verifyRole(), deleteDonation);

export const donationRoutes = router;
