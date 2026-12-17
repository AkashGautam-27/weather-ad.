import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 600 },
    type: { type: String, enum: ['alert', 'advisory', 'system'], required: true },
    severity: {
      type: String,
      enum: ['Extreme', 'Severe', 'Moderate', 'Minor', 'Info'],
      required: true,
    },
    locationName: { type: String, required: true, maxlength: 120 },
    isRead: { type: Boolean, default: false },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

export type NotificationDoc = InferSchemaType<typeof notificationSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const NotificationModel =
  (mongoose.models.Notification as mongoose.Model<NotificationDoc>) ||
  mongoose.model<NotificationDoc>('Notification', notificationSchema);
