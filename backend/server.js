const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
require('dotenv').config();

const app = express();
const path = require('path');
app.use(express.static(path.join(__dirname, '../frontend')));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server running on port ' + PORT));

// --- Middleware ---
app.use(cors());
app.use(express.json());

// --- ตั้งค่าการเชื่อมต่อ PostgreSQL ---
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
  ssl: { rejectUnauthorized: false },
});cd backend

pool.connect()
  .then(() => console.log('Connected to PostgreSQL database successfully!'))
  .catch(err => console.error('Database connection error', err.stack));

// ==========================================
// API ROUTES
// ==========================================

app.get('/', (req, res) => {
  res.send('Server is running and ready to connect with Frontend! 🚀');
});

// 1. Tenant Login
app.post('/api/login', async (req, res) => {
  const { roomId, contactInfo } = req.body;
  try {
    const query = `
      SELECT user_id, full_name, role, user_id AS room_id 
      FROM USERS 
      WHERE user_id = $1 AND contact_info = $2 AND role = 'Tenant'
    `;
    const result = await pool.query(query, [roomId, contactInfo]);
    
    if (result.rows.length > 0) {
      res.json({ success: true, message: 'เข้าสู่ระบบสำเร็จ!', user: result.rows[0] });
    } else {
      res.status(401).json({ success: false, message: 'Room ID หรือ Contact Info ไม่ถูกต้อง หรือไม่ใช่บัญชีผู้เช่า' });
    }
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// 2. Tenant Get Leases
app.get('/api/leases/:userId', async (req, res) => {
  const userId = req.params.userId;
  try {
    const query = `
      SELECT l.lease_id, l.room_id, 
             t.full_name as tenant_name, 
             ld.full_name as landlord_name, 
             l.start_date, l.end_date
      FROM LEASES l
      JOIN USERS t ON l.tenant_id = t.user_id
      JOIN USERS ld ON l.landlord_id = ld.user_id
      WHERE l.tenant_id = $1
      ORDER BY l.lease_id ASC
    `;
    const result = await pool.query(query, [userId]);
    const today = new Date().toISOString().split('T')[0];
    const leases = result.rows.map(row => {
      let status = 'Active';
      let endDateStr = row.end_date ? new Date(row.end_date).toISOString().split('T')[0] : null;
      if (endDateStr && endDateStr < today) status = 'Expired';
      return { ...row, status };
    });
    res.json({ success: true, leases });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// 3. Admin Login
app.post('/api/admin/login', async (req, res) => {
  const { adminId, email } = req.body;
  try {
    const query = `
      SELECT user_id, full_name, contact_info, role 
      FROM USERS 
      WHERE user_id = $1 AND contact_info = $2 AND role = 'Admin'
    `;
    const result = await pool.query(query, [adminId, email]);
    if (result.rows.length > 0) {
      res.json({ success: true, message: 'เข้าสู่ระบบ Admin สำเร็จ!', user: result.rows[0] });
    } else {
      res.status(401).json({ success: false, message: 'รหัส Admin หรือข้อมูลยืนยันตัวตนไม่ถูกต้อง' });
    }
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// 4. Admin Rooms Management
app.get('/api/admin/rooms', async (req, res) => {
  try {
    const roomsQuery = `
      SELECT r.room_id, r.floor, r.room_status, u.full_name as tenant_name
      FROM ROOMS r
      LEFT JOIN LEASES l ON r.room_id = l.room_id AND (l.end_date IS NULL OR l.end_date >= CURRENT_DATE)
      LEFT JOIN USERS u ON l.tenant_id = u.user_id
      ORDER BY r.room_id ASC
    `;
    const roomsResult = await pool.query(roomsQuery);
    
    const totalRooms = roomsResult.rows.length;
    const occupiedRooms = roomsResult.rows.filter(r => r.room_status === 'Occupied').length;
    const vacantRooms = roomsResult.rows.filter(r => r.room_status === 'Vacant').length;

    res.json({
      success: true,
      stats: { total: totalRooms, occupied: occupiedRooms, vacant: vacantRooms },
      rooms: roomsResult.rows
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

app.post('/api/admin/rooms', async (req, res) => {
  const { roomId, floor, roomStatus } = req.body;
  try {
    const query = `INSERT INTO ROOMS (room_id, floor, room_status) VALUES ($1, $2, $3) RETURNING *`;
    const result = await pool.query(query, [roomId, floor, roomStatus || 'Vacant']);
    res.json({ success: true, room: result.rows[0] });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ success: false, message: 'ไม่สามารถเพิ่มห้องพักได้ (รหัสห้องอาจซ้ำ)' });
  }
});

app.put('/api/admin/rooms/:id', async (req, res) => {
  const roomId = req.params.id;
  const { floor, roomStatus } = req.body;
  try {
    const query = `UPDATE ROOMS SET floor = $1, room_status = $2 WHERE room_id = $3 RETURNING *`;
    const result = await pool.query(query, [floor, roomStatus, roomId]);
    res.json({ success: true, room: result.rows[0] });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ success: false, message: 'ไม่สามารถแก้ไขข้อมูลห้องได้' });
  }
});

app.delete('/api/admin/rooms/:id', async (req, res) => {
  const roomId = req.params.id;
  try {
    await pool.query(`DELETE FROM ROOMS WHERE room_id = $1`, [roomId]);
    res.json({ success: true, message: 'ลบห้องพักเรียบร้อยแล้ว' });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ success: false, message: 'ไม่สามารถลบห้องพักได้' });
  }
});

// 5. Admin Leases Management
app.get('/api/admin/leases', async (req, res) => {
  try {
    const query = `
      SELECT l.lease_id, l.room_id, l.tenant_id, l.landlord_id,
             t.full_name as tenant_name, 
             ld.full_name as landlord_name, 
             l.start_date, l.end_date
      FROM LEASES l
      JOIN USERS t ON l.tenant_id = t.user_id
      JOIN USERS ld ON l.landlord_id = ld.user_id
      ORDER BY l.lease_id ASC
    `;
    const result = await pool.query(query);
    const today = new Date().toISOString().split('T')[0];
    const leases = result.rows.map(row => {
      let status = 'Active';
      let endDateStr = row.end_date ? new Date(row.end_date).toISOString().split('T')[0] : null;
      if (endDateStr && endDateStr < today) status = 'Expired';
      return { ...row, status };
    });
    res.json({ success: true, leases });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

app.get('/api/admin/form-options', async (req, res) => {
  try {
    const rooms = await pool.query('SELECT room_id FROM ROOMS ORDER BY room_id ASC');
    const users = await pool.query('SELECT user_id, full_name, role FROM USERS ORDER BY user_id ASC');
    res.json({ success: true, rooms: rooms.rows, users: users.rows });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

app.post('/api/admin/leases', async (req, res) => {
  const { roomId, tenantId, landlordId, startDate, endDate } = req.body;
  try {
    const query = `
      INSERT INTO LEASES (room_id, tenant_id, landlord_id, start_date, end_date) 
      VALUES ($1, $2, $3, $4, $5) RETURNING *
    `;
    const result = await pool.query(query, [roomId, tenantId, landlordId, startDate, endDate || null]);
    await pool.query(`UPDATE ROOMS SET room_status = 'Occupied' WHERE room_id = $1`, [roomId]);
    res.json({ success: true, lease: result.rows[0] });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ success: false, message: 'ไม่สามารถเพิ่มสัญญาเช่าได้' });
  }
});

app.put('/api/admin/leases/:id', async (req, res) => {
  const leaseId = req.params.id;
  const { roomId, tenantId, landlordId, startDate, endDate } = req.body;
  try {
    const oldLease = await pool.query(`SELECT room_id FROM LEASES WHERE lease_id = $1`, [leaseId]);
    const oldRoomId = oldLease.rows[0]?.room_id;

    const query = `
      UPDATE LEASES 
      SET room_id = $1, tenant_id = $2, landlord_id = $3, start_date = $4, end_date = $5 
      WHERE lease_id = $6 RETURNING *
    `;
    const result = await pool.query(query, [roomId, tenantId, landlordId, startDate, endDate || null, leaseId]);
    
    await pool.query(`UPDATE ROOMS SET room_status = 'Occupied' WHERE room_id = $1`, [roomId]);
    
    if (oldRoomId && oldRoomId !== roomId) {
      const checkOther = await pool.query(`SELECT * FROM LEASES WHERE room_id = $1`, [oldRoomId]);
      if (checkOther.rows.length === 0) {
        await pool.query(`UPDATE ROOMS SET room_status = 'Vacant' WHERE room_id = $1`, [oldRoomId]);
      }
    }

    res.json({ success: true, lease: result.rows[0] });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ success: false, message: 'ไม่สามารถแก้ไขสัญญาเช่าได้' });
  }
});

app.delete('/api/admin/leases/:id', async (req, res) => {
  const leaseId = req.params.id;
  try {
    const leaseQuery = await pool.query(`SELECT room_id FROM LEASES WHERE lease_id = $1`, [leaseId]);
    await pool.query(`DELETE FROM LEASES WHERE lease_id = $1`, [leaseId]);

    if (leaseQuery.rows.length > 0) {
      const roomId = leaseQuery.rows[0].room_id;
      const checkOther = await pool.query(`SELECT * FROM LEASES WHERE room_id = $1`, [roomId]);
      if (checkOther.rows.length === 0) {
        await pool.query(`UPDATE ROOMS SET room_status = 'Vacant' WHERE room_id = $1`, [roomId]);
      }
    }

    res.json({ success: true, message: 'ลบสัญญาเช่าเรียบร้อยแล้ว' });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ success: false, message: 'ไม่สามารถลบสัญญาเช่าได้' });
  }
});

// 6. Admin Users Management
app.get('/api/admin/users', async (req, res) => {
  try {
    const query = `SELECT user_id, full_name, contact_info, role FROM USERS ORDER BY user_id ASC`;
    const result = await pool.query(query);
    res.json({ success: true, users: result.rows });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

app.post('/api/admin/users', async (req, res) => {
  const { customUserId, fullName, contactInfo, role } = req.body;
  try {
    let finalUserId = customUserId;
    if (role === 'Tenant') {
      const checkRoom = await pool.query(`SELECT * FROM USERS WHERE user_id = $1`, [finalUserId]);
      if (checkRoom.rows.length > 0) {
        return res.status(400).json({ success: false, message: `รหัสผู้ใช้ #${finalUserId} มีอยู่ในระบบแล้ว` });
      }
    }

    const query = `
      INSERT INTO USERS (user_id, full_name, contact_info, role) 
      VALUES ($1, $2, $3, $4) RETURNING *
    `;
    const result = await pool.query(query, [finalUserId, fullName, contactInfo, role || 'Tenant']);
    res.json({ success: true, user: result.rows[0] });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ success: false, message: 'ไม่สามารถเพิ่มผู้ใช้งานได้ (User ID อาจซ้ำ)' });
  }
});

app.delete('/api/admin/users/:id', async (req, res) => {
  const userId = req.params.id;
  try {
    const checkLease = await pool.query(`SELECT * FROM LEASES WHERE tenant_id = $1 OR landlord_id = $1`, [userId]);
    if (checkLease.rows.length > 0) {
      return res.status(400).json({ success: false, message: 'ไม่สามารถลบผู้ใช้นี้ได้ เนื่องจากมีข้อมูลสัญญาเช่าที่เกี่ยวข้อง' });
    }

    await pool.query(`DELETE FROM USERS WHERE user_id = $1`, [userId]);
    res.json({ success: true, message: 'ลบผู้ใช้งานเรียบร้อยแล้ว' });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ success: false, message: 'ไม่สามารถลบผู้ใช้งานได้' });
  }
});

// ==========================================
// 7. IoT Telemetry & คำนวณค่าไฟอัตโนมัติ
// ==========================================
app.post('/api/iot/telemetry', async (req, res) => {
  const { roomId, powerW, voltage, current, totalAccumulatedEnergyKwh, power_status } = req.body;
  try {
    let powerStatus = power_status || 'Normal';
    const currentKwh = parseFloat(totalAccumulatedEnergyKwh) || 0;

    const prevTelemetry = await pool.query(
      `SELECT total_accumulated_energy_kwh 
       FROM POWER_TELEMETRY 
       WHERE room_id = $1 
       ORDER BY timestamp DESC LIMIT 1`,
      [roomId]
    );

    let usedKwh = 0;
    if (prevTelemetry.rows.length > 0) {
      const prevKwh = parseFloat(prevTelemetry.rows[0].total_accumulated_energy_kwh) || 0;
      if (currentKwh >= prevKwh) {
        usedKwh = currentKwh - prevKwh;
      } else {
        console.warn(`[Meter Reset Detected] ห้อง ${roomId}: ค่าใหม่ (${currentKwh}) ต่ำกว่าค่าเก่า (${prevKwh})`);
        usedKwh = 0;
      }
    } else {
      usedKwh = 0;
    }

    const telemetryQuery = `
      INSERT INTO POWER_TELEMETRY (room_id, power_w, voltage, current, total_accumulated_energy_kwh, power_status)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING *
    `;
    const result = await pool.query(telemetryQuery, [
      roomId,
      powerW,
      voltage || 0,
      current || 0,
      currentKwh,
      powerStatus
    ]);

    if (usedKwh > 0) {
      const tariffRes = await pool.query(
        `SELECT electricity_rate FROM TARIFF_SETTINGS WHERE room_id = $1`,
        [roomId]
      );
      
      const unitRate = (tariffRes.rows.length > 0 && tariffRes.rows[0].electricity_rate !== null && tariffRes.rows[0].electricity_rate !== undefined)
        ? parseFloat(tariffRes.rows[0].electricity_rate)
        : 4.50;

      const addedCost = usedKwh * unitRate;

      await pool.query(`
        INSERT INTO DAILY_USAGE (room_id, usage_date, energy_kwh, daily_cost)
        VALUES ($1, CURRENT_DATE, $2, $3)
        ON CONFLICT (room_id, usage_date)
        DO UPDATE SET 
          energy_kwh = DAILY_USAGE.energy_kwh + EXCLUDED.energy_kwh,
          daily_cost = DAILY_USAGE.daily_cost + EXCLUDED.daily_cost
      `, [roomId, usedKwh, addedCost]);

      const currentMonth = new Date().toISOString().slice(0, 7);
      await pool.query(`
        INSERT INTO MONTHLY_USAGE (room_id, bill_month, energy_kwh, monthly_cost)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (room_id, bill_month)
        DO UPDATE SET 
          energy_kwh = MONTHLY_USAGE.energy_kwh + EXCLUDED.energy_kwh,
          monthly_cost = MONTHLY_USAGE.monthly_cost + EXCLUDED.monthly_cost
      `, [roomId, currentMonth, usedKwh, addedCost]);
    }

    res.json({ success: true, status: powerStatus, usedKwh, data: result.rows[0] });
  } catch (err) {
    console.error('Telemetry Error:', err.message);
    res.status(500).json({ success: false, message: 'Server Error in Telemetry' });
  }
});

// ==========================================
// 8. Admin Tariff Settings APIs
// ==========================================
app.get('/api/admin/tariff-settings', async (req, res) => {
  try {
    const query = `
      SELECT r.room_id, r.floor, 
             COALESCE(t.electricity_rate, 4.50) AS electricity_rate,
             COALESCE(t.anomaly_threshold_watts, 2000.00) AS anomaly_threshold_watts,
             COALESCE(t.anomaly_threshold_voltage, 240.00) AS anomaly_threshold_voltage,
             COALESCE(t.anomaly_threshold_current, 15.00) AS anomaly_threshold_current
      FROM ROOMS r
      LEFT JOIN TARIFF_SETTINGS t ON r.room_id = t.room_id
      ORDER BY r.room_id ASC
    `;
    const result = await pool.query(query);
    res.json({ success: true, settings: result.rows });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

app.post('/api/admin/tariff-settings', async (req, res) => {
  const { roomId, electricityRate, thresholdWatts, thresholdVoltage, thresholdCurrent } = req.body;
  try {
    const checkQuery = `SELECT * FROM TARIFF_SETTINGS WHERE room_id = $1`;
    const checkResult = await pool.query(checkQuery, [roomId]);

    if (checkResult.rows.length > 0) {
      await pool.query(
        `UPDATE TARIFF_SETTINGS 
         SET electricity_rate = $1,
             effective_date = CURRENT_DATE,
             anomaly_threshold_watts = $2, 
             anomaly_threshold_voltage = $3, 
             anomaly_threshold_current = $4 
         WHERE room_id = $5`,
        [electricityRate, thresholdWatts, thresholdVoltage, thresholdCurrent, roomId]
      );
    } else {
      await pool.query(
        `INSERT INTO TARIFF_SETTINGS (room_id, electricity_rate, effective_date, anomaly_threshold_watts, anomaly_threshold_voltage, anomaly_threshold_current) 
         VALUES ($1, $2, CURRENT_DATE, $3, $4, $5)`,
        [roomId, electricityRate, thresholdWatts, thresholdVoltage, thresholdCurrent]
      );
    }

    res.json({ success: true, message: `อัปเดตเรทค่าไฟและเกณฑ์ห้อง ${roomId} สำเร็จ` });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ success: false, message: 'ไม่สามารถบันทึกเรทค่าไฟและเกณฑ์การใช้ไฟฟ้าได้' });
  }
});

// 9. API ดึงข้อมูลสรุปรายวัน (ไม่ซ้ำซ้อน)
app.get('/api/usage/daily/:roomId', async (req, res) => {
  const roomId = req.params.roomId;
  try {
    const query = `
      SELECT usage_date, energy_kwh, daily_cost 
      FROM DAILY_USAGE 
      WHERE room_id = $1 
      ORDER BY usage_date DESC 
      LIMIT 30
    `;
    const result = await pool.query(query, [roomId]);
    res.json({ success: true, dailyUsage: result.rows });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// 10. API ดึงข้อมูลสรุปรายเดือน (ไม่ซ้ำซ้อน)
app.get('/api/usage/monthly/:roomId', async (req, res) => {
  const roomId = req.params.roomId;
  try {
    const query = `
      SELECT bill_month, energy_kwh, monthly_cost 
      FROM MONTHLY_USAGE 
      WHERE room_id = $1 
      ORDER BY bill_month DESC 
      LIMIT 12
    `;
    const result = await pool.query(query, [roomId]);
    res.json({ success: true, monthlyUsage: result.rows });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// 11. API สำหรับ Admin ดูภาพรวมสรุปรายเดือนของทุกห้อง
app.get('/api/admin/usage/monthly-summary', async (req, res) => {
  try {
    const query = `
      SELECT m.monthly_id, m.room_id, r.floor, m.bill_month, m.energy_kwh, m.monthly_cost, u.full_name as tenant_name
      FROM MONTHLY_USAGE m
      JOIN ROOMS r ON m.room_id = r.room_id
      LEFT JOIN LEASES l ON r.room_id = l.room_id AND (l.end_date IS NULL OR l.end_date >= CURRENT_DATE)
      LEFT JOIN USERS u ON l.tenant_id = u.user_id
      ORDER BY m.bill_month DESC, m.room_id ASC
    `;
    const result = await pool.query(query);
    res.json({ success: true, summary: result.rows });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// 12. API ดึงประวัติการแจ้งเตือนทั้งหมดสำหรับ Admin
app.get('/api/admin/notifications', async (req, res) => {
  try {
    const query = `
      SELECT notification_id, room_id, message, notification_type, sent_timestamp 
      FROM NOTIFICATION_LOGS 
      ORDER BY sent_timestamp DESC 
      LIMIT 50
    `;
    const result = await pool.query(query);
    res.json({ success: true, notifications: result.rows });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// 13. API ดึงประวัติการแจ้งเตือนเฉพาะห้อง (สำหรับ Tenant)
app.get('/api/tenant/notifications/:roomId', async (req, res) => {
  const roomId = req.params.roomId;
  try {
    const query = `
      SELECT notification_id, room_id, message, notification_type, sent_timestamp 
      FROM NOTIFICATION_LOGS 
      WHERE room_id = $1 
      ORDER BY sent_timestamp DESC 
      LIMIT 30
    `;
    const result = await pool.query(query, [roomId]);
    res.json({ success: true, notifications: result.rows });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// ==========================================
// BACKGROUND WORKER (ตรวจสอบทุกๆ 1 นาที เพื่อให้เทสแจ้งเตือนไวขึ้น)
// ==========================================
setInterval(async () => {
  try {
    const resRecent = await pool.query(`
      SELECT DISTINCT ON (room_id) room_id, power_w, voltage, current, power_status, timestamp 
      FROM POWER_TELEMETRY 
      WHERE timestamp >= NOW() - INTERVAL '10 minutes'
      ORDER BY room_id, timestamp DESC
    `);

    for (const row of resRecent.rows) {
      const tariffRes = await pool.query(`
        SELECT anomaly_threshold_watts, anomaly_threshold_voltage, anomaly_threshold_current 
        FROM TARIFF_SETTINGS 
        WHERE room_id = $1
      `, [row.room_id]);

      let thresholdPower = 2000.00;
      let thresholdVoltage = 240.00;
      let thresholdCurrent = 15.00;

      if (tariffRes.rows.length > 0) {
        if (tariffRes.rows[0].anomaly_threshold_watts !== null) thresholdPower = parseFloat(tariffRes.rows[0].anomaly_threshold_watts);
        if (tariffRes.rows[0].anomaly_threshold_voltage !== null) thresholdVoltage = parseFloat(tariffRes.rows[0].anomaly_threshold_voltage);
        if (tariffRes.rows[0].anomaly_threshold_current !== null) thresholdCurrent = parseFloat(tariffRes.rows[0].anomaly_threshold_current);
      }

      let alertReason = null;
      if (parseFloat(row.power_w) > thresholdPower) {
        alertReason = `กำลังไฟฟ้าเกินเกณฑ์ (${row.power_w}W / เกณฑ์: ${thresholdPower}W)`;
      } else if (row.voltage && parseFloat(row.voltage) > thresholdVoltage) {
        alertReason = `แรงดันไฟฟ้าสูงเกินเกณฑ์ (${row.voltage}V / เกณฑ์: ${thresholdVoltage}V)`;
      } else if (row.current && parseFloat(row.current) > thresholdCurrent) {
        alertReason = `กระแสไฟฟ้าสูงเกินเกณฑ์ (${row.current}A / เกณฑ์: ${thresholdCurrent}A)`;
      } else if (row.power_status && row.power_status !== 'Normal') {
        alertReason = `สถานะผิดปกติ (${row.power_status})`;
      }

      if (alertReason) {
        const alertMsg = `เตือนภัย! ห้อง ${row.room_id} เกิดความผิดปกติ: ${alertReason}`;
        
        const checkDup = await pool.query(`
          SELECT 1 FROM NOTIFICATION_LOGS 
          WHERE room_id = $1 AND message = $2 AND sent_timestamp >= NOW() - INTERVAL '10 minutes'
        `, [row.room_id, alertMsg]);

        if (checkDup.rows.length === 0) {
          await pool.query(
            `INSERT INTO NOTIFICATION_LOGS (room_id, message, notification_type) VALUES ($1, $2, $3)`,
            [row.room_id, alertMsg, 'Electrical Anomaly']
          );
          console.log(`[Auto Monitor] สร้างแจ้งเตือนอัตโนมัติสำหรับห้อง ${row.room_id}`);
        }
      }
    }
  } catch (err) {
    console.error('Background Monitor Error:', err.message);
  }
}, 10*60*1000); // ทำงานทุกๆ 1 นาที

// --- Server Startup ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Node.js server is running on port ${PORT}`);
});