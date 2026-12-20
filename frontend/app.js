const BASE_URL = fetch('/api/xxx');

let currentRoomId = null;
let isAdminLoggedIn = false;

// --- ฟังก์ชันสลับหน้า Login ---
function switchToAdmin() {
    document.getElementById('tenant-login-section').style.display = 'none';
    document.getElementById('admin-login-section').style.display = 'block';
}

function switchToTenant() {
    document.getElementById('admin-login-section').style.display = 'none';
    document.getElementById('tenant-login-section').style.display = 'block';
}

// --- ฟังก์ชันสลับแท็บฝั่งผู้เช่า ---
function switchTenantTab(tabName, event) {
    document.querySelectorAll('#tenant-dashboard .tab-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('#tenant-dashboard .tab-btn').forEach(el => {
        if(!el.classList.contains('disabled')) el.classList.remove('active');
    });
    document.getElementById(`tenant-tab-${tabName}`).classList.add('active');
    event.currentTarget.classList.add('active');

    if (tabName === 'anomaly' && currentRoomId) {
        loadTenantAlerts(currentRoomId);
    } else if (tabName === 'usage' && currentRoomId) {
        loadTenantUsageStats(currentRoomId);
    }
}

// --- ฟังก์ชันสลับแท็บฝั่งแอดมิน ---
function switchAdminTab(tabName, event) {
    document.querySelectorAll('#admin-dashboard .tab-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('#admin-dashboard .tab-btn').forEach(el => el.classList.remove('admin-active'));
    document.getElementById(`admin-tab-${tabName}`).classList.add('active');
    event.currentTarget.classList.add('admin-active');

    if (tabName === 'rooms') loadAdminRooms();
    if (tabName === 'leases') loadAdminLeases();
    if (tabName === 'users') loadAdminUsers();
    if (tabName === 'alerts') loadAdminAlerts();
    if (tabName === 'tariff') loadAdminTariffSettings();
    if (tabName === 'summary') loadAdminMonthlySummary();
}

// ==========================================
// 1. ระบบผู้เช่า (Tenant Login & Leases)
// ==========================================
async function handleTenantLogin(event) {
    event.preventDefault();
    const roomId = document.getElementById('roomId').value.trim();
    const contactInfo = document.getElementById('contactInfo').value.trim();
    const errorMsg = document.getElementById('tenantErrorMsg');
    errorMsg.textContent = '';

    try {
        const response = await fetch(`${BASE_URL}/api/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roomId, contactInfo })
        });
        const data = await response.json();
        
        if (response.ok && data.success) {
            currentRoomId = roomId;
            document.getElementById('login-container').style.display = 'none';
            document.getElementById('tenant-dashboard').style.display = 'block';
            loadTenantLeases(data.user.user_id, data.user.full_name);
        } else {
            errorMsg.textContent = data.message || 'ข้อมูลเข้าสู่ระบบไม่ถูกต้อง';
        }
    } catch (error) {
        console.error('Tenant Login Error:', error);
        errorMsg.textContent = 'ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้';
    }
}

async function loadTenantLeases(userId, userName) {
    try {
        document.getElementById('tenantWelcomeTitle').textContent = `สัญญาเช่าห้องพักของคุณ (${userName})`;
        
        const response = await fetch(`${BASE_URL}/api/leases/${userId}`);
        const data = await response.json();
        const tbody = document.getElementById('tenantLeasesTableBody');
        tbody.innerHTML = '';

        if (data.success) {
            if (data.leases.length === 0) {
                tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#999;">ไม่พบข้อมูลสัญญาเช่าของคุณ</td></tr>`;
            } else {
                data.leases.forEach(lease => {
                    let statusBadge = lease.status === 'Active' ? 'active-lease' : 'expired-lease';
                    const startDateFormatted = lease.start_date ? new Date(lease.start_date).toLocaleDateString('th-TH') : '-';
                    const endDateFormatted = lease.end_date ? new Date(lease.end_date).toLocaleDateString('th-TH') : 'ไม่กำหนด';

                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td><strong>#${lease.lease_id}</strong></td>
                        <td>${lease.room_id}</td>
                        <td>${lease.tenant_name}</td>
                        <td>${lease.landlord_name}</td>
                        <td>${startDateFormatted}</td>
                        <td>${endDateFormatted}</td>
                        <td><span class="badge ${statusBadge}">${lease.status}</span></td>
                    `;
                    tbody.appendChild(tr);
                });
            }
        }
    } catch (error) {
        console.error('Error loading tenant leases:', error);
    }
}

// ==========================================
// 2. ระบบแอดมิน (Admin Login & Management)
// ==========================================
async function handleAdminLogin(event) {
    event.preventDefault();
    const adminId = document.getElementById('adminId').value.trim();
    const email = document.getElementById('adminEmail').value.trim();
    const errorMsg = document.getElementById('adminErrorMsg');
    errorMsg.textContent = '';

    try {
        const response = await fetch(`${BASE_URL}/api/admin/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminId, email })
        });
        const data = await response.json();
        
        if (response.ok && data.success) {
            isAdminLoggedIn = true;
            document.getElementById('login-container').style.display = 'none';
            document.getElementById('admin-dashboard').style.display = 'block';
            
            loadAdminRooms();
            loadAdminTariffSettings();
        } else {
            errorMsg.textContent = data.message || 'รหัสแอดมินหรืออีเมลไม่ถูกต้อง';
        }
    } catch (error) {
        console.error('Admin Login Error:', error);
        errorMsg.textContent = 'ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้';
    }
}

// Admin Room Management
async function loadAdminRooms() {
    try {
        const response = await fetch(`${BASE_URL}/api/admin/rooms`);
        const data = await response.json();
        if (data.success) {
            document.getElementById('stat-total').textContent = data.stats.total;
            document.getElementById('stat-occupied').textContent = data.stats.occupied;
            document.getElementById('stat-vacant').textContent = data.stats.vacant;

            const tbody = document.getElementById('adminRoomsTableBody');
            tbody.innerHTML = '';
            if (data.rooms.length === 0) {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#999;">ยังไม่มีข้อมูลห้องพัก</td></tr>`;
                return;
            }

            data.rooms.forEach(room => {
                let badgeClass = 'vacant';
                if (room.room_status === 'Occupied') badgeClass = 'occupied';
                else if (room.room_status === 'Maintenance') badgeClass = 'maintenance';

                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>${room.room_id}</strong></td>
                    <td>ชั้น ${room.floor}</td>
                    <td><span class="badge ${badgeClass}">${room.room_status}</span></td>
                    <td>${room.tenant_name ? room.tenant_name : '-'}</td>
                    <td>
                        <button class="btn-edit" onclick="editRoom('${room.room_id}', ${room.floor}, '${room.room_status}')" style="background-color:#f39c12; color:white; border:none; padding:6px 10px; border-radius:6px; cursor:pointer; margin-right:5px;">แก้ไข</button>
                        <button class="btn-delete" onclick="deleteRoom('${room.room_id}')">ลบ</button>
                    </td>
                `;
                tbody.appendChild(tr);
            });
        }
    } catch (error) {
        console.error('Load Rooms Error:', error);
    }
}

async function handleAddRoom(event) {
    event.preventDefault();
    const roomId = document.getElementById('newRoomId').value.trim();
    const floor = document.getElementById('newFloor').value.trim();
    const roomStatus = document.getElementById('newStatus').value;
    try {
        const response = await fetch(`${BASE_URL}/api/admin/rooms`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roomId, floor, roomStatus })
        });
        const data = await response.json();
        if (response.ok && data.success) {
            alert('เพิ่มห้องพักสำเร็จ');
            document.getElementById('newRoomId').value = '';
            document.getElementById('newFloor').value = '';
            loadAdminRooms();
        } else {
            alert(data.message || 'เพิ่มห้องไม่สำเร็จ');
        }
    } catch (error) {
        alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');
    }
}

async function editRoom(roomId, currentFloor, currentStatus) {
    const newFloor = prompt(`แก้ไขชั้นของห้อง ${roomId}:`, currentFloor);
    if (newFloor === null) return;
    
    const newStatus = prompt(`แก้ไขสถานะห้อง ${roomId} (พิมพ์: Vacant, Occupied, หรือ Maintenance):`, currentStatus);
    if (newStatus === null) return;

    try {
        const response = await fetch(`${BASE_URL}/api/admin/rooms/${roomId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ floor: newFloor, roomStatus: newStatus })
        });
        const data = await response.json();
        if (response.ok && data.success) {
            alert('แก้ไขข้อมูลห้องพักสำเร็จ');
            loadAdminRooms();
        } else {
            alert(data.message || 'แก้ไขไม่สำเร็จ');
        }
    } catch (error) {
        alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');
    }
}

async function deleteRoom(roomId) {
    if (!confirm(`ต้องการลบห้อง ${roomId} ใช่หรือไม่?`)) return;
    try {
        const response = await fetch(`${BASE_URL}/api/admin/rooms/${roomId}`, { method: 'DELETE' });
        const data = await response.json();
        if (response.ok && data.success) {
            alert('ลบห้องสำเร็จ');
            loadAdminRooms();
        } else {
            alert(data.message || 'ลบไม่สำเร็จ');
        }
    } catch (error) {
        alert('เกิดข้อผิดพลาด');
    }
}

// Admin Lease Management
async function loadAdminLeases() {
    try {
        const resLeases = await fetch(`${BASE_URL}/api/admin/leases`);
        const dataLeases = await resLeases.json();
        const tbody = document.getElementById('adminLeasesTableBody');
        tbody.innerHTML = '';

        if (dataLeases.success) {
            if (dataLeases.leases.length === 0) {
                tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:#999;">ยังไม่มีข้อมูลสัญญาเช่า</td></tr>`;
            } else {
                dataLeases.leases.forEach(lease => {
                    let statusBadge = lease.status === 'Active' ? 'active-lease' : 'expired-lease';
                    const startDateFormatted = lease.start_date ? lease.start_date.split('T')[0] : '';
                    const endDateFormatted = lease.end_date ? lease.end_date.split('T')[0] : '';

                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td><strong>#${lease.lease_id}</strong></td>
                        <td>${lease.room_id}</td>
                        <td>${lease.tenant_name}</td>
                        <td>${lease.landlord_name}</td>
                        <td>${startDateFormatted ? new Date(startDateFormatted).toLocaleDateString('th-TH') : '-'}</td>
                        <td>${endDateFormatted ? new Date(endDateFormatted).toLocaleDateString('th-TH') : 'ไม่กำหนด'}</td>
                        <td><span class="badge ${statusBadge}">${lease.status}</span></td>
                        <td>
                            <button class="btn-edit" onclick="editLease(${lease.lease_id}, '${lease.room_id}', ${lease.tenant_id}, ${lease.landlord_id}, '${startDateFormatted}', '${endDateFormatted}')" style="background-color:#f39c12; color:white; border:none; padding:6px 10px; border-radius:6px; cursor:pointer; margin-right:5px;">แก้ไข</button>
                            <button class="btn-delete" onclick="deleteLease(${lease.lease_id})">ลบ</button>
                        </td>
                    `;
                    tbody.appendChild(tr);
                });
            }
        }

        const resOpts = await fetch(`${BASE_URL}/api/admin/form-options`);
        const dataOpts = await resOpts.json();
        if (dataOpts.success) {
            const roomSelect = document.getElementById('leaseRoomId');
            const tenantSelect = document.getElementById('leaseTenantId');
            const landlordSelect = document.getElementById('leaseLandlordId');

            roomSelect.innerHTML = '<option value="">-- เลือกห้องพัก --</option>';
            tenantSelect.innerHTML = '<option value="">-- เลือกผู้เช่า --</option>';
            landlordSelect.innerHTML = '<option value="">-- เลือกผู้ให้เช่า (Admin) --</option>';

            dataOpts.rooms.forEach(r => roomSelect.innerHTML += `<option value="${r.room_id}">ห้อง ${r.room_id}</option>`);
            dataOpts.users.forEach(u => {
                if (u.role === 'Admin') landlordSelect.innerHTML += `<option value="${u.user_id}">${u.full_name} (Admin)</option>`;
                else tenantSelect.innerHTML += `<option value="${u.user_id}">${u.full_name} (Tenant)</option>`;
            });
        }
    } catch (error) {
        console.error('Load Leases Error:', error);
    }
}

async function handleAddLease(event) {
    event.preventDefault();
    const roomId = document.getElementById('leaseRoomId').value;
    const tenantId = document.getElementById('leaseTenantId').value;
    const landlordId = document.getElementById('leaseLandlordId').value;
    const startDate = document.getElementById('leaseStartDate').value;
    const endDate = document.getElementById('leaseEndDate').value;

    try {
        const response = await fetch(`${BASE_URL}/api/admin/leases`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roomId, tenantId, landlordId, startDate, endDate: endDate || null })
        });
        const data = await response.json();
        if (response.ok && data.success) {
            alert('สร้างสัญญาเช่าสำเร็จ');
            document.getElementById('leaseRoomId').value = '';
            document.getElementById('leaseTenantId').value = '';
            document.getElementById('leaseLandlordId').value = '';
            document.getElementById('leaseStartDate').value = '';
            document.getElementById('leaseEndDate').value = '';
            loadAdminLeases();
        } else {
            alert(data.message || 'สร้างสัญญาไม่สำเร็จ');
        }
    } catch (error) {
        alert('เกิดข้อผิดพลาด');
    }
}

async function editLease(leaseId, currentRoom, currentTenant, currentLandlord, currentStart, currentEnd) {
    const newRoom = prompt(`แก้ไขรหัสห้อง (Room ID):`, currentRoom);
    if (newRoom === null) return;
    const newStart = prompt(`แก้ไขวันเริ่มสัญญา (YYYY-MM-DD):`, currentStart);
    if (newStart === null) return;
    const newEnd = prompt(`แก้ไขวันสิ้นสุดสัญญา (YYYY-MM-DD หรือเว้นว่าง):`, currentEnd || '');

    try {
        const response = await fetch(`${BASE_URL}/api/admin/leases/${leaseId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                roomId: newRoom,
                tenantId: currentTenant,
                landlordId: currentLandlord,
                startDate: newStart,
                endDate: newEnd || null
            })
        });
        const data = await response.json();
        if (response.ok && data.success) {
            alert('แก้ไขสัญญาเช่าสำเร็จ');
            loadAdminLeases();
        } else {
            alert(data.message || 'แก้ไขสัญญาไม่สำเร็จ');
        }
    } catch (error) {
        alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');
    }
}

async function deleteLease(leaseId) {
    if (!confirm(`ต้องการลบสัญญาเช่ารหัส #${leaseId} ใช่หรือไม่?`)) return;
    try {
        const response = await fetch(`${BASE_URL}/api/admin/leases/${leaseId}`, { method: 'DELETE' });
        const data = await response.json();
        if (response.ok && data.success) {
            alert('ลบสัญญาเช่าเรียบร้อยแล้ว');
            loadAdminLeases();
        } else {
            alert(data.message || 'ลบไม่สำเร็จ');
        }
    } catch (error) {
        alert('เกิดข้อผิดพลาด');
    }
}

function handleLogout() {
    currentRoomId = null;
    isAdminLoggedIn = false;
    location.reload();
}

// ==========================================
// 3. Admin Users Management Functions
// ==========================================
async function loadAdminUsers() {
    try {
        const response = await fetch(`${BASE_URL}/api/admin/users`);
        const data = await response.json();
        const tbody = document.getElementById('adminUsersTableBody');
        tbody.innerHTML = '';

        if (data.success) {
            if (data.users.length === 0) {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#999;">ยังไม่มีข้อมูลผู้ใช้งาน</td></tr>`;
                return;
            }
            data.users.forEach(user => {
                let roleBadge = user.role === 'Admin' ? 'background-color: #2196F3;' : 'background-color: #00b894;';
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>#${user.user_id}</strong></td>
                    <td>${user.full_name}</td>
                    <td>${user.contact_info}</td>
                    <td><span class="badge" style="${roleBadge}">${user.role}</span></td>
                    <td>
                        <button class="btn-delete" onclick="deleteUser(${user.user_id})">ลบ</button>
                    </td>
                `;
                tbody.appendChild(tr);
            });
        }
    } catch (error) {
        console.error('Load Users Error:', error);
    }
}

async function deleteUser(userId) {
    if (!confirm(`คุณต้องการลบผู้ใช้รหัส #${userId} ใช่หรือไม่?`)) return;

    try {
        const response = await fetch(`${BASE_URL}/api/admin/users/${userId}`, {
            method: 'DELETE'
        });
        const data = await response.json();

        if (response.ok && data.success) {
            alert('ลบผู้ใช้งานเรียบร้อยแล้ว');
            loadAdminUsers();
        } else {
            alert(data.message || 'ไม่สามารถลบผู้ใช้งานได้');
        }
    } catch (error) {
        alert('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    }
}

async function handleAddUser(event) {
    event.preventDefault();
    const customUserId = document.getElementById('newUserId').value.trim();
    const fullName = document.getElementById('newUserName').value.trim();
    const contactInfo = document.getElementById('newContactInfo').value.trim();
    const role = document.getElementById('newUserRole').value;

    try {
        const response = await fetch(`${BASE_URL}/api/admin/users`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ customUserId, fullName, contactInfo, role })
        });
        const data = await response.json();
        if (response.ok && data.success) {
            alert('เพิ่มผู้ใช้งานสำเร็จ!');
            document.getElementById('newUserId').value = '';
            document.getElementById('newUserName').value = '';
            document.getElementById('newContactInfo').value = '';
            loadAdminUsers();
        } else {
            alert(data.message || 'เพิ่มผู้ใช้งานไม่สำเร็จ');
        }
    } catch (error) {
        alert('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    }
}

function handleRoleChange(selectElement) {
    const inputId = document.getElementById('newUserId');
    if (selectElement.value === 'Tenant') {
        inputId.placeholder = 'กรอกเลขห้อง (เช่น 101)';
    } else {
        inputId.placeholder = 'กำหนด Admin ID เอง (เช่น 901)';
    }
}

// ==========================================
// 4. ระบบตั้งค่าเกณฑ์ไฟฟ้าและเรทราคา (Admin Tariff Settings)
// ==========================================
async function loadAdminTariffSettings() {
    try {
        const response = await fetch(`${BASE_URL}/api/admin/tariff-settings`);
        const data = await response.json();
        const tbody = document.getElementById('adminTariffTableBody');
        tbody.innerHTML = '';

        if (data.success && data.settings.length > 0) {
            data.settings.forEach(item => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>ห้อง ${item.room_id}</strong></td>
                    <td>ชั้น ${item.floor}</td>
                    <td><input type="number" id="rate_${item.room_id}" value="${item.electricity_rate}" step="0.01" style="padding: 5px; width: 80px; border: 1px solid #27ae60; font-weight: bold;"> ฿</td>
                    <td><input type="number" id="threshold_p_${item.room_id}" value="${item.anomaly_threshold_watts}" style="padding: 5px; width: 80px;"> W</td>
                    <td><input type="number" id="threshold_v_${item.room_id}" value="${item.anomaly_threshold_voltage}" step="0.1" style="padding: 5px; width: 80px;"> V</td>
                    <td><input type="number" id="threshold_c_${item.room_id}" value="${item.anomaly_threshold_current}" step="0.1" style="padding: 5px; width: 80px;"> A</td>
                    <td>
                        <button onclick="updateThreshold('${item.room_id}')" style="background-color: #27ae60; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer;">บันทึก</button>
                    </td>
                `;
                tbody.appendChild(tr);
            });
        } else {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#999;">ยังไม่มีข้อมูลห้องพัก</td></tr>`;
        }
    } catch (error) {
        console.error('Error loading tariff settings:', error);
    }
}

async function updateThreshold(roomId) {
    const electricityRate = parseFloat(document.getElementById(`rate_${roomId}`).value);
    const thresholdWatts = parseFloat(document.getElementById(`threshold_p_${roomId}`).value);
    const thresholdVoltage = parseFloat(document.getElementById(`threshold_v_${roomId}`).value);
    const thresholdCurrent = parseFloat(document.getElementById(`threshold_c_${roomId}`).value);

    if (isNaN(electricityRate) || isNaN(thresholdWatts) || isNaN(thresholdVoltage) || isNaN(thresholdCurrent)) {
        alert('กรุณากรอกตัวเลขเรทค่าไฟและเกณฑ์ไฟฟ้าให้ครบถ้วนและถูกต้อง');
        return;
    }

    try {
        const response = await fetch(`${BASE_URL}/api/admin/tariff-settings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roomId, electricityRate, thresholdWatts, thresholdVoltage, thresholdCurrent })
        });
        const data = await response.json();

        if (response.ok && data.success) {
            alert(`บันทึกเรทค่าไฟและเกณฑ์ไฟฟ้าห้อง ${roomId} สำเร็จ!`);
            loadAdminTariffSettings();
        } else {
            alert(data.message || 'บันทึกไม่สำเร็จ');
        }
    } catch (error) {
        console.error('Error updating threshold:', error);
        alert('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    }
}

// ==========================================
// 5. Notification & Usage Statistics Systems
// ==========================================
async function loadAdminAlerts() {
    try {
        const response = await fetch(`${BASE_URL}/api/admin/notifications`);
        const data = await response.json();
        const tbody = document.getElementById('adminAlertsTableBody');
        tbody.innerHTML = '';

        if (data.success && data.notifications.length > 0) {
            data.notifications.forEach(alert => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>#${alert.notification_id}</td>
                    <td><strong>ห้อง ${alert.room_id}</strong></td>
                    <td style="color: #e74c3c; font-weight: bold;">${alert.message}</td>
                    <td>${alert.notification_type}</td>
                    <td>${new Date(alert.sent_timestamp).toLocaleString('th-TH')}</td>
                `;
                tbody.appendChild(tr);
            });
        } else {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#999;">ยังไม่มีประวัติการแจ้งเตือน</td></tr>`;
        }
    } catch (error) {
        console.error('Error:', error);
    }
}

async function loadTenantAlerts(roomId) {
    try {
        const response = await fetch(`${BASE_URL}/api/tenant/notifications/${roomId}`);
        const data = await response.json();
        const tbody = document.getElementById('tenantAlertsTableBody');
        tbody.innerHTML = '';

        if (data.success && data.notifications.length > 0) {
            data.notifications.forEach(alert => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td style="color: #e74c3c; font-weight: bold;">${alert.message}</td>
                    <td>${alert.notification_type}</td>
                    <td>${new Date(alert.sent_timestamp).toLocaleString('th-TH')}</td>
                `;
                tbody.appendChild(tr);
            });
        } else {
            tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:#27ae60;">ระบบไฟฟ้าปกติ ไม่มีรายงานความผิดปกติ</td></tr>`;
        }
    } catch (error) {
        console.error('Error:', error);
    }
}

// โหลดข้อมูลสถิติไฟฟ้ารายวันและรายเดือนของผู้เช่า
async function loadTenantUsageStats(roomId) {
    try {
        const resDaily = await fetch(`${BASE_URL}/api/usage/daily/${roomId}`);
        const dataDaily = await resDaily.json();
        const dailyTbody = document.getElementById('tenantDailyUsageTableBody');
        dailyTbody.innerHTML = '';

        if (dataDaily.success && dataDaily.dailyUsage.length > 0) {
            dataDaily.dailyUsage.forEach(item => {
                const dateStr = new Date(item.usage_date).toLocaleDateString('th-TH');
                dailyTbody.innerHTML += `
                    <tr>
                        <td>${dateStr}</td>
                        <td>${parseFloat(item.energy_kwh).toFixed(2)} kWh</td>
                        <td>฿${parseFloat(item.daily_cost).toFixed(2)}</td>
                    </tr>
                `;
            });
        } else {
            dailyTbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:#999;">ไม่พบข้อมูลการใช้ไฟฟ้ารายวัน</td></tr>`;
        }

        const resMonthly = await fetch(`${BASE_URL}/api/usage/monthly/${roomId}`);
        const dataMonthly = await resMonthly.json();
        const monthlyTbody = document.getElementById('tenantMonthlyUsageTableBody');
        monthlyTbody.innerHTML = '';

        if (dataMonthly.success && dataMonthly.monthlyUsage.length > 0) {
            dataMonthly.monthlyUsage.forEach(item => {
                monthlyTbody.innerHTML += `
                    <tr>
                        <td><strong>${item.bill_month}</strong></td>
                        <td>${parseFloat(item.energy_kwh).toFixed(2)} kWh</td>
                        <td><strong style="color: #27ae60;">฿${parseFloat(item.monthly_cost).toFixed(2)}</strong></td>
                    </tr>
                `;
            });
        } else {
            monthlyTbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:#999;">ไม่พบข้อมูลการใช้ไฟฟ้ารายเดือน</td></tr>`;
        }
    } catch (error) {
        console.error('Error loading tenant usage stats:', error);
    }
}

// โหลดข้อมูลภาพรวมสรุปรายเดือนของทุกห้องสำหรับ Admin
async function loadAdminMonthlySummary() {
    try {
        const response = await fetch(`${BASE_URL}/api/admin/usage/monthly-summary`);
        const data = await response.json();
        const tbody = document.getElementById('adminMonthlySummaryTableBody');
        tbody.innerHTML = '';

        if (data.success && data.summary.length > 0) {
            data.summary.forEach(item => {
                tbody.innerHTML += `
                    <tr>
                        <td><strong>${item.bill_month}</strong></td>
                        <td>ห้อง ${item.room_id}</td>
                        <td>ชั้น ${item.floor}</td>
                        <td>${item.tenant_name ? item.tenant_name : '-'}</td>
                        <td>${parseFloat(item.energy_kwh).toFixed(2)} kWh</td>
                        <td><strong style="color: #27ae60;">฿${parseFloat(item.monthly_cost).toFixed(2)}</strong></td>
                    </tr>
                `;
            });
        } else {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#999;">ยังไม่มีข้อมูลสรุปรายเดือนในระบบ</td></tr>`;
        }
    } catch (error) {
        console.error('Error loading admin monthly summary:', error);
    }
}

let lastAlertId = 0;
function startNotificationPolling() {
    setInterval(async () => {
        if (!currentRoomId) return;

        try {
            const response = await fetch(`${BASE_URL}/api/tenant/notifications/${currentRoomId}`);
            const data = await response.json();

            if (data.success && data.notifications.length > 0) {
                const latestAlert = data.notifications[0];

                if (latestAlert.notification_id > lastAlertId) {
                    if (lastAlertId !== 0) {
                        alert(`🚨 แจ้งเตือนความผิดปกติ!\nห้อง: ${latestAlert.room_id}\nข้อความ: ${latestAlert.message}`);
                        
                        if (typeof loadTenantAlerts === 'function') {
                            loadTenantAlerts(currentRoomId);
                        }
                    }
                    lastAlertId = latestAlert.notification_id;
                }
            }
        } catch (error) {
            console.error('Polling error:', error);
        }
    }, 5000);
}

let adminLastAlertId = 0;
function startAdminNotificationPolling() {
    setInterval(async () => {
        if (!isAdminLoggedIn) return;

        try {
            const response = await fetch(`${BASE_URL}/api/admin/notifications`);
            const data = await response.json();

            if (data.success && data.notifications.length > 0) {
                const latestAlert = data.notifications[0];

                if (latestAlert.notification_id > adminLastAlertId) {
                    if (adminLastAlertId !== 0) {
                        alert(`🚨 [Admin Alert] แจ้งเตือนความผิดปกติ!\nห้อง: ${latestAlert.room_id}\nข้อความ: ${latestAlert.message}`);
                        
                        if (typeof loadAdminAlerts === 'function') {
                            loadAdminAlerts();
                        }
                    }
                    adminLastAlertId = latestAlert.notification_id;
                }
            }
        } catch (error) {
            console.error('Admin Polling error:', error);
        }
    }, 5000);
}

window.addEventListener('DOMContentLoaded', () => {
    startNotificationPolling();
    startAdminNotificationPolling();
});