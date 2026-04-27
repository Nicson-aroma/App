import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, type Functions } from "firebase/functions";
import { connectDatabaseEmulator, getDatabase, type Database } from "firebase/database";
import { firebaseWebEnv } from "./env";

let initialized = false;
let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let firestoreInstance: Firestore | null = null;
let databaseInstance: Database | null = null;
let functionsInstance: Functions | null = null;

function ensureFirebaseClient() {
  if (initialized && appInstance && authInstance && firestoreInstance && databaseInstance && functionsInstance) {
    return {
      app: appInstance,
      auth: authInstance,
      firestore: firestoreInstance,
      database: databaseInstance,
      functions: functionsInstance,
    };
  }

  const app =
    getApps()[0] ??
    initializeApp({
      apiKey: firebaseWebEnv.apiKey,
      authDomain: firebaseWebEnv.authDomain,
      projectId: firebaseWebEnv.projectId,
      storageBucket: firebaseWebEnv.storageBucket,
      messagingSenderId: firebaseWebEnv.messagingSenderId,
      appId: firebaseWebEnv.appId,
      databaseURL: firebaseWebEnv.databaseURL,
    });

  const auth = getAuth(app);
  const firestore = getFirestore(app);
  const database = getDatabase(app);
  const functions = getFunctions(app, firebaseWebEnv.functionsRegion);

  if (firebaseWebEnv.useEmulators && typeof window !== "undefined") {
    try {
      connectAuthEmulator(auth, "http://127.0.0.1:9099", {
        disableWarnings: true,
      });
    } catch {}
    try {
      connectFirestoreEmulator(firestore, "127.0.0.1", 8081);
    } catch {}
    try {
      connectDatabaseEmulator(database, "127.0.0.1", 9000);
    } catch {}
    try {
      connectFunctionsEmulator(functions, "127.0.0.1", 5003);
    } catch {}
  }

  initialized = true;
  appInstance = app;
  authInstance = auth;
  firestoreInstance = firestore;
  databaseInstance = database;
  functionsInstance = functions;

  return {
    app,
    auth,
    firestore,
    database,
    functions,
  };
}

export function getClientAuth() {
  return ensureFirebaseClient().auth;
}

export function getClientFirestore() {
  return ensureFirebaseClient().firestore;
}

export function getClientDatabase() {
  return ensureFirebaseClient().database;
}

export function getClientFunctions() {
  return ensureFirebaseClient().functions;
}
