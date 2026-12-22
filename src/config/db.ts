import { MongoClient, Db } from "mongodb";

let db: Db | null = null;
let connectPromise: Promise<Db> | null = null;

export const connectDB = async (): Promise<Db> => {
  if (db) return db;
  if (connectPromise) return connectPromise;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not defined in environment variables.");
  }

  connectPromise = (async () => {
    const client = new MongoClient(uri);
    await client.connect();

    const database = client.db(process.env.MONGODB_DB ?? "donornest");
    await database
      .collection("fundings")
      .createIndex({ sessionId: 1 }, { unique: true });

    db = database;
    console.log("MongoDB connected");
    return database;
  })().catch((err) => {
    connectPromise = null;
    throw err;
  });

  return connectPromise;
};

export const getDB = (): Db => {
  if (!db) {
    throw new Error("Database is not connected yet.");
  }
  return db;
};
