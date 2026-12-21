import mongoose, { Schema, Document, Types } from "mongoose";

export type AuditAction =
  | "ROLE_CREATED"
  | "ROLE_UPDATED"
  | "ROLE_DELETED"
  | "USER_ROLE_CHANGED"
  | "USER_PERMISSIONS_UPDATED"
  | "ACCOUNT_SEEDED";

export interface IAuditLog extends Document {
  _id: Types.ObjectId;
  actorId?: Types.ObjectId | null;
  actorEmail: string;
  actorRole: string;
  action: AuditAction;
  targetType: "role" | "user" | "system";
  targetId?: string | null;
  targetLabel?: string | null;
  details: string;
  metadata?: Record<string, any>;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "users",
      required: false,
      default: null,
    },
    actorEmail: {
      type: String,
      required: true,
      trim: true,
    },
    actorRole: {
      type: String,
      required: true,
      trim: true,
    },
    action: {
      type: String,
      required: true,
      enum: [
        "ROLE_CREATED",
        "ROLE_UPDATED",
        "ROLE_DELETED",
        "USER_ROLE_CHANGED",
        "USER_PERMISSIONS_UPDATED",
        "ACCOUNT_SEEDED",
      ],
    },
    targetType: {
      type: String,
      required: true,
      enum: ["role", "user", "system"],
    },
    targetId: {
      type: String,
      default: null,
    },
    targetLabel: {
      type: String,
      default: null,
    },
    details: {
      type: String,
      default: "",
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: "audit_logs",
  }
);

AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ action: 1, createdAt: -1 });
AuditLogSchema.index({ targetType: 1, targetId: 1 });

const AuditLogModel =
  (mongoose.models.audit_logs as mongoose.Model<IAuditLog>) ||
  mongoose.model<IAuditLog>("audit_logs", AuditLogSchema);

export default AuditLogModel;
