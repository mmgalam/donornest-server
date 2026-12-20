import { MongoClient, Db } from "mongodb";

let db: Db;

export const connectDB = async (): Promise<Db> => {
  if (db) return db;

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI .env ফাইলে নেই");

  const client = new MongoClient(uri);
  await client.connect();
  db = client.db("donornest");
  await db
    .collection("fundings")
    .createIndex({ sessionId: 1 }, { unique: true });
  console.log("MongoDB connected ✅");
  return db;
};

export const getDB = (): Db => {
  if (!db) throw new Error("Database এখনও connect হয়নি");
  return db;
};
