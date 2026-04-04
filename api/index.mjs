import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, addDoc, getDocs, query, orderBy, limit } from 'firebase/firestore';

const app = express();

// Firebase Config for Backend (Use Environment Variables in Production)
const firebaseConfig = {
    apiKey: process.env.FIREBASE_API_KEY || "AIzaSyCUBfZTQO1QpnqT9c92CyjrMHKY7scUfoQ",
    authDomain: "guidewire-83432.firebaseapp.com",
    projectId: "guidewire-83432",
    storageBucket: "guidewire-83432.firebasestorage.app",
    messagingSenderId: "480138002107",
    appId: "1:480138002107:web:9b9fe362fc056d51ccb39e"
};

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Fraud Detection System
const FRAUD_CONFIG = {
  WORKING_RADIUS_KM: 35
};

app.get('/fraud', async (req, res) => {
  try {
    const q = query(collection(db, "fraudLogs"), orderBy("time", "desc"), limit(50));
    const snap = await getDocs(q);
    const logs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/fraud', async (req, res) => {
  const { name, reason, distance, weather, activity } = req.body;
  if (!name || !reason) return res.status(400).json({ error: "Missing data" });

  try {
    const log = {
      name,
      reason,
      distance: distance || null,
      weather: weather || null,
      activity: activity || null,
      time: new Date().toISOString(),
      status: "Flagged"
    };

    await addDoc(collection(db, "fraudLogs"), log);
    console.log(`\x1b[31m[Seguroo-Fraud] PERSISTED FLAG:\x1b[0m ${name} | ${reason}`);
    res.json({ success: true, log });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/fraud/config', (req, res) => res.json(FRAUD_CONFIG));

// Simulation helper
const logNotify = (type, to, msg) => {
  const time = new Date().toLocaleTimeString();
  const border = "=".repeat(60);
  const icon = type === 'SMS' ? '📱' : '📧';

  console.log(`\n\x1b[36m${border}\x1b[0m`);
  console.log(`\x1b[33m[${time}] ${icon} INCOMING ${type} BROADCAST\x1b[0m`);
  console.log(`\x1b[32mTO:\x1b[0m ${to}`);
  console.log(`\x1b[32mMESSAGE:\x1b[0m ${msg}`);
  console.log(`\x1b[36m${border}\x1b[0m\n`);
};

app.post('/api/notify', (req, res) => {
  const { to, message, type, settings } = req.body;

  if (!to || !message) {
    return res.status(400).json({ error: 'Missing details' });
  }

  // Check user preferences (simulating backend check)
  if (type === 'SMS' && settings?.sms === false) return res.json({ status: 'ignored_by_user_pref' });
  if (type === 'EMAIL' && settings?.email === false) return res.json({ status: 'ignored_by_user_pref' });

  // Simulate Physical Delivery
  logNotify(type || 'SMS', to, message);

  res.json({
    success: true,
    gateway: 'Seguroo-Mock-Gateway-v1',
    timestamp: new Date().toISOString()
  });
});

// Export for Vercel
export default app;

if (process.env.NODE_ENV !== 'production') {
  app.listen(port, () => {
    console.log(`\x1b[35m[Seguroo-Backend]\x1b[0m Production bridge ready at http://localhost:${port}`);
  });
}
