import { signInAnonymously, signInWithCustomToken, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { auth, setActiveRoomId } from "./firebase.js";
import { setCookie, getCookie, toggleSound, updateSoundButtonUI, generateRoomId } from "./utils.js";
import { setTrolleyDirection, chooseTrolleyOption, confirmCurrentDirection, closeTrolleyGameModal } from "./game.js";
import { 
    initAdminListeners, switchTab, copyAdminUrl, createNewRoom, copyInviteUrl, deletePoll, 
    confirmPollWinner, openCreatePollModal, closeCreatePollModal, addCandidateRow, handleSavePoll,
    calPrevMonth, calNextMonth, calGoToday 
} from "./admin.js";
import { loadGuestEvent, startGuestTrolleyGame } from "./guest.js";

// HTMLのonclick属性から呼び出せるようにwindowへ登録
window.toggleSound = toggleSound;
window.switchTab = switchTab;
window.copyAdminUrl = copyAdminUrl;
window.createNewRoom = createNewRoom;
window.copyInviteUrl = copyInviteUrl;
window.deletePoll = deletePoll;
window.confirmPollWinner = confirmPollWinner;
window.openCreatePollModal = openCreatePollModal;
window.closeCreatePollModal = closeCreatePollModal;
window.addCandidateRow = addCandidateRow;
window.handleSavePoll = handleSavePoll;
window.calPrevMonth = calPrevMonth;
window.calNextMonth = calNextMonth;
window.calGoToday = calGoToday;
window.startGuestTrolleyGame = startGuestTrolleyGame;
window.chooseTrolleyOption = chooseTrolleyOption;
window.closeTrolleyGameModal = closeTrolleyGameModal;

// URLパラメータ判定
const urlParams = new URLSearchParams(window.location.search);
let roomParam = urlParams.get("room");
const eventParam = urlParams.get("event");

const isGuestMode = !!eventParam;
const isAdminMode = !isGuestMode;

// 幹事モード時のルームID解決
if (isAdminMode) {
    if (!roomParam) {
        const savedRoom = getCookie('trolley_admin_room');
        roomParam = savedRoom ? savedRoom : generateRoomId();
        const newUrl = `${window.location.pathname}?room=${roomParam}`;
        window.history.replaceState({}, '', newUrl);
    }
    setCookie('trolley_admin_room', roomParam, 30);
}

const activeRoomId = roomParam || 'default_room';
setActiveRoomId(activeRoomId);

// 初期画面切り替え
if (isAdminMode) {
    document.getElementById('admin-header').classList.remove('hidden');
    document.getElementById('admin-main').classList.remove('hidden');
    document.getElementById('room-id-badge').textContent = activeRoomId;
    document.getElementById('admin-room-url-input').value = window.location.origin + window.location.pathname + `?room=${activeRoomId}`;
    updateSoundButtonUI();
} else if (isGuestMode) {
    document.getElementById('guest-view-container').classList.remove('hidden');
    const savedGuestName = getCookie('trolley_guest_name');
    if (savedGuestName) {
        document.getElementById('guest-name-input').value = savedGuestName;
    }
}
lucide.createIcons();

// アプリ起動・認証
async function initApp() {
    try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
            await signInWithCustomToken(auth, __initial_auth_token);
        } else {
            await signInAnonymously(auth);
        }
    } catch (err) {
        await signInAnonymously(auth);
    }

    onAuthStateChanged(auth, async (user) => {
        if (!user) return;

        if (isAdminMode) {
            initAdminListeners();
        } else if (isGuestMode) {
            await loadGuestEvent(eventParam);
        }
    });

    // キーボード操作（トロッコ用）
    window.addEventListener('keydown', (e) => {
        const modal = document.getElementById('trolley-game-modal');
        if (modal.classList.contains('hidden')) return;

        if (e.key === 'ArrowLeft') {
            setTrolleyDirection('O');
        } else if (e.key === 'ArrowRight') {
            setTrolleyDirection('X');
        } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            confirmCurrentDirection();
        }
    });
}

initApp();
