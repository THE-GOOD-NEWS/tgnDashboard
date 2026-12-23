import mongoose, { Schema, Document, Types } from "mongoose";

export type NotificationLogType =
  | "SUBSCRIPTION_CREATED"
  | "SUBSCRIPTION_SYNCED"
  | "SUBSCRIPTION_REMOVED"
  | "SUBSCRIPTION_EXPIRED"
  | "ADMIN_BROADCAST"
  | "USER_TEST";

export interface INotificationLog extends Document {
  _id: Types.ObjectId;
  userId?: Types.ObjectId | null;
  visitorId?: string | null;
  userEmail?: string | null;
  type: NotificationLogType;
  channel: string;
  audience?: string | null;
  title?: string;
  body?: string;
  url?: string;
  status: string;
  deliveredCount: number;
  receivedCount: number;
  clickedCount: number;
  expiredRemovedCount: number;
  failedCount: number;
  reason?: string | null;
  createdAt: Date;
}

const NotificationLogSchema = new Schema<INotificationLog>(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "users",
      required: false,
      default: null,
    },
    visitorId: {
      type: String,
      required: false,
      default: null,
      trim: true,
    },
    userEmail: {
      type: String,
      required: false,
      default: null,
      trim: true,
    },
    type: {
      type: String,
      required: true,
      enum: [
        "SUBSCRIPTION_CREATED",
        "SUBSCRIPTION_SYNCED",
        "SUBSCRIPTION_REMOVED",
        "SUBSCRIPTION_EXPIRED",
        "ADMIN_BROADCAST",
        "USER_TEST",
      ],
    },
    channel: {
      type: String,
      default: "web_push",
    },
    audience: {
      type: String,
      required: false,
      default: null,
    },
    title: {
      type: String,
      default: "",
    },
    body: {
      type: String,
      default: "",
    },
    url: {
      type: String,
      default: "/",
    },
    status: {
      type: String,
      default: "logged",
    },
    deliveredCount: {
      type: Number,
      default: 0,
    },
    receivedCount: {
      type: Number,
      default: 0,
    },
    clickedCount: {
      type: Number,
      default: 0,
    },
    expiredRemovedCount: {
      type: Number,
      default: 0,
    },
    failedCount: {
      type: Number,
      default: 0,
    },
    reason: {
      type: String,
      required: false,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: "notification_logs",
  }
);

NotificationLogSchema.index({ createdAt: -1 });
NotificationLogSchema.index({ type: 1, createdAt: -1 });

const NotificationLogModel =
  (mongoose.models.notification_logs as mongoose.Model<INotificationLog>) ||
  mongoose.model<INotificationLog>("notification_logs", NotificationLogSchema);

export default NotificationLogModel;
