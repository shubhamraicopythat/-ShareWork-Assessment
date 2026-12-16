export const describeMongoTarget = (uri, nodeEnv) => {
  if (typeof uri !== 'string' || uri.length === 0) {
    throw new Error('MONGODB_URI is missing.');
  }

  const normalized = uri.startsWith('mongodb+srv://')
    ? `https://${uri.slice('mongodb+srv://'.length)}`
    : uri.startsWith('mongodb://')
      ? `https://${uri.slice('mongodb://'.length)}`
      : null;
  if (!normalized) {
    throw new Error('MONGODB_URI must be a mongodb URI.');
  }

  let url;
  try {
    url = new URL(normalized);
  } catch {
    throw new Error('MONGODB_URI could not be parsed.');
  }

  const host = url.hostname;
  const atlas = host.endsWith('.mongodb.net') || host.endsWith('.mongodb.com');
  const local = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  const databaseName = decodeURIComponent((url.pathname.replace(/^\//, '').split('/')[0] || ''));

  return {
    nodeEnv,
    targetClass: atlas ? 'atlas' : local ? 'local' : 'other',
    databaseName,
  };
};

export const assertMigrationTargetAllowed = (description) => {
  if (description.nodeEnv === 'production') {
    throw new Error('Refusing phone migration while NODE_ENV=production.');
  }
  if (description.targetClass === 'atlas') {
    throw new Error('Refusing phone migration against Atlas. Restore a copy on localhost first.');
  }
  if (description.targetClass !== 'local') {
    throw new Error('Refusing phone migration against a non-local database.');
  }
  if (!description.databaseName) {
    throw new Error('Refusing phone migration because the database name is missing.');
  }
};
