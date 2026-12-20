import { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db";

const users = () => getDB().collection("user");

// BetterAuth-এর _id ObjectId বা string, দুটোই সামলানো হলো
const idFilter = (id: string): any =>
  ObjectId.isValid(id)
    ? { $or: [{ _id: new ObjectId(id) }, { _id: id }] }
    : { _id: id };

export const getMe = async (req: Request, res: Response) => {
  const user = await users().findOne(
    { email: req.user!.email },
    {
      projection: {
        name: 1, email: 1, image: 1, bloodGroup: 1,
        district: 1, upazila: 1, role: 1, status: 1,
      },
    }
  );

  if (!user) return res.status(404).json({ message: "User পাওয়া যায়নি" });
  res.json(user);
};

// GET /api/users?status=active&page=1&limit=10
export const getAllUsers = async (req: Request, res: Response) => {
  const page = Math.max(parseInt(String(req.query.page ?? "1")) || 1, 1);
  const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? "10")) || 10, 1), 50);
  const status = req.query.status;

  const filter: Record<string, unknown> = {};
  if (status === "active" || status === "blocked") filter.status = status;

  const [data, total] = await Promise.all([
    users()
      .find(filter, {
        projection: {
          name: 1, email: 1, image: 1, role: 1, status: 1,
          bloodGroup: 1, district: 1, upazila: 1,
        },
      })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    users().countDocuments(filter),
  ]);

  res.json({ users: data, total, page, totalPages: Math.ceil(total / limit) });
};

// PATCH /api/users/:id/status   body: { status: "active" | "blocked" }
export const updateUserStatus = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const { status } = req.body;

  if (!["active", "blocked"].includes(status)) {
    return res.status(400).json({ message: "status অবৈধ" });
  }

  const target = await users().findOne(idFilter(id));
  if (!target) return res.status(404).json({ message: "User পাওয়া যায়নি" });

  if (target.email === req.user!.email) {
    return res.status(400).json({ message: "নিজের status বদলানো যাবে না" });
  }

  await users().updateOne(idFilter(id), { $set: { status, updatedAt: new Date() } });
  res.json({ message: `User এখন ${status}` });
};

// PATCH /api/users/:id/role   body: { role: "donor" | "volunteer" | "admin" }
export const updateUserRole = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const { role } = req.body;

  if (!["donor", "volunteer", "admin"].includes(role)) {
    return res.status(400).json({ message: "role অবৈধ" });
  }

  const target = await users().findOne(idFilter(id));
  if (!target) return res.status(404).json({ message: "User পাওয়া যায়নি" });

  if (target.email === req.user!.email) {
    return res.status(400).json({ message: "নিজের role বদলানো যাবে না" });
  }

  await users().updateOne(idFilter(id), { $set: { role, updatedAt: new Date() } });
  res.json({ message: `User এখন ${role}` });
};