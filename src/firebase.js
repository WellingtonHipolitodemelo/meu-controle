import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, getReactNativePersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};
export const firebaseConfigured = Object.values(config).every(value => !!value && !value.startsWith('PREENCHER'));
let services;
export function firebaseServices() {
  if (!firebaseConfigured) throw new Error('Conecte seu projeto Firebase seguindo o guia de configuração.');
  if (services) return services;
  const app = getApps().length ? getApp() : initializeApp(config);
  let auth;
  if (Platform.OS === 'web') auth = getAuth(app);
  else {
    try { auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) }); }
    catch (error) { if (error.code !== 'auth/already-initialized') throw error; auth = getAuth(app); }
  }
  services = { auth, db: getFirestore(app) };
  return services;
}
