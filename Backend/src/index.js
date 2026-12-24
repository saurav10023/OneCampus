import "dotenv/config";

import { app } from "./app.js";
import connectDB from "./db/index.js";
import { startPermanentDeletionJob } from "./jobs/parmanentDeletion.job.js";

console.log("index.js started");

connectDB()
  .then(() => {
    const port = process.env.PORT || 8000;
    const server = app.listen(port, () => {
      console.log(`server is running at PORT ${port}`);
    });
    const deletionTimer = startPermanentDeletionJob();

    const shutdown = (signal) => {
      console.log(`${signal} received, shutting down gracefully`);
      if (deletionTimer) clearInterval(deletionTimer);
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 10_000).unref();
    };
    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  })
  .catch((error) => {
    console.error("MongoDB connection failed", error);
    process.exit(1);
  });

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});
