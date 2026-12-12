import mongoose from "mongoose";

const id = { type: mongoose.Schema.Types.ObjectId, required: true };
const schema = new mongoose.Schema(
  {
    teamId: id,
    incidentId: id,
    actorId: id,
    version: { type: Number, required: true },
    type: { type: String, required: true, enum: ["created", "edited", "transitioned"] },
    changes: { type: mongoose.Schema.Types.Mixed, required: true },
    reason: String,
    createdAt: { type: Date, default: Date.now },
  },
  { strict: "throw", versionKey: false },
);
schema.index({ incidentId: 1, version: 1 }, { unique: true });
export const Event = mongoose.model("Event", schema);
