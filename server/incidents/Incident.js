import mongoose from "mongoose";
import { statuses, severities } from "./transitions.js";

const id = { type: mongoose.Schema.Types.ObjectId, required: true };
const schema = new mongoose.Schema(
  {
    teamId: id,
    reporterId: id,
    assigneeId: { type: mongoose.Schema.Types.ObjectId, default: null },
    title: { type: String, required: true, maxlength: 150 },
    description: { type: String, required: true, maxlength: 5000 },
    severity: { type: String, required: true, enum: severities },
    status: { type: String, required: true, enum: statuses, default: "Open" },
    resolvedAt: { type: Date, default: null },
    version: { type: Number, default: 1, min: 1 },
    createKey: { type: String, required: true, select: false },
    requestHash: { type: String, required: true, select: false },
  },
  { timestamps: true, strict: "throw", versionKey: false },
);
schema.index({ teamId: 1, reporterId: 1, createKey: 1 }, { unique: true });
schema.index({ teamId: 1, createdAt: -1, _id: -1 });
for (const field of ["status", "assigneeId"]) {
  schema.index({ teamId: 1, [field]: 1, createdAt: -1 });
}
export const Incident = mongoose.model("Incident", schema);
