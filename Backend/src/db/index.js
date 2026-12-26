import mongoose from "mongoose";

const connectDB = async () => {
  try {
    const connectionInstance = await mongoose.connect(process.env.MONGODB_URI, {
      maxPoolSize: 50, // Maximum simultaneous database connections
      minPoolSize: 2, // Keep a small warm pool without slowing cold-start boot handshakes
      serverSelectionTimeoutMS: 5000, // Timeout fast (5s) instead of hanging the user's browser
      socketTimeoutMS: 45000, // Close inactive/stalled queries after 45s
    });

    console.log(`\n MongoDB connected !! DB HOST: ${connectionInstance.connection.host}`);

    // Log connection health events in production
    mongoose.connection.on("error", (err) => {
      console.error("[MongoDB Error]:", err.message);
    });

    mongoose.connection.on("disconnected", () => {
      console.warn("[MongoDB Warning]: Lost connection. Attempting reconnection...");
    });
  } catch (error) {
    console.error("MONGODB connection FAILED:", error);
    process.exit(1);
  }
};

export default connectDB;
