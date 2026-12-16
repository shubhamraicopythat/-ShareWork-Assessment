// Snapshot the process environment before dotenv loads .env.
// Import this module before ../config/env.js.

export const invocationEnv = Object.freeze({
  mongodbUri: process.env.MONGODB_URI || '',
  nodeEnv: process.env.NODE_ENV || '',
});

export const assertExplicitLocalInvocation = () => {
  if (!invocationEnv.nodeEnv) {
    throw new Error('Refusing to run. Set NODE_ENV=development in the environment before the command. The .env value is not used.');
  }
  if (!invocationEnv.mongodbUri) {
    throw new Error('Refusing to run. Set MONGODB_URI in the environment to a local database. The configured .env URI is not used.');
  }
};
