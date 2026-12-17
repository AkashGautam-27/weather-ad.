import crypto from 'node:crypto';
import mongoose from 'mongoose';
import type {
  AppNotification,
  AuthUser,
  SavedLocation,
  UserPreferences,
} from '../../client/src/types/weather.ts';
import { isMongoConnected } from '../db.ts';
import { NotificationModel } from '../models/Notification.ts';
import { SavedLocationModel } from '../models/SavedLocation.ts';
import { UserModel, type UserDoc } from '../models/User.ts';

export const DEFAULT_PREFERENCES: UserPreferences = {
  temperatureUnit: 'celsius',
  windSpeedUnit: 'kmh',
  distanceUnit: 'km',
  theme: 'dark',
  autoLocate: true,
  defaultLocation: null,
  notificationsEnabled: true,
  pushEnabled: false,
  alertThresholdSeverity: 'all',
  language: 'en',
};

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function ensureMongoReady() {
  if (!isMongoConnected()) {
    throw new Error('MONGODB_UNAVAILABLE');
  }
}

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const parts = storedHash.split(':');
    if (parts.length !== 2) {
      resolve(false);
      return;
    }
    const [salt, keyHex] = parts;
    const keyBuf = Buffer.from(keyHex, 'hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      if (derivedKey.length !== keyBuf.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(derivedKey, keyBuf));
    });
  });
}

export function signAuthToken(userId: string): string {
  const payload = {
    sub: userId,
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyAuthToken(token: string): { userId: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const sigA = Buffer.from(providedSig, 'utf-8');
  const sigB = Buffer.from(expectedSig, 'utf-8');
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf-8')) as {
      sub?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return { userId: parsed.sub };
  } catch {
    return null;
  }
}

function toAuthUser(doc: UserDoc): AuthUser {
  const prefs = doc.preferences ?? {};
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    preferences: {
      temperatureUnit: prefs.temperatureUnit ?? DEFAULT_PREFERENCES.temperatureUnit,
      windSpeedUnit: prefs.windSpeedUnit ?? DEFAULT_PREFERENCES.windSpeedUnit,
      distanceUnit: prefs.distanceUnit ?? DEFAULT_PREFERENCES.distanceUnit,
      theme: prefs.theme ?? DEFAULT_PREFERENCES.theme,
      autoLocate: prefs.autoLocate ?? DEFAULT_PREFERENCES.autoLocate,
      defaultLocation: prefs.defaultLocation
        ? {
            city: prefs.defaultLocation.city,
            country: prefs.defaultLocation.country,
            latitude: prefs.defaultLocation.latitude,
            longitude: prefs.defaultLocation.longitude,
          }
        : null,
      notificationsEnabled: prefs.notificationsEnabled ?? DEFAULT_PREFERENCES.notificationsEnabled,
      pushEnabled: prefs.pushEnabled ?? DEFAULT_PREFERENCES.pushEnabled,
      alertThresholdSeverity:
        prefs.alertThresholdSeverity ?? DEFAULT_PREFERENCES.alertThresholdSeverity,
      language: prefs.language ?? DEFAULT_PREFERENCES.language,
    },
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

export async function createUserAccount(
  name: string,
  email: string,
  password: string,
): Promise<AuthUser> {
  ensureMongoReady();
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new Error('EMAIL_EXISTS');
  }

  const passwordHash = await hashPassword(password);
  const created = await UserModel.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    preferences: { ...DEFAULT_PREFERENCES },
  });
  return toAuthUser(created);
}

export async function authenticateUser(
  email: string,
  password: string,
): Promise<AuthUser | null> {
  ensureMongoReady();
  const normalizedEmail = email.trim().toLowerCase();
  const user = await UserModel.findOne({ email: normalizedEmail });
  if (!user) return null;
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return null;
  return toAuthUser(user);
}

export async function getUserById(userId: string): Promise<AuthUser | null> {
  ensureMongoReady();
  if (!mongoose.Types.ObjectId.isValid(userId)) return null;
  const user = await UserModel.findById(userId);
  return user ? toAuthUser(user) : null;
}

export async function updateUserPreferences(
  userId: string,
  partial: Partial<UserPreferences>,
): Promise<AuthUser | null> {
  ensureMongoReady();
  if (!mongoose.Types.ObjectId.isValid(userId)) return null;
  const user = await UserModel.findById(userId);
  if (!user) return null;

  const currentPrefs = toAuthUser(user).preferences;
  user.set('preferences', {
    ...currentPrefs,
    ...partial,
  });
  await user.save();
  return toAuthUser(user);
}

export async function getSavedLocationsForUser(userId: string): Promise<SavedLocation[]> {
  ensureMongoReady();
  if (!mongoose.Types.ObjectId.isValid(userId)) return [];
  const docs = await SavedLocationModel.find({ userId }).sort({ createdAt: 1 });
  return docs.map((d) => ({
    id: d._id.toString(),
    userId: d.userId.toString(),
    city: d.city,
    region: d.region ?? undefined,
    country: d.country,
    latitude: d.latitude,
    longitude: d.longitude,
    timezone: d.timezone ?? undefined,
    isDefault: Boolean(d.isDefault),
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : new Date().toISOString(),
  }));
}

export async function addSavedLocation(
  userId: string,
  input: Omit<SavedLocation, 'id' | 'userId' | 'createdAt'>,
): Promise<SavedLocation> {
  ensureMongoReady();
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const existing = await SavedLocationModel.find({ userId: userObjectId });

  const duplicate = existing.find(
    (loc) =>
      Math.abs(loc.latitude - input.latitude) < 0.05 &&
      Math.abs(loc.longitude - input.longitude) < 0.05,
  );

  if (duplicate) {
    if (input.isDefault && !duplicate.isDefault) {
      await SavedLocationModel.updateMany({ userId: userObjectId }, { isDefault: false });
      duplicate.isDefault = true;
      await duplicate.save();
    }
    return {
      id: duplicate._id.toString(),
      userId,
      city: duplicate.city,
      region: duplicate.region ?? undefined,
      country: duplicate.country,
      latitude: duplicate.latitude,
      longitude: duplicate.longitude,
      timezone: duplicate.timezone ?? undefined,
      isDefault: Boolean(duplicate.isDefault),
      createdAt: duplicate.createdAt
        ? new Date(duplicate.createdAt).toISOString()
        : new Date().toISOString(),
    };
  }

  if (input.isDefault) {
    await SavedLocationModel.updateMany({ userId: userObjectId }, { isDefault: false });
  }

  const created = await SavedLocationModel.create({
    userId: userObjectId,
    city: input.city,
    region: input.region,
    country: input.country,
    latitude: input.latitude,
    longitude: input.longitude,
    timezone: input.timezone,
    isDefault: input.isDefault || existing.length === 0,
  });

  return {
    id: created._id.toString(),
    userId,
    city: created.city,
    region: created.region ?? undefined,
    country: created.country,
    latitude: created.latitude,
    longitude: created.longitude,
    timezone: created.timezone ?? undefined,
    isDefault: Boolean(created.isDefault),
    createdAt: created.createdAt
      ? new Date(created.createdAt).toISOString()
      : new Date().toISOString(),
  };
}

export async function setDefaultSavedLocation(
  userId: string,
  locationId: string,
): Promise<SavedLocation[]> {
  ensureMongoReady();
  if (!mongoose.Types.ObjectId.isValid(locationId)) {
    throw new Error('NOT_FOUND');
  }
  const target = await SavedLocationModel.findOne({ _id: locationId, userId });
  if (!target) {
    throw new Error('NOT_FOUND');
  }
  await SavedLocationModel.updateMany({ userId }, { isDefault: false });
  target.isDefault = true;
  await target.save();
  return getSavedLocationsForUser(userId);
}

export async function deleteSavedLocation(userId: string, locationId: string): Promise<boolean> {
  ensureMongoReady();
  if (!mongoose.Types.ObjectId.isValid(locationId)) return false;
  const target = await SavedLocationModel.findOneAndDelete({ _id: locationId, userId });
  if (!target) return false;

  if (target.isDefault) {
    const nextLoc = await SavedLocationModel.findOne({ userId }).sort({ createdAt: 1 });
    if (nextLoc) {
      nextLoc.isDefault = true;
      await nextLoc.save();
    }
  }
  return true;
}

export async function getNotificationsForUser(userId: string): Promise<AppNotification[]> {
  ensureMongoReady();
  if (!mongoose.Types.ObjectId.isValid(userId)) return [];
  const docs = await NotificationModel.find({ userId }).sort({ createdAt: -1 }).limit(50);
  return docs.map((d) => ({
    id: d._id.toString(),
    userId: d.userId.toString(),
    title: d.title,
    message: d.message,
    type: d.type,
    severity: d.severity,
    locationName: d.locationName,
    isRead: Boolean(d.isRead),
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : new Date().toISOString(),
  }));
}

export async function createNotificationForUser(
  userId: string,
  input: Omit<AppNotification, 'id' | 'userId' | 'isRead' | 'createdAt'>,
): Promise<AppNotification> {
  ensureMongoReady();
  const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
  const recentDup = await NotificationModel.findOne({
    userId,
    title: input.title,
    locationName: input.locationName,
    createdAt: { $gte: sixHoursAgo },
  });

  if (recentDup) {
    return {
      id: recentDup._id.toString(),
      userId,
      title: recentDup.title,
      message: recentDup.message,
      type: recentDup.type,
      severity: recentDup.severity,
      locationName: recentDup.locationName,
      isRead: Boolean(recentDup.isRead),
      createdAt: recentDup.createdAt
        ? new Date(recentDup.createdAt).toISOString()
        : new Date().toISOString(),
    };
  }

  const created = await NotificationModel.create({
    userId,
    title: input.title,
    message: input.message,
    type: input.type,
    severity: input.severity,
    locationName: input.locationName,
    isRead: false,
  });

  return {
    id: created._id.toString(),
    userId,
    title: created.title,
    message: created.message,
    type: created.type,
    severity: created.severity,
    locationName: created.locationName,
    isRead: Boolean(created.isRead),
    createdAt: created.createdAt
      ? new Date(created.createdAt).toISOString()
      : new Date().toISOString(),
  };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
): Promise<AppNotification | null> {
  ensureMongoReady();
  if (!mongoose.Types.ObjectId.isValid(notificationId)) return null;
  const updated = await NotificationModel.findOneAndUpdate(
    { _id: notificationId, userId },
    { isRead: true },
    { new: true },
  );
  if (!updated) return null;

  return {
    id: updated._id.toString(),
    userId,
    title: updated.title,
    message: updated.message,
    type: updated.type,
    severity: updated.severity,
    locationName: updated.locationName,
    isRead: Boolean(updated.isRead),
    createdAt: updated.createdAt
      ? new Date(updated.createdAt).toISOString()
      : new Date().toISOString(),
  };
}
