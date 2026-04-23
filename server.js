import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import paymentRoutes, { handlePaymentWebhook } from "./routes/payment.routes.js";
import aiRoutes from "./routes/ai.routes.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = __dirname;
const port = Number(process.env.PORT || 3000);
const frontendOrigin = String(process.env.FRONTEND_ORIGIN || "").trim();
const allowedOrigins = String(process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const app = express();
app.disable("x-powered-by");
app.use(cors({
  origin(origin, callback) {
    if (!origin) {
      callback(null, true);
      return;
    }
    if (
      origin.startsWith("http://localhost:") ||
      origin.startsWith("http://127.0.0.1:") ||
      origin.startsWith("https://localhost:") ||
      origin.startsWith("https://127.0.0.1:")
    ) {
      callback(null, true);
      return;
    }
    if ((frontendOrigin && origin === frontendOrigin) || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`Origin ${origin} is not allowed by CORS.`));
  },
  credentials: true,
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"]
}));
app.options("*", cors());

app.get("/health", (_req, res) => {
  res.json({ ok: true, app: "Nexify Connect" });
});

app.post("/api/payments/webhook", express.raw({ type: "application/json" }), handlePaymentWebhook);
app.post("/razorpay-webhook", express.raw({ type: "application/json" }), handlePaymentWebhook);

app.use(express.json({ limit: "2mb" }));
app.use("/api/payments", paymentRoutes);
app.use("/api/ai", aiRoutes);

app.use(express.static(root, {
  extensions: ["html"],
  setHeaders(res, filePath) {
    if (filePath.endsWith(".js")) {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
    }
    if (filePath.endsWith(".css")) {
      res.setHeader("Cache-Control", "no-store");
    }
    if (filePath.endsWith(".svg") || filePath.endsWith(".png")) {
      res.setHeader("Cache-Control", "no-store");
    }
    if (filePath.endsWith(".json") && filePath.toLowerCase().endsWith("manifest.json")) {
      res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
    }
    if (filePath.endsWith(".html")) {
      res.setHeader("Cache-Control", "no-store");
    }
  }
}));

app.get("*", (_req, res) => {
  res.sendFile(path.join(root, "index.html"));
});

const server = app.listen(port, () => {
  console.log(`Nexify Connect API/static server listening on port ${port}`);
  if (frontendOrigin) {
    console.log(`Allowed primary frontend origin: ${frontendOrigin}`);
  }
  if (allowedOrigins.length) {
    console.log(`Additional allowed frontend origins: ${allowedOrigins.join(", ")}`);
  }
  console.log("Use localhost for development and HTTPS origins for public launch.");
});

server.on("error", (error) => {
  if (error?.code === "EADDRINUSE") {
    console.error(`Port ${port} is already in use. Stop the existing server or change PORT in your .env file.`);
    process.exitCode = 1;
    return;
  }

  console.error("Nexify Connect server failed to start.", error);
  process.exitCode = 1;
});
