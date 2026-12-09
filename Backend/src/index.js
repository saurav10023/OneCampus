import "dotenv/config";

import { app } from "./app.js";
import connectDB from "./db/index.js";

console.log("🚀 index.js started");

connectDB()
  .then(() => {
    const port = process.env.PORT || 8000;
    app.listen(port, () => {
      console.log(`server is running at PORT ${port}`);
    });
  })
  .catch((error) => {
    console.log("MongoDB connection failed", error);
  });
