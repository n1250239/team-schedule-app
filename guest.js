import { getDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getRoomDoc } from "./firebase.js";
import { setCookie } from "./utils.js";
import { startTrolleyGame } from "./game.js";

let guestTargetPoll = null;

export async function loadGuestEvent(pollId) {
    const loadingEl = document.getElementById('guest-loading');
    const errorEl = document.getElementById('guest-error');
    const nameStepEl = document.getElementById('guest-step-name');

    try {
        const docRef = getRoomDoc('polls', pollId);
        const docSnap = await getDoc(docRef);

        loadingEl.classList.add('hidden');

        if (!docSnap.exists()) {
            errorEl.classList.remove('hidden');
            lucide.createIcons();
            return;
        }

        const pollData = { id: docSnap.id, ...docSnap.data() };
        if (pollData.isDetermined) {
            document.getElementById('guest-error-title').textContent = 'この日程調整は終了しました';
            document.getElementById('guest-error-desc').textContent = '幹事によってすでに日程が確定されています。';
            errorEl.classList.remove('hidden');
            lucide.createIcons();
            return;
        }

        guestTargetPoll = pollData;
        document.getElementById('guest-poll-title').textContent = pollData.title;
        document.getElementById('guest-poll-deadline').textContent = pollData.deadline;
        if (pollData.note) {
            const noteEl = document.getElementById('guest-poll-note');
            noteEl.textContent = pollData.note;
            noteEl.classList.remove('hidden');
        }

        nameStepEl.classList.remove('hidden');
        lucide.createIcons();
    } catch (err) {
        loadingEl.classList.add('hidden');
        errorEl.classList.remove('hidden');
    }
}

export function startGuestTrolleyGame(e) {
    e.preventDefault();
    const nameInput = document.getElementById('guest-name-input').value.trim();
    if (!nameInput || !guestTargetPoll) return;

    setCookie('trolley_guest_name', nameInput, 90);
    startTrolleyGame(guestTargetPoll, nameInput, true);
}
