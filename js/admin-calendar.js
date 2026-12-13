
/* Admin Appointment Calendar */

(() => {
    "use strict";

    const CONFIG = {
        morning: {
            label: "Morning",
            start: "09:00",
            end: "14:00"
        },
        afternoon: {
            label: "Afternoon",
            start: "14:00",
            end: "20:00"
        },
        interval: 15
    };

    const state = {
        date: getToday(),
        session: "morning",
        employees: [],
        appointments: [],
        loading: false
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    function getToday() {
        const d = new Date();
        return [
            d.getFullYear(),
            String(d.getMonth() + 1).padStart(2, "0"),
            String(d.getDate()).padStart(2, "0")
        ].join("-");
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[char]));
    }

    function toMinutes(value) {
        if (!value) return null;

        const match = String(value).match(/^(\d{1,2}):(\d{2})/);

        if (!match) return null;

        return Number(match[1]) * 60 + Number(match[2]);
    }

    function formatTime(value) {
        const minutes = toMinutes(value);

        if (minutes === null) return "";

        const hour = Math.floor(minutes / 60);
        const minute = minutes % 60;
        const suffix = hour >= 12 ? "PM" : "AM";

        return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${suffix}`;
    }

    async function api(url) {
        const response = await fetch(url, {
            credentials: "same-origin",
            headers: {
                "Accept": "application/json"
            }
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.error || "Unable to load calendar.");
        }

        return data;
    }

    function getMount() {
        let mount = document.getElementById("appointmentCalendar");

        if (!mount) {
            const tab = document.getElementById("appointmentsTab");

            if (!tab) return null;

            mount = document.createElement("section");
            mount.id = "appointmentCalendar";

            tab.prepend(mount);
        }

        return mount;
    }

    function renderShell() {
        const mount = getMount();

        if (!mount) return null;

        mount.innerHTML = `
            <section class="calendar-panel">

                <div class="calendar-heading">
                    <div>
                        <h2>Appointment Calendar</h2>
                        <p>Employee-wise daily schedule</p>
                    </div>

                    <button type="button"
                        class="calendar-refresh"
                        id="calendarRefresh">
                        Refresh
                    </button>
                </div>

                <div class="calendar-toolbar">

                    <label for="calendarDate">
                        Calendar Date
                    </label>

                    <input type="date"
                        id="calendarDate"
                        value="${escapeHtml(state.date)}">

                    <div class="calendar-session-switch">

                        <button type="button"
                            data-session="morning"
                            class="${state.session === "morning" ? "is-active" : ""}">
                            Morning
                        </button>

                        <button type="button"
                            data-session="afternoon"
                            class="${state.session === "afternoon" ? "is-active" : ""}">
                            Afternoon
                        </button>

                    </div>
                </div>

                <div id="calendarSessionCaption"
                    class="calendar-session-caption">
                </div>

                <div class="calendar-legend">
                    <span>🔵 Booked</span>
                    <span>🟢 Confirmed</span>
                    <span>🟣 Completed</span>
                    <span>🔴 Cancelled</span>
                </div>

                <div id="calendarStatus"
                    class="calendar-status">
                </div>

                <div id="calendarTimeline"></div>

                <p class="calendar-walkin-note">
                    Welcoming New Walk-In Customers
                </p>

            </section>
        `;

        $("#calendarDate", mount).addEventListener("change", event => {
            state.date = event.target.value || getToday();
            loadCalendar();
        });

        $("#calendarRefresh", mount).addEventListener(
            "click",
            loadCalendar
        );

        mount.querySelectorAll("[data-session]").forEach(button => {
            button.addEventListener("click", () => {
                state.session = button.dataset.session;

                mount.querySelectorAll("[data-session]").forEach(item => {
                    item.classList.toggle("is-active", item === button);
                });

                renderTimeline();
            });
        });

        return mount;
    }

    function getActiveEmployees() {
        return state.employees.filter(employee =>
            employee.active === true ||
            employee.active === 1 ||
            employee.active === "1"
        );
    }

    function getEmployeeAppointments(employee) {
        return state.appointments.filter(appointment => {
            const appointmentId =
                appointment.employee_id ?? appointment.employeeId;

            if (appointmentId != null && employee.id != null) {
                return String(appointmentId) === String(employee.id);
            }

            return String(appointment.employee_name || "").toLowerCase()
                === String(employee.name || "").toLowerCase();
        });
    }

    function getDuration(appointment) {
        const start = toMinutes(appointment.start_time);
        const end = toMinutes(appointment.end_time);

        return start !== null && end !== null && end > start
            ? end - start
            : 45;
    }

    function getStatusClass(status) {
        const value = String(status || "Booked").toLowerCase();

        if (value === "confirmed") return "confirmed";
        if (value === "completed") return "completed";
        if (value === "cancelled") return "cancelled";

        return "booked";
    }

    function appointmentCard(appointment) {
        const customer = escapeHtml(
            appointment.customer_name || "Customer"
        );

        const service = escapeHtml(
            appointment.service || "Appointment"
        );

        const phone = escapeHtml(appointment.phone || "");
        const start = formatTime(appointment.start_time);
        const end = formatTime(appointment.end_time);
        const status = escapeHtml(appointment.status || "Booked");

        return `
            <div class="calendar-appointment ${getStatusClass(appointment.status)}">

                <strong>${customer}</strong>

                <span>${service}</span>

                <small>${start} - ${end}</small>

                <small>${status}</small>

                ${phone ? `<small>${phone}</small>` : ""}

            </div>
        `;
    }

    function renderEmployeeRow(employee, startMinute, slotCount) {
        const appointments = getEmployeeAppointments(employee);

        const cards = [];

        appointments.forEach(appointment => {
            if (
                String(appointment.status || "").toLowerCase()
                === "cancelled"
            ) {
                return;
            }

            const start = toMinutes(appointment.start_time);

            if (start === null) return;

            const end = start + getDuration(appointment);

            const sessionEnd =
                startMinute + slotCount * CONFIG.interval;

            if (end <= startMinute || start >= sessionEnd) return;

            const clippedStart = Math.max(start, startMinute);
            const clippedEnd = Math.min(end, sessionEnd);

            const firstSlot = Math.floor(
                (clippedStart - startMinute) / CONFIG.interval
            );

            const span = Math.max(
                1,
                Math.ceil((clippedEnd - clippedStart) / CONFIG.interval)
            );

            const safeStart = Math.max(
                0,
                Math.min(slotCount - 1, firstSlot)
            );

            const safeSpan = Math.max(
                1,
                Math.min(span, slotCount - safeStart)
            );

            cards.push({
                start: safeStart,
                span: safeSpan,
                html: appointmentCard(appointment)
            });
        });

        const cardHtml = cards.map(card => `
            <div class="calendar-card-position"
                style="grid-column:${card.start + 1} / span ${card.span}">
                ${card.html}
            </div>
        `).join("");

        return `
            <div class="calendar-employee-row">

                <div class="calendar-employee-name">
                    <strong>${escapeHtml(employee.name)}</strong>
                    <small>${escapeHtml(employee.role || "Stylist")}</small>
                </div>

                <div class="calendar-employee-track"
                    style="--slot-count:${slotCount}">

                    <div class="calendar-grid-cells">
                        ${Array.from(
            { length: slotCount },
            () => `<div class="calendar-empty-cell"></div>`
        ).join("")}
                    </div>

                    <div class="calendar-card-layer">
                        ${cardHtml}
                    </div>

                </div>

            </div>
        `;
    }

    function renderTimeline() {
        const mount = getMount();

        if (!mount) return;

        const session = CONFIG[state.session];

        const startMinute = toMinutes(session.start);
        const endMinute = toMinutes(session.end);

        const slotCount = Math.ceil(
            (endMinute - startMinute) / CONFIG.interval
        );

        const times = [];

        for (let i = 0; i < slotCount; i++) {
            const total = startMinute + i * CONFIG.interval;

            const hour = Math.floor(total / 60);
            const minute = total % 60;

            times.push(
                `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
            );
        }

        $("#calendarSessionCaption", mount).textContent =
            `${session.label} Session | ${formatTime(session.start)} - ${formatTime(session.end)} | 15-minute intervals`;

        const employees = getActiveEmployees();

        const timeline = $("#calendarTimeline", mount);

        if (!employees.length) {
            timeline.innerHTML =
                "<p>No active employees found.</p>";

            return;
        }

        const timeHeader = times.map(time => `
            <div class="calendar-time-cell">
                ${escapeHtml(formatTime(time))}
            </div>
        `).join("");

        timeline.innerHTML = `
            <div class="calendar-timeline-scroll">

                <div class="calendar-time-header"
                    style="--slot-count:${slotCount}">

                    <div class="calendar-time-name-heading">
                        Employee
                    </div>

                    ${timeHeader}

                </div>

                ${employees.map(employee =>
            renderEmployeeRow(
                employee,
                startMinute,
                slotCount
            )
        ).join("")}

            </div>
        `;
    }

    async function loadCalendar() {
        if (state.loading) return;

        const mount = renderShell();

        if (!mount) return;

        state.loading = true;

        $("#calendarStatus", mount).textContent =
            "Loading appointments...";

        try {
            const [overview, appointments] = await Promise.all([
                api("/api/admin/overview"),

                api(
                    `/api/admin/appointments?date=${encodeURIComponent(state.date)}`
                )
            ]);

            state.employees = Array.isArray(overview.employees)
                ? overview.employees
                : [];

            state.appointments = Array.isArray(appointments)
                ? appointments
                : appointments.appointments || [];

            $("#calendarStatus", mount).textContent =
                `${state.appointments.length} appointments on ${state.date}`;

            renderTimeline();

        } catch (error) {
            $("#calendarStatus", mount).textContent = error.message;

            $("#calendarTimeline", mount).innerHTML = "";

        } finally {
            state.loading = false;
        }
    }

    function init() {
        if (!document.getElementById("appointmentsTab")) return;

        // Called after successful admin login.
        document.addEventListener("admin:ready", loadCalendar);

        // Refresh when the Appointments tab is selected.
        document.querySelectorAll(".tab").forEach(tab => {
            tab.addEventListener("click", () => {
                if (tab.dataset.tab === "appointments") {
                    loadCalendar();
                }
            });
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

})();
