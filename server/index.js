const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./database');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ============ AUTH ============
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.get('SELECT * FROM users WHERE username=? AND password=?', [username, password]);
  if (!user) return res.status(401).json({ error: '用户名或密码错误' });
  db.run('INSERT INTO audit_log (user_id,action,entity_type,entity_id,detail) VALUES (?,?,?,?,?)',
    [user.id, 'LOGIN', 'user', user.id, `${user.name}登录系统`]);
  res.json({ ...user, password: undefined });
});

// ============ DASHBOARD ============
app.get('/api/dashboard', (req, res) => {
  const activeBeds = db.get("SELECT COUNT(*) as cnt FROM beds WHERE status='occupied'");
  const totalBeds = db.get("SELECT COUNT(*) as cnt FROM beds");
  const emptyBeds = db.get("SELECT COUNT(*) as cnt FROM beds WHERE status='empty'");
  const pendingBeds = db.get("SELECT COUNT(*) as cnt FROM beds WHERE status='pending'");
  const suspendedBeds = db.get("SELECT COUNT(*) as cnt FROM beds WHERE status='suspended'");
  const redAlerts = db.get("SELECT COUNT(*) as cnt FROM alerts WHERE level='red' AND status='open'");
  const yellowAlerts = db.get("SELECT COUNT(*) as cnt FROM alerts WHERE level='yellow' AND status='open'");
  const blueAlerts = db.get("SELECT COUNT(*) as cnt FROM alerts WHERE level='blue' AND status='open'");
  const totalAlerts = (redAlerts?.cnt||0) + (yellowAlerts?.cnt||0) + (blueAlerts?.cnt||0);
  const activePatients = db.get("SELECT COUNT(*) as cnt FROM patients WHERE status='active'");
  const todayStats = db.get("SELECT * FROM daily_stats ORDER BY id DESC LIMIT 1");
  
  const taskStats = {
    round: db.get("SELECT COUNT(*) as total, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as done FROM tasks WHERE task_type='round'"),
    nursing: db.get("SELECT COUNT(*) as total, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as done FROM tasks WHERE task_type='nursing'"),
    lab: db.get("SELECT COUNT(*) as total, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as done FROM tasks WHERE task_type='lab'"),
    delivery: db.get("SELECT COUNT(*) as total, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as done FROM tasks WHERE task_type='delivery'"),
  };

  const recentAlerts = db.all("SELECT * FROM alerts WHERE status='open' ORDER BY created_at DESC LIMIT 5");

  res.json({
    activeBeds: activeBeds?.cnt || 0,
    totalBeds: totalBeds?.cnt || 0,
    emptyBeds: emptyBeds?.cnt || 0,
    pendingBeds: pendingBeds?.cnt || 0,
    suspendedBeds: suspendedBeds?.cnt || 0,
    usageRate: totalBeds?.cnt ? Math.round((activeBeds?.cnt||0)/(totalBeds?.cnt||1)*100) : 0,
    redAlerts: redAlerts?.cnt || 0,
    yellowAlerts: yellowAlerts?.cnt || 0,
    blueAlerts: blueAlerts?.cnt || 0,
    totalAlerts,
    activePatients: activePatients?.cnt || 0,
    taskStats,
    recentAlerts,
    todayStats
  });
});

// ============ PATIENTS ============
app.get('/api/patients', (req, res) => {
  const { status, keyword } = req.query;
  let sql = `SELECT p.*, b.bed_number, u1.name as doctor_name, u2.name as nurse_name 
    FROM patients p 
    LEFT JOIN beds b ON p.bed_id = b.id 
    LEFT JOIN users u1 ON p.doctor_id = u1.id 
    LEFT JOIN users u2 ON p.nurse_id = u2.id 
    WHERE 1=1`;
  const params = [];
  if (status && status !== 'all') { sql += ' AND p.status=?'; params.push(status); }
  if (keyword) { sql += ' AND (p.name LIKE ? OR b.bed_number LIKE ? OR p.diagnosis LIKE ?)'; params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`); }
  sql += ' ORDER BY p.id';
  res.json(db.all(sql, params));
});

app.get('/api/patients/:id', (req, res) => {
  const p = db.get(`SELECT p.*, b.bed_number, u1.name as doctor_name, u2.name as nurse_name 
    FROM patients p 
    LEFT JOIN beds b ON p.bed_id = b.id 
    LEFT JOIN users u1 ON p.doctor_id = u1.id 
    LEFT JOIN users u2 ON p.nurse_id = u2.id 
    WHERE p.id=?`, [req.params.id]);
  if (!p) return res.status(404).json({ error: '患者不存在' });
  // Latest vitals
  const vitals = db.all('SELECT * FROM vital_signs WHERE patient_id=? ORDER BY recorded_at DESC LIMIT 5', [req.params.id]);
  // Active orders
  const orders = db.all("SELECT * FROM medical_orders WHERE patient_id=? AND status='active'", [req.params.id]);
  // Active alerts
  const alerts = db.all("SELECT * FROM alerts WHERE patient_id=? AND status='open'", [req.params.id]);
  // Active tasks
  const tasks = db.all("SELECT t.*, u.name as assigned_name FROM tasks t LEFT JOIN users u ON t.assigned_to=u.id WHERE t.patient_id=?", [req.params.id]);
  res.json({ ...p, vitals, orders, alerts, tasks });
});

app.post('/api/patients', (req, res) => {
  const d = req.body;
  db.run(`INSERT INTO patients (user_id,name,sex,age,id_card,phone,address,emergency_contact,emergency_phone,allergies,diagnosis,bed_id,doctor_id,nurse_id,admission_date,status,ai_score,bed_days) 
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [d.user_id||null, d.name, d.sex, d.age, d.id_card, d.phone, d.address, d.emergency_contact, d.emergency_phone, d.allergies||'', d.diagnosis, d.bed_id, d.doctor_id, d.nurse_id, d.admission_date||new Date().toISOString().slice(0,10), 'active', d.ai_score||null, 0]);
  const patient = db.get('SELECT * FROM patients ORDER BY id DESC LIMIT 1');
  if (d.bed_id) {
    db.run("UPDATE beds SET patient_id=?, status='occupied' WHERE id=?", [patient.id, d.bed_id]);
  }
  res.json(patient);
});

app.put('/api/patients/:id', (req, res) => {
  const d = req.body;
  db.run(`UPDATE patients SET name=?,sex=?,age=?,phone=?,address=?,emergency_contact=?,emergency_phone=?,allergies=?,diagnosis=?,doctor_id=?,nurse_id=?,status=?,updated_at=datetime('now','localtime') WHERE id=?`,
    [d.name, d.sex, d.age, d.phone, d.address, d.emergency_contact, d.emergency_phone, d.allergies, d.diagnosis, d.doctor_id, d.nurse_id, d.status, req.params.id]);
  res.json({ success: true });
});

app.post('/api/patients/:id/discharge', (req, res) => {
  const { reason } = req.body;
  const patient = db.get('SELECT * FROM patients WHERE id=?', [req.params.id]);
  if (!patient) return res.status(404).json({ error: '患者不存在' });
  db.run("UPDATE patients SET status='discharged', updated_at=datetime('now','localtime') WHERE id=?", [req.params.id]);
  if (patient.bed_id) {
    db.run("UPDATE beds SET patient_id=NULL, status='empty' WHERE id=?", [patient.bed_id]);
  }
  db.run('INSERT INTO audit_log (user_id,action,entity_type,entity_id,detail) VALUES (?,?,?,?,?)',
    [1, 'DISCHARGE', 'patient', req.params.id, `撤床：${patient.name}，原因：${reason}`]);
  res.json({ success: true });
});

// ============ BEDS ============
app.get('/api/beds', (req, res) => {
  res.json(db.all(`SELECT b.*, p.name as patient_name, p.diagnosis 
    FROM beds b LEFT JOIN patients p ON b.patient_id = p.id ORDER BY b.id`));
});

app.put('/api/beds/:id', (req, res) => {
  const { status, patient_id } = req.body;
  db.run('UPDATE beds SET status=?, patient_id=? WHERE id=?', [status, patient_id||null, req.params.id]);
  res.json({ success: true });
});

// ============ ADMISSIONS ============
app.get('/api/admissions', (req, res) => {
  res.json(db.all('SELECT * FROM admissions ORDER BY created_at DESC'));
});

app.get('/api/admissions/:id', (req, res) => {
  const a = db.get('SELECT * FROM admissions WHERE id=?', [req.params.id]);
  if (!a) return res.status(404).json({ error: '申请不存在' });
  res.json(a);
});

app.post('/api/admissions', (req, res) => {
  const d = req.body;
  db.run(`INSERT INTO admissions (applicant_name,diagnosis,reason,materials,current_step,status) VALUES (?,?,?,?,1,'pending')`,
    [d.applicant_name, d.diagnosis, d.reason, d.materials]);
  res.json(db.get('SELECT * FROM admissions ORDER BY id DESC LIMIT 1'));
});

app.put('/api/admissions/:id/approve', (req, res) => {
  const a = db.get('SELECT * FROM admissions WHERE id=?', [req.params.id]);
  if (!a) return res.status(404).json({ error: '申请不存在' });
  const nextStep = Math.min(a.current_step + 1, 6);
  const stepField = `step${nextStep}_at`;
  db.run(`UPDATE admissions SET current_step=?, ${stepField}=datetime('now','localtime'), hospital_approval=?, status='approved', updated_at=datetime('now','localtime') WHERE id=?`,
    [nextStep, req.body.opinion||'审批通过', req.params.id]);
  res.json({ success: true, current_step: nextStep });
});

app.put('/api/admissions/:id/reject', (req, res) => {
  db.run("UPDATE admissions SET status='rejected', hospital_approval=?, updated_at=datetime('now','localtime') WHERE id=?",
    [req.body.reason||'不符合准入标准', req.params.id]);
  res.json({ success: true });
});

// ============ MEDICAL ORDERS ============
app.get('/api/orders', (req, res) => {
  const { patient_id } = req.query;
  let sql = `SELECT mo.*, u.name as doctor_name, p.name as patient_name 
    FROM medical_orders mo LEFT JOIN users u ON mo.doctor_id=u.id LEFT JOIN patients p ON mo.patient_id=p.id WHERE 1=1`;
  const params = [];
  if (patient_id) { sql += ' AND mo.patient_id=?'; params.push(patient_id); }
  sql += ' ORDER BY mo.id DESC';
  res.json(db.all(sql, params));
});

app.post('/api/orders', (req, res) => {
  const d = req.body;
  // Check allergy conflict
  const patient = db.get('SELECT * FROM patients WHERE id=?', [d.patient_id]);
  if (patient && patient.allergies) {
    const allergens = patient.allergies.split(/[,，、]/);
    for (const allergen of allergens) {
      if (allergen.trim() && d.order_name.includes(allergen.trim())) {
        return res.status(400).json({ error: `过敏冲突检测：该药与患者过敏史（${patient.allergies}）冲突！`, allergen: patient.allergies });
      }
    }
  }
  db.run(`INSERT INTO medical_orders (patient_id,doctor_id,order_type,order_name,dosage,frequency,order_category,start_date,end_date,execution_status,dual_sign_doctor,status) 
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [d.patient_id, d.doctor_id, d.order_type, d.order_name, d.dosage, d.frequency, d.order_category||'long-term',
     d.start_date, d.end_date, 'pending', d.dual_sign_doctor||'', 'active']);
  const order = db.get('SELECT * FROM medical_orders ORDER BY id DESC LIMIT 1');
  db.run('INSERT INTO audit_log (user_id,action,entity_type,entity_id,detail) VALUES (?,?,?,?,?)',
    [d.doctor_id, 'CREATE_ORDER', 'medical_order', order.id, `开立医嘱：${d.order_name}`]);
  res.json(order);
});

app.put('/api/orders/:id', (req, res) => {
  const d = req.body;
  db.run(`UPDATE medical_orders SET execution_status=?, notes=?, updated_at=datetime('now','localtime') WHERE id=?`,
    [d.execution_status, d.notes||'', req.params.id]);
  res.json({ success: true });
});

app.put('/api/orders/:id/discontinue', (req, res) => {
  db.run("UPDATE medical_orders SET status='discontinued', updated_at=datetime('now','localtime') WHERE id=?", [req.params.id]);
  res.json({ success: true });
});

// ============ TASKS ============
app.get('/api/tasks', (req, res) => {
  const { status, assigned_to, task_type } = req.query;
  let sql = `SELECT t.*, u.name as assigned_name, p.name as patient_name, b.bed_number 
    FROM tasks t 
    LEFT JOIN users u ON t.assigned_to=u.id 
    LEFT JOIN patients p ON t.patient_id=p.id 
    LEFT JOIN beds b ON p.bed_id=b.id WHERE 1=1`;
  const params = [];
  if (status) { sql += ' AND t.status=?'; params.push(status); }
  if (assigned_to) { sql += ' AND t.assigned_to=?'; params.push(assigned_to); }
  if (task_type) { sql += ' AND t.task_type=?'; params.push(task_type); }
  sql += ' ORDER BY CASE t.priority WHEN \'high\' THEN 1 WHEN \'normal\' THEN 2 ELSE 3 END, t.scheduled_at';
  res.json(db.all(sql, params));
});

app.post('/api/tasks', (req, res) => {
  const d = req.body;
  db.run(`INSERT INTO tasks (patient_id,assigned_to,task_type,title,description,priority,status,scheduled_at) VALUES (?,?,?,?,?,?,?,?)`,
    [d.patient_id, d.assigned_to, d.task_type, d.title, d.description, d.priority||'normal', 'pending', d.scheduled_at]);
  res.json(db.get('SELECT * FROM tasks ORDER BY id DESC LIMIT 1'));
});

app.put('/api/tasks/:id', (req, res) => {
  const d = req.body;
  const updates = [];
  const params = [];
  if (d.status) { updates.push('status=?'); params.push(d.status); }
  if (d.started_at) { updates.push('started_at=?'); params.push(d.started_at); }
  if (d.completed_at) { updates.push('completed_at=?'); params.push(d.completed_at); }
  if (d.gps_checkin) { updates.push('gps_checkin=?'); params.push(d.gps_checkin); }
  if (d.gps_valid) { updates.push('gps_valid=?'); params.push(d.gps_valid); }
  if (d.execution_notes) { updates.push('execution_notes=?'); params.push(d.execution_notes); }
  if (d.assigned_to) { updates.push('assigned_to=?'); params.push(d.assigned_to); }
  updates.push("updated_at=datetime('now','localtime')");
  params.push(req.params.id);
  db.run(`UPDATE tasks SET ${updates.join(',')} WHERE id=?`, params);
  res.json({ success: true });
});

app.post('/api/tasks/dispatch', (req, res) => {
  // Smart dispatch: assign pending tasks to best-fit staff
  const pendingTasks = db.all("SELECT * FROM tasks WHERE status='pending'");
  const doctors = db.all("SELECT id, name FROM users WHERE role='doctor' AND status='active'");
  const nurses = db.all("SELECT id, name FROM users WHERE role='nurse' AND status='active'");
  const results = [];
  pendingTasks.forEach((task, i) => {
    let assigned = null;
    if (task.task_type === 'round') {
      assigned = doctors[i % doctors.length];
    } else if (task.task_type === 'delivery') {
      assigned = nurses[nurses.length - 1]; // delivery person
    } else {
      assigned = nurses[i % nurses.length];
    }
    if (assigned) {
      db.run("UPDATE tasks SET assigned_to=?, status='in_progress', updated_at=datetime('now','localtime') WHERE id=?",
        [assigned.id, task.id]);
      results.push({ task_id: task.id, assigned_to: assigned.name });
    }
  });
  res.json({ dispatched: results.length, details: results });
});

// ============ VITAL SIGNS ============
app.get('/api/vitals', (req, res) => {
  const { patient_id, limit } = req.query;
  let sql = `SELECT vs.*, u.name as recorder_name, p.name as patient_name 
    FROM vital_signs vs LEFT JOIN users u ON vs.recorded_by=u.id LEFT JOIN patients p ON vs.patient_id=p.id WHERE 1=1`;
  const params = [];
  if (patient_id) { sql += ' AND vs.patient_id=?'; params.push(patient_id); }
  sql += ' ORDER BY vs.recorded_at DESC';
  if (limit) { sql += ' LIMIT ?'; params.push(+limit); }
  res.json(db.all(sql, params));
});

app.post('/api/vitals', (req, res) => {
  const d = req.body;
  db.run(`INSERT INTO vital_signs (patient_id,recorded_by,source,systolic,diastolic,blood_sugar,heart_rate,blood_oxygen,temperature,notes) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [d.patient_id, d.recorded_by, d.source||'self', d.systolic, d.diastolic, d.blood_sugar, d.heart_rate, d.blood_oxygen, d.temperature, d.notes||'']);
  const vital = db.get('SELECT * FROM vital_signs ORDER BY id DESC LIMIT 1');
  
  // Auto-trigger alert if abnormal
  if (d.systolic && d.systolic >= 180) {
    db.run(`INSERT INTO alerts (patient_id,level,title,description,trigger_detail,ai_suggestion,status) VALUES (?,'red',?,?,?,?,'open')`,
      [d.patient_id, `血压 ${d.systolic}/${d.diastolic} mmHg`, '体征异常预警', `超阈值 · 收缩压${d.systolic}mmHg`, '立即电话联系患者，评估是否需急诊转院']);
  } else if (d.systolic && d.systolic >= 140) {
    db.run(`INSERT INTO alerts (patient_id,level,title,description,trigger_detail,ai_suggestion,status) VALUES (?,'yellow',?,?,?,?,'open')`,
      [d.patient_id, `血压偏高 ${d.systolic}/${d.diastolic} mmHg`, '血压轻度偏高', `收缩压${d.systolic}mmHg，高于140阈值`, '建议复评降压方案并加强监测']);
  }
  
  res.json(vital);
});

// ============ ALERTS ============
app.get('/api/alerts', (req, res) => {
  const { status, level } = req.query;
  let sql = `SELECT a.*, p.name as patient_name, u1.name as doctor_name, u2.name as nurse_name, b.bed_number 
    FROM alerts a LEFT JOIN patients p ON a.patient_id=p.id LEFT JOIN users u1 ON a.responsible_doctor=u1.id 
    LEFT JOIN users u2 ON a.responsible_nurse=u2.id LEFT JOIN beds b ON p.bed_id=b.id WHERE 1=1`;
  const params = [];
  if (status) { sql += ' AND a.status=?'; params.push(status); }
  if (level) { sql += ' AND a.level=?'; params.push(level); }
  sql += ' ORDER BY CASE a.level WHEN \'red\' THEN 1 WHEN \'yellow\' THEN 2 ELSE 3 END, a.created_at DESC';
  res.json(db.all(sql, params));
});

app.put('/api/alerts/:id/handle', (req, res) => {
  const { action_taken, closed_by } = req.body;
  db.run(`UPDATE alerts SET status='closed', action_taken=?, closed_by=?, closed_at=datetime('now','localtime'), updated_at=datetime('now','localtime') WHERE id=?`,
    [action_taken, closed_by, req.params.id]);
  res.json({ success: true });
});

app.put('/api/alerts/:id/process', (req, res) => {
  db.run(`UPDATE alerts SET status='processing', updated_at=datetime('now','localtime') WHERE id=?`, [req.params.id]);
  res.json({ success: true });
});

// ============ CONSULTATIONS ============
app.get('/api/consultations', (req, res) => {
  const { patient_id } = req.query;
  let sql = `SELECT c.*, p.name as patient_name, u.name as doctor_name 
    FROM consultations c LEFT JOIN patients p ON c.patient_id=p.id LEFT JOIN users u ON c.doctor_id=u.id WHERE 1=1`;
  const params = [];
  if (patient_id) { sql += ' AND c.patient_id=?'; params.push(patient_id); }
  sql += ' ORDER BY c.created_at DESC';
  res.json(db.all(sql, params));
});

app.post('/api/consultations', (req, res) => {
  const d = req.body;
  db.run(`INSERT INTO consultations (patient_id,doctor_id,type,status) VALUES (?,?,?,'active')`,
    [d.patient_id, d.doctor_id, d.type||'text']);
  res.json(db.get('SELECT * FROM consultations ORDER BY id DESC LIMIT 1'));
});

app.put('/api/consultations/:id/archive', (req, res) => {
  db.run("UPDATE consultations SET status='archived', summary=?, updated_at=datetime('now','localtime') WHERE id=?",
    [req.body.summary, req.params.id]);
  res.json({ success: true });
});

// Messages
app.get('/api/messages/:consultation_id', (req, res) => {
  res.json(db.all('SELECT m.*, u.name as sender_name FROM messages m LEFT JOIN users u ON m.sender_id=u.id WHERE m.consultation_id=? ORDER BY m.created_at', [req.params.consultation_id]));
});

app.post('/api/messages', (req, res) => {
  const { consultation_id, sender_id, sender_type, content } = req.body;
  db.run('INSERT INTO messages (consultation_id,sender_id,sender_type,content) VALUES (?,?,?,?)',
    [consultation_id, sender_id, sender_type, content]);
  res.json(db.get('SELECT * FROM messages ORDER BY id DESC LIMIT 1'));
});

// ============ BILLS ============
app.get('/api/bills', (req, res) => {
  const { patient_id, status } = req.query;
  let sql = `SELECT b.*, p.name as patient_name FROM bills b LEFT JOIN patients p ON b.patient_id=p.id WHERE 1=1`;
  const params = [];
  if (patient_id) { sql += ' AND b.patient_id=?'; params.push(patient_id); }
  if (status) { sql += ' AND b.status=?'; params.push(status); }
  sql += ' ORDER BY b.created_at DESC';
  res.json(db.all(sql, params));
});

app.get('/api/bills/:id', (req, res) => {
  const bill = db.get('SELECT b.*, p.name as patient_name FROM bills b LEFT JOIN patients p ON b.patient_id=p.id WHERE b.id=?', [req.params.id]);
  if (!bill) return res.status(404).json({ error: '账单不存在' });
  const items = db.all('SELECT * FROM bill_items WHERE bill_id=?', [req.params.id]);
  res.json({ ...bill, items });
});

app.put('/api/bills/:id/pay', (req, res) => {
  db.run("UPDATE bills SET status='paid', paid_at=datetime('now','localtime') WHERE id=?", [req.params.id]);
  res.json({ success: true });
});

// ============ QUALITY CONTROL ============
app.get('/api/quality', (req, res) => {
  const scores = db.get('SELECT * FROM quality_scores ORDER BY id DESC LIMIT 1');
  const defects = db.all('SELECT * FROM quality_controls ORDER BY created_at DESC');
  res.json({ scores, defects });
});

app.put('/api/quality/defects/:id/fix', (req, res) => {
  db.run("UPDATE quality_controls SET status='fixing', fix_notes=?, closed_at=datetime('now','localtime') WHERE id=?",
    [req.body.fix_notes||'整改任务已派发', req.params.id]);
  res.json({ success: true });
});

// ============ MEDICATIONS ============
app.get('/api/medications', (req, res) => {
  const { patient_id } = req.query;
  let sql = `SELECT m.*, p.name as patient_name FROM medications m LEFT JOIN patients p ON m.patient_id=p.id WHERE 1=1`;
  const params = [];
  if (patient_id) { sql += ' AND m.patient_id=?'; params.push(patient_id); }
  sql += ' ORDER BY CASE m.status WHEN \'critical\' THEN 1 WHEN \'low\' THEN 2 ELSE 3 END';
  res.json(db.all(sql, params));
});

// ============ USERS ============
app.get('/api/users', (req, res) => {
  const { role } = req.query;
  let sql = 'SELECT id,username,name,role,phone,department,title,license_no,status FROM users WHERE 1=1';
  const params = [];
  if (role) { sql += ' AND role=?'; params.push(role); }
  sql += ' ORDER BY id';
  res.json(db.all(sql, params));
});

// ============ REGULATORY / ADMIN ============
app.get('/api/regulatory/overview', (req, res) => {
  const totalPatients = db.get("SELECT COUNT(*) as cnt FROM patients");
  const activePatients = db.get("SELECT COUNT(*) as cnt FROM patients WHERE status='active'");
  const discharged = db.get("SELECT COUNT(*) as cnt FROM patients WHERE status='discharged'");
  const totalBeds = db.get("SELECT COUNT(*) as cnt FROM beds");
  const occupiedBeds = db.get("SELECT COUNT(*) as cnt FROM beds WHERE status='occupied'");
  const totalOrders = db.get("SELECT COUNT(*) as cnt FROM medical_orders");
  const completedOrders = db.get("SELECT COUNT(*) as cnt FROM medical_orders WHERE execution_status='completed'");
  const totalAlerts = db.get("SELECT COUNT(*) as cnt FROM alerts");
  const closedAlerts = db.get("SELECT COUNT(*) as cnt FROM alerts WHERE status='closed'");
  const totalBills = db.get("SELECT COUNT(*) as cnt FROM bills");
  const paidBills = db.get("SELECT COUNT(*) as cnt FROM bills WHERE status='paid'");
  const revenue = db.get("SELECT SUM(total_amount) as total, SUM(insurance_amount) as insurance, SUM(self_pay_amount) as self_pay FROM bills WHERE status='paid'");
  const qcScore = db.get('SELECT * FROM quality_scores ORDER BY id DESC LIMIT 1');
  const monthlyAdmissions = db.all("SELECT substr(admission_date,1,7) as month, COUNT(*) as cnt FROM patients GROUP BY substr(admission_date,1,7) ORDER BY month");
  const monthlyDischarges = db.all("SELECT substr(updated_at,1,7) as month, COUNT(*) as cnt FROM patients WHERE status='discharged' GROUP BY substr(updated_at,1,7) ORDER BY month");

  res.json({
    totalPatients: totalPatients?.cnt || 0,
    activePatients: activePatients?.cnt || 0,
    discharged: discharged?.cnt || 0,
    totalBeds: totalBeds?.cnt || 0,
    occupiedBeds: occupiedBeds?.cnt || 0,
    usageRate: totalBeds?.cnt ? Math.round((occupiedBeds?.cnt||0)/(totalBeds?.cnt||1)*100) : 0,
    totalOrders: totalOrders?.cnt || 0,
    completedOrders: completedOrders?.cnt || 0,
    orderExecutionRate: totalOrders?.cnt ? Math.round((completedOrders?.cnt||0)/(totalOrders?.cnt||1)*100) : 0,
    totalAlerts: totalAlerts?.cnt || 0,
    closedAlerts: closedAlerts?.cnt || 0,
    alertResponseRate: totalAlerts?.cnt ? Math.round((closedAlerts?.cnt||0)/(totalAlerts?.cnt||1)*100) : 0,
    totalBills: totalBills?.cnt || 0,
    paidBills: paidBills?.cnt || 0,
    revenue: revenue || { total: 0, insurance: 0, self_pay: 0 },
    qcScore,
    monthlyAdmissions,
    monthlyDischarges
  });
});

app.get('/api/regulatory/patient-list', (req, res) => {
  res.json(db.all(`SELECT p.*, b.bed_number, u1.name as doctor_name, u2.name as nurse_name 
    FROM patients p LEFT JOIN beds b ON p.bed_id=b.id LEFT JOIN users u1 ON p.doctor_id=u1.id LEFT JOIN users u2 ON p.nurse_id=u2.id ORDER BY p.status, p.id`));
});

app.get('/api/regulatory/alert-stats', (req, res) => {
  const byLevel = db.all("SELECT level, COUNT(*) as cnt FROM alerts GROUP BY level");
  const byStatus = db.all("SELECT status, COUNT(*) as cnt FROM alerts GROUP BY status");
  const recent = db.all("SELECT a.*, p.name as patient_name FROM alerts a LEFT JOIN patients p ON a.patient_id=p.id ORDER BY a.created_at DESC LIMIT 20");
  res.json({ byLevel, byStatus, recent });
});

app.get('/api/regulatory/financial', (req, res) => {
  const summary = db.get("SELECT COUNT(*) as total_bills, SUM(total_amount) as total_revenue, SUM(insurance_amount) as insurance, SUM(self_pay_amount) as self_pay FROM bills");
  const byStatus = db.all("SELECT status, COUNT(*) as cnt, SUM(total_amount) as amount FROM bills GROUP BY status");
  const byMonth = db.all("SELECT substr(period,1,7) as month, COUNT(*) as cnt, SUM(total_amount) as revenue FROM bills GROUP BY substr(period,1,7) ORDER BY month");
  res.json({ summary, byStatus, byMonth });
});

app.get('/api/regulatory/quality', (req, res) => {
  const scores = db.all('SELECT * FROM quality_scores ORDER BY period DESC');
  const defects = db.all('SELECT * FROM quality_controls ORDER BY created_at DESC');
  res.json({ scores, defects });
});

app.get('/api/regulatory/service-stats', (req, res) => {
  const taskByType = db.all("SELECT task_type, COUNT(*) as total, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed FROM tasks GROUP BY task_type");
  const taskByStaff = db.all("SELECT u.name, COUNT(*) as total, SUM(CASE WHEN t.status='completed' THEN 1 ELSE 0 END) as completed FROM tasks t LEFT JOIN users u ON t.assigned_to=u.id GROUP BY t.assigned_to");
  const consultations = db.get("SELECT COUNT(*) as total, SUM(CASE WHEN type='video' THEN 1 ELSE 0 END) as video_count FROM consultations");
  res.json({ taskByType, taskByStaff, consultations });
});

app.get('/api/audit-log', (req, res) => {
  const { limit } = req.query;
  let sql = `SELECT al.*, u.name as user_name FROM audit_log al LEFT JOIN users u ON al.user_id=u.id ORDER BY al.created_at DESC`;
  const params = [];
  if (limit) { sql += ' LIMIT ?'; params.push(+limit); }
  res.json(db.all(sql, params));
});

// ============ SERVE FRONTEND ============
const PUBLIC = path.join(__dirname, '..', 'public');
app.get('/', (req, res) => res.sendFile(path.join(PUBLIC, 'index.html')));
app.get('/patient', (req, res) => res.sendFile(path.join(PUBLIC, 'patient', 'index.html')));
app.get('/staff', (req, res) => res.sendFile(path.join(PUBLIC, 'staff', 'index.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(PUBLIC, 'admin', 'index.html')));

// Catch-all for SPA
app.use((req, res) => {
  res.status(404).json({ error: 'API not found' });
});

// Start server
const PORT = process.env.PORT || 3000;
db.initDatabase().then(() => {
  app.listen(PORT, () => {
    console.log(`\n  🛏️  家庭病床管理系统已启动`);
    console.log(`  ────────────────────────`);
    console.log(`  首页:   http://localhost:${PORT}`);
    console.log(`  患者端: http://localhost:${PORT}/patient`);
    console.log(`  医护端: http://localhost:${PORT}/staff`);
    console.log(`  监管端: http://localhost:${PORT}/admin`);
    console.log(`  ────────────────────────\n`);
  });
}).catch(err => {
  console.error('Database initialization failed:', err);
  process.exit(1);
});
