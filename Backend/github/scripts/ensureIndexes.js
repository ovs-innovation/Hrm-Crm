import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import GhSettings from '../models/GhSettings.js';
import GhRepo from '../models/GhRepo.js';
import GhActivity from '../models/GhActivity.js';
import GhItem from '../models/GhItem.js';
import GhSyncLog from '../models/GhSyncLog.js';
import GhNotice from '../models/GhNotice.js';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.join(backendDir, '.env') });
const uri = process.env.MONGO_URI;
if (!uri) {
  console.error('MONGO_URI is not set');
  process.exit(1);
}
await mongoose.connect(uri);
await Promise.all([
  GhSettings.syncIndexes(),
  GhRepo.syncIndexes(),
  GhActivity.syncIndexes(),
  GhItem.syncIndexes(),
  GhSyncLog.syncIndexes(),
  GhNotice.syncIndexes(),
]);
console.log('GitHub engineering indexes are in place');
await mongoose.disconnect();
