let API_BASE = location.origin;
// When packaged as a native app the origin will be 'file://', so set your backend URL here:
if (location.protocol === 'file:') {
    // TODO: Replace with your hosted server URL, e.g. 'https://api.example.com'
    API_BASE = 'https://your-server.example';
    console.warn('Running as native app. Make sure to update API_BASE in script.js to point to your backend.');
}

const signUpBtn = document.getElementById('signUpOverlay');
const signInBtn = document.getElementById('signIn');
const container = document.getElementById('container');
let currentUser = null;
let currentEmergencyId = null;
let selectedDoctor = null;
let socket = null;

signUpBtn.addEventListener('click', () => container.classList.add("right-panel-active"));
signInBtn.addEventListener('click', () => container.classList.remove("right-panel-active"));

const DISEASES = [
    'Fever', 'Cold', 'Cough', 'Back Pain', 'Headache', 'Chest Pain', 'Shortness of Breath', 'Diarrhea', 'Vomiting', 'Allergies',
    'Skin Rash', 'Diabetes', 'Hypertension', 'Asthma', 'Migraine', 'UTI', 'Joint Pain', 'Stomach Ache', 'Ear Pain', 'Sore Throat'
];

const MEDICINES = Array.from({length:50}).map((_,i)=>({ id: 'm'+(i+1), name: [
    'Paracetamol','Ibuprofen','Aspirin','Amoxicillin','Azithromycin','Cetirizine','Loratadine','Omeprazole','Metformin','Atorvastatin',
    'Levocetirizine','Salbutamol','Diclofenac','Cefixime','Ranitidine','Clarithromycin','Cough Syrup','Insulin','Vitamin C','Calcium',
    'Multivitamin','Antacid','Probiotic','Hydrocortisone','Saline','Phenylephrine','Naproxen','Fluconazole','Mupirocin','Gemfibrozil',
    'Tramadol','Doxycycline','Spironolactone','Losartan','Warfarin','Heparin','Sertraline','Escitalopram','Prednisone','Clopidogrel',
    'Omeprazole SR','Levothyroxine','Fexofenadine','Montelukast','Metronidazole','Atenolol','Carbamazepine','Lamotrigine','Gabapentin','Terbinafine'][i%50], price: Math.floor(50 + Math.random()*450) }));

let cart = [];

function renderHealthGrid() {
    const grid = document.getElementById('healthGrid');
    grid.innerHTML = '';
    DISEASES.forEach(d => {
        const div = document.createElement('div');
        div.className = 'h-card';
        div.innerText = d;
        div.onclick = () => { document.getElementById('searchInput').value = d; updateSuggestions(d); doSearch(); };
        grid.appendChild(div);
    });
}

function updateSuggestions(q) {
    const listEl = document.getElementById('suggestionsList');
    if (!q) { listEl.classList.add('hidden'); listEl.innerHTML = ''; return; }
    const ql = q.toLowerCase();
    const matches = DISEASES.filter(d => d.toLowerCase().includes(ql));
    if (matches.length === 0) { listEl.classList.add('hidden'); listEl.innerHTML = ''; return; }
    listEl.classList.remove('hidden');
    listEl.innerHTML = '';
    matches.slice(0, 12).forEach(m => {
        const it = document.createElement('div');
        it.className = 'suggestion-item';
        it.innerText = m;
        it.onclick = () => { document.getElementById('searchInput').value = m; listEl.classList.add('hidden'); doSearch(); };
        listEl.appendChild(it);
    });
}

document.getElementById('searchInput').addEventListener('input', (e) => updateSuggestions(e.target.value));
document.getElementById('searchInput').addEventListener('keydown', (e)=>{ if(e.key==='Enter'){ e.preventDefault(); doSearch(); }});
document.addEventListener('click', (e) => {
    const suggestions = document.getElementById('suggestions');
    if (!suggestions.contains(e.target)) {
        document.getElementById('suggestionsList').classList.add('hidden');
    }
});

window.addEventListener('load', ()=>{ renderHealthGrid(); renderMedicinesList(); renderOrders(); renderPayments(); renderTimetable(); });

function copyHelpline(){ navigator.clipboard?.writeText('+919063348564').then(()=>alert('Number copied to clipboard')); }

function renderMedicinesList(filter){ console.log('renderMedicinesList called', filter); const q = (filter||'').toLowerCase(); const list = document.getElementById('medList'); if(!list){ console.warn('medList element missing'); return; } list.innerHTML=''; MEDICINES.filter(m=>!q||m.name.toLowerCase().includes(q)).forEach(m=>{ const el=document.createElement('div'); el.className = 'med-item'; el.innerHTML=`<h4>${m.name}</h4><div>₹ ${m.price}</div><div style="margin-top:8px"><button class="small-btn" onclick="addToCart('${m.id}')">Add</button></div>`; list.appendChild(el); }); }

function addToCart(mId){ const m = MEDICINES.find(x=>x.id===mId); if(!m) return; const existing = cart.find(c=>c.id===mId); if(existing){ existing.qty++; } else { cart.push({ id:m.id, name:m.name, price:m.price, qty:1 }); } renderCart(); }

function renderCart(){ const el = document.getElementById('cartItems'); el.innerHTML=''; let total=0; cart.forEach(c=>{ total += c.price * c.qty; const d = document.createElement('div'); d.innerHTML=`${c.name} x ${c.qty} - ₹ ${c.price*c.qty} <button class="small-btn" onclick="removeFromCart('${c.id}')">Remove</button>`; el.appendChild(d); }); document.getElementById('cartTotal').innerText = `Total: ₹ ${total}`; }

function removeFromCart(id){ cart = cart.filter(c=>c.id!==id); renderCart(); }

async function checkoutCart(){ if(cart.length===0) return alert('Cart empty'); const payload = { userId: currentUser?currentUser.id:'guest', items: cart, total: cart.reduce((s,c)=>s+c.price*c.qty,0) }; try { const res = await fetch(API_BASE+'/orders',{ method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) }); const data = await res.json(); if(res.ok){ // create payment
            const pay = await fetch(API_BASE+'/payments',{ method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ userId: payload.userId, orderId: data.id, amount: payload.total }) }); const p = await pay.json(); if(pay.ok){ alert('Order placed and paid.'); cart=[]; renderCart(); loadOrders(); renderPayments(); } else { alert('Payment failed'); } } else { alert('Order failed'); } } catch(err){ // offline fallback
        const orders = JSON.parse(localStorage.getItem('orders_local')||'[]'); const id = 'o'+Date.now(); orders.push({ id, ...payload, createdAt: new Date().toISOString() }); localStorage.setItem('orders_local', JSON.stringify(orders)); const payments = JSON.parse(localStorage.getItem('payments_local')||'[]'); payments.push({ id:'p'+Date.now(), userId: payload.userId, amount: payload.total, description:'Offline order payment', createdAt: new Date().toISOString() }); localStorage.setItem('payments_local', JSON.stringify(payments)); alert('Offline: order and payment saved locally.'); cart=[]; renderCart(); renderOrders(); renderPayments(); } }

function loadOrders(){ const remote=[]; const local = JSON.parse(localStorage.getItem('orders_local')||'[]'); return remote.concat(local); }

function renderOrders(){ const list = document.getElementById('orderList'); const orders = loadOrders(); if(!list) return; list.innerHTML=''; if(orders.length===0) list.innerText='No orders yet.'; orders.forEach(o=>{ const d=document.createElement('div'); d.innerHTML=`<strong>Order ${o.id}</strong> • ₹ ${o.total||o.items.reduce((s,i)=>s+i.price*i.qty,0)} • ${o.createdAt||''}`; list.appendChild(d); }); }

function addManualPayment(){ const amt = Number(document.getElementById('payAmount').value||0); const desc = document.getElementById('payDesc').value||''; if(!amt) return alert('Enter amount'); const p = { id:'p'+Date.now(), userId: currentUser?currentUser.id:'guest', amount: amt, description: desc, createdAt: new Date().toISOString() }; const payments = JSON.parse(localStorage.getItem('payments_local')||'[]'); payments.push(p); localStorage.setItem('payments_local', JSON.stringify(payments)); renderPayments(); alert('Payment recorded locally'); }

function renderPayments(){ const list = document.getElementById('paymentsList'); const locals = JSON.parse(localStorage.getItem('payments_local')||'[]'); list.innerHTML=''; let total=0; locals.forEach(p=>{ total+=p.amount; const d=document.createElement('div'); d.innerText = `${p.createdAt||''} • ₹ ${p.amount} • ${p.description||''}`; list.appendChild(d); }); document.getElementById('paymentsTotal').innerText = `Total Spent: ₹ ${total}`; }

function renderTimetable(){ console.log('renderTimetable called'); const tt = JSON.parse(localStorage.getItem('timetable')||'{}'); const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']; const container = document.getElementById('timetableDays'); if(!container){ console.warn('timetableDays element missing'); return; } container.innerHTML=''; days.forEach(day=>{ const d=document.createElement('div'); d.className='timetable-day'; d.innerHTML = `<h4>${day}</h4><div id="day-${day}"></div>`; const listEl = d.querySelector(`#day-${day}`); const entries = tt[day]||[]; if(entries.length===0) listEl.innerHTML='<div style="color:#aaa">No entries</div>'; else entries.forEach((en, idx)=>{ const e=document.createElement('div'); e.className='timetable-entry'; e.style.display='flex'; e.style.justifyContent='space-between'; e.style.alignItems='center'; const textSpan=document.createElement('span'); textSpan.textContent=`${en.time} • ${en.type} • ${en.note}`; const delBtn=document.createElement('button'); delBtn.className='small-btn'; delBtn.textContent='Delete'; delBtn.style.marginLeft='10px'; delBtn.onclick=()=>deleteTimetableEntry(day, idx); e.appendChild(textSpan); e.appendChild(delBtn); listEl.appendChild(e); }); container.appendChild(d); }); }

function addTimetableEntry(){ const day=document.getElementById('ttDay').value; const time=document.getElementById('ttTime').value; const type=document.getElementById('ttType').value; const note=document.getElementById('ttNote').value; if(!time) return alert('Select time'); const tt = JSON.parse(localStorage.getItem('timetable')||'{}'); tt[day]=tt[day]||[]; tt[day].push({ time, type, note }); localStorage.setItem('timetable', JSON.stringify(tt)); renderTimetable(); }

function deleteTimetableEntry(day, index){ const tt = JSON.parse(localStorage.getItem('timetable')||'{}'); if(tt[day] && tt[day][index]){ tt[day].splice(index, 1); if(tt[day].length===0) delete tt[day]; localStorage.setItem('timetable', JSON.stringify(tt)); renderTimetable(); } }

function exportTimetable(){ const tt = localStorage.getItem('timetable')||'{}'; const blob = new Blob([tt], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download = 'timetable.json'; a.click(); URL.revokeObjectURL(url); }

function importTimetable(e){ const f = e.target.files[0]; if(!f) return; const r=new FileReader(); r.onload = (ev)=>{ try{ const data = JSON.parse(ev.target.result); localStorage.setItem('timetable', JSON.stringify(data)); renderTimetable(); alert('Imported timetable'); }catch(err){ alert('Invalid file'); } }; r.readAsText(f); }

document.getElementById('medSearch')?.addEventListener('keydown', (e)=>{ if(e.key==='Enter'){ e.preventDefault(); renderMedicinesList(e.target.value); } });


async function registerUser() {
    const user = {
        name: document.getElementById('rName').value,
        mobile: document.getElementById('rMobile').value,
        altMobile: document.getElementById('rAltMobile').value,
        email: document.getElementById('rEmail').value,
        digi: document.getElementById('rDigi').value,
        password: document.getElementById('rPass').value
    };

    if (!user.mobile || !user.password) {
        alert("Please fill in required fields.");
        return;
    }

    try {
        const res = await fetch(API_BASE + '/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(user)
        });
        const data = await res.json();
        if (res.ok) {
            alert('Registration successful (server). Please login.');
            container.classList.remove('right-panel-active');
            return;
        } else {
            alert('Registration failed (server): ' + (data.message || res.status));
            return;
        }
    } catch (err) {
        console.warn('Register network failed, falling back to localStorage', err);
        const localUser = { name: user.name, mobile: user.mobile, password: user.password, email: user.email };
        localStorage.setItem('local_user_' + user.mobile, JSON.stringify(localUser));
        alert('Server not reachable. Saved account locally — please login (local).');
        container.classList.remove('right-panel-active');
    }
}

async function loginUser() {
    const identifier = document.getElementById('lUser').value;
    const password = document.getElementById('lPass').value;

    if (!identifier || !password) {
        alert('Please enter mobile/email and password.');
        return;
    }

    const payload = { mobileOrEmail: identifier, password };

    try {
        const res = await fetch(API_BASE + '/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (res.ok) {
            currentUser = data.user;
            localStorage.setItem('token', data.accessToken);
            document.getElementById('authWrapper').classList.add('hidden');
            document.getElementById('dashboard').classList.remove('hidden');
            document.getElementById('serverStatus').innerText = 'Server: Online (authenticated via server)';
            return;
        } else {
            alert('Login failed (server): ' + (data.message || res.status));
            return;
        }
    } catch (err) {
        console.warn('Login network failed, falling back to localStorage check', err);
        document.getElementById('serverStatus').innerText = 'Server: Offline — using local accounts';
        const keys = Object.keys(localStorage).filter(k => k.startsWith('local_user_'));
        for (const k of keys) {
            const u = JSON.parse(localStorage.getItem(k));
            if ((u.mobile === identifier || u.email === identifier) && u.password === password) {
                currentUser = { id: 'local:' + u.mobile, name: u.name, mobile: u.mobile };
                localStorage.setItem('token', 'local-token-' + currentUser.id);
                alert('Logged in locally (offline).');
                document.getElementById('authWrapper').classList.add('hidden');
                document.getElementById('dashboard').classList.remove('hidden');
                return;
            }
        }
        alert('Unable to reach server and no local account matched. Start the server with `npm start` in the `server/` folder or connect to the network.');
    }
}

async function checkServer() {
    try {
        const res = await fetch(API_BASE + '/');
        if (res.ok) {
            document.getElementById('serverStatus').innerText = 'Server: Online';
            return true;
        }
    } catch (err) {
        document.getElementById('serverStatus').innerText = 'Server: Offline';
        return false;
    }
}

function showLocalAccounts() {
    const keys = Object.keys(localStorage).filter(k => k.startsWith('local_user_'));
    const list = document.getElementById('localList');
    if (keys.length === 0) return list.innerText = 'No local accounts saved.';
    list.innerHTML = '';
    keys.forEach(k => {
        const u = JSON.parse(localStorage.getItem(k));
        const div = document.createElement('div');
        div.innerText = `${u.name || '-'} • ${u.mobile} • ${u.email || '-'} `;
        list.appendChild(div);
    });
}

function clearLocalAccounts() {
    const keys = Object.keys(localStorage).filter(k => k.startsWith('local_user_'));
    keys.forEach(k => localStorage.removeItem(k));
    document.getElementById('localList').innerText = 'Cleared local accounts.';
}

setInterval(checkServer, 5000);
checkServer();

function handleEmergency() {
    const check = confirm("CONFIRM EMERGENCY: Do you want to connect to a nearby hospital?");
    if (!check) return;

    if (!navigator.geolocation) {
        startEmergency({ lat: 0, lon: 0 });
        return;
    }

    navigator.geolocation.getCurrentPosition((pos) => {
        startEmergency({ lat: pos.coords.latitude, lon: pos.coords.longitude });
    }, (err) => {
        console.warn('Geolocation failed', err);
        startEmergency({ lat: 0, lon: 0 });
    });
}

async function startEmergency(location) {
    const payload = {
        userId: currentUser ? currentUser.id : 'guest',
        location,
        confirm: true,
        details: 'Emergency requested via app.'
    };

    const res = await fetch(API_BASE + '/emergencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (res.ok) {
        currentEmergencyId = data.emergencyId;
        switchTab('emergency-tracking');
        document.getElementById('emergencyInfo').innerText = 'Status: ' + data.status;
        connectSocket(currentEmergencyId);
    } else {
        alert('Failed to start emergency: ' + (data.message || res.status));
    }
}

function connectSocket(emergencyId) {
    if (socket) socket.disconnect();
    socket = io(API_BASE);

    socket.on('connect', () => {
        console.log('Socket connected');
        socket.emit('subscribeToEmergency', { emergencyId });
    });

    socket.on('vehicleLocation', (payload) => {
        const vehicleInfo = `Vehicle: ${payload.vehicleId} | Driver: ${payload.driver} | lat:${payload.lat.toFixed(5)} lon:${payload.lon.toFixed(5)} | ETA:${payload.eta} min`;
        document.getElementById('mapPlaceholder').textContent = vehicleInfo;
        document.getElementById('emergencyInfo').textContent = 'Status: ' + payload.status;
    });

    socket.on('connect_error', (error) => {
        console.error('Socket connection error:', error);
        document.getElementById('emergencyInfo').textContent = 'Connection error: ' + error.message;
    });

    socket.on('disconnect', () => {
        console.log('Socket disconnected');
        document.getElementById('emergencyInfo').textContent = 'Connection disconnected';
    });
}

async function endEmergency() {
    if (!currentEmergencyId) return;
    await fetch(API_BASE + `/emergencies/${currentEmergencyId}/close`, { method: 'POST' });
    document.getElementById('mapPlaceholder').textContent = 'Emergency ended.';
    document.getElementById('emergencyInfo').textContent = '';
    if (socket) socket.disconnect();
    currentEmergencyId = null;
}

async function doSearch() {
    const q = document.getElementById('searchInput').value || '';
    try {
        const res = await fetch(API_BASE + '/doctors?query=' + encodeURIComponent(q));
        const data = await res.json();
        const list = document.getElementById('resultsList');
        list.innerHTML = '';
        if (data.length === 0) {
            list.innerHTML = '<div class="result-item">' + (t('no_doctors') || 'No doctors found.') + '</div>';
            return;
        }
        data.forEach(doc => {
            const div = document.createElement('div');
            div.className = 'result-item';
            const docName = document.createElement('strong');
            docName.textContent = doc.name;
            const docInfo = document.createElement('div');
            docInfo.textContent = doc.specialty + ' • ' + doc.fee + ' INR • ' + (doc.available ? 'Available' : 'Busy');
            const docDetails = document.createElement('div');
            docDetails.appendChild(docName);
            docDetails.appendChild(docInfo);
            const viewBtn = document.createElement('button');
            viewBtn.className = 'small-btn';
            viewBtn.textContent = 'View';
            viewBtn.onclick = () => viewDoctor(doc.id);
            const btnDiv = document.createElement('div');
            btnDiv.appendChild(viewBtn);
            div.appendChild(docDetails);
            div.appendChild(btnDiv);
            list.appendChild(div);
        });
    } catch (err) {
        const list = document.getElementById('resultsList');
        list.innerHTML = '';
        const mq = q.toLowerCase();
        const medMatches = MEDICINES.filter(m => m.name.toLowerCase().includes(mq));
        if (medMatches.length > 0) {
            const h = document.createElement('h4');
            h.textContent = 'Medicine Results (local)';
            list.appendChild(h);
            medMatches.slice(0, 20).forEach(m => {
                const el = document.createElement('div');
                el.className = 'result-item';
                const medName = document.createElement('strong');
                medName.textContent = m.name;
                const medPrice = document.createElement('div');
                medPrice.textContent = '₹ ' + m.price;
                const medDetails = document.createElement('div');
                medDetails.appendChild(medName);
                medDetails.appendChild(medPrice);
                const addBtn = document.createElement('button');
                addBtn.className = 'small-btn';
                addBtn.textContent = 'Add';
                addBtn.onclick = () => addToCart(m.id);
                const btnDiv = document.createElement('div');
                btnDiv.appendChild(addBtn);
                el.appendChild(medDetails);
                el.appendChild(btnDiv);
                list.appendChild(el);
            });
        } else {
            list.innerHTML = '<div class="result-item">No results found.</div>';
        }
    }
}

async function viewDoctor(id) {
    const res = await fetch(API_BASE + '/doctors/' + id);
    const doc = await res.json();
    selectedDoctor = doc;
    const detailsEl = document.getElementById('doctorDetails');
    detailsEl.innerHTML = '';
    const title = document.createElement('h3');
    title.textContent = doc.name;
    const specialty = document.createElement('p');
    specialty.textContent = doc.specialty;
    const fee = document.createElement('p');
    fee.textContent = 'Fee: ' + doc.fee + ' INR';
    const bio = document.createElement('p');
    bio.textContent = doc.bio || '';
    detailsEl.appendChild(title);
    detailsEl.appendChild(specialty);
    detailsEl.appendChild(fee);
    detailsEl.appendChild(bio);
    document.getElementById('doctor-modal').classList.remove('hidden');
}

function closeDoctorModal() {
    document.getElementById('doctor-modal').classList.add('hidden');
}

function openAppointmentModal() {
    document.getElementById('doctor-modal').classList.add('hidden');
    document.getElementById('appointment-modal').classList.remove('hidden');
}

function closeAppointmentModal() {
    document.getElementById('appointment-modal').classList.add('hidden');
}

async function confirmBooking() {
    const mode = document.getElementById('apptMode').value;
    const scheduledAt = document.getElementById('apptDate').value;
    if (!selectedDoctor) return alert('No doctor selected');
    if (!scheduledAt) return alert('Select date & time');

    const payload = {
        userId: currentUser ? currentUser.id : 'guest',
        doctorId: selectedDoctor.id,
        mode,
        scheduledAt,
        amount: selectedDoctor.fee
    };

    const res = await fetch(API_BASE + '/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (res.ok) {
        const pay = await fetch(API_BASE + '/payments', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: payload.userId, appointmentId: data.id, amount: payload.amount })
        });
        const pdata = await pay.json();
        if (pay.ok) {
            alert('Appointment booked and payment successful.');
            closeAppointmentModal();
        } else {
            alert('Payment failed: ' + (pdata.message || pay.status));
        }
    } else {
        alert('Booking failed: ' + (data.message || res.status));
    }
}

function switchTab(tabId) {
    const tabs = document.querySelectorAll('.tab-content');
    tabs.forEach(tab => tab.classList.add('hidden'));
    document.getElementById(tabId + '-tab')?.classList.remove('hidden');
}

// Disease -> related symptoms mapping for the Q&A flow
const DISEASE_SYMPTOMS = {
    'Cold': ['Sneezing','Runny nose','Sore throat','Mild fever'],
    'Fever': ['High temperature','Chills','Sweating','Headache'],
    'Cough': ['Dry cough','Productive cough','Chest tightness','Throat irritation'],
    'Headache': ['Throbbing pain','Sensitivity to light','Nausea','Dizziness'],
    'Back Pain': ['Lower back ache','Stiffness','Muscle spasms','Radiating pain'],
    'Chest Pain': ['Sharp chest pain','Pressure','Shortness of breath','Sweating'],
    // fallback symptoms for general issues
};

// Simple translations (English, Telugu, Hindi)
const TRANSLATIONS = {
    en: {
        sign_up: 'Sign Up', sign_in: 'Sign In', emergency: '🚨 EMERGENCY', search_placeholder: 'Search your health problem...',
        no_doctors: 'No doctors found.', call_now: 'Call Now', submit_feedback: 'Submit Feedback', problem_description: 'Describe your problem...', contact_doctor: 'Contact Doctor', yes: 'Yes', no: 'No', symptoms_title: 'Related symptoms', problem_title: 'Describe your problem', feedback_placeholder: 'Describe your experience or advice...', helpline: 'Helpline Center', helpline_info: 'If you face any issue with payments, reports, or tracking, contact our helpline:', support_247: '24/7 Support:', copy_number: 'Copy Number', book_appointment: 'Book Appointment', show_local_accounts: 'Show Local Accounts', clear_local_accounts: 'Clear Local Accounts'
    },
    te: {
        sign_up: 'సైన్ అప్', sign_in: 'సైన్ ఇన్', emergency: 'ఎమర్జెన్సీ', search_placeholder: 'మీ ఆరోగ్య సమస్యను శోధించండి...',
        no_doctors: 'డాక్టర్లు కనబడలేదు.', call_now: 'ఇప్పుడే కాల్ చేయండి', submit_feedback: 'ఫీడ్‌బ్యాక్ పంపండి', problem_description: 'మీ సమస్య వివరించండి...', contact_doctor: 'డాక్టర్‌ని సంప్రదించండి', yes: 'అవును', no: 'కాదు', symptoms_title: 'సంబంధిత లక్షణాలు', problem_title: 'మీ సమస్యను వివరించండి', feedback_placeholder: 'మీ అనుభవం లేదా సలహాను వివరించండి...', helpline: 'హెల్ప్‌లైన్ కేంద్రం', helpline_info: 'మీకు చెల్లింపులు, నివేదికలు లేదా ట్రాకింగ్‌లో ఏదైనా సమస్య ఉంటే, మా హెల్ప్‌లైన్‌ను సంప్రదించండి:', support_247: '24/7 సపోర్ట్:', copy_number: 'నంబర్ కాపీ చేయండి', book_appointment: 'అపాయింట్‌మెంట్ బుక్ చేయండి', show_local_accounts: 'లోకల్ అకౌంట్స్ చూపించు', clear_local_accounts: 'లోకల్ అకౌంట్స్ క్లియర్ చేయి'
    },
    hi: {
        sign_up: 'साइन अप', sign_in: 'साइन इन', emergency: 'इमरजेंसी', search_placeholder: 'अपनी स्वास्थ्य समस्या खोजें...',
        no_doctors: 'कोई डॉक्टर नहीं मिला।', call_now: 'अब कॉल करें', submit_feedback: 'प्रतिक्रिया सबमिट करें', problem_description: 'अपनी समस्या बताएं...', contact_doctor: 'डॉक्टर से संपर्क करें', yes: 'हाँ', no: 'नहीं', symptoms_title: 'संबंधित लक्षण', problem_title: 'अपनी समस्या बताएं', feedback_placeholder: 'अपने अनुभव या सुझाव बताएं...', helpline: 'हेल्पलाइन सेंटर', helpline_info: 'यदि आपको भुगतान, रिपोर्ट या ट्रैकिंग से संबंधित कोई समस्या है, तो हमारी हेल्पलाइन से संपर्क करें:', support_247: '24/7 सपोर्ट:', copy_number: 'नंबर कॉपी करें', book_appointment: 'अपॉइंटमेंट बुक करें', show_local_accounts: 'लोकल अकाउंट दिखाएँ', clear_local_accounts: 'लोकल अकाउंट क्लियर करें'
    }
};

let currentLang = localStorage.getItem('lang') || 'en';
function setLanguage(lang){ currentLang = lang; localStorage.setItem('lang', lang); console.log('Language set to', lang); applyTranslations(); }
function t(key){ return (TRANSLATIONS[currentLang] && TRANSLATIONS[currentLang][key]) || TRANSLATIONS['en'][key] || key; }
function applyTranslations(){
    // data-i18n text nodes
    document.querySelectorAll('[data-i18n]').forEach(el=>{ el.innerText = t(el.getAttribute('data-i18n')); });
    // placeholders
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el=>{ el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder'))); });
    console.log('Translations applied:', currentLang);
}
// ensure translations are applied after DOM is ready
window.addEventListener('DOMContentLoaded', applyTranslations);

// Language selector hookup
const langSelect = document.getElementById('langSelect');
if(langSelect){ langSelect.value = currentLang; langSelect.addEventListener('change', (e)=> setLanguage(e.target.value)); }
applyTranslations();

// Symptom modal flow
let currentDiagnoseIssue = null;
let symptomResponses = {}; // symptom -> true/false
function diagnose(issue){
    currentDiagnoseIssue = issue;
    const symptoms = DISEASE_SYMPTOMS[issue] || ['Do you have this symptom?','Is it severe?'];
    const list = document.getElementById('symptomList');
    list.innerHTML = '';
    symptomResponses = {};
    symptoms.forEach(s=>{
        const row = document.createElement('div');
        row.className = 'symptom-row';
        const label = document.createElement('div'); label.innerText = s; label.style.marginBottom='6px';
        const yesBtn = document.createElement('button'); yesBtn.className='small-btn'; yesBtn.innerText = t('yes'); yesBtn.onclick = ()=>{ symptomResponses[s]=true; yesBtn.style.opacity='1'; noBtn.style.opacity='0.6'; };
        const noBtn = document.createElement('button'); noBtn.className='small-btn'; noBtn.innerText = t('no'); noBtn.style.marginLeft='8px'; noBtn.onclick = ()=>{ symptomResponses[s]=false; noBtn.style.opacity='1'; yesBtn.style.opacity='0.6'; };
        yesBtn.style.opacity='0.6'; noBtn.style.opacity='0.6';
        const btnWrap = document.createElement('div'); btnWrap.appendChild(yesBtn); btnWrap.appendChild(noBtn);
        row.appendChild(label); row.appendChild(btnWrap); list.appendChild(row);
    });
    document.getElementById('symptomSubmitBtn').innerText = t('submit_feedback') || 'Submit';
    document.getElementById('symptom-modal').classList.remove('hidden');
}
function closeSymptomModal(){ document.getElementById('symptom-modal').classList.add('hidden'); }

document.getElementById('symptomSubmitBtn').addEventListener('click', ()=>{
    // if any symptom true, show doctor call options; else open problem modal
    const anyYes = Object.values(symptomResponses).some(v=>v===true);
    closeSymptomModal();
    if(anyYes){
        // fetch doctors for the issue
        doSearchForDoctors(currentDiagnoseIssue).then(docs=>{
            if(!docs || docs.length===0){ alert(t('no_doctors')); return; }
            // quick selection: if single, ask to call; if multiple, prompt for index
            if(docs.length === 1){
                const d = docs[0];
                if(confirm(`Call ${d.name} (${d.specialty}) now?`)){
                    callDoctor(d.id);
                }
            } else {
                const listText = docs.map((d,i)=>`${i+1}. ${d.name} • ${d.specialty} ${d.phone?(' • '+d.phone):''}`).join('\n');
                const sel = prompt('Available doctors:\n\n'+listText+'\n\nEnter number to call or leave blank:');
                const idx = Number(sel) - 1;
                if(!isNaN(idx) && docs[idx]) callDoctor(docs[idx].id);
            }
        }).catch(err=>{ console.warn(err); alert(t('no_doctors')); });
    } else {
        // open problem modal
        document.getElementById('problemText').value='';
        document.getElementById('problem-modal').classList.remove('hidden');
    }
});

async function simulateCall(doctorName, phone){
    if(phone){
        // register the call request with backend (prototype)
        try{
            await fetch(API_BASE + '/call-requests', { method: 'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ doctorId: doctorName, userId: currentUser?currentUser.id:'guest' }) });
        }catch(e){ console.warn('Call request failed to save on server', e); }
        // attempt to initiate phone call if possible
        try{
            window.location.href = 'tel:' + phone;
        }catch(e){ alert('Please call: ' + phone); }
        const calls = JSON.parse(localStorage.getItem('call_logs')||'[]');
        calls.push({ id: 'c'+Date.now(), doctor: doctorName, phone, at: new Date().toISOString() });
        localStorage.setItem('call_logs', JSON.stringify(calls));
    } else {
        alert('No phone number available for this doctor.');
    }
}

async function callDoctor(docId){
    try{
        const res = await fetch(API_BASE + '/doctors/' + docId);
        if(!res.ok) return alert('Doctor not found');
        const doc = await res.json();
        if(doc.phone){
            // use simulateCall to handle logging + call
            simulateCall(docId, doc.phone);
        } else {
            alert('No phone number available for this doctor.');
        }
    }catch(e){ console.warn(e); alert('Unable to initiate call.'); }
}

async function doSearchForDoctors(q){
    try{
        const res = await fetch(API_BASE + '/doctors?query=' + encodeURIComponent(q));
        if(!res.ok) return [];
        const data = await res.json(); return data;
    }catch(e){
        return [];
    }
}

function closeProblemModal(){ document.getElementById('problem-modal').classList.add('hidden'); }
document.getElementById('submitProblemBtn').addEventListener('click', async ()=>{
    const text = document.getElementById('problemText').value || '';
    if(!text) return alert(t('problem_description'));
    // try to POST to backend; if fails, save locally
    try{
        const res = await fetch(API_BASE + '/contact-requests', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ issue: currentDiagnoseIssue, description: text, at: new Date().toISOString() }) });
        if(res.ok){ alert('Request sent'); closeProblemModal(); return; }
    }catch(err){ console.warn('Contact request failed, saving locally', err); }
    const requests = JSON.parse(localStorage.getItem('contact_requests')||'[]');
    requests.push({ id:'r'+Date.now(), issue: currentDiagnoseIssue, description: text, at: new Date().toISOString() });
    localStorage.setItem('contact_requests', JSON.stringify(requests));
    alert('Saved request locally. A doctor will contact you when online.'); closeProblemModal();
});

// Add feedback form submission handler
document.getElementById('submitFeedbackBtn')?.addEventListener('click', async () => {
    const feedback = document.getElementById('feedbackBox').value || '';
    if (!feedback) return alert('Please enter your feedback');
    try {
        const res = await fetch(API_BASE + '/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ feedback, userId: currentUser ? currentUser.id : 'guest', at: new Date().toISOString() })
        });
        if (res.ok) {
            alert('Thank you for your feedback!');
            document.getElementById('feedbackBox').value = '';
        } else {
            throw new Error('Feedback submission failed');
        }
    } catch (err) {
        console.warn('Feedback submission error, saving locally', err);
        const feedbacks = JSON.parse(localStorage.getItem('feedbacks_local') || '[]');
        feedbacks.push({ id: 'f' + Date.now(), feedback, userId: currentUser ? currentUser.id : 'guest', at: new Date().toISOString() });
        localStorage.setItem('feedbacks_local', JSON.stringify(feedbacks));
        alert('Feedback saved locally.');
        document.getElementById('feedbackBox').value = '';
    }
});

applyTranslations();


