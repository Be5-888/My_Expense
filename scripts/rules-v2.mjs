import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import assert from "node:assert/strict";

const testEnv = await initializeTestEnvironment({
  projectId: "demo-my-expenses-rules",
  firestore: { rules: readFileSync("firestore.rules", "utf8") }
});

try {
  const alice = testEnv.authenticatedContext("uid-alice").firestore();
  const bob = testEnv.authenticatedContext("uid-bob").firestore();
  const anonymous = testEnv.unauthenticatedContext().firestore();

  const aliceExpense = doc(alice, "users", "uid-alice", "expenses", "expense-1");
  const bobExpense = doc(bob, "users", "uid-bob", "expenses", "expense-2");
  const alicePathAsBob = doc(bob, "users", "uid-alice", "expenses", "expense-1");
  const bobPathAsAlice = doc(alice, "users", "uid-bob", "expenses", "expense-2");
  const alicePathAnonymous = doc(anonymous, "users", "uid-alice", "expenses", "expense-1");

  await assertSucceeds(setDoc(aliceExpense, { id: "expense-1", amount: 100 }));
  await assertSucceeds(getDoc(aliceExpense));
  await assertSucceeds(setDoc(bobExpense, { id: "expense-2", amount: 200 }));

  await assertFails(getDoc(alicePathAsBob), "Bob must not read Alice's data");
  await assertFails(setDoc(alicePathAsBob, { id: "intrusion" }), "Bob must not write Alice's data");
  await assertFails(getDoc(bobPathAsAlice), "Alice must not read Bob's data");
  await assertFails(getDoc(alicePathAnonymous), "Anonymous users must not read private data");

  const aliceAfter = await getDoc(aliceExpense);
  assert.equal(aliceAfter.data().amount, 100);
  console.log("Firestore rules emulator passed: owner read/write allowed; cross-user and anonymous access denied.");
} finally {
  await testEnv.cleanup();
}
