const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'data', 'homebed.db');

let db = null;

async function initDatabase() {
  const SQL = await initSqlJs();
  
  // Ensure data directory exists
  const dataDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  // Load existing DB or create new
  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
    createSchema();
    seedData();
    saveDatabase();
  }
  
  return db;
}

function saveDatabase() {
  if (db) {
    const data = db.export();
    const buf = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buf);
  }
}

// Auto-save wrapper
function run(sql, params = []) {
  const result = db.run(sql, params);
  saveDatabase();
  return result;
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function get(sql, params = []) {
  const rows = all(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function createSchema() {
  db.run(`
    -- Users table (all roles: patient, doctor, nurse, admin, regulator)
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('patient','doctor','nurse','pharmacist','admin','regulator')),
      phone TEXT,
      avatar TEXT,
      department TEXT,
      title TEXT,
      license_no TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Patients
    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      name TEXT NOT NULL,
      sex TEXT,
      age INTEGER,
      id_card TEXT,
      phone TEXT,
      address TEXT,
      emergency_contact TEXT,
      emergency_phone TEXT,
      allergies TEXT DEFAULT '',
      diagnosis TEXT,
      bed_id INTEGER,
      doctor_id INTEGER REFERENCES users(id),
      nurse_id INTEGER REFERENCES users(id),
      admission_date TEXT,
      status TEXT DEFAULT 'active' CHECK(status IN ('active','pending','discharged','suspended')),
      ai_score INTEGER,
      bed_days INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Beds
    CREATE TABLE IF NOT EXISTS beds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bed_number TEXT UNIQUE NOT NULL,
      ward TEXT,
      status TEXT DEFAULT 'empty' CHECK(status IN ('occupied','empty','pending','suspended')),
      patient_id INTEGER REFERENCES patients(id),
      assigned_date TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Admission applications
    CREATE TABLE IF NOT EXISTS admissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER REFERENCES patients(id),
      applicant_name TEXT NOT NULL,
      diagnosis TEXT,
      reason TEXT,
      materials TEXT,
      current_step INTEGER DEFAULT 1,
      step1_at TEXT,
      step2_at TEXT,
      step3_at TEXT,
      step4_at TEXT,
      step5_at TEXT,
      step6_at TEXT,
      ai_score INTEGER,
      community_doctor_opinion TEXT,
      hospital_approval TEXT,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','completed')),
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Medical orders
    CREATE TABLE IF NOT EXISTS medical_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER REFERENCES patients(id),
      doctor_id INTEGER REFERENCES users(id),
      order_type TEXT NOT NULL CHECK(order_type IN ('medication','nursing','lab','other')),
      order_name TEXT NOT NULL,
      dosage TEXT,
      frequency TEXT,
      order_category TEXT DEFAULT 'long-term' CHECK(order_category IN ('long-term','temporary')),
      start_date TEXT,
      end_date TEXT,
      execution_status TEXT DEFAULT 'pending' CHECK(execution_status IN ('pending','executing','completed','abnormal')),
      dual_sign_doctor TEXT,
      dual_sign_pharmacist TEXT,
      notes TEXT,
      status TEXT DEFAULT 'active' CHECK(status IN ('active','discontinued','completed')),
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Service tasks
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER REFERENCES patients(id),
      assigned_to INTEGER REFERENCES users(id),
      task_type TEXT NOT NULL CHECK(task_type IN ('round','nursing','lab','delivery','assessment','other')),
      title TEXT NOT NULL,
      description TEXT,
      priority TEXT DEFAULT 'normal' CHECK(priority IN ('high','normal','low')),
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','in_progress','completed','overdue')),
      scheduled_at TEXT,
      started_at TEXT,
      completed_at TEXT,
      gps_checkin TEXT,
      gps_valid TEXT DEFAULT 'pending',
      execution_notes TEXT,
      photos TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Vital signs
    CREATE TABLE IF NOT EXISTS vital_signs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER REFERENCES patients(id),
      recorded_by INTEGER REFERENCES users(id),
      source TEXT DEFAULT 'nurse' CHECK(source IN ('nurse','self','device')),
      systolic INTEGER,
      diastolic INTEGER,
      blood_sugar REAL,
      heart_rate INTEGER,
      blood_oxygen INTEGER,
      temperature REAL,
      notes TEXT,
      recorded_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Alerts
    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER REFERENCES patients(id),
      level TEXT NOT NULL CHECK(level IN ('red','yellow','blue')),
      title TEXT NOT NULL,
      description TEXT,
      trigger_detail TEXT,
      ai_suggestion TEXT,
      responsible_doctor INTEGER REFERENCES users(id),
      responsible_nurse INTEGER REFERENCES users(id),
      status TEXT DEFAULT 'open' CHECK(status IN ('open','processing','closed')),
      action_taken TEXT,
      closed_at TEXT,
      closed_by INTEGER REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Consultations (remote)
    CREATE TABLE IF NOT EXISTS consultations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER REFERENCES patients(id),
      doctor_id INTEGER REFERENCES users(id),
      type TEXT DEFAULT 'text' CHECK(type IN ('text','video')),
      status TEXT DEFAULT 'active' CHECK(status IN ('active','archived')),
      summary TEXT,
      satisfaction INTEGER,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Chat messages
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      consultation_id INTEGER REFERENCES consultations(id),
      sender_id INTEGER REFERENCES users(id),
      sender_type TEXT NOT NULL CHECK(sender_type IN ('doctor','patient','system')),
      content TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Bills
    CREATE TABLE IF NOT EXISTS bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER REFERENCES patients(id),
      period TEXT,
      total_amount REAL DEFAULT 0,
      insurance_amount REAL DEFAULT 0,
      self_pay_amount REAL DEFAULT 0,
      insurance_rate REAL DEFAULT 0.85,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','paid','overdue')),
      paid_at TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Bill items
    CREATE TABLE IF NOT EXISTS bill_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id INTEGER REFERENCES bills(id),
      item_type TEXT NOT NULL CHECK(item_type IN ('consultation','nursing','lab','medication','other')),
      description TEXT NOT NULL,
      quantity INTEGER DEFAULT 1,
      unit_price REAL NOT NULL,
      amount REAL NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Quality control
    CREATE TABLE IF NOT EXISTS quality_controls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dimension TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      responsible TEXT,
      level TEXT DEFAULT 'yellow' CHECK(level IN ('red','yellow','blue')),
      status TEXT DEFAULT 'open' CHECK(status IN ('open','fixing','closed')),
      fix_notes TEXT,
      closed_at TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Quality scores
    CREATE TABLE IF NOT EXISTS quality_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period TEXT NOT NULL,
      round_compliance REAL DEFAULT 0,
      order_execution REAL DEFAULT 0,
      record_completeness REAL DEFAULT 0,
      alert_response REAL DEFAULT 0,
      satisfaction REAL DEFAULT 0,
      total_score REAL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Medication inventory
    CREATE TABLE IF NOT EXISTS medications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER REFERENCES patients(id),
      drug_name TEXT NOT NULL,
      dosage TEXT,
      remaining_days REAL,
      status TEXT DEFAULT 'sufficient' CHECK(status IN ('sufficient','low','critical')),
      last_updated TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Service statistics (for dashboard)
    CREATE TABLE IF NOT EXISTS daily_stats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stat_date TEXT NOT NULL,
      active_beds INTEGER DEFAULT 0,
      total_beds INTEGER DEFAULT 0,
      completed_services INTEGER DEFAULT 0,
      total_services INTEGER DEFAULT 0,
      red_alerts INTEGER DEFAULT 0,
      yellow_alerts INTEGER DEFAULT 0,
      blue_alerts INTEGER DEFAULT 0,
      revenue REAL DEFAULT 0,
      round_tasks INTEGER DEFAULT 0,
      round_completed INTEGER DEFAULT 0,
      nursing_tasks INTEGER DEFAULT 0,
      nursing_completed INTEGER DEFAULT 0,
      lab_tasks INTEGER DEFAULT 0,
      lab_completed INTEGER DEFAULT 0,
      delivery_tasks INTEGER DEFAULT 0,
      delivery_completed INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Audit log
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id INTEGER,
      detail TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );

    -- Regulatory reports
    CREATE TABLE IF NOT EXISTS regulatory_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_type TEXT NOT NULL,
      period TEXT NOT NULL,
      data_json TEXT,
      status TEXT DEFAULT 'draft' CHECK(status IN ('draft','submitted','approved')),
      submitted_at TEXT,
      approved_at TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
  `);
}

function seedData() {
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19);

  // Users
  const users = [
    [1, 'doctor_chen', '123456', '陈医生', 'doctor', '13800001111', '', '家庭病床科', '主治医师', 'YS20240001', 'active', now, now],
    [2, 'doctor_wang', '123456', '王医生', 'doctor', '13800002222', '', '家庭病床科', '副主任医师', 'YS20240002', 'active', now, now],
    [3, 'nurse_zhang', '123456', '张护士', 'nurse', '13800003333', '', '家庭病床科', '主管护师', 'HS20240001', 'active', now, now],
    [4, 'nurse_li', '123456', '李护士', 'nurse', '13800004444', '', '家庭病床科', '护师', 'HS20240002', 'active', now, now],
    [5, 'nurse_liu', '123456', '刘护士', 'nurse', '13800005555', '', '家庭病床科', '护师', 'HS20240003', 'active', now, now],
    [6, 'pharmacist_zhao', '123456', '赵药师', 'pharmacist', '13800006666', '', '药剂科', '主管药师', 'YS20240003', 'active', now, now],
    [7, 'patient_chenzy', '123456', '陈志远', 'patient', '13900001111', '', '', '', '', 'active', now, now],
    [8, 'patient_linxy', '123456', '林秀英', 'patient', '13900002222', '', '', '', '', 'active', now, now],
    [9, 'patient_zhaogq', '123456', '赵国强', 'patient', '13900003333', '', '', '', '', 'active', now, now],
    [10, 'patient_wugy', '123456', '吴桂英', 'patient', '13900004444', '', '', '', '', 'active', now, now],
    [11, 'patient_zhengdh', '123456', '郑大海', 'patient', '13900005555', '', '', '', '', 'active', now, now],
    [12, 'admin_sys', 'admin123', '系统管理员', 'admin', '13800009999', '', '信息科', '管理员', '', 'active', now, now],
    [13, 'regulator_zhou', 'reg123', '周监管', 'regulator', '13700001111', '', '卫健委', '监管专员', '', 'active', now, now],
    [14, 'regulator_wu', 'reg123', '吴监管', 'regulator', '13700002222', '', '医保局', '稽核专员', '', 'active', now, now],
    [15, 'dispatcher_xiao', '123456', '配送员小周', 'nurse', '13800007777', '', '后勤配送', '', '', 'active', now, now],
  ];
  users.forEach(u => {
    db.run(`INSERT INTO users VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, u);
  });

  // Beds (20 beds)
  for (let i = 1; i <= 20; i++) {
    const occupied = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16].includes(i);
    db.run(`INSERT INTO beds VALUES (?,?,?,?,?,?,?)`, 
      [i, `${i}床`, '家庭病床区', occupied ? 'occupied' : (i === 17 ? 'pending' : 'empty'), null, now, now]);
  }

  // Patients
  const patients = [
    [1, 7, '陈志远', '男', 58, '330302196801****', '13900001111', '温州市鹿城区南汇街道XX路12号', '陈小红（女儿）', '138****6789', '青霉素', '高血压·2型糖尿病', 3, 1, 3, '2026-05-26', 'active', 82, 18, now, now],
    [2, 8, '林秀英', '女', 72, '330302195403****', '13900002222', '温州市鹿城区五马街道YY路8号', '林明（儿子）', '137****2345', '', '脑梗恢复期', 7, 1, 4, '2026-03-15', 'active', 78, 90, now, now],
    [3, 9, '赵国强', '男', 81, '330302194507****', '13900003333', '温州市瓯海区景山街道ZZ路3号', '赵芳（儿媳）', '136****5678', '', '慢阻肺·高血压3级', 12, 2, 5, '2026-05-12', 'active', 72, 32, now, now],
    [4, 10, '吴桂英', '女', 69, '330302195709****', '13900004444', '温州市龙湾区永中街道AA路6号', '王伟（儿子）', '135****9012', '磺胺类', '髋关节术后', 15, 1, 3, '2026-06-07', 'active', 88, 6, now, now],
    [5, 11, '郑大海', '男', 76, '330302195011****', '13900005555', '温州市鹿城区松台街道BB路15号', '郑丽（女儿）', '133****3456', '', '糖尿病足', 18, 2, 4, '2026-04-28', 'active', 74, 45, now, now],
  ];
  patients.forEach(p => {
    db.run(`INSERT INTO patients VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, p);
    // Update bed assignment
    db.run(`UPDATE beds SET patient_id=?, status='occupied', assigned_date=? WHERE id=?`, [p[0], p[12], p[11]]);
  });

  // Admissions
  const admissions = [
    [1, null, '王建国', '脑梗恢复期', '长期卧床需连续康复护理', '出院小结,影像报告', 3, now, now, null, null, null, null, 85, '患者脑梗恢复期，建议准入', null, 'pending', now, now],
    [2, null, '李秀兰', '糖尿病足', '糖尿病足溃疡需长期换药', '检验报告', 2, now, null, null, null, null, null, 82, null, null, 'pending', now, now],
    [3, null, '张永福', '慢阻肺居家氧疗', '需要长期家庭氧疗及监测', '肺功能报告', 4, '2026-06-11 16:00:00', '2026-06-11 16:30:00', '2026-06-11 17:00:00', null, null, null, 76, '建议准入，需注意氧疗管理', null, 'pending', now, now],
    [4, null, '陈桂芳', '髋关节术后', '术后康复期需护理', '手术记录', 5, '2026-06-11 10:15:00', '2026-06-11 10:45:00', '2026-06-11 11:00:00', '2026-06-11 14:00:00', null, null, 88, '术后恢复良好，建议准入', null, 'pending', now, now],
  ];
  admissions.forEach(a => {
    db.run(`INSERT INTO admissions VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, a);
  });

  // Medical orders
  const orders = [
    [1, 1, 1, 'medication', '氨氯地平片 5mg po', '5mg', 'qd', 'long-term', '2026-05-26', '2026-07-26', 'completed', '陈', '赵', '', 'active', now, now],
    [2, 1, 1, 'medication', '二甲双胍 0.5g po', '0.5g', 'bid', 'long-term', '2026-05-26', '2026-07-26', 'pending', '陈', '赵', '14:00待执行', 'active', now, now],
    [3, 1, 1, 'nursing', '血压血糖监测', '', '每日', 'long-term', '2026-05-26', '', 'completed', '', '', '', 'active', now, now],
    [4, 1, 1, 'lab', '糖化血红蛋白', '', '临时', 'temporary', '2026-06-13', '', 'abnormal', '陈', '', '结果异常↑', 'active', now, now],
    [5, 1, 1, 'medication', '阿托伐他汀 20mg po', '20mg', 'qn', 'long-term', '2026-05-26', '2026-07-26', 'completed', '陈', '赵', '', 'active', now, now],
    [6, 2, 1, 'medication', '阿司匹林肠溶片 100mg', '100mg', 'qd', 'long-term', '2026-03-15', '', 'completed', '陈', '赵', '', 'active', now, now],
    [7, 2, 1, 'nursing', '康复训练指导', '', '每日', 'long-term', '2026-03-15', '', 'completed', '', '', '', 'active', now, now],
    [8, 3, 2, 'medication', '沙美特罗替卡松吸入', '', 'bid', 'long-term', '2026-05-12', '', 'completed', '王', '赵', '', 'active', now, now],
    [9, 3, 2, 'nursing', '居家氧疗监测', '', '每日', 'long-term', '2026-05-12', '', 'completed', '', '', '', 'active', now, now],
    [10, 5, 2, 'medication', '胰岛素注射液', '', 'bid', 'long-term', '2026-04-28', '', 'completed', '王', '赵', '', 'active', now, now],
  ];
  orders.forEach(o => {
    db.run(`INSERT INTO medical_orders VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, o);
  });

  // Tasks
  const tasks = [
    [1, 3, 3, 'nursing', '李秀兰·换药', '伤口换药护理', 'normal', 'completed', '2026-06-13 09:00', '2026-06-13 09:10', '2026-06-13 09:40', '120.68,28.00', 'valid', '换药完成', '', now, now],
    [2, 1, 1, 'round', '王建国·首次评估', '首次上门评估', 'high', 'in_progress', '2026-06-13 10:00', '2026-06-13 10:20', null, '120.70,28.01', 'valid', '已到达', '', now, now],
    [3, 1, 3, 'nursing', '陈志远·血压监测', '血压血糖监测', 'normal', 'completed', '2026-06-13 08:30', '2026-06-13 08:30', '2026-06-13 09:15', '120.65,27.99', 'valid', '血压142/90,血糖7.2', '', now, now],
    [4, 2, 4, 'delivery', '林秀英·药品配送', '胰岛素配送', 'normal', 'completed', '2026-06-13 09:30', '2026-06-13 09:30', '2026-06-13 10:02', '', 'valid', '药品已送达', '', now, now],
    [5, 3, 2, 'round', '赵国强·查房', '常规查房', 'high', 'overdue', '2026-06-13 09:00', null, null, null, 'pending', '超时35分钟未签到', '', now, now],
    [6, 5, 4, 'lab', '郑大海·采血检验', '糖化复查', 'normal', 'pending', '2026-06-13 14:00', null, null, null, 'pending', '', '', now, now],
    [7, 1, 15, 'delivery', '陈志远·药品配送', '氨氯地平配送', 'normal', 'pending', '2026-06-13 15:00', null, null, null, 'pending', '', '', now, now],
    [8, 3, 2, 'round', '赵国强·查房', '补查房', 'high', 'pending', '2026-06-13 14:30', null, null, null, 'pending', '', '', now, now],
  ];
  tasks.forEach(t => {
    db.run(`INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, t);
  });

  // Vital signs
  const vitals = [
    [1, 1, 3, 'device', 138, 86, 6.8, 72, 97, 36.4, '蓝牙血压计同步', '2026-06-07 08:30'],
    [2, 1, 3, 'nurse', 135, 84, 6.5, 74, 98, 36.5, '张护士采集', '2026-06-08 08:00'],
    [3, 1, 7, 'self', 130, 82, 7.0, 70, 97, 36.3, '患者自报', '2026-06-09 07:30'],
    [4, 1, 3, 'nurse', 136, 88, 7.1, 76, 97, 36.6, '张护士采集', '2026-06-10 08:15'],
    [5, 1, 7, 'self', 140, 88, 6.9, 74, 96, 36.4, '患者自报', '2026-06-11 08:00'],
    [6, 1, 7, 'self', 138, 86, 7.0, 72, 97, 36.6, '患者自报', '2026-06-12 08:30'],
    [7, 1, 3, 'device', 142, 90, 7.2, 78, 97, 36.6, '蓝牙血压计自动同步', '2026-06-13 08:30'],
    [8, 2, 4, 'nurse', 128, 80, null, 68, 98, 36.3, '李护士采集', '2026-06-13 07:50'],
    [9, 3, 5, 'device', 186, 108, null, 92, 90, 36.8, '设备自动预警', '2026-06-13 10:21'],
  ];
  vitals.forEach(v => {
    db.run(`INSERT INTO vital_signs VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, v);
  });

  // Alerts
  const alerts = [
    [1, 3, 'red', '赵国强（12床）· 血压 186/108 mmHg', '体征异常预警', '超阈值 · 触发于10:21 · 责任：王医生/刘护士', '立即电话联系患者，评估是否需急诊转院；30分钟未处置自动升级科主任。', 2, 5, 'open', null, null, null, now, now],
    [2, 1, 'yellow', '陈志远（3床）· 查房逾期', '计划09:00查房超时35分钟未签到', '已升级为重要预警', '通知责任医生尽快上门或改派；记录逾期原因。', 1, 3, 'open', null, null, null, now, now],
    [3, 5, 'blue', '郑大海（18床）· 药品断档', '糖尿病用药剩余不足2天', '系统自动触发', '发起药品配送申请，护士接单上门补药。', 2, 4, 'open', null, null, null, now, now],
  ];
  alerts.forEach(a => {
    db.run(`INSERT INTO alerts VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, a);
  });

  // Consultations
  db.run(`INSERT INTO consultations VALUES (1,2,1,'text','active',null,null,'${now}','${now}')`);

  // Messages (id, consultation_id, sender_id, sender_type, content, created_at)
  const msgs = [
    [1, 1, 1, 'system', '问诊会话自动归档至患者电子病历', now],
    [2, 1, 8, 'patient', '陈医生您好，我母亲今天血压142/90，比平时高，需要调药吗？', now],
    [3, 1, 1, 'doctor', '您好，看到您母亲血压142/90，请问有头晕、头痛等不适吗？', now],
  ];
  msgs.forEach(m => {
    db.run(`INSERT INTO messages VALUES (?,?,?,?,?,?)`, m);
  });

  // Bills
  db.run(`INSERT INTO bills VALUES (1,1,'2026-06',1446,1089,357,0.85,'pending',null,'${now}')`);

  // Bill items
  const billItems = [
    [1, 1, 'consultation', '查房诊疗费（12次）', 12, 40, 480, now],
    [2, 1, 'nursing', '护理操作费（换药/输液等）', 1, 360, 360, now],
    [3, 1, 'lab', '检验检查费', 1, 220, 220, now],
    [4, 1, 'medication', '药品费', 1, 386, 386, now],
  ];
  billItems.forEach(b => {
    db.run(`INSERT INTO bill_items VALUES (?,?,?,?,?,?,?,?)`, b);
  });

  // Quality controls
  const qcs = [
    [1, '查房规范', '查房未及时记录', '王医生 · 12床', '王医生', 'yellow', 'open', null, null, now],
    [2, '医嘱执行', '医嘱逾期未执行', '刘护士 · 18床', '刘护士', 'red', 'open', null, null, now],
    [3, '病历质量', '病历主诉项缺失', 'AI书写审核识别', '', 'blue', 'open', null, null, now],
  ];
  qcs.forEach(q => {
    db.run(`INSERT INTO quality_controls VALUES (?,?,?,?,?,?,?,?,?,?)`, q);
  });

  // Quality scores
  db.run(`INSERT INTO quality_scores VALUES (1,'2026-06',95,93,88,97,98,92,'${now}')`);

  // Medications
  const meds = [
    [1, 1, '氨氯地平片 5mg', '5mg', 1.5, 'critical', now],
    [2, 2, '胰岛素注射液', '', 9, 'sufficient', now],
    [3, 3, '沙美特罗替卡松', '', 14, 'sufficient', now],
    [4, 5, '胰岛素注射液', '', 5, 'low', now],
  ];
  meds.forEach(m => {
    db.run(`INSERT INTO medications VALUES (?,?,?,?,?,?,?)`, m);
  });

  // Daily stats
  db.run(`INSERT INTO daily_stats VALUES (1,'2026-06-13',86,100,142,156,1,1,1,386000,50,44,63,58,32,25,15,15,'${now}')`);

  // Audit log entries
  const audits = [
    [1, 1, 'LOGIN', 'user', 1, '医生登录系统', '127.0.0.1', now],
    [2, 1, 'CREATE_ORDER', 'medical_order', 1, '开立医嘱：氨氯地平片', '127.0.0.1', now],
    [3, 3, 'COMPLETE_TASK', 'task', 3, '完成血压监测任务', '127.0.0.1', now],
  ];
  audits.forEach(a => {
    db.run(`INSERT INTO audit_log VALUES (?,?,?,?,?,?,?,?)`, a);
  });

  // Regulatory reports
  db.run(`INSERT INTO regulatory_reports VALUES (1,'monthly_service','2026-05','{}','submitted','2026-06-05 10:00:00',null,'${now}')`);
}

module.exports = { initDatabase, run, all, get, saveDatabase };
