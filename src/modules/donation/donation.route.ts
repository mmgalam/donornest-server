import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT";
import { verifyRole, verifyActive } from "../../middlewares/verifyRole";
import {
  createDonation,
  getMyDonations,
  getAllDonations,
  getPublicDonations,
  getDonationById,
  updateDonation,
  deleteDonation,
  updateDonationStatus,
  donateToRequest,
} from "./donation.controller";

const router = Router();

// login ছাড়াই দেখা যাবে
router.get("/public", getPublicDonations);

router.post("/", verifyJWT, verifyRole(), verifyActive, createDonation);
router.get("/", verifyJWT, verifyRole("admin", "volunteer"), getAllDonations);
router.get("/my", verifyJWT, verifyRole(), getMyDonations);

// donate করতে হলে active হতে হবে
router.post(
  "/:id/donate",
  verifyJWT,
  verifyRole(),
  verifyActive,
  donateToRequest,
);

router.get("/:id", verifyJWT, getDonationById);
router.patch("/:id/status", verifyJWT, verifyRole(), updateDonationStatus);
router.patch("/:id", verifyJWT, verifyRole(), updateDonation);
router.delete("/:id", verifyJWT, verifyRole(), deleteDonation);

export const donationRoutes = router;
