import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const email = process.env.DEMO_ADMIN_EMAIL ?? "demo-admin@example.com";
const password = process.env.DEMO_ADMIN_PASSWORD ?? "DemoAdmin123!";
const projectId = process.env.FIREBASE_PROJECT_ID ?? "demo-firebase-project";
const databaseURL =
  process.env.FIREBASE_DATABASE_URL ??
  "http://127.0.0.1:9000?ns=demo-firebase-project";

if ((process.env.FIREBASE_USE_EMULATORS ?? "true") === "true") {
  process.env.FIRESTORE_EMULATOR_HOST =
    process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080";
  process.env.FIREBASE_DATABASE_EMULATOR_HOST =
    process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? "127.0.0.1:9000";
  process.env.FIREBASE_AUTH_EMULATOR_HOST =
    process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "127.0.0.1:9099";
}

async function main() {
  if (!getApps().length) {
    initializeApp({
      projectId,
      databaseURL,
    });
  }

  const auth = getAuth();
  let user;

  try {
    user = await auth.getUserByEmail(email);
    await auth.updateUser(user.uid, {
      password,
      emailVerified: true,
    });
  } catch {
    user = await auth.createUser({
      email,
      password,
      emailVerified: true,
      displayName: "Demo Admin",
    });
  }

  await auth.setCustomUserClaims(user.uid, {
    role: "super_admin",
  });

  const createdAt = new Date().toISOString();
  await getFirestore().collection("admins").doc(user.uid).set(
    {
      uid: user.uid,
      email,
      role: "super_admin",
      operatorId: null,
      status: "active",
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
    },
    { merge: true },
  );

  console.log(`Admin setup complete for ${email}`);
  console.log(`UID: ${user.uid}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

