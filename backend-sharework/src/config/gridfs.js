import mongoose from 'mongoose';

let bucket = null;

/**
 * Returns a singleton GridFSBucket bound to the active Mongoose connection.
 * Must be called only after connectDb() has resolved.
 */
export const getGridFSBucket = () => {
  if (!bucket) {
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error('MongoDB is not connected. Cannot initialise GridFS bucket.');
    }
    bucket = new mongoose.mongo.GridFSBucket(db, { bucketName: 'uploads' });
  }
  return bucket;
};

/**
 * Clears the cached bucket instance.
 * Call this after disconnect (e.g. between test suites) so the bucket is
 * re-created against the fresh connection on the next call.
 */
export const resetGridFSBucket = () => {
  bucket = null;
};
