/* ──────────────────────────────────────────────────────────
   Hlasový deník úkolů — app.js
   ────────────────────────────────────────────────────────── */

// ── Recurring defaults (bump version to reset users to new schedule) ──
const RECURRING_VERSION = 6;

// 0=Ne, 1=Po, 2=Út, 3=St, 4=Čt, 5=Pá, 6=So
const DEFAULT_RECURRING = [
    { text: 'Redakce – článek 1',  days: [1, 2, 3, 4, 5], intervalDays: null, startDate: null, monthDay: null, reminder: null },
    { text: 'Redakce – článek 2',  days: [1, 2, 3, 4, 5], intervalDays: null, startDate: null, monthDay: null, reminder: null },
    { text: 'Reddit',              days: [1, 3, 5],       intervalDays: null, startDate: null, monthDay: null, reminder: null },
    { text: 'Nadace',              days: [1, 2, 3, 4, 5], intervalDays: null, startDate: null, monthDay: null, reminder: null },
    { text: 'Článek na Energy',    days: [3],             intervalDays: null, startDate: null, monthDay: null, reminder: null },
    { text: 'Článek na Petrika',   days: [3],             intervalDays: null, startDate: null, monthDay: null, reminder: null },
    { text: 'Článek na můj web',   days: null,            intervalDays: 14,   startDate: '2027-01-17', monthDay: null, reminder: null },
    { text: 'Měsíčník',            days: null,            intervalDays: null, startDate: null, monthDay: 7,    reminder: null },
    { text: 'Kontrola úkolů',      days: [1, 2, 3, 4, 5], intervalDays: null, startDate: null, monthDay: null, reminder: '11:45' },
    { text: 'Zápis hodin',         days: [1, 2, 3, 4, 5], intervalDays: null, startDate: null, monthDay: null, reminder: '18:00' },
];

function initDefaultRecurring() {
    const storedV = parseInt(localStorage.getItem('vd_recurring_v') || '0', 10);
    if (storedV >= RECURRING_VERSION) return;

    // Remove spawned tasks that belonged to old recurring templates
    const oldIds = new Set(state.recurring.map(r => r.id));
    state.tasks = state.tasks.filter(t => !t.recurringId || !oldIds.has(t.recurringId));

    // Replace with new defaults
    const now = Date.now();
    state.recurring = DEFAULT_RECURRING.map(d => {
        const rec = {
            id:           uid(),
            text:         d.text,
            reminder:     d.reminder,
            active:       true,
            spawnedDates: [],
            createdAt:    now,
        };
        if (d.intervalDays) {
            rec.intervalDays = d.intervalDays;
            rec.startDate    = d.startDate;
        } else if (d.monthDay) {
            rec.monthDay = d.monthDay;
        } else {
            rec.days = d.days;
        }
        return rec;
    });

    localStorage.setItem('vd_recurring_v', String(RECURRING_VERSION));
    save();
}

function migrateSummaryTime() {
    if (localStorage.getItem('vd_summary_migrated_1930')) return;
    if (state.settings.summaryTime === '21:00') {
        state.settings.summaryTime = '19:30';
        save();
    }
    localStorage.setItem('vd_summary_migrated_1930', '1');
}

function migrateParishCleanup() {
    if (localStorage.getItem('vd_parish_cleanup_1')) return;
    state.parishItems = state.parishItems.filter(p => p.id !== 'p1' && p.text !== 'Zavolat tiskárně');
    save();
    localStorage.setItem('vd_parish_cleanup_1', '1');
}

function initSeedNotes() {
    if (localStorage.getItem('vd_notes_seeded')) return;
    state.notes.unshift({
        id:        uid(),
        text:      'Předělat můj web',
        date:      todayStr(),
        createdAt: Date.now(),
    });
    localStorage.setItem('vd_notes_seeded', '1');
    save();
}

// ── State ─────────────────────────────────────────────────
const PARISH_DEFAULT_ITEMS = [
    { id: 'p1',  text: 'Zavolat tiskárně',                     half: 1 },
    { id: 'p2',  text: 'Rozeslat e-maily s uzávěrkou',         half: 1 },
    { id: 'p3',  text: 'Rozeslat e-mail s prosbou o úvodní slovo', half: 1 },
    { id: 'p4',  text: 'Masařík',                              half: 2 },
    { id: 'p5',  text: 'Ruprechtice Lucka',                    half: 2 },
    { id: 'p6',  text: 'Rochlice Lucka',                       half: 2 },
    { id: 'p7',  text: 'Hanychov Skalický',                    half: 2 },
    { id: 'p8',  text: 'Bémová Vratislavice',                  half: 2 },
    { id: 'p9',  text: 'Dl. Most Olekšák',                     half: 2 },
    { id: 'p10', text: 'Další 1',                              half: 2 },
    { id: 'p11', text: 'Další 2',                              half: 2 },
    { id: 'p12', text: 'Odeslat Masaříkovi ke kontrole',       half: 2 },
    { id: 'p13', text: 'Odeslat do tiskárny',                  half: 2 },
    { id: 'p14', text: 'Odeslat Jeronýmovi',                   half: 2 },
    { id: 'p15', text: 'Odeslat Marušce',                      half: 2 },
];

const state = {
    tasks:          JSON.parse(localStorage.getItem('vd_tasks')         || '[]'),
    notes:          JSON.parse(localStorage.getItem('vd_notes')         || '[]'),
    recurring:      JSON.parse(localStorage.getItem('vd_recurring')     || '[]'),
    settings:       JSON.parse(localStorage.getItem('vd_settings')      || '{"summaryTime":"19:30","autoRollover":true}'),
    parishItems:    JSON.parse(localStorage.getItem('vd_parish_items')  || 'null') || PARISH_DEFAULT_ITEMS,
    parishDone:     JSON.parse(localStorage.getItem('vd_parish_done')   || '{}'),
    hours:          JSON.parse(localStorage.getItem('vd_hours')         || '{}'),
    currentDate:    todayStr(),   // YYYY-MM-DD string being viewed
    activeTab:      'tasks',      // 'tasks' | 'notes' | 'parish'
    parsedVoice:    null,         // { text, reminder, type, days? }
    reminderTimers: {},
};

// ── Helpers ────────────────────────────────────────────────
function todayStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatDate(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    const days   = ['neděle','pondělí','úterý','středa','čtvrtek','pátek','sobota'];
    const months = ['ledna','února','března','dubna','května','června',
                    'července','srpna','září','října','listopadu','prosince'];
    return `${days[d.getDay()]} ${d.getDate()}. ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function addDays(dateStr, n) {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + n);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const da = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${da}`;
}

function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function save() {
    localStorage.setItem('vd_tasks',         JSON.stringify(state.tasks));
    localStorage.setItem('vd_notes',         JSON.stringify(state.notes));
    localStorage.setItem('vd_recurring',     JSON.stringify(state.recurring));
    localStorage.setItem('vd_settings',      JSON.stringify(state.settings));
    localStorage.setItem('vd_parish_items',  JSON.stringify(state.parishItems));
    localStorage.setItem('vd_parish_done',   JSON.stringify(state.parishDone));
    localStorage.setItem('vd_hours',         JSON.stringify(state.hours));
}

function currentMonthStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}

// ── Firebase / FCM ─────────────────────────────────────────
const FIREBASE_CONFIG = {
    apiKey:            'AIzaSyDJRXZqGP3OC43kCr1dgBbOpAt7C60qNhU',
    authDomain:        'muj-itinerar.firebaseapp.com',
    projectId:         'muj-itinerar',
    storageBucket:     'muj-itinerar.firebasestorage.app',
    messagingSenderId: '44845352403',
    appId:             '1:44845352403:web:4c90a250aaf198acc7db26',
};
const VAPID_KEY = 'BF5MkQTND1bIxHGePA360rcbTqz_Ngvm11eToa7kDSwq8gskPPTIKPxE9S9nWEobu75zEdUoguX_aHUJO3NHLi0';

let db         = null;
let fbMessaging = null;
let fcmToken   = localStorage.getItem('fcm_token') || null;

function initFirebase() {
    if (typeof firebase === 'undefined') return;
    if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    db = firebase.firestore();
}

async function initFCM() {
    if (typeof firebase === 'undefined' || !db) return;
    if (!('serviceWorker' in navigator)) return;
    if (Notification.permission !== 'granted') return;
    try {
        fbMessaging = firebase.messaging();
        // Use the main sw.js registration (which now includes FCM handling)
        const swReg = await navigator.serviceWorker.ready;
        const token = await fbMessaging.getToken({ vapidKey: VAPID_KEY, serviceWorkerRegistration: swReg });
        if (token) {
            fcmToken = token;
            localStorage.setItem('fcm_token', token);
            syncAllRemindersToFirestore();
            syncSettingsToFirestore();
        }
        // Show notification when app is open (foreground)
        fbMessaging.onMessage(payload => {
            const title = payload.notification?.title || 'Připomínka';
            const body  = payload.notification?.body  || '';
            if (Notification.permission === 'granted') {
                new Notification(title, { body, icon: '/cuddly-barnacle/icon-192.png' });
            } else {
                showInAppAlert(`🔔 ${title}: ${body}`);
            }
        });
    } catch (err) {
        console.warn('FCM init error:', err);
    }
}

function syncAllRemindersToFirestore() {
    if (!db || !fcmToken) return;
    const today = todayStr();
    state.tasks.forEach(t => {
        if (t.done || !t.reminder) return;
        if (t.date < today) return; // skip old past tasks
        syncReminderToFirestore(t);
    });
}

function syncReminderToFirestore(task, resetFired = false) {
    if (!db || !fcmToken) return;
    if (!task.reminder || task.done) {
        db.collection('reminders').doc(task.id).delete().catch(() => {});
        return;
    }
    const data = {
        taskId:       task.id,
        text:         task.text,
        date:         task.date,
        reminderTime: task.reminder,
        token:        fcmToken,
        done:         false,
    };
    if (resetFired) data.fired = false;  // only reset when reminder is new/changed
    db.collection('reminders').doc(task.id)
        .set(data, { merge: true })
        .catch(err => console.warn('Firestore sync error:', err));
}

function syncSettingsToFirestore() {
    if (!db || !fcmToken) return;
    db.collection('settings').doc('user').set({
        token:       fcmToken,
        summaryTime: state.settings.summaryTime || '19:30',
    }, { merge: true }).catch(() => {});
}

function deleteReminderFromFirestore(taskId) {
    if (!db) return;
    db.collection('reminders').doc(taskId).delete().catch(() => {});
}

// ── Voice parsing ──────────────────────────────────────────
/*
 * Detects reminder time from Czech transcript.
 * Understood patterns (case-insensitive):
 *   "připomeň ve 14:30"   "připomínka v 9 hodin"
 *   "připomeň za 30 minut" (relative)
 *   "v osm hodin"  "ve čtyři"
 *   If starts with "nápad:" / "poznámka:" → note
 */
const CZECH_HOURS = {
    'jednu':1,'jedné':1,'jedna':1,
    'dvě':2,'dvou':2,'dva':2,
    'tři':3,'třech':3,
    'čtyři':4,'čtyřech':4,
    'pět':5,'pěti':5,
    'šest':6,'šesti':6,
    'sedm':7,'sedmi':7,
    'osm':8,'osmi':8,
    'devět':9,'devíti':9,
    'deset':10,'deseti':10,
    'jedenáct':11,'jedenácti':11,
    'dvanáct':12,'dvanácti':12,
    'třináct':13,'třinácti':13,
    'čtrnáct':14,'čtrnácti':14,
    'patnáct':15,'patnácti':15,
    'šestnáct':16,'šestnácti':16,
    'sedmnáct':17,'sedmnácti':17,
    'osmnáct':18,'osmnácti':18,
    'devatenáct':19,'devatenácti':19,
    'dvacet':20,'dvaceti':20,
    'jednadvacet':21, 'dvaadvacet':22, 'třiadvacet':23,
};

// Day number: 0 = Sunday … 6 = Saturday (matches JS Date.getDay())
const CZECH_DAYS = {
    'pondělí':1, 'pondeli':1, 'pondělí':1,
    'úterý':2,   'utery':2,   'úterý':2,
    'středu':3,  'středa':3,  'streda':3,  'středu':3,
    'čtvrtek':4, 'ctvrtek':4,
    'pátek':5,   'patek':5,   'pátku':5,
    'sobotu':6,  'sobota':6,
    'neděli':0,  'neděle':0,  'nedeli':0,  'nedele':0,
};

const DAY_NAMES_SHORT = ['Ne','Po','Út','St','Čt','Pá','So'];
const DAY_NAMES_FULL  = ['Neděle','Pondělí','Úterý','Středa','Čtvrtek','Pátek','Sobota'];

/**
 * Returns { days: number[], time: 'HH:MM', taskText: string } or null.
 * Detects patterns like "každý pondělí v 9", "každý den ve 14:30",
 * "každý pracovní den v 17", "každý víkend v 10".
 */
function parseRecurringPattern(text) {
    const t = text.toLowerCase().trim();

    // Must contain "každý" / "každou" to be recurring
    if (!t.includes('každ')) return null;

    // ── Determine days ──────────────────────────────────────
    let days = null;

    if (/každ[yý]\s+den\b|denně/.test(t)) {
        days = [0,1,2,3,4,5,6];
    } else if (/každ[yý]\s+pracovní\s+den|každ[yý]\s+pracovní/.test(t)) {
        days = [1,2,3,4,5];
    } else if (/každ[yý]\s+víkend|každ[ou]\s+sobotu\s+a\s+neděl|každ[ou]\s+neděl\S+\s+a\s+sobotu/.test(t)) {
        days = [0,6];
    } else {
        // Specific day name
        for (const [name, num] of Object.entries(CZECH_DAYS)) {
            const re = new RegExp(`každ[youé]+\\s+${name}\\b`);
            if (re.test(t)) { days = [num]; break; }
        }
    }

    if (!days) return null;

    // ── Extract time ────────────────────────────────────────
    let time = null;

    // Digit time: "v 9", "ve 14:30", "v 9 hodin"
    const digitMatch = t.match(/\bve?\s+(\d{1,2})(?:[:.h](\d{2}))?(?:\s*hodin[ay]?)?/);
    if (digitMatch) {
        const h = parseInt(digitMatch[1]);
        const m = digitMatch[2] ? parseInt(digitMatch[2]) : 0;
        if (h >= 0 && h <= 23) time = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
    }

    // Word hour fallback
    if (!time) {
        const wordRe = new RegExp(`\\bve?\\s+(${Object.keys(CZECH_HOURS).join('|')})(?:\\s*hodin[ay]?)?`);
        const wm = t.match(wordRe);
        if (wm) {
            const h = CZECH_HOURS[wm[1]];
            if (h !== undefined) time = `${String(h).padStart(2,'0')}:00`;
        }
    }

    // ── Strip scheduling words to get task text ─────────────
    let taskText = text
        .replace(/každ[youé]+\s+(?:pracovní\s+)?(?:den|víkend|pondělí|úterý|středu|středa|čtvrtek|pátek|sobotu|sobota|neděli|neděle)\b/gi, '')
        .replace(/denně/gi, '')
        .replace(/\bve?\s+\d{1,2}(?:[:.h]\d{2})?\s*(?:hodin[ay]?)?\b/gi, '')
        .replace(/\bve?\s+(?:jednu|dvě|tři|čtyři|pět|šest|sedm|osm|devět|deset|jedenáct|dvanáct)\s*(?:hodin[ay]?)?\b/gi, '')
        .replace(/připomínk[ay]\s*/gi, '')
        .replace(/^\s*[,–-]\s*|\s*[,–-]\s*$/g, '')
        .trim();

    taskText = capitalize(taskText) || 'Připomínka';

    return { days, time, taskText };
}

function parseVoiceInput(transcript) {
    const raw  = transcript.trim();
    let   text = raw.toLowerCase();

    // Detect recurring intent ("každý pondělí v 9 napsat report")
    const recurring = parseRecurringPattern(raw);
    if (recurring) {
        return { type: 'recurring', text: recurring.taskText, reminder: recurring.time, days: recurring.days };
    }

    // Detect priority intent ("důležité: zavolat doktorovi" / "priorita: report")
    const priorityMatch = raw.match(/^(?:důležité?|priorita|urgentní?|naléhavé?)\s*[:–-]?\s*/i);
    if (priorityMatch) {
        const taskText = capitalize(raw.slice(priorityMatch[0].length).trim());
        return { type: 'task', text: taskText, reminder: null, priority: true };
    }

    // Detect note intent
    if (/^(nápad|poznámka|pozn\.?)\s*[:–-]?\s*/i.test(raw)) {
        const noteText = raw.replace(/^(nápad|poznámka|pozn\.?)\s*[:–-]?\s*/i, '').trim();
        return { type: 'note', text: capitalize(noteText), reminder: null };
    }

    // Try to extract reminder time ─────────────────────────
    let reminder = null;
    let matchedStr = '';

    // Relative: "za N minut" / "za N hodin"
    const relMatch = text.match(/za\s+(\d+)\s*(minut|hodin|hodiny?|minuty?)/);
    if (relMatch) {
        const val  = parseInt(relMatch[1]);
        const unit = relMatch[2];
        const now  = new Date();
        if (unit.startsWith('minut')) now.setMinutes(now.getMinutes() + val);
        else                          now.setHours(now.getHours()    + val);
        reminder   = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
        matchedStr = relMatch[0];
    }

    // Absolute with keyword: "připomeň ve X" / "připomínka v X"
    if (!reminder) {
        const kwMatch = text.match(
            /(?:připomeň(?:te)?|připomínka)\s+(?:ve?|v)\s+(\d{1,2})(?:[:.h](\d{2}))?(?:\s*hodin[ay]?)?/
        );
        if (kwMatch) {
            const h = parseInt(kwMatch[1]);
            const m = kwMatch[2] ? parseInt(kwMatch[2]) : 0;
            if (h >= 0 && h <= 23) {
                reminder   = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
                matchedStr = kwMatch[0];
            }
        }
    }

    // Absolute word hours: "připomeň v osm hodin"
    if (!reminder) {
        const wordHourPattern = new RegExp(
            `(?:připomeň(?:te)?|připomínka)\\s+(?:ve?|v)\\s+(${Object.keys(CZECH_HOURS).join('|')})(?:\\s*hodin[ay]?)?`
        );
        const wMatch = text.match(wordHourPattern);
        if (wMatch) {
            const h = CZECH_HOURS[wMatch[1]];
            if (h !== undefined) {
                reminder   = `${String(h).padStart(2,'0')}:00`;
                matchedStr = wMatch[0];
            }
        }
    }

    // Bare "v/ve X hodin" at end
    if (!reminder) {
        const bareMatch = text.match(/\bve?\s+(\d{1,2})(?:[:.h](\d{2}))?\s*hodin[ay]?\s*$/);
        if (bareMatch) {
            const h = parseInt(bareMatch[1]);
            const m = bareMatch[2] ? parseInt(bareMatch[2]) : 0;
            if (h >= 0 && h <= 23) {
                reminder   = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
                matchedStr = bareMatch[0];
            }
        }
    }

    // Remove the matched reminder phrase from task text
    let taskText = raw;
    if (matchedStr) {
        // Remove case-insensitively
        const safeMatch = matchedStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        taskText = raw.replace(new RegExp(safeMatch, 'i'), '')
                      .replace(/\s*,\s*$/, '')
                      .replace(/^\s*,\s*/, '')
                      .trim();
    }

    return { type: 'task', text: capitalize(taskText), reminder };
}

function capitalize(str) {
    if (!str) return str;
    return str.charAt(0).toUpperCase() + str.slice(1);
}

// ── Reminders ──────────────────────────────────────────────
function scheduleAllReminders() {
    const today = state.tasks.filter(t => t.date === todayStr() && t.reminder && !t.reminderFired && !t.done);
    today.forEach(scheduleReminder);
}

function scheduleReminder(task) {
    if (state.reminderTimers[task.id]) {
        clearTimeout(state.reminderTimers[task.id]);
    }
    if (!task.reminder) return;

    const [h, m]  = task.reminder.split(':').map(Number);
    const now     = new Date();
    const target  = new Date();
    target.setHours(h, m, 0, 0);

    const ms = target - now;
    if (ms <= 0) return; // already passed

    state.reminderTimers[task.id] = setTimeout(() => {
        fireReminder(task);
    }, ms);
}

function fireReminder(task) {
    const t = state.tasks.find(x => x.id === task.id);
    if (t) { t.reminderFired = true; save(); renderTasks(); }

    // Always show the in-app snooze panel (works even when tab is open)
    showSnoozeAlert(task);

    if (Notification.permission === 'granted') {
        const notifOpts = {
            body: task.text,
            icon: 'icon-192.png',
            tag:  task.id,
            requireInteraction: true,
            actions: [
                { action: 'done',    title: '✓ Hotovo' },
                { action: 'snooze1', title: '+1 hodina' },
                { action: 'snooze3', title: '+3 hodiny' },
            ],
        };
        // SW notification supports action buttons; plain Notification does not
        if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
            navigator.serviceWorker.ready
                .then(reg => reg.showNotification(`⏰ ${task.text}`, notifOpts))
                .catch(() => { try { new Notification(`⏰ ${task.text}`, notifOpts); } catch(e){} });
        } else {
            try { new Notification(`⏰ ${task.text}`, notifOpts); } catch(e) {}
        }
    }
}

let activeSnoozeAlert = null;

function showSnoozeAlert(task) {
    if (activeSnoozeAlert) { activeSnoozeAlert.remove(); activeSnoozeAlert = null; }

    const el = document.createElement('div');
    el.className = 'snooze-alert';
    el.innerHTML = `
        <div class="snooze-alert-title">⏰ Připomínka</div>
        <div class="snooze-alert-text">${escHtml(task.text)}</div>
        <div class="snooze-alert-actions">
            <button class="btn btn-primary" data-action="done">✓ Hotovo</button>
            <button class="btn btn-outline" data-action="snooze1">+1 hodina</button>
            <button class="btn btn-outline" data-action="snooze3">+3 hodiny</button>
        </div>
    `;

    el.querySelectorAll('[data-action]').forEach(btn => {
        btn.addEventListener('click', () => {
            const action = btn.dataset.action;
            if (action === 'done')    toggleTask(task.id);
            if (action === 'snooze1') snoozeTask(task.id, 1);
            if (action === 'snooze3') snoozeTask(task.id, 3);
            el.classList.remove('show');
            setTimeout(() => el.remove(), 350);
            activeSnoozeAlert = null;
        });
    });

    document.body.appendChild(el);
    activeSnoozeAlert = el;
    setTimeout(() => el.classList.add('show'), 10);
    // Auto-dismiss after 30 s
    setTimeout(() => {
        if (el.parentNode) {
            el.classList.remove('show');
            setTimeout(() => el.remove(), 350);
            if (activeSnoozeAlert === el) activeSnoozeAlert = null;
        }
    }, 30_000);
}

function snoozeTask(id, hours) {
    const task = state.tasks.find(x => x.id === id);
    if (!task) return;

    const newTime = new Date();
    newTime.setHours(newTime.getHours() + hours);
    const hh = String(newTime.getHours()).padStart(2, '0');
    const mm = String(newTime.getMinutes()).padStart(2, '0');

    task.reminder      = `${hh}:${mm}`;
    task.reminderFired = false;
    task.postponeCount = (task.postponeCount || 0) + 1;
    save();
    scheduleReminder(task);
    syncReminderToFirestore(task, true);  // snoozed — new time, reset fired
    renderTasks();
    showInAppAlert(`Odloženo na ${hh}:${mm}`);
}

function showInAppAlert(msg) {
    const el = document.createElement('div');
    el.className = 'inapp-alert';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('show'), 10);
    setTimeout(() => {
        el.classList.remove('show');
        setTimeout(() => el.remove(), 400);
    }, 5000);
}

// ── Auto summary ───────────────────────────────────────────
let summaryCheckInterval = null;

function checkAndShowSummary() {
    const today = todayStr();
    if (state.currentDate !== today) return;
    if (state.settings.lastSummaryDate === today) return; // already shown today

    const now = new Date();
    const hh  = String(now.getHours()).padStart(2,'0');
    const mm  = String(now.getMinutes()).padStart(2,'0');
    const cur = `${hh}:${mm}`;

    // Show if current time is at or past the configured summary time
    if (cur >= state.settings.summaryTime) {
        state.settings.lastSummaryDate = today;
        save();
        openSummaryModal();
    }
}

function startSummaryCheck() {
    if (summaryCheckInterval) clearInterval(summaryCheckInterval);
    summaryCheckInterval = setInterval(() => {
        checkAndShowSummary();
        checkAutoRollover();
    }, 60_000);
}

// ── Auto-rollover ──────────────────────────────────────────
function checkAutoRollover() {
    if (state.settings.autoRollover === false) return;

    const today = todayStr();

    // Move any incomplete tasks from PAST days to today (missed rollovers)
    const pastPending = state.tasks.filter(t => t.date < today && !t.done);
    if (pastPending.length > 0) {
        pastPending.forEach(t => {
            t.date = today;
            t.postponeCount = (t.postponeCount || 0) + 1;
            t.reminderFired = false;
        });
        save();
        renderTasks();
        renderWeekStrip();
    }

    // Roll over today's tasks to tomorrow once we pass the summary time
    if (state.settings.lastRolloverDate === today) return;

    const now = new Date();
    const cur = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    if (cur < state.settings.summaryTime) return;

    const tomorrow = addDays(today, 1);
    const todayPending = state.tasks.filter(t => t.date === today && !t.done);

    state.settings.lastRolloverDate = today;
    save();

    if (todayPending.length > 0) {
        todayPending.forEach(t => {
            t.date = tomorrow;
            t.postponeCount = (t.postponeCount || 0) + 1;
            t.reminderFired = false;
        });
        save();
        renderTasks();
        renderWeekStrip();
        showInAppAlert(`${todayPending.length} nesplněných úkolů přesunuto na zítra.`);
    }
}

// ── CRUD – Tasks ───────────────────────────────────────────
function addTask(text, reminder, date, recurringId, priority) {
    if (!text.trim()) return;
    const task = {
        id:           uid(),
        text:         text.trim(),
        done:         false,
        priority:     !!priority,
        reminder:     reminder || null,
        reminderFired:false,
        date:         date || state.currentDate,
        recurringId:  recurringId || null,
        createdAt:    Date.now(),
    };
    state.tasks.push(task);
    save();
    if (task.date === todayStr()) scheduleReminder(task);
    syncReminderToFirestore(task, true);  // new task — reset fired
    renderTasks();
}

function toggleTask(id) {
    const t = state.tasks.find(x => x.id === id);
    if (!t) return;
    t.done = !t.done;
    save();
    if (t.done) deleteReminderFromFirestore(t.id);
    else syncReminderToFirestore(t);
    renderTasks();
    renderWeekStrip();
}

function togglePriority(id) {
    const t = state.tasks.find(x => x.id === id);
    if (t) { t.priority = !t.priority; save(); renderTasks(); }
}

let lastDeletedTask = null;

function deleteTask(id) {
    if (state.reminderTimers[id]) clearTimeout(state.reminderTimers[id]);
    const found = state.tasks.find(x => x.id === id);
    lastDeletedTask = found ? JSON.parse(JSON.stringify(found)) : null;
    state.tasks = state.tasks.filter(x => x.id !== id);
    save();
    deleteReminderFromFirestore(id);
    renderTasks();
    renderWeekStrip();
    if (lastDeletedTask) showUndoAlert();
}

function undoDelete() {
    if (!lastDeletedTask) return;
    state.tasks.push(lastDeletedTask);
    lastDeletedTask = null;
    save();
    renderTasks();
    renderWeekStrip();
}

function showUndoAlert() {
    const old = document.getElementById('undo-alert');
    if (old) old.remove();

    const el = document.createElement('div');
    el.id = 'undo-alert';
    el.className = 'inapp-alert undo-alert';
    el.innerHTML = `Úkol smazán &nbsp;<button class="undo-btn">Vrátit</button>`;
    el.querySelector('.undo-btn').addEventListener('click', () => {
        undoDelete();
        el.remove();
    });
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('show'), 10);
    setTimeout(() => {
        el.classList.remove('show');
        setTimeout(() => { if (el.parentNode) el.remove(); }, 400);
    }, 5000);
}

function moveToNextDay(id) {
    const t = state.tasks.find(x => x.id === id);
    if (!t) return;
    t.date = addDays(t.date, 1);
    t.reminderFired = false;
    t.postponeCount = (t.postponeCount || 0) + 1;
    save();
    renderTasks();
    renderWeekStrip();
    showInAppAlert('Úkol přesunut na ' + formatDate(t.date));
}

function openEditTask(id) {
    const t = state.tasks.find(x => x.id === id);
    if (!t) return;
    document.getElementById('edit-task-id').value         = id;
    document.getElementById('edit-task-text').value       = t.text;
    document.getElementById('edit-task-time').value       = t.reminder || '';
    document.getElementById('edit-task-date').value       = t.date || todayStr();
    document.getElementById('edit-task-priority').checked = !!t.priority;
    document.getElementById('edit-task-modal').classList.remove('hidden');
}

function saveEditTask() {
    const id       = document.getElementById('edit-task-id').value;
    const text     = document.getElementById('edit-task-text').value.trim();
    const reminder = document.getElementById('edit-task-time').value || null;
    const date     = document.getElementById('edit-task-date').value || todayStr();
    const priority = document.getElementById('edit-task-priority').checked;
    if (!text) return;

    const t = state.tasks.find(x => x.id === id);
    if (!t) return;

    // Reschedule if reminder changed
    if (state.reminderTimers[id]) clearTimeout(state.reminderTimers[id]);
    t.text          = text;
    t.reminder      = reminder;
    t.date          = date;
    t.reminderFired = reminder ? (t.reminderFired && t.reminder === reminder) : false;
    t.priority      = priority;
    save();
    if (t.date === todayStr()) scheduleReminder(t);
    syncReminderToFirestore(t, true);  // reminder changed — reset fired
    renderTasks();
    renderWeekStrip();
    document.getElementById('edit-task-modal').classList.add('hidden');
}

// ── CRUD – Notes ───────────────────────────────────────────
function addNote(text, date) {
    if (!text.trim()) return;
    state.notes.push({
        id:        uid(),
        text:      text.trim(),
        date:      date || state.currentDate,
        createdAt: Date.now(),
    });
    save();
    renderNotes();
}

function deleteNote(id) {
    state.notes = state.notes.filter(x => x.id !== id);
    save();
    renderNotes();
}

// ── CRUD – Recurring ───────────────────────────────────────
/*
 * Recurring template structure:
 * { id, text, reminder:'HH:MM'|null, days:[0-6], active:bool,
 *   spawnedDates:['YYYY-MM-DD',...], createdAt }
 */
function addRecurring(text, reminder, days) {
    if (!text.trim() || !days.length) return;
    const rec = {
        id:           uid(),
        text:         text.trim(),
        reminder:     reminder || null,
        days,
        active:       true,
        spawnedDates: [],
        createdAt:    Date.now(),
    };
    state.recurring.push(rec);
    save();
    spawnRecurringTasks();
    renderRecurring();
}

function addRecurringInterval(text, reminder, intervalDays, startDate) {
    if (!text.trim() || intervalDays < 1 || !startDate) return;
    const rec = {
        id:           uid(),
        text:         text.trim(),
        reminder:     reminder || null,
        intervalDays,
        startDate,
        active:       true,
        spawnedDates: [],
        createdAt:    Date.now(),
    };
    state.recurring.push(rec);
    save();
    spawnRecurringTasks();
    renderRecurring();
}

function addRecurringMonthly(text, reminder, monthDay) {
    if (!text.trim() || monthDay < 1 || monthDay > 31) return;
    const rec = {
        id:           uid(),
        text:         text.trim(),
        reminder:     reminder || null,
        monthDay,
        active:       true,
        spawnedDates: [],
        createdAt:    Date.now(),
    };
    state.recurring.push(rec);
    save();
    spawnRecurringTasks();
    renderRecurring();
}

function deleteRecurring(id) {
    state.recurring = state.recurring.filter(r => r.id !== id);
    state.tasks     = state.tasks.filter(t => t.recurringId !== id);
    save();
    renderRecurring();
    renderTasks();
}

function toggleRecurring(id) {
    const r = state.recurring.find(x => x.id === id);
    if (r) { r.active = !r.active; save(); renderRecurring(); }
}

function isIntervalDue(rec, dateStr) {
    if (!rec.intervalDays || !rec.startDate) return false;
    if (dateStr < rec.startDate) return false;
    const start = new Date(rec.startDate + 'T00:00:00');
    const check = new Date(dateStr + 'T00:00:00');
    const diffDays = Math.round((check - start) / 86400000);
    return diffDays % rec.intervalDays === 0;
}

/**
 * Spawn recurring tasks for a specific date (if not already done).
 */
function spawnRecurringForDate(dateStr) {
    const dayOfWeek = new Date(dateStr + 'T00:00:00').getDay();
    let spawned = false;

    state.recurring.forEach(rec => {
        if (!rec.active) return;
        if (rec.spawnedDates.includes(dateStr)) return;

        const due = rec.intervalDays
            ? isIntervalDue(rec, dateStr)
            : rec.monthDay
            ? new Date(dateStr + 'T00:00:00').getDate() === rec.monthDay
            : (rec.days || []).includes(dayOfWeek);
        if (!due) return;

        addTask(rec.text, rec.reminder, dateStr, rec.id);
        rec.spawnedDates.push(dateStr);
        spawned = true;
    });

    return spawned;
}

/**
 * Spawn recurring tasks for today + next 14 days so future days
 * in the week strip already show the planned tasks.
 */
function spawnRecurringTasks() {
    let anySpawned = false;
    for (let i = 0; i <= 14; i++) {
        if (spawnRecurringForDate(addDays(todayStr(), i))) anySpawned = true;
    }
    if (anySpawned) save();
}

function cleanupOrphanedRecurringTasks() {
    const validIds = new Set(state.recurring.map(r => r.id));
    const before = state.tasks.length;
    state.tasks = state.tasks.filter(t => !t.recurringId || validIds.has(t.recurringId));
    if (state.tasks.length !== before) { save(); renderTasks(); }
}

// Label for day array, e.g. [1,2,3,4,5] → "Po–Pá"
function daysLabel(days) {
    const sorted = [...days].sort((a,b) => a - b);
    if (sorted.length === 7) return 'Každý den';
    if (sorted.join() === '1,2,3,4,5') return 'Pracovní dny';
    if (sorted.join() === '0,6') return 'Víkend';
    return sorted.map(d => DAY_NAMES_SHORT[d]).join(', ');
}

// ── Render: Recurring list ─────────────────────────────────
function renderRecurring() {
    const list  = document.getElementById('recurring-list');
    const empty = document.getElementById('recurring-empty');
    if (!list) return;

    list.innerHTML = '';

    if (state.recurring.length === 0) {
        empty.classList.remove('hidden');
        return;
    }
    empty.classList.add('hidden');

    state.recurring.forEach(rec => {
        const li = document.createElement('li');
        li.className = `recurring-item${rec.active ? '' : ' inactive'}`;

        const timeStr = rec.reminder ? ` v ${rec.reminder}` : '';
        const scheduleStr = rec.intervalDays
            ? `každých ${rec.intervalDays} dní od ${rec.startDate}`
            : rec.monthDay
            ? `každý měsíc ${rec.monthDay}. den`
            : daysLabel(rec.days || []);

        li.innerHTML = `
            <div class="recurring-body">
                <div class="recurring-text">${escHtml(rec.text)}</div>
                <div class="recurring-meta">${scheduleStr}${timeStr}</div>
            </div>
            <button class="recurring-toggle icon-btn" data-id="${rec.id}" title="${rec.active ? 'Pozastavit' : 'Aktivovat'}">
                ${rec.active
                    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                         <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
                       </svg>`
                    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                         <polygon points="5 3 19 12 5 21 5 3"/>
                       </svg>`}
            </button>
            <button class="task-delete" data-id="${rec.id}" aria-label="Smazat">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="3 6 5 6 21 6"/>
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                    <path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
                </svg>
            </button>
        `;
        list.appendChild(li);
    });

    list.querySelectorAll('.recurring-toggle').forEach(btn => {
        btn.addEventListener('click', () => toggleRecurring(btn.dataset.id));
    });
    list.querySelectorAll('.task-delete').forEach(btn => {
        btn.addEventListener('click', () => deleteRecurring(btn.dataset.id));
    });
}

// ── Recurring modal ────────────────────────────────────────
function openRecurringModal() {
    renderRecurring();
    // Reset form
    document.getElementById('rec-task-input').value = '';
    document.getElementById('rec-time-input').value = '';
    document.querySelectorAll('.day-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('recurring-modal').classList.remove('hidden');
}

function closeRecurringModal() {
    document.getElementById('recurring-modal').classList.add('hidden');
}

function getSelectedDays() {
    return [...document.querySelectorAll('.day-btn.active')]
        .map(b => parseInt(b.dataset.day));
}

// ── Rollover ───────────────────────────────────────────────
function rolloverPendingTasks() {
    const tomorrow = addDays(state.currentDate, 1);
    const pending  = state.tasks.filter(t => t.date === state.currentDate && !t.done);
    pending.forEach(orig => {
        addTask(orig.text, orig.reminder, tomorrow, orig.recurringId);
        const newTask = state.tasks[state.tasks.length - 1];
        newTask.postponeCount = (orig.postponeCount || 0) + 1;
        orig.carried = true;
    });
    save();
    renderTasks();
    closeSummaryModal();
    showInAppAlert(`${pending.length} úkol${pending.length === 1 ? '' : 'ů'} přesunuto na zítra.`);
}

// ── Render: Date nav ───────────────────────────────────────
function renderDateNav() {
    const isToday = state.currentDate === todayStr();
    document.getElementById('date-display').textContent =
        isToday ? `Dnes — ${formatDate(state.currentDate)}` : formatDate(state.currentDate);
}

// ── Render: Week strip (6 past + today + 7 future = 14 days) ──
function renderWeekStrip() {
    const strip = document.getElementById('week-strip');
    if (!strip) return;
    strip.innerHTML = '';

    let todayBtn = null;

    for (let i = -6; i <= 7; i++) {
        const date       = addDays(todayStr(), i);
        const d          = new Date(date + 'T00:00:00');
        const isToday    = date === todayStr();
        const isSelected = date === state.currentDate;
        const isFuture   = i > 0;

        const dayTasks = state.tasks.filter(t => t.date === date);
        const total    = dayTasks.length;
        const done     = dayTasks.filter(t => t.done).length;

        let dotHtml = '';
        if (total > 0) {
            const allDone = done === total;
            dotHtml = `<span class="wday-dot${allDone ? ' all-done' : ''}${isFuture ? ' future' : ''}">${done}/${total}</span>`;
        }

        const btn = document.createElement('button');
        btn.className = `wday${isSelected ? ' selected' : ''}${isToday ? ' today' : ''}${isFuture ? ' future' : ''}`;
        btn.dataset.date = date;
        btn.innerHTML = `
            <span class="wday-name">${DAY_NAMES_SHORT[d.getDay()]}</span>
            <span class="wday-num">${d.getDate()}</span>
            ${dotHtml}
        `;
        btn.addEventListener('click', () => {
            state.currentDate = date;
            renderDateNav();
            renderTasks();
            renderNotes();
            renderWeekStrip();
            document.getElementById('go-today-btn').classList.toggle('hidden', isToday);
        });
        strip.appendChild(btn);
        if (isToday) todayBtn = btn;
    }

    // Scroll today into view (centered)
    if (todayBtn) {
        setTimeout(() => todayBtn.scrollIntoView({ inline: 'center', behavior: 'instant' }), 0);
    }
}

// ── Render: Tasks ──────────────────────────────────────────
function renderTasks() {
    const list   = document.getElementById('task-list');
    const empty  = document.getElementById('empty-state');
    const count  = document.getElementById('task-count');
    const tasks  = state.tasks.filter(t => t.date === state.currentDate);

    list.innerHTML = '';

    if (tasks.length === 0) {
        empty.classList.remove('hidden');
        count.textContent = '';
        return;
    }

    empty.classList.add('hidden');
    const done    = tasks.filter(t => t.done).length;
    count.textContent = `${done}/${tasks.length}`;

    // Sort: priority undone → undone → done
    const sorted = [...tasks].sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        if (!a.done && a.priority !== b.priority) return a.priority ? -1 : 1;
        return a.createdAt - b.createdAt;
    });

    sorted.forEach(task => {
        const isRecurring   = !!task.recurringId;
        const overPostponed = (task.postponeCount || 0) >= 3;

        let cls = 'task-item';
        if (task.done)                   cls += ' done';
        if (task.priority && !task.done) cls += ' is-priority';
        if (isRecurring)                 cls += ' is-recurring';
        if (overPostponed && !task.done) cls += ' over-postponed';

        const li = document.createElement('li');
        li.className = cls;
        li.dataset.id = task.id;

        const recurringBadge = task.recurringId
            ? `<span class="recurring-badge" title="Opakující se">↺</span>`
            : '';

        const reminderHtml = task.reminder
            ? `<div class="task-reminder${task.reminderFired ? ' fired' : ''}">
                 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
                   <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                   <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                 </svg>
                 ${task.reminderFired ? 'Připomenuto' : 'Připomínka'} v ${task.reminder}
               </div>`
            : '';

        const starFilled = task.priority
            ? `<svg viewBox="0 0 24 24" width="16" height="16" fill="#f5a623" stroke="#f5a623" stroke-width="1.5">
                 <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
               </svg>`
            : `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5">
                 <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
               </svg>`;

        li.innerHTML = `
            <button class="task-check" data-id="${task.id}" aria-label="Splněno">
                <svg class="check-svg" viewBox="0 0 12 12"><polyline points="1.5 6 4.5 9 10.5 3"/></svg>
            </button>
            <div class="task-body">
                <div class="task-text">${recurringBadge}${escHtml(task.text)}${overPostponed && !task.done ? `<span class="postpone-badge">odloženo ${task.postponeCount}×</span>` : ''}</div>
                ${reminderHtml}
            </div>
            <button class="star-btn${task.priority ? ' active' : ''}" data-id="${task.id}" aria-label="Priorita">${starFilled}</button>
            <button class="task-edit" data-id="${task.id}" aria-label="Upravit">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>
            </button>
        `;
        list.appendChild(li);
    });

    // Delegate events — star, edit, check
    list.querySelectorAll('.star-btn').forEach(btn => {
        btn.addEventListener('click', () => togglePriority(btn.dataset.id));
    });
    list.querySelectorAll('.task-edit').forEach(btn => {
        btn.addEventListener('click', () => openEditTask(btn.dataset.id));
    });
    list.querySelectorAll('.task-check').forEach(btn => {
        btn.addEventListener('click', () => toggleTask(btn.dataset.id));
    });
}

// ── Hours tracking ─────────────────────────────────────────
function getWeekDates(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    const dow = d.getDay(); // 0=Sun
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const dates = [];
    for (let i = 0; i < 7; i++) {
        const dd = new Date(d);
        dd.setDate(d.getDate() + diffToMon + i);
        const y = dd.getFullYear(), mo = String(dd.getMonth()+1).padStart(2,'0'), da = String(dd.getDate()).padStart(2,'0');
        dates.push(`${y}-${mo}-${da}`);
    }
    return dates;
}

function getMonthDates(monthStr) {
    const [y, m] = monthStr.split('-').map(Number);
    const days = new Date(y, m, 0).getDate();
    const dates = [];
    for (let i = 1; i <= days; i++) dates.push(`${monthStr}-${String(i).padStart(2,'0')}`);
    return dates;
}

function sumHours(dates) {
    return dates.reduce((acc, d) => {
        const e = state.hours[d] || {};
        return { reddit: acc.reddit + (e.reddit || 0), nadace: acc.nadace + (e.nadace || 0) };
    }, { reddit: 0, nadace: 0 });
}

function fmtH(n) {
    if (n === 0) return '0';
    return n % 1 === 0 ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

function renderHoursModal() {
    const today = todayStr();
    const entry = state.hours[today] || {};

    const d = new Date(today + 'T00:00:00');
    const days   = ['neděle','pondělí','úterý','středa','čtvrtek','pátek','sobota'];
    const months = ['ledna','února','března','dubna','května','června',
                    'července','srpna','září','října','listopadu','prosince'];
    document.getElementById('hours-today-label').textContent =
        `${days[d.getDay()]} ${d.getDate()}. ${months[d.getMonth()]}`;

    const ri = document.getElementById('hours-reddit');
    const ni = document.getElementById('hours-nadace');
    ri.value = entry.reddit != null ? entry.reddit : '';
    ni.value = entry.nadace != null ? entry.nadace : '';

    // Week
    const wk = sumHours(getWeekDates(today));
    document.getElementById('hours-week-summary').innerHTML =
        `<div class="hrs-row"><span>Reddit</span><strong>${fmtH(wk.reddit)} h</strong></div>` +
        `<div class="hrs-row"><span>Nadace</span><strong>${fmtH(wk.nadace)} h</strong></div>`;

    // Month
    const monthStr = today.slice(0, 7);
    const mo = sumHours(getMonthDates(monthStr));
    const mName = `${months[d.getMonth()]} ${d.getFullYear()}`;
    document.getElementById('hours-month-heading').textContent = mName;

    const rPct = Math.min(100, Math.round((mo.reddit / 18) * 100));
    const nPct = Math.min(100, Math.round((mo.nadace / 80) * 100));

    document.getElementById('hours-month-summary').innerHTML =
        `<div class="hrs-target-row">
            <div class="hrs-target-label"><span>Reddit</span><span>${fmtH(mo.reddit)} / 18 h</span></div>
            <div class="hrs-bar"><div class="hrs-fill" style="width:${rPct}%"></div></div>
         </div>
         <div class="hrs-target-row">
            <div class="hrs-target-label"><span>Nadace</span><span>${fmtH(mo.nadace)} / 80 h</span></div>
            <div class="hrs-bar"><div class="hrs-fill hrs-fill-green" style="width:${nPct}%"></div></div>
         </div>`;
}

function openHoursModal() {
    renderHoursModal();
    document.getElementById('hours-modal').classList.remove('hidden');
}
function closeHoursModal() {
    document.getElementById('hours-modal').classList.add('hidden');
}

// ── Render: Notes ──────────────────────────────────────────
function renderNotes() {
    const list  = document.getElementById('note-list');
    const empty = document.getElementById('note-empty-state');
    if (!list) return;

    list.innerHTML = '';

    if (state.notes.length === 0) {
        empty.classList.remove('hidden');
        return;
    }
    empty.classList.add('hidden');

    const sorted = [...state.notes].sort((a, b) => b.createdAt - a.createdAt);
    sorted.forEach(note => {
        const li = document.createElement('li');
        li.className = 'note-item';
        li.dataset.id = note.id;

        const d = new Date(note.createdAt);
        const dateLabel = d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });

        li.innerHTML = `
            <div class="note-body">
                <div class="note-text" data-id="${note.id}">${escHtml(note.text)}</div>
                <div class="note-time">${dateLabel}</div>
            </div>
            <div class="note-actions">
                <button class="note-edit-btn icon-btn" data-id="${note.id}" aria-label="Upravit">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                    </svg>
                </button>
                <button class="note-delete-btn icon-btn" data-id="${note.id}" aria-label="Smazat">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="3 6 5 6 21 6"/>
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                        <path d="M10 11v6M14 11v6"/>
                        <path d="M9 6V4h6v2"/>
                    </svg>
                </button>
            </div>
        `;
        list.appendChild(li);
    });

    list.querySelectorAll('.note-delete-btn').forEach(btn => {
        btn.addEventListener('click', () => deleteNote(btn.dataset.id));
    });

    list.querySelectorAll('.note-edit-btn').forEach(btn => {
        btn.addEventListener('click', () => startNoteEdit(btn.dataset.id));
    });
}

function startNoteEdit(id) {
    const note = state.notes.find(n => n.id === id);
    if (!note) return;
    const textEl = document.querySelector(`.note-text[data-id="${id}"]`);
    if (!textEl) return;

    const li = textEl.closest('.note-item');
    li.classList.add('editing');

    const ta = document.createElement('textarea');
    ta.className = 'note-edit-textarea';
    ta.value = note.text;
    ta.rows = Math.max(2, (note.text.match(/\n/g) || []).length + 2);

    const actions = document.createElement('div');
    actions.className = 'note-edit-actions';
    actions.innerHTML = `
        <button class="btn btn-primary btn-sm note-save-btn">Uložit</button>
        <button class="btn btn-ghost btn-sm note-cancel-btn">Zrušit</button>
    `;

    textEl.replaceWith(ta);
    li.querySelector('.note-actions').after(actions);
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);

    actions.querySelector('.note-save-btn').addEventListener('click', () => {
        const newText = ta.value.trim();
        if (!newText) return;
        note.text = newText;
        save();
        renderNotes();
    });
    actions.querySelector('.note-cancel-btn').addEventListener('click', () => renderNotes());
}

function escHtml(str) {
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Tab switching ──────────────────────────────────────────
function switchTab(tab) {
    state.activeTab = tab;
    document.getElementById('tab-tasks').classList.toggle('active', tab === 'tasks');
    document.getElementById('tab-notes').classList.toggle('active', tab === 'notes');
    document.getElementById('tab-parish').classList.toggle('active', tab === 'parish');
    document.getElementById('tasks-section').classList.toggle('hidden', tab !== 'tasks');
    document.getElementById('notes-section').classList.toggle('hidden', tab !== 'notes');
    document.getElementById('parish-section').classList.toggle('hidden', tab !== 'parish');

    // Adapt quick-add bar for context
    const isNotes = tab === 'notes';
    document.getElementById('manual-task-input').placeholder = isNotes ? 'Přidat nápad…' : 'Přidat úkol…';
    document.getElementById('quick-time-toggle').classList.toggle('hidden', isNotes);
    if (isNotes) {
        document.getElementById('quick-time-row').classList.add('hidden');
        document.getElementById('quick-time-toggle').classList.remove('active');
    }

    if (tab === 'parish') renderParish();
}

// ── Parish lists ───────────────────────────────────────────
const MONTH_NAMES_GEN = ['ledna','února','března','dubna','května','června',
    'července','srpna','září','října','listopadu','prosince'];

function renderParish() {
    const month = currentMonthStr();
    const done  = state.parishDone[month] || {};
    const now   = new Date();
    const monthLabel = `${now.getDate() <= 14 ? '1.–14.' : '15.–' + new Date(now.getFullYear(), now.getMonth()+1, 0).getDate() + '.'} ${MONTH_NAMES_GEN[now.getMonth()]} ${now.getFullYear()}`;
    document.getElementById('parish-month-label').textContent = monthLabel;

    [1, 2].forEach(half => {
        const list = document.getElementById(`parish-list-${half}`);
        list.innerHTML = '';
        const items = state.parishItems.filter(i => i.half === half);
        items.forEach(item => {
            const isDone = !!done[item.id];
            const li = document.createElement('li');
            li.className = `parish-item${isDone ? ' parish-done' : ''}`;
            li.innerHTML = `
                <label class="parish-item-label">
                    <input type="checkbox" class="parish-check" data-id="${escHtml(item.id)}"${isDone ? ' checked' : ''}>
                    <span class="parish-item-text">${escHtml(item.text)}</span>
                </label>
                <button class="parish-delete-btn icon-btn" data-id="${escHtml(item.id)}" title="Smazat">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                        <polyline points="3 6 5 6 21 6"/>
                        <path d="M19 6l-1 14H6L5 6"/>
                        <path d="M10 11v6M14 11v6"/>
                    </svg>
                </button>
            `;
            li.querySelector('.parish-check').addEventListener('change', e => {
                toggleParishDone(item.id, e.target.checked);
            });
            li.querySelector('.parish-delete-btn').addEventListener('click', () => {
                deleteParishItem(item.id);
            });
            list.appendChild(li);
        });
        if (items.length === 0) {
            const empty = document.createElement('li');
            empty.className = 'parish-empty';
            empty.textContent = 'Žádné úkoly v této části.';
            list.appendChild(empty);
        }
    });
}

function toggleParishDone(itemId, isDone) {
    const month = currentMonthStr();
    if (!state.parishDone[month]) state.parishDone[month] = {};
    if (isDone) {
        state.parishDone[month][itemId] = true;
    } else {
        delete state.parishDone[month][itemId];
    }
    save();
    renderParish();
}

function deleteParishItem(itemId) {
    state.parishItems = state.parishItems.filter(i => i.id !== itemId);
    save();
    renderParish();
}

function addParishItem(text, half) {
    state.parishItems.push({ id: uid(), text: text.trim(), half });
    save();
    renderParish();
}

// ── Voice recognition ──────────────────────────────────────
let recognition = null;
let isListening = false;

function initRecognition() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;

    const r = new SR();
    r.lang           = 'cs-CZ';
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.continuous     = false;

    r.onstart = () => {
        isListening = true;
        document.getElementById('mic-btn').classList.add('listening');
        document.getElementById('voice-status').textContent = 'Poslouchám…';
        document.getElementById('transcript-box').classList.add('hidden');
        document.getElementById('transcript-text').textContent = '';
    };

    r.onresult = (e) => {
        const transcript = Array.from(e.results)
            .map(r => r[0].transcript)
            .join('');
        document.getElementById('transcript-text').textContent = transcript;

        if (e.results[e.results.length - 1].isFinal) {
            showParsedPreview(transcript);
        }
    };

    r.onerror = (e) => {
        console.error('Speech error:', e.error);
        stopListening();
        if (e.error === 'not-allowed') {
            document.getElementById('voice-status').textContent = 'Přístup k mikrofonu byl odmítnut.';
        } else if (e.error === 'no-speech') {
            document.getElementById('voice-status').textContent = 'Nic jsem neslyšela. Zkus to znovu.';
        } else {
            document.getElementById('voice-status').textContent = 'Chyba rozpoznávání. Zkus to znovu.';
        }
    };

    r.onend = () => {
        stopListening();
        if (!state.parsedVoice) {
            const transcript = document.getElementById('transcript-text').textContent;
            if (transcript.trim()) showParsedPreview(transcript);
        }
    };

    return r;
}

function startListening() {
    if (!recognition) {
        recognition = initRecognition();
        if (!recognition) {
            document.getElementById('voice-status').textContent =
                'Rozpoznávání hlasu není v tomto prohlížeči dostupné. Zkus Chrome nebo Edge.';
            return;
        }
    }
    state.parsedVoice = null;
    try {
        recognition.start();
    } catch (e) {
        // already started
    }
}

function stopListening() {
    isListening = false;
    document.getElementById('mic-btn').classList.remove('listening');
    if (!state.parsedVoice) {
        document.getElementById('voice-status').textContent = 'Klikni na mikrofon a nadiktuj úkol';
    }
    try { recognition && recognition.stop(); } catch(e) {}
}

function showParsedPreview(transcript) {
    const parsed = parseVoiceInput(transcript);
    state.parsedVoice = parsed;

    const box     = document.getElementById('transcript-box');
    const preview = document.getElementById('parsed-preview');
    const taskEl  = document.getElementById('parsed-task');
    const remEl   = document.getElementById('parsed-reminder');

    document.getElementById('transcript-text').textContent = transcript;

    taskEl.textContent = (parsed.priority ? '⭐ ' : '') + parsed.text;
    if (parsed.reminder) {
        remEl.textContent = `Připomínka v ${parsed.reminder}`;
        remEl.classList.remove('hidden');
    } else {
        remEl.textContent = '';
        remEl.classList.add('hidden');
    }

    if (parsed.type === 'note') {
        taskEl.textContent = `Nápad: ${parsed.text}`;
    } else if (parsed.type === 'recurring') {
        taskEl.textContent = `↺ ${parsed.text}`;
        if (parsed.days) {
            remEl.textContent = daysLabel(parsed.days) + (parsed.reminder ? ` v ${parsed.reminder}` : '');
            remEl.classList.remove('hidden');
        }
    }

    preview.classList.remove('hidden');
    box.classList.remove('hidden');

    const statusMap = { note: 'Uložit jako nápad?', recurring: 'Přidat jako opakující se připomínku?', task: 'Přidat jako úkol?' };
    document.getElementById('voice-status').textContent = statusMap[parsed.type] || statusMap.task;
}

function confirmVoice() {
    if (!state.parsedVoice) return;
    const { type, text, reminder, days, priority } = state.parsedVoice;

    if (type === 'note') {
        addNote(text);
        switchTab('notes');
    } else if (type === 'recurring') {
        addRecurring(text, reminder, days || []);
        openRecurringModal();
    } else {
        addTask(text, reminder, null, null, !!priority);
        switchTab('tasks');
    }

    state.parsedVoice = null;
    document.getElementById('transcript-box').classList.add('hidden');
    document.getElementById('transcript-text').textContent = '';
    document.getElementById('voice-status').textContent = 'Klikni na mikrofon a nadiktuj úkol';
}

function discardVoice() {
    state.parsedVoice = null;
    document.getElementById('transcript-box').classList.add('hidden');
    document.getElementById('transcript-text').textContent = '';
    document.getElementById('voice-status').textContent = 'Klikni na mikrofon a nadiktuj úkol';
}

// ── Summary modal ──────────────────────────────────────────
function openSummaryModal() {
    const tasks   = state.tasks.filter(t => t.date === state.currentDate);
    const done    = tasks.filter(t => t.done);
    const pending = tasks.filter(t => !t.done);

    // Done list
    const doneList  = document.getElementById('summary-done-list');
    const doneEmpty = document.getElementById('summary-done-empty');
    doneList.innerHTML = '';
    doneList.className = 'summary-list done-list';

    if (done.length === 0) {
        doneEmpty.classList.remove('hidden');
    } else {
        doneEmpty.classList.add('hidden');
        done.forEach(t => {
            const li = document.createElement('li');
            li.innerHTML = `<span>✓</span> ${escHtml(t.text)}`;
            doneList.appendChild(li);
        });
    }

    // Pending list
    const pendingList  = document.getElementById('summary-pending-list');
    const pendingEmpty = document.getElementById('summary-pending-empty');
    pendingList.innerHTML = '';
    pendingList.className = 'summary-list pending-list';

    if (pending.length === 0) {
        pendingEmpty.classList.remove('hidden');
    } else {
        pendingEmpty.classList.add('hidden');
        pending.forEach(t => {
            const li = document.createElement('li');
            li.innerHTML = `<span>✗</span> ${escHtml(t.text)}`;
            pendingList.appendChild(li);
        });
    }

    // Show rollover only if there are pending tasks
    const rollover = document.getElementById('rollover-section');
    rollover.classList.toggle('hidden', pending.length === 0);

    document.getElementById('summary-modal').classList.remove('hidden');
}

function closeSummaryModal() {
    document.getElementById('summary-modal').classList.add('hidden');
}

// ── Search ─────────────────────────────────────────────────
function openSearchModal() {
    document.getElementById('search-modal').classList.remove('hidden');
    const inp = document.getElementById('search-input');
    inp.value = '';
    inp.focus();
    renderSearchResults('');
}

function closeSearchModal() {
    document.getElementById('search-modal').classList.add('hidden');
}

function renderSearchResults(query) {
    const list  = document.getElementById('search-results');
    const empty = document.getElementById('search-empty');
    list.innerHTML = '';

    if (!query.trim()) { empty.classList.add('hidden'); return; }

    const q = query.toLowerCase();

    const taskHits = state.tasks.filter(t =>
        t.text.toLowerCase().includes(q)
    );
    const noteHits = state.notes.filter(n =>
        n.text.toLowerCase().includes(q)
    );

    if (taskHits.length === 0 && noteHits.length === 0) {
        empty.classList.remove('hidden');
        return;
    }
    empty.classList.add('hidden');

    const allHits = [
        ...taskHits.map(t => ({ ...t, _kind: 'task' })),
        ...noteHits.map(n => ({ ...n, _kind: 'note' })),
    ].sort((a, b) => (a.date > b.date ? 1 : -1));

    allHits.forEach(item => {
        const li = document.createElement('li');
        li.className = 'search-result-item';
        const isToday = item.date === todayStr();
        const dateLabel = isToday ? 'Dnes' : formatDate(item.date);
        const icon = item._kind === 'note' ? '✏️' : (item.done ? '✓' : '○');
        const textHighlighted = escHtml(item.text).replace(
            new RegExp(escHtml(query), 'gi'),
            m => `<mark>${m}</mark>`
        );
        li.innerHTML = `
            <span class="sr-icon">${icon}</span>
            <span class="sr-body">
                <span class="sr-text">${textHighlighted}</span>
                <span class="sr-date">${dateLabel}</span>
            </span>
        `;
        li.addEventListener('click', () => {
            state.currentDate = item.date;
            renderDateNav();
            renderWeekStrip();
            renderTasks();
            renderNotes();
            document.getElementById('go-today-btn').classList.toggle('hidden', item.date === todayStr());
            closeSearchModal();
        });
        list.appendChild(li);
    });
}

// ── Settings modal ─────────────────────────────────────────
function openSettingsModal() {
    document.getElementById('summary-time-input').value    = state.settings.summaryTime || '19:30';
    document.getElementById('auto-rollover-input').checked = state.settings.autoRollover !== false;
    document.getElementById('settings-modal').classList.remove('hidden');
    updateNotifDiag();
}

function updateNotifDiag() {
    const el = document.getElementById('notif-diag');
    if (!el) return;
    const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
    const token = localStorage.getItem('fcm_token');
    const tokenShort = token ? token.slice(0, 20) + '…' : 'nenalezen';
    let html = '';
    if (perm === 'granted') {
        html += `<strong style="color:var(--success)">✓ Notifikace povoleny</strong><br>`;
    } else if (perm === 'denied') {
        html += `<strong style="color:var(--danger)">✗ Notifikace zakázány v prohlížeči</strong> – povolte v nastavení Chrome/Android a pak klikněte „Obnovit připojení".<br>`;
    } else {
        html += `<strong style="color:var(--text-muted)">Notifikace nejsou povoleny</strong><br>`;
    }
    html += `FCM token: <span style="font-size:0.8rem;color:var(--text-muted)">${tokenShort}</span><br>`;
    if (!token) {
        html += `<span style="color:var(--danger)">Token není uložen – notifikace nepřicházejí!</span>`;
    }
    el.innerHTML = html;
}

async function refreshNotifConnection() {
    const el = document.getElementById('notif-diag');
    if (el) el.textContent = 'Obnovuji…';
    try {
        let perm = ('Notification' in window) ? Notification.permission : 'unsupported';
        if (perm === 'default') {
            perm = await Notification.requestPermission();
        }
        if (perm !== 'granted') {
            if (el) el.innerHTML = '<strong style="color:var(--danger)">✗ Notifikace nejsou povoleny.</strong> Povolte je v nastavení prohlížeče.';
            return;
        }
        await initFCM();
        if (!fcmToken) {
            if (el) el.innerHTML = '<strong style="color:var(--danger)">✗ Nepodařilo se získat FCM token.</strong> Zkontroluj pravidla Firestore a VAPID klíč.';
            return;
        }
        // test Firestore write
        if (db) {
            try {
                await db.collection('settings').doc('user').set({ token: fcmToken, summaryTime: state.settings.summaryTime || '19:30' }, { merge: true });
            } catch (err) {
                if (el) el.innerHTML = `<strong style="color:var(--danger)">✗ Chyba Firestore:</strong> ${escHtml(err.message)}<br>Zkontroluj Security Rules (viz níže).`;
                showInAppAlert('Chyba Firestore: ' + err.message);
                return;
            }
        }
        await syncAllRemindersToFirestore();
        updateNotifDiag();
        showInAppAlert('Notifikace obnoveny! Token uložen do Firestore.');
    } catch (err) {
        if (el) el.innerHTML = `<strong style="color:var(--danger)">Chyba:</strong> ${escHtml(err.message)}`;
    }
}

function closeSettingsModal() {
    document.getElementById('settings-modal').classList.add('hidden');
}

function saveSettings() {
    state.settings.summaryTime     = document.getElementById('summary-time-input').value || '19:30';
    state.settings.autoRollover    = document.getElementById('auto-rollover-input').checked;
    state.settings.lastSummaryDate = null;
    save();
    closeSettingsModal();
    startSummaryCheck();
    syncSettingsToFirestore();
    showInAppAlert('Nastavení uloženo.');
}

// ── Export / Import ────────────────────────────────────────
function exportData() {
    const backup = {
        version:   2,
        exportedAt: new Date().toISOString(),
        tasks:     state.tasks,
        notes:     state.notes,
        recurring: state.recurring,
        settings:  state.settings,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    const date = todayStr();
    a.href     = url;
    a.download = `itinerar-zaloha-${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showInAppAlert('Záloha stažena.');
}

function importData(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        try {
            const backup = JSON.parse(e.target.result);
            if (!backup.tasks && !backup.notes) throw new Error('Neplatný soubor');

            // Merge: add imported items that don't already exist (by id)
            const existingTaskIds = new Set(state.tasks.map(t => t.id));
            const newTasks = (backup.tasks || []).filter(t => !existingTaskIds.has(t.id));
            state.tasks.push(...newTasks);

            const existingNoteIds = new Set(state.notes.map(n => n.id));
            const newNotes = (backup.notes || []).filter(n => !existingNoteIds.has(n.id));
            state.notes.push(...newNotes);

            const existingRecIds = new Set(state.recurring.map(r => r.id));
            const newRec = (backup.recurring || []).filter(r => !existingRecIds.has(r.id));
            state.recurring.push(...newRec);

            save();
            renderTasks();
            renderNotes();
            closeSettingsModal();
            showInAppAlert(`Importováno: ${newTasks.length} úkolů, ${newNotes.length} nápadů.`);
        } catch (err) {
            showInAppAlert('Chyba při importu — zkontroluj soubor.');
        }
    };
    reader.readAsText(file);
}

// ── Notifications ──────────────────────────────────────────
function checkNotificationPermission() {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
        document.getElementById('notif-banner').classList.remove('hidden');
    }
}

// ── Date navigation ────────────────────────────────────────
function navigateDate(delta) {
    state.currentDate = addDays(state.currentDate, delta);
    // Ensure recurring tasks are spawned for the new date and its vicinity
    let anySpawned = false;
    for (let i = 0; i <= 7; i++) {
        if (spawnRecurringForDate(addDays(state.currentDate, i))) anySpawned = true;
    }
    if (anySpawned) save();
    renderDateNav();
    renderWeekStrip();
    renderTasks();
    renderNotes();
    document.getElementById('go-today-btn').classList.toggle('hidden', state.currentDate === todayStr());
}

// ── Init ───────────────────────────────────────────────────
function init() {
    initDefaultRecurring();
    initSeedNotes();
    migrateSummaryTime();
    migrateParishCleanup();
    cleanupOrphanedRecurringTasks();
    spawnRecurringTasks();
    renderDateNav();
    renderWeekStrip();
    renderTasks();
    renderNotes();
    scheduleAllReminders();
    startSummaryCheck();
    checkAutoRollover();
    checkNotificationPermission();
    switchTab('tasks');
    initFirebase();
    if (Notification.permission === 'granted') initFCM();

    // Mic button
    document.getElementById('mic-btn').addEventListener('click', () => {
        if (isListening) stopListening();
        else             startListening();
    });

    // Transcript actions
    document.getElementById('confirm-voice').addEventListener('click', confirmVoice);
    document.getElementById('discard-voice').addEventListener('click',  discardVoice);

    // Manual add
    // Quick-add bar
    document.getElementById('quick-time-toggle').addEventListener('click', () => {
        const row = document.getElementById('quick-time-row');
        const btn = document.getElementById('quick-time-toggle');
        const hidden = row.classList.toggle('hidden');
        btn.classList.toggle('active', !hidden);
    });

    document.getElementById('confirm-manual').addEventListener('click', () => {
        const text     = document.getElementById('manual-task-input').value.trim();
        const reminder = document.getElementById('manual-time-input').value || null;
        if (!text) return;
        if (state.activeTab === 'notes') {
            addNote(text);
        } else {
            addTask(text, reminder);
        }
        document.getElementById('manual-task-input').value = '';
        document.getElementById('manual-time-input').value = '';
        document.getElementById('quick-time-row').classList.add('hidden');
        document.getElementById('quick-time-toggle').classList.remove('active');
    });

    document.getElementById('manual-task-input').addEventListener('keydown', e => {
        if (e.key === 'Enter') document.getElementById('confirm-manual').click();
    });

    // Date nav
    document.getElementById('prev-day-btn').addEventListener('click', () => navigateDate(-1));
    document.getElementById('next-day-btn').addEventListener('click', () => navigateDate(+1));
    document.getElementById('go-today-btn').addEventListener('click',  () => {
        state.currentDate = todayStr();
        renderDateNav();
        renderTasks();
        renderNotes();
        document.getElementById('go-today-btn').classList.add('hidden');
    });

    // Tab switching
    document.getElementById('tab-tasks').addEventListener('click', () => switchTab('tasks'));
    document.getElementById('tab-notes').addEventListener('click', () => switchTab('notes'));

    // Edit task modal
    document.getElementById('save-edit-task').addEventListener('click', saveEditTask);
    document.getElementById('tomorrow-edit-task').addEventListener('click', () => {
        const id = document.getElementById('edit-task-id').value;
        document.getElementById('edit-task-modal').classList.add('hidden');
        moveToNextDay(id);
    });
    document.getElementById('delete-edit-task').addEventListener('click', () => {
        const id = document.getElementById('edit-task-id').value;
        document.getElementById('edit-task-modal').classList.add('hidden');
        deleteTask(id);
    });
    ['cancel-edit-task', 'cancel-edit-task-2'].forEach(id => {
        document.getElementById(id).addEventListener('click', () => {
            document.getElementById('edit-task-modal').classList.add('hidden');
        });
    });
    document.getElementById('edit-task-text').addEventListener('keydown', e => {
        if (e.key === 'Enter') saveEditTask();
        if (e.key === 'Escape') document.getElementById('edit-task-modal').classList.add('hidden');
    });
    document.getElementById('edit-task-modal').addEventListener('click', e => {
        if (e.target === e.currentTarget) document.getElementById('edit-task-modal').classList.add('hidden');
    });

    // Summary button
    document.getElementById('summary-btn').addEventListener('click', openSummaryModal);
    document.getElementById('close-summary').addEventListener('click', closeSummaryModal);
    document.getElementById('rollover-btn').addEventListener('click', rolloverPendingTasks);
    document.getElementById('dismiss-btn').addEventListener('click',  closeSummaryModal);

    // Search
    document.getElementById('search-btn').addEventListener('click', openSearchModal);
    document.getElementById('close-search').addEventListener('click', closeSearchModal);
    document.getElementById('search-modal').addEventListener('click', e => {
        if (e.target === e.currentTarget) closeSearchModal();
    });
    document.getElementById('search-input').addEventListener('input', e => {
        renderSearchResults(e.target.value);
    });

    // Settings
    document.getElementById('settings-btn').addEventListener('click', openSettingsModal);
    document.getElementById('close-settings').addEventListener('click', closeSettingsModal);
    document.getElementById('save-settings').addEventListener('click',  saveSettings);
    document.getElementById('export-btn').addEventListener('click', exportData);
    document.getElementById('refresh-notif-btn').addEventListener('click', refreshNotifConnection);
    document.getElementById('test-notif-btn').addEventListener('click', () => {
        if (Notification.permission !== 'granted') {
            showInAppAlert('Notifikace nejsou povoleny.');
            return;
        }
        navigator.serviceWorker.ready.then(reg => {
            reg.showNotification('Test připomínky', {
                body: 'Notifikace fungují správně!',
                icon: '/cuddly-barnacle/icon-192.png',
            });
        }).catch(() => {
            new Notification('Test připomínky', { body: 'Notifikace fungují správně!' });
        });
    });
    document.getElementById('import-file').addEventListener('change', e => {
        importData(e.target.files[0]);
        e.target.value = ''; // reset so same file can be imported again if needed
    });

    // Notification banner
    document.getElementById('allow-notif').addEventListener('click', () => {
        Notification.requestPermission().then(permission => {
            document.getElementById('notif-banner').classList.add('hidden');
            if (permission === 'granted') initFCM();
        });
    });
    document.getElementById('deny-notif').addEventListener('click', () => {
        document.getElementById('notif-banner').classList.add('hidden');
    });

    // Recurring modal
    document.getElementById('recurring-btn').addEventListener('click', openRecurringModal);
    document.getElementById('close-recurring').addEventListener('click', closeRecurringModal);
    document.getElementById('recurring-modal').addEventListener('click', e => {
        if (e.target === e.currentTarget) closeRecurringModal();
    });

    // Hours modal
    document.getElementById('hours-btn').addEventListener('click', openHoursModal);
    document.getElementById('close-hours').addEventListener('click', closeHoursModal);
    document.getElementById('hours-modal').addEventListener('click', e => {
        if (e.target === e.currentTarget) closeHoursModal();
    });
    document.getElementById('save-hours').addEventListener('click', () => {
        const today  = todayStr();
        const reddit = parseFloat(document.getElementById('hours-reddit').value) || 0;
        const nadace = parseFloat(document.getElementById('hours-nadace').value) || 0;
        state.hours[today] = { reddit, nadace };
        save();
        renderHoursModal();
        showInAppAlert('Uloženo ✓');

        // Sync weekly+monthly totals to Firestore so the Friday summary can include real numbers
        if (typeof db !== 'undefined' && db) {
            const wk = sumHours(getWeekDates(today));
            const mo = sumHours(getMonthDates(today.slice(0, 7)));
            db.collection('settings').doc('user').set({
                hoursCache: {
                    weekReddit:  wk.reddit,
                    weekNadace:  wk.nadace,
                    monthReddit: mo.reddit,
                    monthNadace: mo.nadace,
                    monthStr:    today.slice(0, 7),
                    savedAt:     Date.now(),
                },
            }, { merge: true }).catch(() => {});
        }
    });

    // Day picker buttons
    document.querySelectorAll('.day-btn').forEach(btn => {
        btn.addEventListener('click', () => btn.classList.toggle('active'));
    });

    // Day preset buttons (Pracovní dny / Víkend / Každý den)
    document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const days = btn.dataset.days.split(',').map(Number);
            document.querySelectorAll('.day-btn').forEach(b => {
                b.classList.toggle('active', days.includes(parseInt(b.dataset.day)));
            });
        });
    });

    // Add recurring manually
    // Recurring mode toggle
    let recurringMode = 'weekly';

    function setRecurringMode(mode) {
        recurringMode = mode;
        ['weekly', 'interval', 'monthly'].forEach(m => {
            document.getElementById(`rec-mode-${m}`).classList.toggle('active', m === mode);
            document.getElementById(`rec-${m}-section`).classList.toggle('hidden', m !== mode);
        });
        if (mode === 'interval' && !document.getElementById('rec-interval-start').value) {
            document.getElementById('rec-interval-start').value = addDays(todayStr(), 1);
        }
    }

    document.getElementById('rec-mode-weekly').addEventListener('click',   () => setRecurringMode('weekly'));
    document.getElementById('rec-mode-interval').addEventListener('click', () => setRecurringMode('interval'));
    document.getElementById('rec-mode-monthly').addEventListener('click',  () => setRecurringMode('monthly'));

    document.getElementById('confirm-recurring').addEventListener('click', () => {
        const text = document.getElementById('rec-task-input').value.trim();
        const time = document.getElementById('rec-time-input').value || null;
        if (!text) { showInAppAlert('Napiš název připomínky.'); return; }

        if (recurringMode === 'interval') {
            const days  = parseInt(document.getElementById('rec-interval-days').value) || 14;
            const start = document.getElementById('rec-interval-start').value;
            if (!start) { showInAppAlert('Vyber datum začátku.'); return; }
            addRecurringInterval(text, time, days, start);
        } else if (recurringMode === 'monthly') {
            const day = parseInt(document.getElementById('rec-monthly-day').value) || 7;
            addRecurringMonthly(text, time, day);
        } else {
            const selDays = getSelectedDays();
            if (selDays.length === 0) { showInAppAlert('Vyber alespoň jeden den.'); return; }
            addRecurring(text, time, selDays);
        }
        document.getElementById('rec-task-input').value = '';
        document.getElementById('rec-time-input').value = '';
        document.querySelectorAll('.day-btn').forEach(b => b.classList.remove('active'));
    });

    // Close modals on overlay click
    document.getElementById('summary-modal').addEventListener('click', e => {
        if (e.target === e.currentTarget) closeSummaryModal();
    });
    document.getElementById('settings-modal').addEventListener('click', e => {
        if (e.target === e.currentTarget) closeSettingsModal();
    });

    // ── Parish list events ─────────────────────────────────
    document.getElementById('tab-parish').addEventListener('click', () => switchTab('parish'));

    document.getElementById('parish-add-btn').addEventListener('click', () => {
        document.getElementById('parish-add-form').classList.remove('hidden');
        document.getElementById('parish-add-btn').classList.add('hidden');
        document.getElementById('parish-new-text').focus();
    });

    document.getElementById('parish-add-cancel').addEventListener('click', () => {
        document.getElementById('parish-add-form').classList.add('hidden');
        document.getElementById('parish-add-btn').classList.remove('hidden');
        document.getElementById('parish-new-text').value = '';
    });

    document.getElementById('parish-add-confirm').addEventListener('click', () => {
        const text = document.getElementById('parish-new-text').value.trim();
        if (!text) return;
        const half = parseInt(document.querySelector('input[name="parish-half"]:checked').value);
        addParishItem(text, half);
        document.getElementById('parish-new-text').value = '';
        document.getElementById('parish-add-form').classList.add('hidden');
        document.getElementById('parish-add-btn').classList.remove('hidden');
    });

    document.getElementById('parish-new-text').addEventListener('keydown', e => {
        if (e.key === 'Enter') document.getElementById('parish-add-confirm').click();
        if (e.key === 'Escape') document.getElementById('parish-add-cancel').click();
    });
}

document.addEventListener('DOMContentLoaded', init);

// ── Service Worker registration + message handling ─────────
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(err => {
            console.warn('SW registration failed:', err);
        });
    });

    // Handle action messages posted back from notification clicks
    navigator.serviceWorker.addEventListener('message', e => {
        if (e.origin && e.origin !== location.origin) return;
        const { type, taskId, hours } = e.data || {};
        if (type === 'sw_task_done') toggleTask(taskId);
        if (type === 'sw_snooze')    snoozeTask(taskId, hours);
    });
}
