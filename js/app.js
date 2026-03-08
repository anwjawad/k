// --- CONFIGURATION ---
// Paste your Google Apps Script Web App URL here. 
// If left empty, the app will use local storage only.
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzqzvntwQ3hdaHa56-zFK4udNErmpiz9G349Ht3F3Y5TVzYdvD5l7PrnDGsiAPPctvdDA/exec';

// Initial Data Structure
const DEPARTMENTS = ['Medical', 'Surgical', 'Hematology', 'ICU', 'Treatment room'];

const initialData = {
    plannedPatients: [
        { id: 'P001', name: 'Ahmad Ali', mrn: 'MRN-1010', gender: 'Male', status: 'Waiting' },
        { id: 'P002', name: 'Sara Omer', mrn: 'MRN-2020', gender: 'Female', status: 'Waiting' }
    ],
    beds: [] // Array of { id, dept, gender, isOccupied, patientId }
};

// Generate initial beds (e.g. 10 per dept, 5 male, 5 female)
if (!localStorage.getItem('hmis_data')) {
    let bedIdCounter = 1;
    DEPARTMENTS.forEach(dept => {
        for (let i = 0; i < 10; i++) {
            initialData.beds.push({
                id: `B${bedIdCounter++}`,
                name: `${dept.substring(0, 3).toUpperCase()}-${i < 5 ? 'M' : 'F'}${i % 5 + 1}`,
                dept: dept,
                gender: i < 5 ? 'Male' : 'Female',
                isOccupied: false,
                patientId: null
            });
        }
    });
    localStorage.setItem('hmis_data', JSON.stringify(initialData));
}

// State Management
const state = JSON.parse(localStorage.getItem('hmis_data'));

async function saveState() {
    localStorage.setItem('hmis_data', JSON.stringify(state));

    // Sync to Google Sheets if configured
    if (SCRIPT_URL) {
        const statusEl = document.getElementById('sync-status');
        if (statusEl) {
            statusEl.innerText = 'Syncing...';
            statusEl.style.color = 'var(--warning)';
        }

        try {
            await fetch(SCRIPT_URL, {
                method: 'POST',
                body: JSON.stringify({
                    action: 'saveState',
                    patients: state.plannedPatients,
                    beds: state.beds
                })
            });

            if (statusEl) {
                statusEl.innerText = 'Synced';
                statusEl.style.color = 'var(--success)';
                setTimeout(() => { statusEl.innerText = ''; }, 3000);
            }
        } catch (e) {
            console.error('Error saving to Google Sheets:', e);
            if (statusEl) {
                statusEl.innerText = 'Sync Failed';
                statusEl.style.color = 'var(--danger)';
            }
        }
    }
}

// App Logic
const app = {
    currentView: 'dashboard',
    admitPatientIdSelected: null,

    async init() {
        this.bindNavigation();

        // Initial render while we optionally load data
        this.renderView('dashboard');

        if (SCRIPT_URL) {
            document.getElementById('current-page-title').innerText = 'Loading Data from Server...';
            try {
                const response = await fetch(SCRIPT_URL);
                const serverData = await response.json();
                if (serverData && serverData.patients && serverData.beds) {
                    state.plannedPatients = serverData.patients;
                    state.beds = serverData.beds;
                    localStorage.setItem('hmis_data', JSON.stringify(state));
                }
            } catch (e) {
                console.error("Failed to load from server, using local data", e);
            }
            // Re-render with new data
            this.renderView(this.currentView);
        }

        // Add Patient Form
        document.getElementById('add-patient-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveNewPatient();
        });

        // Morning Update Form
        document.getElementById('morning-update-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.processMorningUpdate();
        });
    },

    bindNavigation() {
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
                item.classList.add('active');

                const target = item.getAttribute('data-target');
                this.renderView(target);
            });
        });
    },

    renderView(viewId) {
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));

        if (viewId.startsWith('dept-')) {
            const deptId = viewId.replace('dept-', '');
            const deptName = DEPARTMENTS.find(d => d.toLowerCase().replace(' ', '-') === deptId);
            this.renderDepartmentView(deptName);
            document.getElementById('department-view').classList.add('active');
            document.getElementById('current-page-title').innerText = deptName;
        } else {
            document.getElementById(viewId).classList.add('active');

            if (viewId === 'dashboard') {
                this.renderDashboard();
                document.getElementById('current-page-title').innerText = 'Dashboard Overview';
            } else if (viewId === 'planned-admissions') {
                this.renderPlannedPatients();
                document.getElementById('current-page-title').innerText = 'Planned Admissions';
            }
        }
        this.currentView = viewId;
    },

    // --- DASHBOARD ---
    renderDashboard() {
        const statsGrid = document.getElementById('dashboard-stats');
        statsGrid.innerHTML = '';

        DEPARTMENTS.forEach(dept => {
            const bedsInDept = state.beds.filter(b => b.dept === dept);
            const maleBeds = bedsInDept.filter(b => b.gender === 'Male');
            const femaleBeds = bedsInDept.filter(b => b.gender === 'Female');

            const maleFree = maleBeds.filter(b => !b.isOccupied).length;
            const femaleFree = femaleBeds.filter(b => !b.isOccupied).length;

            const totalOccupied = bedsInDept.filter(b => b.isOccupied).length;
            const percentOccupied = (totalOccupied / bedsInDept.length) * 100;

            const iconMap = {
                'Medical': 'fa-stethoscope',
                'Surgical': 'fa-syringe',
                'Hematology': 'fa-droplet',
                'ICU': 'fa-heart-pulse',
                'Treatment room': 'fa-bed-pulse'
            };

            const cardHtml = `
                <div class="stat-card glass-panel" onclick="document.querySelector('[data-target=\\'dept-${dept.toLowerCase().replace(' ', '-')}\\']').click()" style="cursor:pointer">
                    <div class="stat-header">
                        <span class="stat-title">${dept}</span>
                        <div class="stat-icon"><i class="fa-solid ${iconMap[dept]} text-primary"></i></div>
                    </div>
                    <div class="stat-body">
                        <div class="stat-row">
                            <span class="label"><i class="fa-solid fa-mars text-blue"></i> Male Free</span>
                            <span class="value text-blue">${maleFree}</span>
                        </div>
                        <div class="stat-row">
                            <span class="label"><i class="fa-solid fa-venus text-pink"></i> Female Free</span>
                            <span class="value text-pink">${femaleFree}</span>
                        </div>
                        <div class="progress-bar-container">
                            <div class="progress-bar ${percentOccupied > 80 ? 'bg-danger' : ''}" style="width: ${percentOccupied}%"></div>
                        </div>
                    </div>
                </div>
            `;
            statsGrid.innerHTML += cardHtml;
        });
    },

    // --- PLANNED ADMISSIONS ---
    renderPlannedPatients() {
        const tbody = document.getElementById('planned-patients-list');
        tbody.innerHTML = '';

        const genderIcon = (gender) => gender === 'Male' ? '<i class="fa-solid fa-mars"></i>' : '<i class="fa-solid fa-venus"></i>';
        const genderClass = (gender) => gender === 'Male' ? 'badge-male' : 'badge-female';

        state.plannedPatients.forEach(p => {
            const tr = document.createElement('tr');

            let actions = '';
            if (p.status === 'Waiting') {
                actions = `<button class="btn btn-sm btn-primary" onclick="app.openAdmitModal('${p.id}')">Admit</button>`;
            } else {
                actions = `<button class="btn btn-sm btn-secondary" disabled>Admitted</button>`;
            }

            const statusBadge = p.status === 'Waiting' ? '<span class="badge badge-waiting">Waiting</span>' : '<span class="badge badge-admitted">Admitted</span>';

            tr.innerHTML = `
                <td><strong>${p.mrn}</strong></td>
                <td>${p.name}</td>
                <td><span class="badge ${genderClass(p.gender)}">${genderIcon(p.gender)} ${p.gender}</span></td>
                <td>${statusBadge}</td>
                <td>${actions}</td>
            `;
            tbody.appendChild(tr);
        });
    },

    saveNewPatient() {
        const name = document.getElementById('p-name').value;
        const mrn = document.getElementById('p-mrn').value;
        const gender = document.querySelector('input[name="p-gender"]:checked').value;

        const newPatient = {
            id: 'P' + Date.now(),
            name,
            mrn,
            gender,
            status: 'Waiting'
        };

        state.plannedPatients.push(newPatient);
        saveState();

        this.closeModal('add-patient-modal');
        document.getElementById('add-patient-form').reset();

        if (this.currentView === 'planned-admissions') {
            this.renderPlannedPatients();
        }
    },

    // --- DEPARTMENT VIEW ---
    renderDepartmentView(deptName) {
        document.getElementById('dept-title').innerText = deptName;

        const deptBeds = state.beds.filter(b => b.dept === deptName);
        const maleFree = deptBeds.filter(b => b.gender === 'Male' && !b.isOccupied).length;
        const femaleFree = deptBeds.filter(b => b.gender === 'Female' && !b.isOccupied).length;

        document.getElementById('dept-total-beds').innerText = deptBeds.length;
        document.getElementById('dept-male-free').innerText = maleFree;
        document.getElementById('dept-female-free').innerText = femaleFree;

        const bedsContainer = document.getElementById('beds-container');
        bedsContainer.innerHTML = '';

        deptBeds.forEach(bed => {
            let patientInfoHtml = '';
            let actionBtn = '';

            if (bed.isOccupied) {
                const patient = state.plannedPatients.find(p => p.id === bed.patientId);
                if (patient) {
                    patientInfoHtml = `
                        <div class="bed-patient-info">
                            <div style="font-weight:600">${patient.name}</div>
                            <div style="font-size:0.8rem; color:var(--text-muted)">MRN: ${patient.mrn}</div>
                        </div>
                    `;
                    actionBtn = `<button class="btn btn-sm btn-secondary" onclick="app.dischargePatient('${bed.id}', '${patient.id}')">Discharge</button>`;
                }
            } else {
                patientInfoHtml = `<div style="color:var(--text-muted); font-size: 0.9rem; font-style: italic;">Empty Bed</div>`;
            }

            const icon = bed.gender === 'Male' ? '<i class="fa-solid fa-mars text-blue"></i>' : '<i class="fa-solid fa-venus text-pink"></i>';
            const statusClass = bed.isOccupied ? 'status-occupied' : 'status-free';

            const bedHtml = `
                <div class="bed-card glass-panel ${bed.gender.toLowerCase()}">
                    <div class="bed-header">
                        <div class="bed-number">${icon} ${bed.name}</div>
                        <div class="bed-status ${statusClass}">${bed.isOccupied ? 'Occupied' : 'Free'}</div>
                    </div>
                    ${patientInfoHtml}
                    <div style="margin-top:auto; display:flex; justify-content:flex-end">
                        ${actionBtn}
                    </div>
                </div>
            `;
            bedsContainer.innerHTML += bedHtml;
        });
    },

    dischargePatient(bedId, patientId) {
        if (confirm("Are you sure you want to discharge/remove this patient from the bed?")) {
            const bed = state.beds.find(b => b.id === bedId);
            const patient = state.plannedPatients.find(p => p.id === patientId);

            if (bed) {
                bed.isOccupied = false;
                bed.patientId = null;
            }
            if (patient) {
                patient.status = 'Waiting'; // Or completed, based on requirements
            }

            saveState();

            // Re-render current view
            const deptId = this.currentView.replace('dept-', '');
            const deptName = DEPARTMENTS.find(d => d.toLowerCase().replace(' ', '-') === deptId);
            this.renderDepartmentView(deptName);
        }
    },

    // --- ADMISSION FLOW ---
    openAdmitModal(patientId) {
        this.admitPatientIdSelected = patientId;
        const patient = state.plannedPatients.find(p => p.id === patientId);

        document.getElementById('admit-p-name').innerText = patient.name;
        document.getElementById('admit-p-mrn').innerText = patient.mrn;
        document.getElementById('admit-p-gender').innerText = patient.gender;

        document.getElementById('select-dept').value = '';
        document.getElementById('bed-selection-group').style.display = 'none';
        document.getElementById('no-beds-warning').style.display = 'none';
        document.getElementById('btn-confirm-admit').disabled = true;

        this.openModal('admit-bed-modal');
    },

    updateBedSelection() {
        const dept = document.getElementById('select-dept').value;
        const patient = state.plannedPatients.find(p => p.id === this.admitPatientIdSelected);

        const bedSelect = document.getElementById('select-bed');
        const bedGrp = document.getElementById('bed-selection-group');
        const warning = document.getElementById('no-beds-warning');
        const btn = document.getElementById('btn-confirm-admit');

        if (!dept) {
            bedGrp.style.display = 'none';
            warning.style.display = 'none';
            btn.disabled = true;
            return;
        }

        const availableBeds = state.beds.filter(b => b.dept === dept && b.gender === patient.gender && !b.isOccupied);

        if (availableBeds.length > 0) {
            bedGrp.style.display = 'block';
            warning.style.display = 'none';
            btn.disabled = false;

            bedSelect.innerHTML = availableBeds.map(b => `<option value="${b.id}">${b.name}</option>`).join('');
        } else {
            bedGrp.style.display = 'none';
            warning.style.display = 'block';
            btn.disabled = true;
        }
    },

    confirmAdmission() {
        const bedId = document.getElementById('select-bed').value;
        if (!bedId) return;

        const bed = state.beds.find(b => b.id === bedId);
        const patient = state.plannedPatients.find(p => p.id === this.admitPatientIdSelected);

        // Double check gender Match
        if (bed.gender !== patient.gender) {
            alert("Error: Bed gender mismatch!");
            return;
        }

        bed.isOccupied = true;
        bed.patientId = patient.id;

        patient.status = 'Admitted';

        saveState();
        this.closeModal('admit-bed-modal');

        // Re-render view
        if (this.currentView === 'planned-admissions') {
            this.renderPlannedPatients();
        }

    },

    // --- MORNING UPDATE ---
    openMorningUpdateModal() {
        const tbody = document.getElementById('morning-update-tbody');
        tbody.innerHTML = '';

        DEPARTMENTS.forEach(dept => {
            const safeDeptId = dept.toLowerCase().replace(' ', '-');
            const maleBeds = state.beds.filter(b => b.dept === dept && b.gender === 'Male').length;
            const femaleBeds = state.beds.filter(b => b.dept === dept && b.gender === 'Female').length;

            tbody.innerHTML += `
                <tr>
                    <td style="font-weight: 500;">${dept}</td>
                    <td><input type="number" id="update-m-${safeDeptId}" class="form-control" value="${maleBeds}" min="0" style="width: 80px;" required></td>
                    <td><input type="number" id="update-f-${safeDeptId}" class="form-control" value="${femaleBeds}" min="0" style="width: 80px;" required></td>
                </tr>
            `;
        });

        this.openModal('morning-update-modal');
    },

    processMorningUpdate() {
        if (!confirm("Are you sure? This will reset all current bed assignments and return admitted patients to 'Waiting' status.")) return;

        // Reset admitted patients
        state.plannedPatients.forEach(p => {
            if (p.status === 'Admitted') {
                p.status = 'Waiting';
            }
        });

        // Clear existing beds
        state.beds = [];

        let bedIdCounter = 1;

        DEPARTMENTS.forEach(dept => {
            const safeDeptId = dept.toLowerCase().replace(' ', '-');
            const maleCount = parseInt(document.getElementById(`update-m-${safeDeptId}`).value) || 0;
            const femaleCount = parseInt(document.getElementById(`update-f-${safeDeptId}`).value) || 0;

            // Generate Male Beds
            for (let i = 1; i <= maleCount; i++) {
                state.beds.push({
                    id: `B${bedIdCounter++}`,
                    name: `${dept.substring(0, 3).toUpperCase()}-M${i}`,
                    dept: dept,
                    gender: 'Male',
                    isOccupied: false,
                    patientId: null
                });
            }

            // Generate Female Beds
            for (let i = 1; i <= femaleCount; i++) {
                state.beds.push({
                    id: `B${bedIdCounter++}`,
                    name: `${dept.substring(0, 3).toUpperCase()}-F${i}`,
                    dept: dept,
                    gender: 'Female',
                    isOccupied: false,
                    patientId: null
                });
            }
        });

        saveState();
        this.closeModal('morning-update-modal');

        // Re-render
        this.init(); // Refresh entire app view easily
        alert("Morning update applied successfully. All bed configurations have been reset.");
    },

    // --- MODAL UTILS ---
    openAddPatientModal() {
        this.openModal('add-patient-modal');
    },

    openModal(id) {
        document.getElementById(id).classList.add('active');
    },

    closeModal(id) {
        document.getElementById(id).classList.remove('active');
    }
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    app.init();
});
