import mongoose from "mongoose";

export const User = mongoose.model(
  "User",
  new mongoose.Schema(
    {
      email: { type: String, required: true, lowercase: true, trim: true, unique: true },
      displayName: { type: String, required: true },
      teamId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
      role: { type: String, enum: ["Viewer", "Responder"], required: true },
      active: { type: Boolean, default: true },
      password: { type: String, select: false, required: true },
    },
    { strict: "throw" },
  ),
);
