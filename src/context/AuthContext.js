import { createContext, useContext, useState, useEffect } from "react";
import { db } from "../firebase";
import { collection, query, where, getDocs, addDoc, doc, getDoc } from "firebase/firestore";

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [worker, setWorker] = useState(null);
  const [adminToken, setAdminToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("token"); // using doc ID as token
    const role = localStorage.getItem("role");

    const fetchSession = async () => {
      try {
        if (token && role === "worker") {
          const docRef = doc(db, "workers", token);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setWorker({ _id: docSnap.id, ...docSnap.data() });
          }
        } else if (token && role === "admin") {
          setAdminToken(token);
        }
      } catch (err) {
        console.error("Session restore failed", err);
      } finally {
        setLoading(false);
      }
    };

    fetchSession();
  }, []);

  const login = async (email, password) => {
    const q = query(collection(db, "workers"), where("email", "==", email), where("password", "==", password));
    const snapshot = await getDocs(q);
    if (snapshot.empty) throw new Error("Invalid credentials");
    
    const userDoc = snapshot.docs[0];
    const userData = { _id: userDoc.id, ...userDoc.data() };
    
    localStorage.setItem("token", userDoc.id);
    localStorage.setItem("role", "worker");
    setWorker(userData);
    return userData;
  };

  const register = async (data) => {
    const q = query(collection(db, "workers"), where("email", "==", data.email));
    const exists = await getDocs(q);
    if (!exists.empty) throw new Error("Email already exists");

    let risk = 3;
    if (data.jobType === "Delivery Partner" || data.jobType === "Cab Driver") risk = 8;
    if (data.jobType === "Construction Worker") risk = 7;
    
    // Smart Zone Logic: Urban selection increases base risk by 20%
    const isUrban = data.zone === "Urban";
    const zoneMultiplier = isUrban ? 1.2 : 1.0;
    const finalRiskScore = Math.min(10, Math.round(risk * zoneMultiplier * 10) / 10);
    const finalRiskLevel = finalRiskScore >= 7 ? "High" : finalRiskScore >= 5 ? "Medium" : "Low";
    
    const workerData = {
        ...data,
        activePlan: "None",
        total_earnings: 0,
        orders_completed: 0,
        totalClaims: 0,
        totalPayout: 0,
        jobRisk: risk,
        cityTraffic: Math.floor(Math.random() * 5) + 3,
        weatherRisk: Math.floor(Math.random() * 4) + 1,
        riskScore: finalRiskScore,
        riskLevel: finalRiskLevel,
        premiumAmount: Math.round(finalRiskScore * 50 + 100),
        notificationSettings: { sms: true, push: true, email: true },
        notifications: [{
            id: Date.now(),
            text: "Welcome to Seguroo! Your account is now protected.",
            type: "alert",
            category: "system",
            read: false,
            date: new Date().toISOString()
        }]
    };

    const docRef = await addDoc(collection(db, "workers"), workerData);
    const finalWorker = { _id: docRef.id, ...workerData };
    
    localStorage.setItem("token", docRef.id);
    localStorage.setItem("role", "worker");
    setWorker(finalWorker);
    return finalWorker;
  };

  const resetPassword = async (email, newPassword) => {
    const firebase = await import("firebase/firestore");
    const q = query(collection(db, "workers"), where("email", "==", email));
    const snapshot = await getDocs(q);
    if (snapshot.empty) throw new Error("Email not found");
    const userDoc = snapshot.docs[0];
    await firebase.updateDoc(doc(db, "workers", userDoc.id), { password: newPassword });
    return true;
  };

  const adminLogin = async (email, password) => {
    // For now, hardcode logiclegends until admin collection is desired
    if (email === "logiclegends@gmail.com" && password === "logiclegends123") {
        const fakeToken = "firebase-admin-token";
        localStorage.setItem("token", fakeToken);
        localStorage.setItem("role", "admin");
        setAdminToken(fakeToken);
        return { token: fakeToken };
    }
    throw new Error("Invalid admin credentials");
  };

  const logout = () => {
    localStorage.clear();
    setWorker(null);
    setAdminToken(null);
  };

  const refreshWorker = async () => {
    const token = localStorage.getItem("token");
    if (!token) return;
    const docRef = doc(db, "workers", token);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
        const u = { _id: docSnap.id, ...docSnap.data() };
        setWorker(u);
        return u;
    }
  };

  return (
    <AuthContext.Provider value={{ worker, setWorker, adminToken, loading, login, register, adminLogin, resetPassword, logout, refreshWorker }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
