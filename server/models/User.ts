import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const defaultLocationSchema = new Schema(
  {
    city: { type: String, required: true, maxlength: 120 },
    country: { type: String, required: true, maxlength: 120 },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
  },
  { _id: false },
);

const preferencesSchema = new Schema(
  {
    temperatureUnit: { type: String, enum: ['celsius', 'fahrenheit'], default: 'celsius' },
    windSpeedUnit: { type: String, enum: ['kmh', 'mph'], default: 'kmh' },
    distanceUnit: { type: String, enum: ['km', 'miles'], default: 'km' },
    theme: { type: String, enum: ['dark', 'light'], default: 'dark' },
    autoLocate: { type: Boolean, default: true },
    defaultLocation: { type: defaultLocationSchema, default: null },
    notificationsEnabled: { type: Boolean, default: true },
    pushEnabled: { type: Boolean, default: false },
    alertThresholdSeverity: { type: String, enum: ['all', 'moderate', 'severe'], default: 'all' },
    language: { type: String, default: 'en', maxlength: 20 },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 160 },
    passwordHash: { type: String, required: true },
    preferences: { type: preferencesSchema, default: () => ({}) },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
  },
);

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: mongoose.Types.ObjectId };

export const UserModel =
  (mongoose.models.User as mongoose.Model<UserDoc>) || mongoose.model<UserDoc>('User', userSchema);
