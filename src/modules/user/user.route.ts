import { Router } from "express";
import { verifyJWT } from "../../middlewares/verifyJWT";
import { getDB } from "../../config/db";

const router = Router();

router.get("/health", (req, res) => {
  res.json({ module: "user", ok: true });
});

router.get("/me", verifyJWT, async (req, res) => {
  const user = await getDB()
    .collection("user")
    .findOne(
      { email: req.user!.email },
      {
        projection: {
          name: 1,
          email: 1,
          image: 1,
          bloodGroup: 1,
          district: 1,
          upazila: 1,
          role: 1,
          status: 1,
        },
      },
    );

  if (!user) return res.status(404).json({ message: "User পাওয়া যায়নি" });
  res.json(user);
});

export const userRoutes = router;
