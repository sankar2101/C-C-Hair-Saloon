const $ = s => document.querySelector(s);
let currentData = null;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function api(url, options = {}) {
    const r = await fetch(url, { headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }, ...options });
    const data = await r.json().catch(() => ({})); if (!r.ok) throw new Error(data.error || 'Something went wrong.'); return data;
}

function showDashboard() {
    $('#loginPanel').classList.add('hidden');
    $('#dashboard').classList.remove('hidden'); 
    $('#logout').classList.remove('hidden'); 
    loadDashboard();

    document.dispatchEvent(new Event('admin:ready'));
}

async function checkSession() {
    try {
        const x = await api('/api/admin/me'); if (x.authenticated) showDashboard();
    } catch { }
}

$('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
        await api('/api/admin/login', { method: 'POST', body: JSON.stringify(body) });
        $('#loginMessage').textContent = ''; showDashboard();
    } catch (err) { $('#loginMessage').textContent = err.message; }
});

$('#logout').addEventListener('click', async () => { await api('/api/admin/logout', { method: 'POST' }); location.reload(); });

document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => { document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === b));['appointments', 'settings', 'employees'].forEach(t => $(`#${t}Tab`).classList.toggle('hidden', t !== b.dataset.tab)); }));

async function loadDashboard() {
    try {
        currentData = await api('/api/admin/overview');
        $('#todayCount').textContent = currentData.total;
        renderAppointments(currentData.appointments);
        renderSettings(currentData.settings);
        renderEmployees(currentData.employees);
        renderLeaves(currentData.leaves);
    } catch (e) {
        alert(e.message);

    }
}

function renderAppointments(rows) {
    $('#appointmentRows').innerHTML = rows.length ? rows.map(a => `<tr><td>${esc(a.appointment_date)}</td><td>${esc(a.start_time)}–${esc(a.end_time)}</td><td>${esc(a.customer_name)}</td><td>${esc(a.phone)}</td><td>${esc(a.service)}</td><td>${esc(a.employee_name || 'Unassigned')}</td><td>${esc(a.status)}</td><td><select data-id="${a.id}" class="status-select"><option ${a.status === 'Booked' ? 'selected' : ''}>Booked</option><option ${a.status === 'Confirmed' ? 'selected' : ''}>Confirmed</option><option ${a.status === 'Completed' ? 'selected' : ''}>Completed</option><option ${a.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option></select></td></tr>`).join('') : '<tr><td colspan="8">No appointments found.</td></tr>';

    document.querySelectorAll('.status-select').forEach(s => s.addEventListener('change', async () => { try { await api(`/api/admin/appointments/${s.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ status: s.value }) }); loadDashboard(); } catch (e) { alert(e.message); } }));
}

function renderSettings(s) {
    const f = $('#settingsForm');['salonName', 'openTime', 'closeTime', 'maxPerSlot', 'employeesCount'].forEach(k => {
        if (f.elements[k]) f.elements[k].value = s[k]
    });
    const schedule = JSON.parse(s.daySchedule || '{}');
    for (let d = 0; d < 7; d++) {
        const x = schedule[d] || { enabled: false, openTime: s.openTime, closeTime: s.closeTime, maxPerSlot: Number(s.maxPerSlot) }; f.querySelector(`[name="dayEnabled"][value="${d}"]`).checked = !!x.enabled; f.elements[`dayOpen${d}`].value = x.openTime; f.elements[`dayClose${d}`].value = x.closeTime; f.elements[`dayCap${d}`].value = x.maxPerSlot;
    }
}

function renderEmployees(rows) { $('#employeeList').innerHTML = rows.map(e => `<div class="employee-row"><div><b>${esc(e.name)}</b><small>${esc(e.role)} · ${e.active ? 'Active' : 'Inactive'}</small></div><button class="ghost" data-id="${e.id}" data-active="${e.active ? 0 : 1}">${e.active ? 'Deactivate' : 'Activate'}</button></div>`).join(''); $('#leaveEmployee').innerHTML = '<option value="">Select employee</option>' + rows.filter(e => e.active).map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join(''); document.querySelectorAll('#employeeList button').forEach(b => b.addEventListener('click', async () => { try { await api(`/api/admin/employees/${b.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ active: Number(b.dataset.active) }) }); loadDashboard(); } catch (e) { alert(e.message); } })); }

function renderLeaves(rows) {
    $('#leaveList').innerHTML = rows.length ? rows.map(l => `<div class="employee-row"><div><b>${esc(l.employee_name)} · ${esc(l.leave_date)}</b><small>${esc(l.note || 'Day off')}</small></div><button class="ghost" data-leave-id="${l.id}">Remove</button></div>`).join('') : '<p class="subnote">No upcoming employee leave recorded.</p>';

    document.querySelectorAll('[data-leave-id]').forEach(b => b.addEventListener('click', async () => {
        try {
            await api(`/api/admin/leaves/${b.dataset.leaveId}`, { method: 'DELETE' });
            loadDashboard();
        } catch (e) { alert(e.message); }
    }));
}

$('#settingsForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.currentTarget, daySchedule = {};
    for (let d = 0; d < 7; d++)daySchedule[d] = { enabled: f.querySelector(`[name="dayEnabled"][value="${d}"]`).checked, openTime: f.elements[`dayOpen${d}`].value, closeTime: f.elements[`dayClose${d}`].value, maxPerSlot: Number(f.elements[`dayCap${d}`].value) };
    const body = { salonName: f.elements.salonName.value, openTime: f.elements.openTime.value, closeTime: f.elements.closeTime.value, maxPerSlot: Number(f.elements.maxPerSlot.value), workingDays: Object.keys(daySchedule).filter(d => daySchedule[d].enabled).map(Number), daySchedule };
    try {
        await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify(body) }); $('#settingsMessage').textContent = 'Settings saved successfully.';
        loadDashboard();
    } catch (err) { $('#settingsMessage').textContent = err.message; }
});

$('#employeeForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.currentTarget, fd = new FormData(f), body = {
        name: fd.get('name'), role: fd.get('role'), openTime: fd.get('openTime'), closeTime: fd.get('closeTime'), workdays: fd.getAll('workdays')

    }; try {
        await api('/api/admin/employees', { method: 'POST', body: JSON.stringify(body) });
        f.reset(); f.elements.openTime.value = '09:00'; f.elements.closeTime.value = '18:00'; f.querySelectorAll('[name="workdays"]').forEach(x => x.checked = x.value !== '0'); loadDashboard();
    } catch (err) { alert(err.message); }
});

$('#leaveForm').addEventListener('submit', async e => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
        await api('/api/admin/leaves', { method: 'POST', body: JSON.stringify(body) }); e.currentTarget.reset();
        loadDashboard();
    } catch (err) { alert(err.message); }
});

$('#filterDate').addEventListener('change', async () => {
    try {
        const rows = await api(`/api/admin/appointments?date=${encodeURIComponent($('#filterDate').value)}`); renderAppointments(rows);
    } catch (e) { alert(e.message); }
}); checkSession();
