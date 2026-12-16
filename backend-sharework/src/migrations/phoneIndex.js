import { summarizePhoneValues } from '../validations/phoneShapes.js';

export const PHONE_INDEX_NAME = 'phone_unique_present';

export const phonePartialFilter = Object.freeze({
  phone: { $type: 'string', $gt: '' },
});

export const phoneIndexOptions = Object.freeze({
  unique: true,
  name: PHONE_INDEX_NAME,
  partialFilterExpression: phonePartialFilter,
});

const filterFields = (index) => index?.partialFilterExpression?.phone;
const singlePhoneKey = (index) => index?.key?.phone === 1 && Object.keys(index.key).length === 1;

const isDesired = (index) =>
  index?.name === PHONE_INDEX_NAME &&
  index.unique === true &&
  singlePhoneKey(index) &&
  !index.sparse &&
  filterFields(index)?.$type === 'string' &&
  filterFields(index)?.$gt === '' &&
  Object.keys(filterFields(index)).length === 2 &&
  Object.keys(index.partialFilterExpression).length === 1;

const isOldTypeOnly = (index) =>
  index?.name === PHONE_INDEX_NAME &&
  index.unique === true &&
  singlePhoneKey(index) &&
  !index.sparse &&
  filterFields(index)?.$type === 'string' &&
  filterFields(index)?.$gt === undefined &&
  Object.keys(filterFields(index)).length === 1 &&
  Object.keys(index.partialFilterExpression).length === 1;

const isLegacyUnique = (index) =>
  singlePhoneKey(index) && index.unique === true && !index.partialFilterExpression && !index.sparse;

const mentionsPhone = (index) => index?.key && Object.prototype.hasOwnProperty.call(index.key, 'phone');

const countExactDuplicates = (phones) => {
  const counts = new Map();
  for (const phone of phones) {
    counts.set(phone, (counts.get(phone) || 0) + 1);
  }
  return [...counts.values()].filter((count) => count > 1).length;
};

export const planPhoneIndexMigration = async (collection) => {
  const indexes = await collection.indexes();
  const phoneIndexes = indexes.filter(mentionsPhone);
  const unexpected = phoneIndexes.filter(
    (index) => !isDesired(index) && !isOldTypeOnly(index) && !isLegacyUnique(index),
  );
  const presentDocs = await collection
    .find({ phone: { $type: 'string', $gt: '' } })
    .project({ phone: 1, _id: 0 })
    .toArray();
  const phones = presentDocs.map((doc) => doc.phone);
  const summary = summarizePhoneValues(phones);
  const [missing, nullCount, emptyString, whitespaceOnly, nonString] = await Promise.all([
    collection.countDocuments({ phone: { $exists: false } }),
    collection.countDocuments({ phone: { $type: 'null' } }),
    collection.countDocuments({ phone: '' }),
    collection.countDocuments({ phone: /^\s+$/ }),
    collection.countDocuments({
      $and: [{ phone: { $exists: true } }, { phone: { $ne: null } }, { phone: { $not: { $type: 'string' } } }],
    }),
  ]);

  const blockers = [];
  if (countExactDuplicates(phones) > 0) blockers.push('exact-duplicate-phones');
  if (summary.normalizedCollisionGroups > 0) blockers.push('normalized-phone-collisions');
  if (nonString > 0) blockers.push('non-string-phones');
  if (whitespaceOnly > 0) blockers.push('whitespace-only-phones');
  if (unexpected.length > 0) blockers.push('unexpected-phone-index');

  return {
    legacyNames: phoneIndexes.filter(isLegacyUnique).map((index) => index.name),
    hasMatchingPartial: phoneIndexes.some(isDesired),
    hasOldTypeOnly: phoneIndexes.some(isOldTypeOnly),
    unexpectedNames: unexpected.map((index) => index.name),
    duplicateCount: countExactDuplicates(phones),
    normalizedCollisionGroups: summary.normalizedCollisionGroups,
    normalizedCollisionDocuments: summary.normalizedCollisionDocuments,
    unparseable: summary.unparseable,
    shapes: summary.shapes,
    missing,
    nullCount,
    emptyString,
    whitespaceOnly,
    nonString,
    blockers,
    safeToApply: blockers.length === 0,
  };
};

const createDesiredIndex = (collection, name = PHONE_INDEX_NAME) =>
  collection.createIndex(
    { phone: 1 },
    {
      unique: true,
      name,
      partialFilterExpression: { phone: { $type: 'string', $gt: '' } },
    },
  );

export const applyPhoneIndexMigration = async (collection) => {
  const plan = await planPhoneIndexMigration(collection);
  if (!plan.safeToApply) {
    throw new Error(`Phone index migration aborted: ${plan.blockers.join(', ')}`);
  }

  const legacyNames = [...plan.legacyNames];
  if (!plan.hasMatchingPartial && plan.hasOldTypeOnly && legacyNames.length === 0) {
    const absent = plan.missing + plan.nullCount;
    if (absent > 1 || plan.emptyString > 1) {
      throw new Error('Phone index migration aborted: replacing the partial index needs the legacy unique index, and the collection already has more than one absent phone.');
    }
    await collection.createIndex({ phone: 1 }, { unique: true, name: 'phone_1' });
    legacyNames.push('phone_1');
  }

  if (!plan.hasMatchingPartial && plan.hasOldTypeOnly) {
    await collection.dropIndex(PHONE_INDEX_NAME);
    await createDesiredIndex(collection);
  } else if (!plan.hasMatchingPartial) {
    await createDesiredIndex(collection);
  }

  const created = (await collection.indexes()).find(isDesired);
  if (!created) {
    throw new Error('Desired phone index was not created. Legacy unique indexes were not dropped.');
  }

  for (const name of legacyNames) {
    const stillThere = (await collection.indexes()).some((index) => index.name === name);
    if (stillThere) await collection.dropIndex(name);
  }

  const after = await planPhoneIndexMigration(collection);
  if (!after.hasMatchingPartial || after.legacyNames.length > 0 || after.hasOldTypeOnly) {
    throw new Error('Phone index verification failed after migration.');
  }
  return after;
};
