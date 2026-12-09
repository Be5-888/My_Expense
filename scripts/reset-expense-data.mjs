/**
 * My Expenses v2 — controlled Firestore expense-data reset.
 *
 * Run in Google Cloud Shell after selecting project my-expenses-tarr:
 *   npm install firebase-admin
 *   node scripts/reset-expense-data.mjs                 # dry run (default)
 *   node scripts/reset-expense-data.mjs --execute       # destructive
 *
 * Deletes ONLY the known legacy expense subcollections:
 *   users/{uid}/previewData/**
 *   users/{uid}/appData/**
 *
 * Preserves users/{uid} parent documents, Firebase Authentication accounts,
 * all other collections, and Firebase Storage.
 */
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const PROJECT_ID = "my-expenses-tarr";
const TARGET_SUBCOLLECTIONS = ["previewData", "appData"];
const execute = process.argv.includes("--execute");

initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
const db = getFirestore();
const users = await db.collection("users").get();

console.log(`Project: ${PROJECT_ID}`);
console.log(`Mode: ${execute ? "EXECUTE — PERMANENT DELETE" : "DRY RUN — NO DATA WILL BE CHANGED"}`);
console.log(`User documents found: ${users.size}`);

let targets = 0;
for (const user of users.docs) {
  for (const name of TARGET_SUBCOLLECTIONS) {
    const collectionRef = user.ref.collection(name);
    const snapshot = await collectionRef.get();
    if (snapshot.empty) continue;
    targets++;
    console.log(`Found ${snapshot.size} top-level document(s): ${collectionRef.path}`);
    if (execute) {
      await db.recursiveDelete(collectionRef);
      console.log(`Deleted recursively: ${collectionRef.path}`);
    }
  }
}

console.log(`Matching subcollections found: ${targets}`);
if (!execute) {
  console.log("Dry run complete. Review the paths above, then rerun with --execute to delete.");
} else {
  console.log("Reset complete. Firebase Authentication users and users/{uid} parent documents were not deleted.");
}
