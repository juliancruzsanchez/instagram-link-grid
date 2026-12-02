"use client";

import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

export interface FirebasePublicConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
}

/**
 * The public Firebase config is passed in from the server instead of being read
 * from NEXT_PUBLIC_* in the browser: Next does not reliably inline those
 * variables into the client bundle, and a missing API key would take the whole
 * admin page down.
 */
export function firebaseIsConfigured(config: FirebasePublicConfig): boolean {
  return Boolean(config.apiKey && config.projectId);
}

export function firebaseAuth(config: FirebasePublicConfig) {
  try {
    const app =
      getApps().length
        ? getApp()
        : initializeApp({
            apiKey: config.apiKey,
            authDomain: config.authDomain,
            projectId: config.projectId,
          });
    return getAuth(app);
  } catch {
    return null;
  }
}