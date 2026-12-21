import mongoose, { Schema, Document, Types } from "mongoose";

export interface IRole extends Document {
  _id: Types.ObjectId;
  key: string;
  label: string;
  description?: string;
  permissions: string[];
  isSystem: boolean;
  isLocked?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const RoleSchema = new Schema<IRole>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    permissions: {
      type: [String],
      default: [],
    },
    isSystem: {
      type: Boolean,
      default: false,
    },
    isLocked: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: "roles",
  }
);

const RoleModel =
  (mongoose.models.roles as mongoose.Model<IRole>) ||
  mongoose.model<IRole>("roles", RoleSchema);

export default RoleModel;
