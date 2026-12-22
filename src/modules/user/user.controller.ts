import { Request, Response } from "express";
import { ObjectId, Filter, Document } from "mongodb";
import { connectDB } from "../../config/db";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const getUsersCol = async () => (await connectDB()).collection("user");

// BetterAuth-এর _id ObjectId বা string, দুটোই সামলানো হলো
const idFilter = (id: string): Filter<Document> =>
  /^[a-f\d]{24}$/i.test(id)
    ? { $or: [{ _id: new ObjectId(id) }, { _id: id as unknown as ObjectId }] }
    : { _id: id as unknown as ObjectId };

// GET /api/users/me
export const getMe = async (req: Request, res: Response) => {
  try {
    const col = await getUsersCol();
    const user = await col.findOne(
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

    if (!user) return res.status(404).json({ message: "User not found." });
    return res.json(user);
  } catch (error) {
    console.error("getMe error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// GET /api/users?status=active&page=1&limit=10
export const getAllUsers = async (req: Request, res: Response) => {
  try {
    const page = Math.max(parseInt(String(req.query.page ?? "1"), 10) || 1, 1);
    const limit = Math.min(
      Math.max(parseInt(String(req.query.limit ?? "10"), 10) || 10, 1),
      50,
    );
    const status = req.query.status;

    const filter: Record<string, unknown> = {};
    if (status === "active" || status === "blocked") filter.status = status;

    const col = await getUsersCol();
    const [data, total] = await Promise.all([
      col
        .find(filter, {
          projection: {
            name: 1,
            email: 1,
            image: 1,
            role: 1,
            status: 1,
            bloodGroup: 1,
            district: 1,
            upazila: 1,
          },
        })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      col.countDocuments(filter),
    ]);

    return res.json({
      users: data,
      total,
      page,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    });
  } catch (error) {
    console.error("getAllUsers error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// PATCH /api/users/:id/status   body: { status: "active" | "blocked" }
export const updateUserStatus = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id ?? "").trim();
    const { status } = (req.body ?? {}) as { status?: string };

    if (!id) return res.status(400).json({ message: "Invalid user ID." });
    if (status !== "active" && status !== "blocked") {
      return res.status(400).json({ message: "Invalid status value." });
    }

    const col = await getUsersCol();
    const target = await col.findOne(idFilter(id));
    if (!target) return res.status(404).json({ message: "User not found." });

    if (target.email === req.user!.email) {
      return res
        .status(400)
        .json({ message: "You cannot change your own status." });
    }

    await col.updateOne(
      { _id: target._id },
      { $set: { status, updatedAt: new Date() } },
    );
    return res.json({ message: `User status updated to ${status}.` });
  } catch (error) {
    console.error("updateUserStatus error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// PATCH /api/users/:id/role   body: { role: "donor" | "volunteer" | "admin" }
export const updateUserRole = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id ?? "").trim();
    const { role } = (req.body ?? {}) as { role?: string };

    if (!id) return res.status(400).json({ message: "Invalid user ID." });
    if (role !== "donor" && role !== "volunteer" && role !== "admin") {
      return res.status(400).json({ message: "Invalid role value." });
    }

    const col = await getUsersCol();
    const target = await col.findOne(idFilter(id));
    if (!target) return res.status(404).json({ message: "User not found." });

    if (target.email === req.user!.email) {
      return res
        .status(400)
        .json({ message: "You cannot change your own role." });
    }

    await col.updateOne(
      { _id: target._id },
      { $set: { role, updatedAt: new Date() } },
    );
    return res.json({ message: `User role updated to ${role}.` });
  } catch (error) {
    console.error("updateUserRole error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// PATCH /api/users/me
// শুধু নির্দিষ্ট ফিল্ড বদলানো যাবে। email, role, status কখনো নয়
export const updateMe = async (req: Request, res: Response) => {
  try {
    const { name, image, bloodGroup, district, upazila } = (req.body ??
      {}) as Record<string, unknown>;

    const updates: Record<string, string> = {};

    if (typeof name === "string" && name.trim()) updates.name = name.trim();
    if (typeof image === "string" && image.trim()) updates.image = image.trim();
    if (typeof district === "string" && district.trim()) {
      updates.district = district.trim();
    }
    if (typeof upazila === "string" && upazila.trim()) {
      updates.upazila = upazila.trim();
    }

    if (bloodGroup !== undefined) {
      if (
        typeof bloodGroup !== "string" ||
        !BLOOD_GROUPS.includes(bloodGroup)
      ) {
        return res.status(400).json({ message: "Invalid blood group." });
      }
      updates.bloodGroup = bloodGroup;
    }

    if (Object.keys(updates).length === 0) {
      return res
        .status(400)
        .json({ message: "No valid fields provided to update." });
    }

    const col = await getUsersCol();
    const result = await col.updateOne(
      { email: req.user!.email },
      { $set: { ...updates, updatedAt: new Date() } },
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "User not found." });
    }

    return res.json({ message: "Profile updated successfully." });
  } catch (error) {
    console.error("updateMe error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// GET /api/users/search?bloodGroup=A%2B&district=Dhaka&upazila=Savar   (public)
export const searchDonors = async (req: Request, res: Response) => {
  try {
    const { bloodGroup, district, upazila } = req.query;

    if (typeof bloodGroup !== "string" || !BLOOD_GROUPS.includes(bloodGroup)) {
      return res
        .status(400)
        .json({ message: "Please provide a valid blood group." });
    }

    const filter: Record<string, unknown> = {
      bloodGroup,
      status: "active",
      role: { $in: ["donor", "volunteer"] },
    };

    if (typeof district === "string" && district.trim()) {
      filter.district = district.trim();
    }
    if (typeof upazila === "string" && upazila.trim()) {
      filter.upazila = upazila.trim();
    }

    const col = await getUsersCol();
    const donors = await col
      .find(filter, {
        projection: {
          name: 1,
          email: 1,
          image: 1,
          bloodGroup: 1,
          district: 1,
          upazila: 1,
        },
      })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();

    return res.json({ donors, total: donors.length });
  } catch (error) {
    console.error("searchDonors error:", error);
    return res.status(500).json({ message: "Internal server error." });
  }
};
