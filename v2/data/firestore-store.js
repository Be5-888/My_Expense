import { COLLECTIONS, assertRecord, assertUserId } from "./schema.js";
import { removeTemporarySlipData } from "./backup.js";
import { fromFirestoreCollections } from "./firestore-mapping.js";

/** Firestore adapter. Every operation is scoped below users/{uid}. */
export function userCollection(db, uid, name, sdk) {
  assertUserId(uid);
  if (!Object.values(COLLECTIONS).includes(name)) throw new Error("Unknown user data collection.");
  return sdk.collection(db, "users", uid, name);
}

export async function putUserRecord(db, uid, collectionName, record, sdk) {
  const clean = removeTemporarySlipData({ entries: [record] }).entries[0];
  const safeRecord = assertRecord(clean);
  const ref = sdk.doc(userCollection(db, uid, collectionName, sdk), safeRecord.id);
  await sdk.setDoc(ref, { ...safeRecord, updatedAt: Date.now() }, { merge: true });
  return safeRecord.id;
}

export async function removeUserRecord(db, uid, collectionName, recordId, sdk) {
  assertUserId(uid);
  if (!Object.values(COLLECTIONS).includes(collectionName)) throw new Error("Unknown user data collection.");
  if (typeof recordId !== "string" || !recordId.trim()) throw new Error("Record id is required.");
  await sdk.deleteDoc(sdk.doc(db, "users", uid, collectionName, recordId));
}

export function watchUserCollection(db, uid, collectionName, onRecords, onError, sdk) {
  const ref = userCollection(db, uid, collectionName, sdk);
  return sdk.onSnapshot(ref, snapshot => onRecords(snapshot.docs.map(item => ({ ...item.data(), id: item.id }))), onError);
}

export function watchAllUserCollections(db, uid, handlers, sdk) {
  assertUserId(uid);
  const stops = Object.values(COLLECTIONS).map(name =>
    watchUserCollection(db, uid, name, records => handlers[name]?.(records), error => handlers.onError?.(error), sdk)
  );
  return () => stops.forEach(stop => stop());
}


/** Emits one normalized data object after the first snapshot from every collection. */
export function subscribeUserData(db, uid, { onData, onError = () => {} }, sdk) {
  const names = Object.values(COLLECTIONS);
  const snapshots = {};
  const ready = new Set();
  const handlers = { onError };
  for (const name of names) {
    handlers[name] = records => {
      snapshots[name] = records;
      ready.add(name);
      if (ready.size === names.length) onData(fromFirestoreCollections(snapshots));
    };
  }
  return watchAllUserCollections(db, uid, handlers, sdk);
}
