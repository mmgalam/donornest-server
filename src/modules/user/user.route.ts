import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT";
import { verifyRole } from "../../middlewares/verifyRole";
import {
  getMe,
  updateMe,
  getAllUsers,
  updateUserStatus,
  updateUserRole,
} from "./user.controller";

const router = Router();

router.get("/health", (req, res) => {
  res.json({ module: "user", ok: true });
});

// যেকোনো লগইন করা user
router.get("/me", verifyJWT, getMe);
router.patch("/me", verifyJWT, updateMe);

// শুধু admin
router.get("/", verifyJWT, verifyRole("admin"), getAllUsers);
router.patch("/:id/status", verifyJWT, verifyRole("admin"), updateUserStatus);
router.patch("/:id/role", verifyJWT, verifyRole("admin"), updateUserRole);

export const userRoutes = router;
