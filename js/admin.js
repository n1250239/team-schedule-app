import { setDoc, addDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getActiveRoomId, getRoomCollection, getRoomDoc } from "./firebase.js";
import { setCookie, playSound, escapeHtml, generateRoomId } from "./utils.js";

let polls = [];
let events = [];
let calCurrentDate = new Date();
let isSavingPoll = false;

// カレンダー選択UIの状態
let isPickerOpen = false;
let pickerYear = new Date().getFullYear();
let pickerMonth = new Date().getMonth();
let tempPickedDates = []; // カレンダー内で仮選択中の日付 ['2026-12-05', ...]
let tempStartTime = '19:00';
let tempEndTime = '21:00';
let confirmedCandidates = []; // 確定済みの候補リスト [{ date: '2026-12-05', start: '19:00', end: '21:00' }]

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

export function initAdminListeners() {
    onSnapshot(getRoomCollection('polls'), (snap) => {
        polls = snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        renderPollsList();
    });

    onSnapshot(getRoomCollection('events'), (snap) => {
        events = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        renderCalendar();
    });
}

export function switchTab(tab) {
    const viewPolls = document.getElementById('view-polls-container');
    const viewCal = document.getElementById('view-calendar-container');
    const btnPolls = document.getElementById('tab-btn-polls');
    const btnCal = document.getElementById('tab-btn-calendar');

    if (tab === 'polls') {
        viewPolls.classList.remove('hidden');
        viewCal.classList.add('hidden');
        btnPolls.className = "flex-1 flex items-center justify-center lg:justify-start gap-2.5 px-3.5 py-3 rounded-xl font-bold text-xs sm:text-sm transition-all bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-md";
        btnCal.className = "flex-1 flex items-center justify-center lg:justify-start gap-2.5 px-3.5 py-3 rounded-xl font-bold text-xs sm:text-sm transition-all text-slate-400 hover:text-slate-200 hover:bg-slate-800/60";
    } else {
        viewPolls.classList.add('hidden');
        viewCal.classList.remove('hidden');
        btnCal.className = "flex-1 flex items-center justify-center lg:justify-start gap-2.5 px-3.5 py-3 rounded-xl font-bold text-xs sm:text-sm transition-all bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-md";
        btnPolls.className = "flex-1 flex items-center justify-center lg:justify-start gap-2.5 px-3.5 py-3 rounded-xl font-bold text-xs sm:text-sm transition-all text-slate-400 hover:text-slate-200 hover:bg-slate-800/60";
    }
}

export function copyAdminUrl() {
    const roomId = getActiveRoomId();
    const adminUrl = `${window.location.origin}${window.location.pathname}?room=${roomId}`;
    navigator.clipboard.writeText(adminUrl).then(() => {
        playSound('select');
        alert(`あなた専用の幹事メニューURLをコピーしました！\nブックマーク等に保存してお使いください：\n\n${adminUrl}`);
    }).catch(() => {
        prompt("以下の幹事メニューURLをコピーして保存してください：", adminUrl);
    });
}

export function createNewRoom() {
    if (!confirm('新しく別の幹事メニュー（空のルーム）を作成しますか？\n※現在の画面はURLを保存しておけばいつでも戻れます。')) return;
    const newRoom = generateRoomId();
    setCookie('trolley_admin_room', newRoom, 30);
    window.location.href = `${window.location.pathname}?room=${newRoom}`;
}

export function copyInviteUrl(pollId) {
    const roomId = getActiveRoomId();
    const baseUrl = window.location.origin + window.location.pathname;
    const shareUrl = `${baseUrl}?room=${roomId}&event=${pollId}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
        playSound('select');
        alert(`回答者用URLをコピーしました！メンバーに共有してください：\n\n${shareUrl}`);
    }).catch(() => {
        prompt("以下の回答者用URLをコピーして共有してください：", shareUrl);
    });
}

export async function deletePoll(pollId) {
    const poll = polls.find(p => p.id === pollId);
    if (!poll) return;

    if (!confirm(`「${poll.title}」を削除してもよろしいですか？\n（集まった回答データもすべて削除されます）`)) {
        return;
    }

    try {
        await deleteDoc(getRoomDoc('polls', pollId));
        playSound('select');
    } catch (err) {
        alert('削除に失敗しました: ' + err.message);
    }
}

function resolveResponderName(key, respObj) {
    if (respObj && respObj._name) return respObj._name;
    if (key.startsWith('guest_')) return key.replace('guest_', '');
    return '回答者';
}

function renderPollsList() {
    const container = document.getElementById('polls-list-wrapper');
    container.innerHTML = '';

    const activePollsCount = polls.filter(p => !p.isDetermined).length;
    document.getElementById('badge-active-polls').textContent = activePollsCount;

    if (polls.length === 0) {
        container.innerHTML = `
            <div class="bg-slate-900 rounded-3xl p-8 border border-slate-800 text-center space-y-3">
                <i data-lucide="train-front" class="w-12 h-12 text-amber-500/40 mx-auto"></i>
                <p class="text-slate-400 font-bold text-sm">現在、進行中のトロッコ日程調整はありません</p>
                <button onclick="openCreatePollModal()" class="px-4 py-2 bg-amber-500 text-slate-950 font-game rounded-xl text-xs">
                    新しい調整を作成する
                </button>
            </div>
        `;
        lucide.createIcons();
        return;
    }

    const roomId = getActiveRoomId();

    polls.forEach(poll => {
        const card = document.createElement('div');
        card.className = `bg-slate-900 rounded-3xl p-5 border ${poll.isDetermined ? 'border-slate-800 opacity-85' : 'border-amber-500/40 shadow-2xl shadow-amber-500/5'} space-y-4`;

        const candidates = poll.candidates || [];
        const responses = poll.responses || {};
        const responderKeys = Object.keys(responses);
        const responseCount = responderKeys.length;

        let maxScore = -1;
        let bestCandId = null;

        const candidateStats = candidates.map(c => {
            let oCount = 0;
            let xCount = 0;
            const oNames = [];
            const xNames = [];

            responderKeys.forEach(rKey => {
                const resp = responses[rKey];
                const rName = resolveResponderName(rKey, resp);
                if (resp[c.id] === 'O') {
                    oCount++;
                    oNames.push(rName);
                } else if (resp[c.id] === 'X') {
                    xCount++;
                    xNames.push(rName);
                }
            });
            const score = oCount * 2;
            if (score > maxScore && (oCount + xCount > 0)) {
                maxScore = score;
                bestCandId = c.id;
            }
            return { ...c, oCount, xCount, oNames, xNames, score };
        });

        const shareUrl = `${window.location.origin + window.location.pathname}?room=${roomId}&event=${poll.id}`;

        card.innerHTML = `
            <!-- カード上部ヘッダー -->
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                    <div class="flex items-center gap-2 flex-wrap">
                        ${poll.isDetermined ? 
                            '<span class="bg-slate-800 text-slate-300 text-[10px] font-black px-2 py-0.5 rounded-full">確定済み</span>' : 
                            '<span class="bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-black px-2.5 py-0.5 rounded-full">トロッコ受付中</span>'
                        }
                        <h3 class="font-game text-base sm:text-lg text-slate-100">${escapeHtml(poll.title)}</h3>
                    </div>
                    <div class="flex items-center gap-3 text-xs text-slate-400 mt-1 font-bold">
                        <span><i data-lucide="clock" class="w-3.5 h-3.5 inline"></i> 締切: ${poll.deadline}</span>
                        <span class="text-emerald-400">回答人数: ${responseCount}名</span>
                    </div>
                </div>

                ${!poll.isDetermined ? `
                    <div class="flex flex-wrap items-center gap-2">
                        <button onclick="copyInviteUrl('${poll.id}')" class="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-500/20 hover:bg-emerald-500 hover:text-slate-950 text-emerald-300 border border-emerald-500/40 font-bold rounded-xl text-xs transition-all">
                            <i data-lucide="link" class="w-3.5 h-3.5"></i>
                            <span>回答用URLコピー</span>
                        </button>
                    </div>
                ` : ''}
            </div>
            ${!poll.isDetermined ? `
                <div class="bg-slate-950/90 p-2.5 rounded-xl border border-emerald-500/30 flex items-center gap-2">
                    <span class="text-[11px] font-bold text-emerald-400 shrink-0">回答用URL:</span>
                    <input type="text" readonly value="${shareUrl}" onclick="this.select()" class="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 font-mono select-all focus:outline-none">
                    <button onclick="copyInviteUrl('${poll.id}')" class="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg text-xs shrink-0 transition-all">
                        コピー
                    </button>
                </div>
            ` : ''}
            ${poll.note ? `<p class="text-xs text-slate-300 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">${escapeHtml(poll.note)}</p>` : ''}

            <!-- トロッコ候補日 スコア集計テーブル -->
            <div class="overflow-x-auto">
                <table class="w-full text-left text-xs border-collapse">
                    <thead>
                        <tr class="text-slate-400 font-bold border-b border-slate-800 bg-slate-950/40">
                            <th class="p-2.5">候補日時 (ステージ)</th>
                            <th class="p-2.5 text-center w-16 text-emerald-400">◯ 参加</th>
                            <th class="p-2.5 text-center w-16 text-rose-400">× 不可</th>
                            <th class="p-2.5">回答メンバー内訳</th>
                            <th class="p-2.5 text-right">確定アクション</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800/60">
                        ${candidateStats.map((st, idx) => {
                            const isBest = st.id === bestCandId && !poll.isDetermined;
                            return `
                                <tr class="${isBest ? 'bg-amber-500/10 font-bold' : ''}">
                                    <td class="p-2.5 text-slate-200 font-bold">
                                        <div class="flex items-center gap-2">
                                            <span class="text-[10px] text-amber-400/80 font-game">STAGE ${idx + 1}</span>
                                            <span>${escapeHtml(st.datetime)}</span>
                                            ${isBest ? '<span class="bg-amber-500 text-slate-950 font-game text-[9px] px-1.5 py-0.5 rounded shadow">★最優秀</span>' : ''}
                                        </div>
                                    </td>
                                    <td class="p-2.5 text-center text-emerald-400 font-black text-sm">${st.oCount}</td>
                                    <td class="p-2.5 text-center text-rose-400 font-black text-sm">${st.xCount}</td>
                                    <td class="p-2.5 text-[11px] space-y-0.5">
                                        ${st.oNames.length > 0 ? `<div class="text-emerald-300">◯: ${st.oNames.map(n => escapeHtml(n)).join(', ')}</div>` : ''}
                                        ${st.xNames.length > 0 ? `<div class="text-rose-300/80">×: ${st.xNames.map(n => escapeHtml(n)).join(', ')}</div>` : ''}
                                        ${st.oNames.length === 0 && st.xNames.length === 0 ? '<span class="text-slate-600">まだ回答がありません</span>' : ''}
                                    </td>
                                    <td class="p-2.5 text-right">
                                        ${!poll.isDetermined ? `
                                            <button onclick="confirmPollWinner('${poll.id}', '${escapeHtml(st.datetime)}')" class="px-3 py-1.5 bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-400 font-bold rounded-lg text-[11px] border border-amber-500/30 transition-all">
                                                この日で確定
                                            </button>
                                        ` : '<span class="text-slate-500 text-[11px]">確定済み</span>'}
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>

            <!-- カード下部フッター -->
            <div class="pt-2 border-t border-slate-800/80 flex justify-end">
                <button onclick="deletePoll('${poll.id}')" class="text-[11px] text-rose-400 hover:text-rose-300 font-bold flex items-center gap-1 py-1 px-2 rounded-lg hover:bg-rose-500/10 transition-all">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    <span>このアンケートを削除する</span>
                </button>
            </div>
        `;
        container.appendChild(card);
    });

    lucide.createIcons();
}

export async function confirmPollWinner(pollId, chosenDatetime) {
    const poll = polls.find(p => p.id === pollId);
    if (!poll) return;

    const match = chosenDatetime.match(/\d{4}-\d{2}-\d{2}/);
    const dateStr = match ? match[0] : new Date().toISOString().split('T')[0];

    await addDoc(getRoomCollection('events'), {
        title: poll.title,
        date: dateStr,
        time: chosenDatetime.replace(dateStr, '').replace(/^\(.\)/, '').trim(),
        category: poll.category || 'event',
        memo: `トロッコ調整「${poll.title}」にて確定`,
        createdAt: new Date().toISOString()
    });

    await setDoc(getRoomDoc('polls', pollId), {
        isDetermined: true
    }, { merge: true });

    playSound('fanfare');
    alert(`「${chosenDatetime}」で日程を確定し、あなたのカレンダーに登録しました！`);
}

// === 日付フォーマットヘルパー ===
function formatFutureDate(daysAhead) {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function buildDisplayDatetime(dateVal, startVal, endVal) {
    const [y, m, d] = dateVal.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const w = WEEKDAYS[dateObj.getDay()];
    const base = `${dateVal}(${w})`;
    if (startVal && endVal) return `${base} ${startVal}〜${endVal}`;
    if (startVal) return `${base} ${startVal}〜`;
    return base;
}

function generateTimeOptions(selectedVal) {
    let html = '';
    for (let h = 8; h <= 23; h++) {
        for (const m of ['00', '30']) {
            const val = `${String(h).padStart(2, '0')}:${m}`;
            const sel = val === selectedVal ? 'selected' : '';
            html += `<option value="${val}" ${sel}>${val}</option>`;
        }
    }
    return html;
}

// === 候補日UI描画（リスト + ポップアップ式カレンダー） ===
function renderCandidatesSection() {
    const container = document.getElementById('candidates-input-container');
    if (!container) return;

    container.className = 'space-y-3';

    let pickerHtml = '';
    if (isPickerOpen) {
        const firstDay = new Date(pickerYear, pickerMonth, 1).getDay();
        const totalDays = new Date(pickerYear, pickerMonth + 1, 0).getDate();

        let dayCellsHtml = '';
        for (let i = 0; i < firstDay; i++) {
            dayCellsHtml += `<div></div>`;
        }

        for (let day = 1; day <= totalDays; day++) {
            const dateStr = `${pickerYear}-${String(pickerMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const isPicked = tempPickedDates.includes(dateStr);
            const dayOfWeek = (firstDay + day - 1) % 7;

            let textColor = 'text-slate-200';
            if (dayOfWeek === 0) textColor = 'text-rose-400';
            if (dayOfWeek === 6) textColor = 'text-blue-400';

            const btnClass = isPicked
                ? 'bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/30 scale-105'
                : `bg-slate-900 hover:bg-slate-800 ${textColor} font-bold border border-slate-800`;

            dayCellsHtml += `
                <button type="button" data-pick-date="${dateStr}" class="mini-cal-day-btn py-2 rounded-lg text-xs transition-all ${btnClass}">
                    ${day}
                </button>
            `;
        }

        pickerHtml = `
            <div class="bg-slate-950 border-2 border-amber-500/50 rounded-2xl p-3.5 space-y-3 shadow-2xl">
                <div class="flex items-center justify-between">
                    <button type="button" id="mini-cal-prev" class="p-1.5 bg-slate-900 hover:bg-slate-800 rounded-lg text-slate-300 border border-slate-800">
                        <i data-lucide="chevron-left" class="w-4 h-4"></i>
                    </button>
                    <span class="font-game text-sm text-amber-400">${pickerYear}年 ${pickerMonth + 1}月</span>
                    <button type="button" id="mini-cal-next" class="p-1.5 bg-slate-900 hover:bg-slate-800 rounded-lg text-slate-300 border border-slate-800">
                        <i data-lucide="chevron-right" class="w-4 h-4"></i>
                    </button>
                </div>

                <div class="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400 pb-1 border-b border-slate-800">
                    <div class="text-rose-400">日</div>
                    <div>月</div>
                    <div>火</div>
                    <div>水</div>
                    <div>木</div>
                    <div>金</div>
                    <div class="text-blue-400">土</div>
                </div>

                <div class="grid grid-cols-7 gap-1">
                    ${dayCellsHtml}
                </div>

                <!-- 時間帯選択 -->
                <div class="pt-2.5 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                    <span class="text-slate-300 font-bold shrink-0">時間帯:</span>
                    <div class="flex items-center gap-1.5">
                        <select id="mini-cal-start" class="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100">
                            <option value="" ${tempStartTime === '' ? 'selected' : ''}>指定なし</option>
                            ${generateTimeOptions(tempStartTime)}
                        </select>
                        <span class="text-slate-500">〜</span>
                        <select id="mini-cal-end" class="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100">
                            <option value="" ${tempEndTime === '' ? 'selected' : ''}>指定なし</option>
                            ${generateTimeOptions(tempEndTime)}
                        </select>
                    </div>
                </div>

                <!-- キャンセル / 決定ボタン -->
                <div class="pt-2 border-t border-slate-800 flex items-center justify-end gap-2">
                    <button type="button" id="mini-cal-cancel" class="px-3 py-1.5 rounded-xl border border-slate-700 text-slate-300 font-bold text-xs hover:bg-slate-800">
                        閉じる
                    </button>
                    <button type="button" id="mini-cal-confirm" class="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-game text-xs shadow">
                        決定 (${tempPickedDates.length}件)
                    </button>
                </div>
            </div>
        `;
    }

    const listHtml = confirmedCandidates.length === 0
        ? (!isPickerOpen ? `<p class="text-[11px] text-slate-500 bg-slate-950/60 border border-slate-800 rounded-xl py-3 text-center">上の「＋ 候補日時を追加」を押してカレンダーから日程を選んでください</p>` : '')
        : `<div class="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            ${confirmedCandidates.map((item, idx) => `
                <div class="flex items-center justify-between gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-amber-500/30">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="text-[10px] font-game text-amber-400 shrink-0">STAGE ${idx + 1}</span>
                        <span class="text-xs font-bold text-slate-100 truncate">${escapeHtml(buildDisplayDatetime(item.date, item.start, item.end))}</span>
                    </div>
                    <button type="button" data-remove-idx="${idx}" class="cand-remove-btn text-slate-400 hover:text-rose-400 p-1 shrink-0">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    </button>
                </div>
            `).join('')}
           </div>`;

    container.innerHTML = `${pickerHtml}${listHtml}`;

    // カレンダー内イベント登録
    if (isPickerOpen) {
        document.getElementById('mini-cal-prev')?.addEventListener('click', () => {
            pickerMonth--;
            if (pickerMonth < 0) {
                pickerMonth = 11;
                pickerYear--;
            }
            renderCandidatesSection();
        });

        document.getElementById('mini-cal-next')?.addEventListener('click', () => {
            pickerMonth++;
            if (pickerMonth > 11) {
                pickerMonth = 0;
                pickerYear++;
            }
            renderCandidatesSection();
        });

        document.getElementById('mini-cal-start')?.addEventListener('change', (e) => {
            tempStartTime = e.target.value;
        });

        document.getElementById('mini-cal-end')?.addEventListener('change', (e) => {
            tempEndTime = e.target.value;
        });

        container.querySelectorAll('.mini-cal-day-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const dStr = btn.getAttribute('data-pick-date');
                const idx = tempPickedDates.indexOf(dStr);
                if (idx >= 0) {
                    tempPickedDates.splice(idx, 1);
                } else {
                    tempPickedDates.push(dStr);
                    tempPickedDates.sort();
                }
                playSound('select');
                renderCandidatesSection();
            });
        });

        document.getElementById('mini-cal-cancel')?.addEventListener('click', () => {
            isPickerOpen = false;
            tempPickedDates = [];
            renderCandidatesSection();
        });

        document.getElementById('mini-cal-confirm')?.addEventListener('click', () => {
            if (tempPickedDates.length === 0) {
                alert('カレンダーから日付を1つ以上選択してください。');
                return;
            }
            tempPickedDates.forEach(dStr => {
                const already = confirmedCandidates.some(
                    c => c.date === dStr && c.start === tempStartTime && c.end === tempEndTime
                );
                if (!already) {
                    confirmedCandidates.push({
                        date: dStr,
                        start: tempStartTime,
                        end: tempEndTime
                    });
                }
            });
            confirmedCandidates.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
            tempPickedDates = [];
            isPickerOpen = false;
            playSound('select');
            renderCandidatesSection();
        });
    }

    // 確定済みリストの削除ボタン
    container.querySelectorAll('.cand-remove-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-remove-idx'));
            confirmedCandidates.splice(idx, 1);
            renderCandidatesSection();
        });
    });

    lucide.createIcons();
}

// === 新規作成モーダル制御 ===
export function openCreatePollModal() {
    isSavingPoll = false;
    isPickerOpen = false;
    tempPickedDates = [];
    confirmedCandidates = [];
    tempStartTime = '19:00';
    tempEndTime = '21:00';

    const form = document.getElementById('create-poll-form');
    form.reset();

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'リクエストを発行';
    }

    const now = new Date();
    pickerYear = now.getFullYear();
    pickerMonth = now.getMonth();

    document.getElementById('poll-deadline-input').value = formatFutureDate(7);

    // 「＋ 候補日時を追加」ボタンが表示されていることを保証
    const addBtn = form.querySelector('button[onclick="addCandidateRow()"]');
    if (addBtn) addBtn.classList.remove('hidden');

    renderCandidatesSection();
    document.getElementById('create-poll-modal').classList.remove('hidden');
}

export function closeCreatePollModal() {
    isSavingPoll = false;
    isPickerOpen = false;
    document.getElementById('create-poll-modal').classList.add('hidden');
}

// 「＋ 候補日時を追加」ボタンを押したときにカレンダーを開く
export function addCandidateRow() {
    if (!isPickerOpen) {
        const now = new Date();
        pickerYear = now.getFullYear();
        pickerMonth = now.getMonth();
        tempPickedDates = [];
        isPickerOpen = true;
        renderCandidatesSection();
    }
}

export async function handleSavePoll(e) {
    e.preventDefault();
    if (isSavingPoll) return;

    const title = document.getElementById('poll-title-input').value.trim();
    const deadline = document.getElementById('poll-deadline-input').value;
    const category = document.getElementById('poll-category-input').value;
    const note = document.getElementById('poll-note-input').value.trim();

    const candidates = confirmedCandidates.map((item, i) => ({
        id: `stage_${i}_${Date.now()}`,
        datetime: buildDisplayDatetime(item.date, item.start, item.end)
    }));

    if (!title || candidates.length === 0) {
        alert('イベント件名を入力し、「＋ 候補日時を追加」から候補日を1つ以上決定してください。');
        return;
    }

    const submitBtn = e.target.querySelector('button[type="submit"]');
    isSavingPoll = true;
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = '発行中...';
    }

    try {
        await addDoc(getRoomCollection('polls'), {
            title,
            deadline,
            category,
            note,
            candidates,
            responses: {},
            isDetermined: false,
            createdAt: new Date().toISOString()
        });

        closeCreatePollModal();
        playSound('fanfare');
        alert('トロッコ日程調整を作成しました！\n画面の「コピー」ボタンから回答者用URLをコピーして共有してください。');
    } catch (err) {
        alert('作成に失敗しました: ' + err.message);
    } finally {
        isSavingPoll = false;
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'リクエストを発行';
        }
    }
}

// === カレンダー描画 ===
function renderCalendar() {
    const year = calCurrentDate.getFullYear();
    const month = calCurrentDate.getMonth();
    document.getElementById('calendar-month-year-label').textContent = `${year}年 ${month + 1}月`;

    const firstDay = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const grid = document.getElementById('calendar-grid-cells');
    grid.innerHTML = '';

    for (let i = 0; i < firstDay; i++) {
        grid.appendChild(document.createElement('div'));
    }

    for (let day = 1; day <= totalDays; day++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const dayEvts = events.filter(e => e.date === dateStr);

        const cell = document.createElement('div');
        cell.className = 'min-h-[70px] p-1.5 bg-slate-950/60 rounded-xl border border-slate-800 flex flex-col justify-between';
        
        cell.innerHTML = `
            <div class="text-xs font-bold text-slate-400 mb-1">${day}</div>
            <div class="space-y-1 overflow-hidden flex-1">
                ${dayEvts.map(ev => `
                    <div class="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] p-1 rounded font-bold truncate">
                        ${escapeHtml(ev.title)}
                    </div>
                `).join('')}
            </div>
        `;
        grid.appendChild(cell);
    }
}

export function calPrevMonth() {
    calCurrentDate.setMonth(calCurrentDate.getMonth() - 1);
    renderCalendar();
}

export function calNextMonth() {
    calCurrentDate.setMonth(calCurrentDate.getMonth() + 1);
    renderCalendar();
}

export function calGoToday() {
    calCurrentDate = new Date();
    renderCalendar();
}
