import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const savedLocationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    city: { type: String, required: true, trim: true, maxlength: 120 },
    region: { type: String, trim: true, maxlength: 120 },
    country: { type: String, required: true, trim: true, maxlength: 120 },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    timezone: { type: String, maxlength: 80 },
    isDefault: { type: Boolean, default: false },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

export type SavedLocationDoc = InferSchemaType<typeof savedLocationSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const SavedLocationModel =
  (mongoose.models.SavedLocation as mongoose.Model<SavedLocationDoc>) ||
  mongoose.model<SavedLocationDoc>('SavedLocation', savedLocationSchema);
