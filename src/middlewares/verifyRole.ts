import { Request, Response, NextFunction } from "express";
import { connectDB } from "../config/db";
import { Role, Status } from "../modules/user/user.interface";

// Database থেকে সতেজ role/status পড়ে, তারপর অনুমোদিত role কিনা দেখে
export const verifyRole =
  (...allowedRoles: Role[]) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user?.email) {
        return res.status(401).json({ message: "Unauthorized." });
      }

      const db = await connectDB();
      const dbUser = await db
        .collection("user")
        .findOne(
          { email: req.user.email },
          { projection: { role: 1, status: 1 } },
        );

      if (!dbUser) {
        return res.status(401).json({ message: "User not found." });
      }

      const role = (dbUser.role ?? "donor") as Role;
      const status = (dbUser.status ?? "active") as Status;

      req.user.role = role;
      req.user.status = status;

      if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
        return res
          .status(403)
          .json({ message: "Forbidden: insufficient permissions." });
      }

      next();
    } catch (error) {
      console.error("verifyRole error:", error);
      return res.status(500).json({ message: "Internal server error." });
    }
  };

// verifyRole-এর পরে বসাতে হবে। blocked user-কে আটকায়
export const verifyActive = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (!req.user) {
    return res.status(401).json({ message: "Unauthorized." });
  }

  if (req.user.status !== "active") {
    return res
      .status(403)
      .json({
        message: "Your account is blocked. This action is not allowed.",
      });
  }

  next();
};
