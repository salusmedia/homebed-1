/* ===== 家庭病床管理系统 · 交互逻辑 ===== */
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
function toast(m){const t=document.createElement('div');t.className='toast-item';t.textContent=m;$('#toastBox').appendChild(t);setTimeout(()=>{t.style.opacity='0';t.style.transition='.4s'},2200);setTimeout(()=>t.remove(),2700)}
function showModal(h){$('#modalBox').className='modal';$('#modalBox').innerHTML='<button class="m-close" onclick="closeModal()">✕</button>'+h;$('#modalMask').classList.add('show')}
function closeModal(){$('#modalMask').classList.remove('show')}

/* ---- 端切换 ---- */
function fbMode(m){
  $('#fbPc').style.display=m==='pc'?'':'none';
  $('#fbMp').style.display=m==='mp'?'':'none';
  $('#modePc').classList.toggle('on',m==='pc');
  $('#modeMp').classList.toggle('on',m==='mp');
  scrollTo(0,0);
}
/* ---- PC侧边栏 ---- */
function fbNav(v,btn){
  $$('.fb-view').forEach(x=>x.classList.remove('show'));
  $('#fb-'+v).classList.add('show');
  $$('.fb-nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
  $('.fb-main').scrollTop=0;scrollTo(0,0);
}

/* ---- 1 看板：预警速览 ---- */
const DASH_ALERTS=[
 {lv:'red',t:'紧急',name:'赵国强（12床）· 血压 186/108',d:'超阈值 · 已推送责任医护，30分钟未处置将升级'},
 {lv:'yel',t:'重要',name:'陈志远（3床）· 查房逾期',d:'计划09:00查房，已超时35分钟未签到'},
 {lv:'blue',t:'提示',name:'林秀英（7床）· 建床满90天',d:'建议开展阶段性复评'},
];
function renderDashAlerts(){
  $('#dashAlertList').innerHTML=DASH_ALERTS.map(a=>`<div class="alert-card ${a.lv}"><span class="lvtag">${a.t}</span><div style="flex:1"><b>${a.name}</b><div class="ad">${a.d}</div></div><button class="act" onclick="fbNav('alert',document.querySelector('[data-v=alert]'))">处置</button></div>`).join('');
}

/* ---- 2 患者管理 ---- */
const PTS=[
 {bed:'3床',name:'陈志远',sex:'男',age:58,dx:'高血压·2型糖尿病',doc:'陈医生',nurse:'张护士',days:18,st:'观察',stc:'y'},
 {bed:'7床',name:'林秀英',sex:'女',age:72,dx:'脑梗恢复期',doc:'陈医生',nurse:'李护士',days:90,st:'正常',stc:'g'},
 {bed:'12床',name:'赵国强',sex:'男',age:81,dx:'慢阻肺·高血压3级',doc:'王医生',nurse:'刘护士',days:32,st:'预警',stc:'r'},
 {bed:'15床',name:'吴桂英',sex:'女',age:69,dx:'髋关节术后',doc:'陈医生',nurse:'张护士',days:6,st:'正常',stc:'g'},
 {bed:'18床',name:'郑大海',sex:'男',age:76,dx:'糖尿病足',doc:'王医生',nurse:'李护士',days:45,st:'逾期',stc:'r'},
];
function renderPts(){
  $('#ptTable').innerHTML='<table class="mini-table"><tr><th>床位</th><th>患者</th><th>诊断</th><th>责任医护</th><th>在床天数</th><th>今日查房</th><th>状态</th><th>操作</th></tr>'
   +PTS.map((p,i)=>`<tr><td><b>${p.bed}</b></td><td>${p.name} ${p.sex}/${p.age}</td><td>${p.dx}</td><td>${p.doc}·${p.nurse}</td><td>${p.days}天</td><td>${p.days===18?'<span class="tag warn">逾期未查</span>':'<span class="tag ok">已查</span>'}</td><td><span class="lvl ${p.stc}">${p.st}</span></td><td><button class="act" onclick="ptDetail(${i})">详情</button></td></tr>`).join('')
   +'</table>';
}
function ptDetail(i){
  const p=PTS[i];
  showModal(`<h3>👤 患者详情聚合页 · ${p.name}</h3><div class="m-sub">${p.bed} · ${p.sex}/${p.age}岁 · 建床第${p.days}天 · ⚠️ 过敏史：青霉素（全程标红）</div>
  <div class="detail-grid">
    <div class="dt-item"><span class="l">主诊断</span><span class="v">${p.dx}</span></div>
    <div class="dt-item"><span class="l">责任医生</span><span class="v">${p.doc}</span></div>
    <div class="dt-item"><span class="l">责任护士</span><span class="v">${p.nurse}</span></div>
    <div class="dt-item"><span class="l">紧急联系人</span><span class="v">${p.name==='陈志远'?'陈小红（女儿）138****6789':'家属 139****0000'}</span></div>
    <div class="dt-item"><span class="l">最新血压</span><span class="v" style="color:#dc2626">142/90 ↑</span></div>
    <div class="dt-item"><span class="l">最新血糖</span><span class="v">7.2 mmol/L</span></div>
    <div class="dt-item"><span class="l">当前医嘱</span><span class="v">用药3·护理2·检验1</span></div>
    <div class="dt-item"><span class="l">近期预警</span><span class="v">查房逾期 1 条</span></div>
  </div>
  <div class="m-actions">
    <button class="dbtn" onclick="closeModal();fbNav('vital',document.querySelector('[data-v=vital]'))">查看体征</button>
    <button class="dbtn ghost" onclick="closeModal();fbNav('order',document.querySelector('[data-v=order]'))">查看医嘱</button>
    <button class="dbtn warn" onclick="dischargeFlow('${p.name}')">撤床申请</button>
  </div>`);
}
function dischargeFlow(name){
  showModal(`<h3>🚪 撤床流程 · ${name}</h3><div class="m-sub">申请→审批→执行→归档 完整流程</div>
  <div class="flow6" style="margin:14px 0"><div class="f cur" data-n="1">撤床申请</div><div class="f" data-n="2">科室审批</div><div class="f" data-n="3">执行撤床</div><div class="f" data-n="4">归档历史</div></div>
  <label style="font-size:12px;color:#64748b;display:block;margin-bottom:6px">撤床原因<select style="width:100%;border:1px solid var(--line);border-radius:9px;padding:8px;margin-top:4px"><option>病情好转，达到撤床标准</option><option>转院治疗</option><option>患者/家属要求</option><option>其他</option></select></label>
  <div class="m-actions"><button class="dbtn" onclick="closeModal();toast('✅ 撤床申请已提交审批，通过后患者转入历史档案')">提交申请</button><button class="dbtn ghost" onclick="closeModal()">取消</button></div>`);
}

/* ---- 3 准入审核 ---- */
function admitPass(){
  $('#admitResult').innerHTML='<div class="alert-card blue" style="margin-top:14px"><span class="lvtag">已通过</span><div style="flex:1"><b>审批通过 · 流程推进至「电子签约」</b><div class="ad">告知书与电子协议已推送王建国微信小程序，待患者签字后进入首次上门评估，系统将自动分配床位号。</div></div></div>';
  $$('#fb-admit .flow6 .f')[2].className='f done';$$('#fb-admit .flow6 .f')[3].className='f cur';
  toast('✅ 审批通过 · 电子协议已推送患者');
}

/* ---- 4 医嘱：开立 + 过敏冲突拦截 ---- */
function openOrderModal(){
  showModal(`<h3>💊 开立医嘱 · 陈志远（3床）</h3><div class="m-sub">⚠️ 该患者过敏史：青霉素</div>
  <div class="fb-form" style="grid-template-columns:1fr 1fr">
    <label class="full">药品名称<input id="drugName" value="阿莫西林胶囊" list="drugList"><datalist id="drugList"><option>阿莫西林胶囊</option><option>氨氯地平片</option><option>二甲双胍缓释片</option></datalist></label>
    <label>规格剂量<input value="0.5g"></label>
    <label>用法频次<input value="po tid"></label>
    <label>医嘱类型<select><option>长期医嘱</option><option>临时医嘱</option></select></label>
    <label>起止日期<input value="06-13 ~ 06-20"></label>
  </div>
  <div class="m-actions"><button class="dbtn" onclick="submitOrder()">提交（药师双签）</button><button class="dbtn ghost" onclick="closeModal()">取消</button></div>
  <div id="orderCheck"></div>`);
}
function submitOrder(){
  const drug=$('#drugName').value;
  if(/阿莫西林|青霉素|阿莫|头孢/.test(drug)){
    $('#orderCheck').innerHTML='<div class="alert-card red" style="margin-top:12px"><span class="lvtag">⛔ 拦截</span><div style="flex:1"><b>过敏冲突检测：该药与患者过敏史（青霉素）冲突！</b><div class="ad">系统已阻止提交。请更换非青霉素类药物，或评估后由上级医师特批。</div></div></div>';
    toast('⛔ 检测到过敏冲突，已阻止提交');
    return;
  }
  closeModal();toast('✅ 医嘱已提交，等待药师双签核对；全程修改留痕');
}

/* ---- 5 任务调度 ---- */
const KTASKS=[
 {name:'赵国强 · 查房',sub:'12床 · 优先级高',type:'kt-cf',tn:'查房'},
 {name:'郑大海 · 采血检验',sub:'18床 · 糖化复查',type:'kt-jy',tn:'检验'},
 {name:'陈志远 · 药品配送',sub:'3床 · 氨氯地平',type:'kt-yp',tn:'药品'},
];
function renderKanban(){
  $('#kcol0').innerHTML=KTASKS.map(t=>`<div class="ktask"><b>${t.name}</b><span>${t.sub}</span><span class="kt-type ${t.type}">${t.tn}</span></div>`).join('');
  $('#kc0').textContent=KTASKS.length;
}
function smartDispatch(){
  showModal(`<h3>🤖 智能派单方案</h3><div class="m-sub">综合医护实时位置 · 当日工作量 · 患者优先级</div>
  <div class="risk-row"><span class="lvl g">推荐</span><div><b>赵国强查房 → 王医生</b><span class="rs">距患者2.1km最近 · 当日任务6项（最少）· 患者优先级高</span></div></div>
  <div class="risk-row"><span class="lvl g">推荐</span><div><b>郑大海采血 → 李护士</b><span class="rs">路线顺路 · 持采样资质</span></div></div>
  <div class="risk-row"><span class="lvl g">推荐</span><div><b>药品配送 → 配送员小周</b><span class="rs">正在该片区配送</span></div></div>
  <div class="m-actions"><button class="dbtn" onclick="closeModal();KTASKS.length=0;renderKanban();toast('✅ 已按最优方案派单，3项任务进入进行中')">采纳并派单</button><button class="dbtn ghost" onclick="closeModal();toast('可在看板手动拖拽调整或转派')">手动调整</button></div>`);
}
function moveNurse(){
  const p=$('#nursePin');p.style.left='270px';p.style.top='50px';
  toast('🚗 张护士行进中…预计8分钟到达李秀兰家');
  setTimeout(()=>toast('📍 已到达，GPS核验通过，自动签到成功'),3200);
}

/* ---- 6 体征监测 ---- */
const VITALS=[
 {name:'血压(收缩压)',pts:[44,40,52,38,46,34,48],limit:[30,'140 预警线'],last:'142↑',ai:'⚠️ 近3日血压呈上升趋势，最高142/90，建议复评降压方案并加强晚间监测。'},
 {name:'空腹血糖',pts:[58,55,60,52,56,50,54],limit:[28,'7.0 参考线'],last:'7.2',ai:'📊 血糖小幅波动，整体接近目标上限，维持当前用药并关注饮食。'},
 {name:'心率',pts:[50,52,48,54,50,46,52],limit:null,last:'78次',ai:'✅ 心率平稳，未见异常。'},
 {name:'血氧',pts:[20,22,18,24,20,26,22],limit:null,last:'97%',ai:'✅ 血氧饱和度正常（97%）。'},
 {name:'体温',pts:[40,42,38,44,40,42,40],limit:null,last:'36.6℃',ai:'✅ 体温正常，无高热预警。'},
];
function vChart(v){
  const xs=[14,62,110,158,206,254,300];
  let s='<svg viewBox="0 0 320 110" style="width:100%">';
  if(v.limit)s+=`<line x1="0" y1="${v.limit[0]}" x2="320" y2="${v.limit[0]}" stroke="#fca5a5" stroke-dasharray="4 4"/><text x="2" y="${v.limit[0]-4}" font-size="9" fill="#ef4444">${v.limit[1]}</text>`;
  s+=`<polyline points="${v.pts.map((y,i)=>xs[i]+','+y).join(' ')}" fill="none" stroke="#1565d8" stroke-width="2.5" stroke-linecap="round"/>`;
  s+=`<circle cx="300" cy="${v.pts[6]}" r="4" fill="#1565d8"/><text x="232" y="${v.pts[6]+18}" font-size="9" fill="#64748b">最新 ${v.last}</text>`;
  s+='<line x1="0" y1="102" x2="320" y2="102" stroke="#e5eaf1"/></svg>';
  return s;
}
function setVital(i,btn){
  $$('#vpick button').forEach(b=>b.classList.remove('on'));if(btn)btn.classList.add('on');
  $('#vitalChart').innerHTML=vChart(VITALS[i]);
  $('#vitalAI').textContent=VITALS[i].ai;
}
function bleSync(){
  toast('🔵 正在连接蓝牙血压计…');
  setTimeout(()=>toast('✅ 同步成功：血压142/90 已写入档案（数据来源：设备）'),1600);
}

/* ---- 7 预警中心 ---- */
const ALERTS=[
 {lv:'red',t:'紧急',name:'赵国强（12床）· 血压 186/108 mmHg',d:'体征异常预警 · 触发于10:21 · 责任：王医生/刘护士',sug:'立即电话联系患者，评估是否需急诊转院；30分钟未处置自动升级科主任。'},
 {lv:'yel',t:'重要',name:'陈志远（3床）· 查房逾期',d:'计划09:00查房超时35分钟未签到 · 已升级为重要预警',sug:'通知责任医生尽快上门或改派；记录逾期原因。'},
 {lv:'blue',t:'提示',name:'郑大海（18床）· 药品断档',d:'糖尿病用药剩余不足2天 · 系统自动触发',sug:'发起药品配送申请，护士接单上门补药。'},
];
function renderAlerts(){
  $('#alertList').innerHTML=ALERTS.map((a,i)=>a.done
   ?`<div class="alert-card ${a.lv}" style="opacity:.55"><span class="lvtag">已关闭</span><div style="flex:1"><b>${a.name}</b><div class="ad">处置完成 · ${a.done}</div></div></div>`
   :`<div class="alert-card ${a.lv}"><span class="lvtag">${a.t}</span><div style="flex:1"><b>${a.name}</b><div class="ad">${a.d}</div></div><button class="act" onclick="handleAlert(${i})">处置</button></div>`).join('');
  const c={red:0,yel:0,blue:0};ALERTS.forEach(a=>{if(!a.done)c[a.lv]++});
  $('#cntRed').textContent=c.red;$('#cntYel').textContent=c.yel;$('#cntBlue').textContent=c.blue;
  const total=c.red+c.yel+c.blue;
  $('#alertNav').textContent=total;$('#dashAlert').textContent=total;$('#alertNav').style.display=total?'':'none';
}
function handleAlert(i){
  const a=ALERTS[i];
  showModal(`<h3>🚨 预警处置 · ${a.t}</h3><div class="m-sub">${a.name}</div>
  <p style="font-size:12.5px;color:#475569;line-height:1.8;margin-bottom:10px"><b>触发详情：</b>${a.d}<br><b>AI建议：</b>${a.sug}</p>
  <label style="font-size:12px;color:#64748b;display:block">处置措施<textarea style="width:100%;border:1px solid var(--line);border-radius:9px;padding:9px;margin-top:4px;min-height:64px">已电话联系患者及家属，指导临时处理，安排责任医护2小时内上门复评。</textarea></label>
  <div class="m-actions"><button class="dbtn" onclick="closeAlert(${i})">填写并关闭预警</button><button class="dbtn ghost" onclick="closeModal()">稍后</button></div>`);
}
function closeAlert(i){ALERTS[i].done='已记录处置措施并留档';renderAlerts();renderDashAlerts();closeModal();toast('✅ 预警已处置并关闭，全程留痕')}

/* ---- 8 远程问诊（PC医生端） ---- */
function teleCmsg(cls,t){const b=$('#teleBody');const d=document.createElement('div');d.className='cmsg '+cls;d.textContent=t;b.appendChild(d);b.scrollTop=9e5}
function teleSend(){const i=$('#teleIpt');if(!i.value.trim())return;teleCmsg('doc',i.value.trim());i.value='';setTimeout(()=>teleCmsg('pt','好的医生，谢谢您，我们再观察一下。'),1100)}

/* ---- 10 质控 ---- */
const QC=[
 {t:'查房未及时记录',who:'王医生 · 12床',lv:'y'},
 {t:'医嘱逾期未执行',who:'刘护士 · 18床',lv:'r'},
 {t:'病历主诉项缺失',who:'AI书写审核识别',lv:'b'},
];
function renderQc(){
  $('#qcList').innerHTML=QC.map((q,i)=>q.done
   ?`<div class="risk-row" style="opacity:.55"><span class="lvl g">已整改</span><div><b>${q.t}</b><span class="rs">${q.who} · 已确认关闭</span></div></div>`
   :`<div class="risk-row"><span class="lvl ${q.lv}">缺陷</span><div><b>${q.t}</b><span class="rs">${q.who} · AI自动识别</span></div><button class="act" onclick="qcFix(${i})">派发整改</button></div>`).join('');
}
function qcFix(i){QC[i].done=1;renderQc();toast('✅ 整改任务已派发责任人并设时限，完成确认后自动关闭')}

/* ================= 小程序端 ================= */
function mpTab(v,btn){
  $$('#mpStage .dp-view').forEach(x=>x.classList.remove('show'));
  $('#mp-'+v).classList.add('show');
  $$('.p-tabbar button').forEach(b=>b.classList.toggle('active',b.dataset.mp===v));
  if(v==='vital')mpDrawChart();
}
function mpOpen(t){
  const M={
    apply:['📝 家庭病床在线申请','<p style="font-size:12.5px;color:#475569;line-height:1.9">填写申请表单（姓名/诊断/住址/申请机构）并上传出院小结、检验报告（PDF/图片）。提交后社区医生初筛 → 医院审批。</p><div class="m-actions"><button class="dbtn" onclick="closeModal();toast(\'✅ 申请已提交，可在「进度查询」实时跟踪\')">提交申请</button></div>'],
    progress:['🔄 申请进度','<div class="flow6" style="margin:10px 0 0"><div class="f done" data-n="1">提交</div><div class="f done" data-n="2">初筛</div><div class="f cur" data-n="3">审批</div><div class="f" data-n="4">签约</div><div class="f" data-n="5">评估</div><div class="f" data-n="6">建床</div></div><p style="font-size:11.5px;color:#94a3b8;margin-top:10px">当前：医院审批中，预计1个工作日完成。各环节超时将自动微信提醒负责人。</p>'],
    med:['💊 用药提醒','<div class="risk-row"><span class="lvl b">14:00</span><div><b>二甲双胍 0.5g</b><span class="rs">餐后服用 · 提前15分钟提醒</span></div></div><div class="risk-row"><span class="lvl b">20:00</span><div><b>阿托伐他汀 20mg</b><span class="rs">睡前服用</span></div></div>'],
    task:['🚗 上门服务追踪','<p style="font-size:12.5px;color:#475569;line-height:1.9">张护士正前往您家，预计 <b>10:30</b> 到达（约8分钟）。<br>服务内容：血压血糖监测。<br>到达后将GPS签到，您可在系统看到全程。</p>'],
    report:['📄 体征报告','<p style="font-size:12.5px;color:#475569;line-height:1.9">已生成近30日体征PDF报告（含血压/血糖趋势图）。</p><div class="m-actions"><button class="dbtn" onclick="closeModal();toast(\'报告已推送至您的微信\')">推送到微信</button></div>']
  };
  const m=M[t];if(m)showModal('<h3>'+m[0]+'</h3>'+m[1]);
}
function mpVitalSubmit(){
  const sys=+$('#mpSys').value,dia=+$('#mpDia').value;
  const high=sys>=140||dia>=90;
  $('#mpVitalRes').innerHTML=`<div class="risk-result" style="margin-top:10px;${high?'background:#fff7ed;border-color:#fed7aa;color:#9a3412':''}"><b>${high?'⚠️ 血压偏高，已自动触发预警':'✅ 已提交，数据正常'}</b><br>${sys}/${dia} mmHg 已同步责任医生陈医生${high?'；医生将尽快联系您。':'。'}</div>`;
  toast(high?'⚠️ 数据偏高，已推送医生预警':'✅ 体征已提交并同步医生');
}
function mpDrawChart(){
  const el=$('#mpChart');if(!el)return;
  el.innerHTML=vChart(VITALS[0]);
}
function mpAsk(q){const b=$('#mpChat');const d=document.createElement('div');d.className='msg me';d.textContent=q;b.appendChild(d);b.scrollTop=9e5;
  const reps={'没有头晕':'好的，血压142属轻度偏高但不危急。请今晚再测一次，保持低盐饮食、早休息，先不调药。','是否调药':'暂时不需要调药，先观察3天的血压记录。我已把您加入重点关注，有变化随时联系。','视频':'好的，我现在发起视频问诊，请在小程序内接听（支持屏幕共享给您看趋势图）。'};
  let r='收到，我会结合您母亲的档案评估，稍后回复详细建议。';
  for(const k in reps)if(q.includes(k.slice(0,2))||q.includes(k))r=reps[k];
  setTimeout(()=>{const a=document.createElement('div');a.className='msg ai';a.textContent=r;b.appendChild(a);b.scrollTop=9e5},1100);
}
function mpTeleSend(){const i=$('#mpTeleIpt');if(!i.value.trim())return;mpAsk(i.value.trim());i.value=''}
function mpPay(){const b=$('#mpPayBtn');b.textContent='✅ 支付成功 ¥357';b.style.background='#16a34a';toast('💰 微信支付成功，电子收据已推送，账单已结清')}

/* ---- 初始化 ---- */
document.addEventListener('DOMContentLoaded',()=>{
  renderDashAlerts();renderPts();renderKanban();renderAlerts();renderQc();
  setVital(0,$('#vpick button'));
});
