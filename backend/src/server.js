import dotenv from "dotenv";
import app from "./app.js";
import connectDB from "./config/db.js";

dotenv.config();

const start = async () => {
  try {
    await connectDB();
    const port = Number.parseInt(process.env.PORT || "5000", 10);
    app.listen(port, () => {
      console.log(`Server running on port ${port}`);
    });
  } catch (error) {
    console.error("Server startup failed", error.message);
    process.exit(1);
  }
};

start();
