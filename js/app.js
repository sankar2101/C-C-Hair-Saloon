const $ = s => document.querySelector(s);
let selectedTime = '';
let publicConfig = null;
const dateInput = $('#bookingDate');
const today = new Date();
const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`; dateInput.min = localDate;
$('#year').textContent = today.getFullYear();

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

async function loadConfig() {
    const r = await fetch('/api/public-config'); publicConfig = await r.json(); $('#brandName').childNodes[0].textContent = publicConfig.salonName.toUpperCase(); $('#footerName').childNodes[0].textContent = publicConfig.salonName.toUpperCase();
    document.title = `${publicConfig.salonName} | Hair & Beauty`;

    $('#serviceSelect').innerHTML = '<option value="">Select a service</option>' + publicConfig.services.map(s => `<option>${escapeHtml(s)}</option>`).join(''); $('#serviceCards').innerHTML = publicConfig.services.map((s, i) => `<article class="service-card"><span>${String(i + 1).padStart(2, '0')}</span><h3>${escapeHtml(s)}</h3><p>Personalised service, made for you.</p></article>`).join('');

    $('#employeeSelect').innerHTML = '<option value="any">Any available stylist</option>' + publicConfig.employees.map(e => `<option value="${e.id}">${escapeHtml(e.name)} · ${escapeHtml(e.role)}</option>`).join('');
}

async function loadSlots(date) {
    selectedTime = ''; $('#selectedTime').value = ''; $('#slotHint').textContent = 'Checking availability…'; $('#timeSlots').innerHTML = '<p class="empty-state">Loading available times…</p>';
    if (!date) { $('#slotHint').textContent = 'Select a date first'; return; }
    const stylist = $('#employeeSelect').value || 'any';
    const r = await fetch(`/api/availability?date=${encodeURIComponent(date)}&employeeId=${encodeURIComponent(stylist)}`);
    const data = await r.json(); if (data.closed) {
        $('#slotHint').textContent = 'Salon closed';
        $('#timeSlots').innerHTML = '<p class="empty-state">The salon is closed on this day. Please select another date.</p>';
        return;
    }

    $('#slotHint').textContent = '45-minute appointments · availability depends on your stylist'; $('#timeSlots').innerHTML = data.slots.length ? data.slots.map(s => `<button type="button" class="time-slot" data-time="${s.time}" ${s.available ? '' : 'disabled'} title="${s.available ? 'Stylist available' : 'No stylist available'}">${s.time}</button>`).join('') : '<p class="empty-state">No appointments available for this date.</p>'; document.querySelectorAll('.time-slot:not(:disabled)').forEach(b => b.addEventListener('click', () => { document.querySelectorAll('.time-slot').forEach(x => x.classList.remove('selected')); b.classList.add('selected'); selectedTime = b.dataset.time; $('#selectedTime').value = selectedTime; }));
}

dateInput.addEventListener('change', () => loadSlots(dateInput.value));
$('#employeeSelect').addEventListener('change', () => loadSlots(dateInput.value));

$('#bookingForm').addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('#bookingMessage'); msg.className = 'form-message';
    if (!selectedTime) {
        msg.textContent = 'Please choose an available time slot.'; msg.classList.add('error');
        return;
    }
    const f = new FormData(e.currentTarget);
    const body = Object.fromEntries(f.entries()); body.time = selectedTime;
    const r = await fetch('/api/appointments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await r.json(); msg.textContent = data.message || data.error; msg.classList.add(r.ok ? 'success' : 'error');
    if (r.ok) {
        const keepDate = body.date; e.currentTarget.reset(); dateInput.value = keepDate; $('#employeeSelect').value = 'any'; selectedTime = ''; $('#selectedTime').value = ''; await loadSlots(keepDate);
    } else if (r.status === 409) { await loadSlots(body.date); }
});
loadConfig();
