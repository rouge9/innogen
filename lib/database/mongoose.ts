import mongoose from "mongoose";

const MONGODB_URL = process.env.MONGODB_URL;

export const connectToDatabase = async () => {
  if (!MONGODB_URL) throw new Error("MONGODB_URL is not defined");

  if (mongoose.connection.readyState === 1) return mongoose.connection;

  await mongoose.connect(MONGODB_URL, {
    dbName: "innogen",
    bufferCommands: false,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 10000,
    maxPoolSize: 1,
  });

  return mongoose.connection;
};

export const disconnectFromDatabase = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};
