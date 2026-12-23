import mongoose, { Schema, Document, Types } from "mongoose";

export interface IPushDevice {
  userAgent: string;
  browser: string;
  os: string;
  deviceType: string;
  label: string;
}

export interface IPushSubscription extends Document {
  _id: Types.ObjectId;
  userId?: Types.ObjectId | null;
  visitorId?: string | null;
  role: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  device: IPushDevice;
  language: string;
  isActive: boolean;
  lastPushSentAt?: Date | null;
  lastReceivedAt?: Date | null;
  unacknowledgedPushCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const PushSubscriptionSchema = new Schema<IPushSubscription>(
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
    role: {
      type: String,
      required: true,
      default: "guest",
      trim: true,
    },
    endpoint: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    device: {
      userAgent: { type: String, default: "" },
      browser: { type: String, default: "Unknown Browser" },
      os: { type: String, default: "Unknown OS" },
      deviceType: { type: String, default: "desktop" },
      label: { type: String, default: "Unknown Device" },
    },
    language: {
      type: String,
      default: "en",
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastPushSentAt: {
      type: Date,
      default: null,
    },
    lastReceivedAt: {
      type: Date,
      default: null,
    },
    unacknowledgedPushCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    collection: "push_subscriptions",
  }
);

PushSubscriptionSchema.index({ userId: 1, isActive: 1 });
PushSubscriptionSchema.index({ visitorId: 1, isActive: 1 });
PushSubscriptionSchema.index({ role: 1, isActive: 1 });

const PushSubscriptionModel =
  (mongoose.models.push_subscriptions as mongoose.Model<IPushSubscription>) ||
  mongoose.model<IPushSubscription>("push_subscriptions", PushSubscriptionSchema);

export default PushSubscriptionModel;
