import mongoose from 'mongoose';

let connectionAttempted = false;

export async function connectMongo(): Promise<boolean> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    console.warn('MONGODB_URI is not set. Account, saved locations, and notification routes await MongoDB configuration.');
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    return true;
  }

  if (connectionAttempted && mongoose.connection.readyState === 2) {
    return false;
  }

  connectionAttempted = true;
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
    });
    console.log('Connected to MongoDB');
    return true;
  } catch (err) {
    console.error('MongoDB connection error:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

export function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
