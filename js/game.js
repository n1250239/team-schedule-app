import { setDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getRoomDoc } from "./firebase.js";
import { playSound, escapeHtml } from "./utils.js";

let currentGamePoll = null;
let currentGameResponderName = null;
let currentGameResponderKey = null;
let currentStageIndex = 0;
let gameAnswers = {};
let currentDirection = 'O';
let isGuestModeFlag = false;

export function startTrolleyGame(poll, responderName, isGuest) {
    currentGamePoll = poll;
    currentGameResponderName = responderName;
    currentGameResponderKey = `guest_${responderName}`;
    currentStageIndex = 0;
    gameAnswers = {};
    isGuestModeFlag = isGuest;

    document.getElementById('trolley-responder-name').textContent = `回答者: ${responderName}`;
    document.getElementById('trolley-game-modal').classList.remove('hidden');

    renderTrolleyStage();
    playSound('steer');
}

function renderTrolleyStage() {
    const candidates = currentGamePoll.candidates || [];
    if (currentStageIndex >= candidates.length) {
        finishTrolleyGame();
        return;
    }

    const cand = candidates[currentStageIndex];
    document.getElementById('trolley-stage-badge').textContent = `STAGE ${currentStageIndex + 1} / ${candidates.length}`;
    document.getElementById('trolley-candidate-title').textContent = cand.datetime;

    const dotsContainer = document.getElementById('trolley-progress-dots');
    dotsContainer.innerHTML = candidates.map((_, i) => `
        <div class="w-3 h-3 rounded-full border border-amber-500/50 ${i === currentStageIndex ? 'bg-amber-400 animate-ping' : i < currentStageIndex ? 'bg-amber-500' : 'bg-slate-800'}"></div>
    `).join('');

    setTrolleyDirection('O');
}

export function setTrolleyDirection(dir) {
    currentDirection = dir;
    const cart = document.getElementById('trolley-cart');
    const dirText = document.getElementById('trolley-direction-text');
    const signLeft = document.getElementById('sign-left');
    const signRight = document.getElementById('sign-right');

    if (dir === 'O') {
        cart.style.transform = 'translateX(-60px)';
        dirText.textContent = '左 (◯ 行ける) へ傾き中';
        signLeft.classList.add('glow-green', 'scale-105');
        signRight.classList.remove('glow-red', 'scale-105');
    } else {
        cart.style.transform = 'translateX(60px)';
        dirText.textContent = '右 (× 不可) へ傾き中';
        signRight.classList.add('glow-red', 'scale-105');
        signLeft.classList.remove('glow-green', 'scale-105');
    }

    playSound('steer');
}

export function chooseTrolleyOption(dir) {
    playSound('select');
    const cand = currentGamePoll.candidates[currentStageIndex];
    gameAnswers[cand.id] = dir;

    currentStageIndex++;
    renderTrolleyStage();
}

export function confirmCurrentDirection() {
    chooseTrolleyOption(currentDirection);
}

async function finishTrolleyGame() {
    if (!currentGamePoll || !currentGameResponderKey) return;

    const payload = {
        ...gameAnswers,
        _name: currentGameResponderName
    };

    const existingResponses = currentGamePoll.responses || {};
    const updatedResponses = {
        ...existingResponses,
        [currentGameResponderKey]: payload
    };

    await setDoc(getRoomDoc('polls', currentGamePoll.id), {
        responses: updatedResponses
    }, { merge: true });

    playSound('fanfare');
    closeTrolleyGameModal();

    if (isGuestModeFlag) {
        document.getElementById('guest-step-name').classList.add('hidden');
        document.getElementById('guest-result-name').textContent = currentGameResponderName;

        const resultListEl = document.getElementById('guest-result-list');
        resultListEl.innerHTML = (currentGamePoll.candidates || []).map(c => {
            const ans = gameAnswers[c.id];
            const badge = ans === 'O' 
                ? '<span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-black">◯ 参加可能</span>'
                : '<span class="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 font-black">× 不可</span>';
            return `
                <div class="flex items-center justify-between p-2 rounded-xl bg-slate-900 border border-slate-800">
                    <span class="font-bold text-slate-200">${escapeHtml(c.datetime)}</span>
                    ${badge}
                </div>
            `;
        }).join('');

        document.getElementById('guest-step-result').classList.remove('hidden');
        lucide.createIcons();
    }
}

export function closeTrolleyGameModal() {
    document.getElementById('trolley-game-modal').classList.add('hidden');
}
