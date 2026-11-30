import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, collection, doc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const appId = typeof __app_id !== 'undefined' ? __app_id : 'nepleague-schedule-app';

const firebaseConfig = {
    apiKey: "AIzaSyAjuLw6Qrr2lbPx4sa3635zPER77WgOw0g",
    authDomain: "team-schedule-app-31349.firebaseapp.com",
    projectId: "team-schedule-app-31349",
    storageBucket: "team-schedule-app-31349.firebasestorage.app",
    messagingSenderId: "321655852484",
    appId: "1:321655852484:web:71be665a445151533de891",
    measurementId: "G-MXZLJ06HLR"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

let activeRoomId = 'default_room';

export function setActiveRoomId(roomId) {
    activeRoomId = roomId;
}

export function getActiveRoomId() {
    return activeRoomId;
}

export function getRoomCollection(colName) {
    return collection(db, 'artifacts', appId, 'public', 'data', 'rooms', activeRoomId, colName);
}

export function getRoomDoc(colName, docId) {
    return doc(db, 'artifacts', appId, 'public', 'data', 'rooms', activeRoomId, colName, docId);
}
