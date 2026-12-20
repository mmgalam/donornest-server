import { Request, Response, NextFunction } from "express";
import { getDB } from "../config/db";
import { Role, Status } from "../modules/user/user.interface";

// Database থেকে সতেজ role/status পড়ে, তারপর অনুমোদিত role কিনা দেখে
export const verifyRole =
  (...allowedRoles: Role[]) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      const dbUser = await getDB()
        .collection("user")
        .findOne({ email: req.user.email }, { projection: { role: 1, status: 1 } });

      if (!dbUser) {
        return res.status(401).json({ message: "User পাওয়া যায়নি" });
      }

      const role = (dbUser.role ?? "donor") as Role;
      const status = (dbUser.status ?? "active") as Status;

      req.user.role = role;
      req.user.status = status;

      if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
        return res.status(403).json({ message: "এই কাজের অনুমতি আপনার নেই" });
      }

      next();
    } catch (error) {
      console.error("verifyRole error:", error);
      res.status(500).json({ message: "Server error" });
    }
  };

// verifyRole-এর পরে বসাতে হবে। blocked user-কে আটকায়
export const verifyActive = (req: Request, res: Response, next: NextFunction) => {
  if (req.user?.status !== "active") {
    return res.status(403).json({ message: "আপনার account blocked, এই কাজ করা যাবে না" });
  }
  next();
};