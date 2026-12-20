import express from "express";
import cors from "cors";
import routes from "./routes";

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());

app.use("/api", routes);

app.get("/", (req, res) => {
  res.send("DonorNest Server is running 🩸");
});

app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

export default app;