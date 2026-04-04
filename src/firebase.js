import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
    apiKey: process.env.REACT_APP_FIREBASE_API_KEY || "AIzaSyCUBfZTQO1QpnqT9c92CyjrMHKY7scUfoQ",
    authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN || "guidewire-83432.firebaseapp.com",
    projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID || "guidewire-83432",
    storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET || "guidewire-83432.firebasestorage.app",
    messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID || "480138002107",
    appId: process.env.REACT_APP_FIREBASE_APP_ID || "1:480138002107:web:9b9fe362fc056d51ccb39e",
    measurementId: process.env.REACT_APP_FIREBASE_MEASUREMENT_ID || "G-9P46FFCJKT"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
