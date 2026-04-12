// ═══════════════════════════════════════════════════════════════════════
//  MEDITATE TOGETHER — Code.gs  (Version 11)
//
//  TWO files needed in the Apps Script project:
//    • Code.gs   ← this file
//    • index     ← HTML file (paste content of index.html)
//
//  Deploy > New deployment > Web app
//    Execute as: Me  |  Who has access: Anyone
// ═══════════════════════════════════════════════════════════════════════

const SHEET_USERS        = 'users';
const SHEET_LOGS         = 'meditation_logs';
const SHEET_SESSIONS     = 'group_sessions';
const SHEET_PARTICIPANTS = 'session_participants';
const SHEET_EVENTS       = 'group_events';   // monthly in-person events
const SHEET_SETTINGS     = 'settings';       // admin-configurable settings

// ─── ENTRY POINT ──────────────────────────────────────────────────────
function doGet(e) {
  try {
    if (!e.parameter || !e.parameter.data) {
      return HtmlService.createHtmlOutputFromFile('index')
        .setTitle('Meditate Together')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
        .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, viewport-fit=cover');
    }
    const data = JSON.parse(e.parameter.data);
    return ContentService.createTextOutput(JSON.stringify(dispatch(data)))
      .setMimeType(ContentService.MimeType.JSON);
  } catch(err) {
    return ContentService.createTextOutput(JSON.stringify({ success:false, error:err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function handleRequest(dataStr) {
  try { return JSON.stringify(dispatch(JSON.parse(dataStr))); }
  catch(err) { return JSON.stringify({ success:false, error:err.message }); }
}

function doPost(e) {
  try {
    return ContentService.createTextOutput(JSON.stringify(dispatch(JSON.parse(e.postData.contents))))
      .setMimeType(ContentService.MimeType.JSON);
  } catch(err) {
    return ContentService.createTextOutput(JSON.stringify({ success:false, error:err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function dispatch(data) {
  switch(data.action) {
    case 'login':              return login(data);
    case 'register':           return register(data);
    case 'getLogs':            return getLogs(data);
    case 'saveLog':            return saveLog(data);
    case 'getLeaderboard':     return getLeaderboard(data);
    case 'createSession':      return createSession(data);
    case 'joinSession':        return joinSession(data);
    case 'startSession':       return startSession(data);
    case 'endSessionForAll':   return endSessionForAll(data);
    case 'cancelSession':      return cancelSession(data);
    case 'leaveSession':       return leaveSession(data);
    case 'getSession':         return getSession(data);
    case 'getActiveSessions':  return getActiveSessions(data);
    case 'updateProfile':      return updateProfile(data);
    case 'getAdminStats':      return getAdminStats(data);
    case 'getDashboardStats':  return getDashboardStats(data);
    case 'getGroupEvents':     return getGroupEvents(data);
    case 'createGroupEvent':   return createGroupEvent(data);
    case 'deleteGroupEvent':   return deleteGroupEvent(data);
    case 'getComplianceReport':return getComplianceReport(data);
    case 'getSettings':        return getSettings(data);
    case 'saveSettings':       return saveSettings(data);
    default: return { success:false, error:'Unknown action: '+data.action };
  }
}

// ─── SHEET HELPERS ────────────────────────────────────────────────────
function getSheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    const headers = {
      [SHEET_USERS]:        ['id','username','password_hash','display_name','avatar','goal_morning','goal_evening','is_admin','created_at'],
      [SHEET_LOGS]:         ['id','user_id','date','session_type','minutes','note','logged_at'],
      [SHEET_SESSIONS]:     ['id','code','title','host_id','duration_min','status','created_at','started_at'],
      [SHEET_PARTICIPANTS]: ['session_id','user_id','joined_at'],
      [SHEET_EVENTS]:       ['id','title','event_date','event_time','notes','created_by','created_at'],
      [SHEET_SETTINGS]:     ['key','value'],
    };
    if (headers[name]) sheet.getRange(1,1,1,headers[name].length).setValues([headers[name]]);
  }
  return sheet;
}

function sheetToObjects(sheet) {
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0];
  return data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h,i) => { obj[h] = row[i]; });
    return obj;
  });
}

function genId()  { return Utilities.getUuid().slice(0,8); }
function hashPw(pw) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pw);
  return bytes.map(b=>('0'+(b&0xff).toString(16)).slice(-2)).join('');
}
function toDateStr(val) {
  if (!val) return '';
  if (val instanceof Date) return val.getFullYear()+'-'+String(val.getMonth()+1).padStart(2,'0')+'-'+String(val.getDate()).padStart(2,'0');
  return String(val).slice(0,10);
}
function formatDate(d) {
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function getWeekStart() {
  const now=new Date(), day=now.getDay(), diff=now.getDate()-day+(day===0?-6:1);
  const m=new Date(now); m.setDate(diff); m.setHours(0,0,0,0); return m;
}
function calcStreak(logs) {
  // A day counts if at least one session (morning OR evening) has minutes > 0
  const logged=new Set(logs.filter(l=>l.minutes>0).map(l=>l.date));
  let streak=0; const d=new Date();
  for(let i=0;i<365;i++){
    const s=formatDate(d);
    if(logged.has(s)){streak++;d.setDate(d.getDate()-1);}
    else if(i===0){d.setDate(d.getDate()-1);}
    else break;
  }
  return streak;
}

// ─── AUTH ─────────────────────────────────────────────────────────────
function sanitizeUser(u) {
  const isAdmin=String(u.is_admin||'').trim().toLowerCase()==='yes';
  // Support both old goal_minutes and new goal_morning/goal_evening
  const gm=parseInt(u.goal_morning||u.goal_minutes)||15;
  const ge=parseInt(u.goal_evening||u.goal_minutes)||15;
  return {
    id:u.id, username:u.username, displayName:u.display_name,
    avatar:u.avatar, goalMorning:gm, goalEvening:ge,
    isAdmin:isAdmin,
    createdAt:u.created_at instanceof Date?u.created_at.toISOString():String(u.created_at)
  };
}

function login(data) {
  const users=sheetToObjects(getSheet(SHEET_USERS));
  const user=users.find(u=>u.username===data.username&&u.password_hash===hashPw(data.password));
  if(!user) return {success:false,error:'Invalid username or password'};
  return {success:true,user:sanitizeUser(user)};
}

function register(data) {
  const sheet=getSheet(SHEET_USERS);
  const users=sheetToObjects(sheet);
  if(users.find(u=>u.username===data.username)) return {success:false,error:'Username already taken'};
  const id=genId(), now=new Date().toISOString();
  const gm=parseInt(data.goalMorning||data.goal)||15;
  const ge=parseInt(data.goalEvening||data.goal)||15;
  sheet.appendRow([id,data.username,hashPw(data.password),data.displayName,data.avatar||'🧘',gm,ge,'no',now]);
  return {success:true,user:sanitizeUser({id,username:data.username,display_name:data.displayName,avatar:data.avatar||'🧘',goal_morning:gm,goal_evening:ge,is_admin:'no',created_at:now})};
}

// ─── LOGS ─────────────────────────────────────────────────────────────
function getLogs(data) {
  const logs=sheetToObjects(getSheet(SHEET_LOGS)).filter(l=>l.user_id===data.userId);
  return {success:true,logs:logs.map(l=>({
    id:l.id, userId:l.user_id, date:toDateStr(l.date),
    sessionType:String(l.session_type||'morning'),
    minutes:parseInt(l.minutes)||0, note:l.note, loggedAt:l.logged_at
  }))};
}

function saveLog(data) {
  // ── Date validation ──────────────────────────────────────
  const todayStr = formatDate(new Date());
  const logDateStr = data.date;
  if (logDateStr > todayStr) return { success:false, error:'Cannot log for future dates' };
  const settingsRows = sheetToObjects(getSheet(SHEET_SETTINGS));
  const maxSetting = settingsRows.find(s => String(s.key) === 'maxLogBackDays');
  const maxLogBackDays = maxSetting ? (parseInt(maxSetting.value) || 1) : 1;
  const diffDays = Math.round((new Date(todayStr+'T12:00:00') - new Date(logDateStr+'T12:00:00')) / 86400000);
  if (diffDays > maxLogBackDays) return { success:false, error:`Can only adjust up to ${maxLogBackDays} day(s) in the past` };
  // ─────────────────────────────────────────────────────────
  const sheet=getSheet(SHEET_LOGS);
  const allData=sheet.getDataRange().getValues();
  const headers=allData[0];
  const uidCol=headers.indexOf('user_id'), dateCol=headers.indexOf('date'), typeCol=headers.indexOf('session_type');
  const sessionType=data.sessionType||'morning';
  for(let i=allData.length-1;i>=1;i--){
    if(String(allData[i][uidCol])===data.userId&&toDateStr(allData[i][dateCol])===data.date&&String(allData[i][typeCol]||'morning')===sessionType)
      sheet.deleteRow(i+1);
  }
  sheet.appendRow([genId(),data.userId,data.date,sessionType,parseInt(data.minutes)||0,data.note||'',new Date().toISOString()]);
  return {success:true};
}

// ─── LEADERBOARD ──────────────────────────────────────────────────────
function getLeaderboard(data) {
  const weekStart=getWeekStart();
  const tomorrow=new Date(); tomorrow.setDate(tomorrow.getDate()+1); tomorrow.setHours(0,0,0,0);
  const logs=sheetToObjects(getSheet(SHEET_LOGS)), users=sheetToObjects(getSheet(SHEET_USERS));
  const map={};
  logs.forEach(l=>{
    const d=new Date(toDateStr(l.date));
    if(d<weekStart||d>tomorrow) return;
    if(!map[l.user_id]) map[l.user_id]={minutes:0,sessions:0};
    map[l.user_id].minutes+=parseInt(l.minutes)||0;
    if((parseInt(l.minutes)||0)>0) map[l.user_id].sessions++;
  });
  return {success:true,leaderboard:users.map(u=>({
    userId:u.id,displayName:u.display_name,avatar:u.avatar,
    minutes:(map[u.id]||{}).minutes||0,sessions:(map[u.id]||{}).sessions||0
  })).sort((a,b)=>b.minutes-a.minutes)};
}

// ─── GROUP SESSIONS (virtual) ─────────────────────────────────────────
function createSession(data) {
  const code=generateCode(), id=genId(), now=new Date().toISOString();
  getSheet(SHEET_SESSIONS).appendRow([id,code,data.title,data.userId,parseInt(data.durationMin)||10,'waiting',now,'']);
  getSheet(SHEET_PARTICIPANTS).appendRow([id,data.userId,now]);
  return {success:true,session:{id,code,title:data.title,hostId:data.userId,durationMin:parseInt(data.durationMin)||10,status:'waiting',startedAt:null,participants:[{userId:data.userId,joinedAt:now}]}};
}
function joinSession(data) {
  const sessions=sheetToObjects(getSheet(SHEET_SESSIONS));
  const sess=sessions.find(s=>s.code===data.code.toUpperCase()&&(s.status==='waiting'||s.status==='active'));
  if(!sess) return {success:false,error:'Session not found or already ended'};
  const parts=sheetToObjects(getSheet(SHEET_PARTICIPANTS));
  if(!parts.find(p=>p.session_id===sess.id&&p.user_id===data.userId))
    getSheet(SHEET_PARTICIPANTS).appendRow([sess.id,data.userId,new Date().toISOString()]);
  return {success:true,session:buildSession(sess)};
}
function startSession(data) {
  const sessions=sheetToObjects(getSheet(SHEET_SESSIONS));
  const sess=sessions.find(s=>s.id===data.sessionId&&s.host_id===data.userId);
  if(!sess) return {success:false,error:'Not authorized'};
  const now=new Date().toISOString();
  const sheet=getSheet(SHEET_SESSIONS), allData=sheet.getDataRange().getValues(), h=allData[0];
  const idC=h.indexOf('id'),stC=h.indexOf('status'),saC=h.indexOf('started_at');
  for(let i=1;i<allData.length;i++){
    if(String(allData[i][idC])===data.sessionId){sheet.getRange(i+1,stC+1).setValue('active');sheet.getRange(i+1,saC+1).setValue(now);break;}
  }
  return {success:true,session:buildSession(sheetToObjects(getSheet(SHEET_SESSIONS)).find(s=>s.id===data.sessionId))};
}
function endSessionForAll(data) {
  const sess=sheetToObjects(getSheet(SHEET_SESSIONS)).find(s=>s.id===data.sessionId&&s.host_id===data.userId);
  if(!sess) return {success:false,error:'Not authorized'};
  updateSessionStatus(data.sessionId,'ended'); return {success:true};
}
function cancelSession(data) {
  const sess=sheetToObjects(getSheet(SHEET_SESSIONS)).find(s=>s.id===data.sessionId&&s.host_id===data.userId);
  if(!sess) return {success:false,error:'Not authorized'};
  updateSessionStatus(data.sessionId,'cancelled'); return {success:true};
}
function leaveSession(data) {
  const sheet=getSheet(SHEET_PARTICIPANTS), parts=sheet.getDataRange().getValues(), h=parts[0];
  const sc=h.indexOf('session_id'),uc=h.indexOf('user_id');
  for(let i=parts.length-1;i>=1;i--){
    if(String(parts[i][sc])===data.sessionId&&String(parts[i][uc])===data.userId) sheet.deleteRow(i+1);
  }
  if(sheetToObjects(getSheet(SHEET_PARTICIPANTS)).filter(p=>p.session_id===data.sessionId).length===0)
    updateSessionStatus(data.sessionId,'ended');
  return {success:true};
}
function getSession(data) {
  const sess=sheetToObjects(getSheet(SHEET_SESSIONS)).find(s=>s.id===data.sessionId);
  if(!sess) return {success:false,error:'Not found'};
  return {success:true,session:buildSession(sess)};
}
function getActiveSessions(data) {
  const now=new Date();
  const active=sheetToObjects(getSheet(SHEET_SESSIONS)).filter(s=>{
    if(s.status==='waiting') return true;
    if(s.status!=='active') return false;
    return (now-new Date(s.started_at))/60000<parseInt(s.duration_min);
  });
  return {success:true,sessions:active.map(buildSession)};
}
function buildSession(sess) {
  const parts=sheetToObjects(getSheet(SHEET_PARTICIPANTS)).filter(p=>p.session_id===sess.id);
  const users=sheetToObjects(getSheet(SHEET_USERS));
  return {id:sess.id,code:sess.code,title:sess.title,hostId:sess.host_id,durationMin:parseInt(sess.duration_min)||10,
    status:sess.status,startedAt:sess.started_at?(sess.started_at instanceof Date?sess.started_at.toISOString():String(sess.started_at)):null,
    participants:parts.map(p=>{
      const u=users.find(u=>u.id===p.user_id);
      return {userId:p.user_id,displayName:u?u.display_name:'Meditator',avatar:u?u.avatar:'🧘',joinedAt:p.joined_at};
    })};
}
function updateSessionStatus(id,status) {
  const sheet=getSheet(SHEET_SESSIONS), data=sheet.getDataRange().getValues(), h=data[0];
  const ic=h.indexOf('id'),sc=h.indexOf('status');
  for(let i=1;i<data.length;i++){if(String(data[i][ic])===id){sheet.getRange(i+1,sc+1).setValue(status);break;}}
}
function generateCode() {
  const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code='';
  for(let i=0;i<6;i++) code+=c[Math.floor(Math.random()*c.length)];
  return code;
}

// ─── PROFILE ──────────────────────────────────────────────────────────
function updateProfile(data) {
  const sheet=getSheet(SHEET_USERS), allData=sheet.getDataRange().getValues(), h=allData[0];
  const ic=h.indexOf('id'), ac=h.indexOf('avatar'), gmc=h.indexOf('goal_morning'), gec=h.indexOf('goal_evening');
  for(let i=1;i<allData.length;i++){
    if(String(allData[i][ic])===data.userId){
      if(data.avatar) sheet.getRange(i+1,ac+1).setValue(data.avatar);
      if(data.goalMorning) sheet.getRange(i+1,gmc+1).setValue(parseInt(data.goalMorning));
      if(data.goalEvening) sheet.getRange(i+1,gec+1).setValue(parseInt(data.goalEvening));
      return {success:true,user:sanitizeUser(sheetToObjects(sheet).find(u=>u.id===data.userId))};
    }
  }
  return {success:false,error:'User not found'};
}

// ─── GROUP EVENTS (monthly in-person sessions) ─────────────────────────
function getGroupEvents(data) {
  const events=sheetToObjects(getSheet(SHEET_EVENTS)).map(e=>({
    id:e.id, title:e.title, eventDate:toDateStr(e.event_date),
    eventTime:String(e.event_time||''), notes:e.notes||'',
    createdBy:e.created_by, createdAt:e.created_at
  })).sort((a,b)=>a.eventDate.localeCompare(b.eventDate));
  return {success:true,events};
}
function createGroupEvent(data) {
  const users=sheetToObjects(getSheet(SHEET_USERS));
  const user=users.find(u=>u.id===data.userId);
  if(!user||String(user.is_admin||'').toLowerCase()!=='yes') return {success:false,error:'Admin only'};
  const id=genId(), now=new Date().toISOString();
  getSheet(SHEET_EVENTS).appendRow([id,data.title,data.eventDate,data.eventTime||'',data.notes||'',data.userId,now]);
  return {success:true,event:{id,title:data.title,eventDate:data.eventDate,eventTime:data.eventTime||'',notes:data.notes||'',createdBy:data.userId,createdAt:now}};
}
function deleteGroupEvent(data) {
  const users=sheetToObjects(getSheet(SHEET_USERS));
  const user=users.find(u=>u.id===data.userId);
  if(!user||String(user.is_admin||'').toLowerCase()!=='yes') return {success:false,error:'Admin only'};
  const sheet=getSheet(SHEET_EVENTS), allData=sheet.getDataRange().getValues(), h=allData[0];
  const ic=h.indexOf('id');
  for(let i=allData.length-1;i>=1;i--){
    if(String(allData[i][ic])===data.eventId){sheet.deleteRow(i+1);break;}
  }
  return {success:true};
}

// ─── DASHBOARD STATS ──────────────────────────────────────────────────
function getDashboardStats(data) {
  const users=sheetToObjects(getSheet(SHEET_USERS));
  const logs=sheetToObjects(getSheet(SHEET_LOGS));
  const todayStr=formatDate(new Date());
  const todayLogs=logs.filter(l=>toDateStr(l.date)===todayStr&&(parseInt(l.minutes)||0)>0);
  const morningToday=new Set(todayLogs.filter(l=>String(l.session_type||'morning')==='morning').map(l=>l.user_id)).size;
  const eveningToday=new Set(todayLogs.filter(l=>String(l.session_type||'morning')==='evening').map(l=>l.user_id)).size;
  // Next upcoming event
  const events=sheetToObjects(getSheet(SHEET_EVENTS)).map(e=>({...e,_date:toDateStr(e.event_date)})).sort((a,b)=>a._date.localeCompare(b._date));
  const nextEvent=events.find(e=>e._date>=todayStr)||null;
  const lastEvent=[...events].reverse().find(e=>e._date<todayStr)||null;
  return {success:true,totalUsers:users.length,morningToday,eveningToday,
    nextEvent:nextEvent?{id:nextEvent.id,title:nextEvent.title,eventDate:nextEvent._date,eventTime:String(nextEvent.event_time||''),notes:nextEvent.notes||''}:null,
    lastEvent:lastEvent?{id:lastEvent.id,title:lastEvent.title,eventDate:lastEvent._date,eventTime:String(lastEvent.event_time||'')}:null
  };
}

// ─── SETTINGS ─────────────────────────────────────────────────────────
function getSettings(data) {
  const rows=sheetToObjects(getSheet(SHEET_SETTINGS));
  const settings={maxLogBackDays:'1'};  // defaults
  rows.forEach(r=>{ settings[String(r.key)]=String(r.value); });
  return {success:true,settings};
}
function saveSettings(data) {
  const users=sheetToObjects(getSheet(SHEET_USERS));
  const user=users.find(u=>u.id===data.userId);
  if(!user||String(user.is_admin||'').toLowerCase()!=='yes') return {success:false,error:'Admin only'};
  const sheet=getSheet(SHEET_SETTINGS), allData=sheet.getDataRange().getValues(), h=allData[0];
  const kc=h.indexOf('key'), vc=h.indexOf('value');
  Object.entries(data.settings||{}).forEach(([key,value])=>{
    let found=false;
    for(let i=1;i<allData.length;i++){
      if(String(allData[i][kc])===key){sheet.getRange(i+1,vc+1).setValue(String(value));found=true;break;}
    }
    if(!found) sheet.appendRow([key,String(value)]);
  });
  return {success:true};
}

// ─── COMPLIANCE REPORT (admin) ─────────────────────────────────────────
// Returns per-day aggregate compliance across all users for last N days
function getComplianceReport(data) {
  const days=parseInt(data.days)||14;
  const users=sheetToObjects(getSheet(SHEET_USERS));
  const allLogs=sheetToObjects(getSheet(SHEET_LOGS)).map(l=>({
    userId:l.user_id, date:toDateStr(l.date),
    sessionType:String(l.session_type||'morning'), minutes:parseInt(l.minutes)||0
  }));
  const total=users.length;
  const report=[];
  for(let i=days-1;i>=0;i--){
    const d=new Date(); d.setDate(d.getDate()-i);
    const ds=formatDate(d);
    const dayLogs=allLogs.filter(l=>l.date===ds&&l.minutes>0);
    const morningUsers=new Set(dayLogs.filter(l=>l.sessionType==='morning').map(l=>l.userId)).size;
    const eveningUsers=new Set(dayLogs.filter(l=>l.sessionType==='evening').map(l=>l.userId)).size;
    // Per-user breakdown for drill-down
    const userBreakdown=users.map(u=>({
      userId:u.id, displayName:u.display_name, avatar:u.avatar,
      morning:dayLogs.some(l=>l.userId===u.id&&l.sessionType==='morning'),
      evening:dayLogs.some(l=>l.userId===u.id&&l.sessionType==='evening')
    }));
    report.push({date:ds,morningCount:morningUsers,eveningCount:eveningUsers,
      morningPct:total>0?Math.round(morningUsers/total*100):0,
      eveningPct:total>0?Math.round(eveningUsers/total*100):0,
      userBreakdown});
  }
  return {success:true,report,totalUsers:total};
}

// ─── ADMIN STATS ──────────────────────────────────────────────────────
function getAdminStats(data) {
  const users=sheetToObjects(getSheet(SHEET_USERS));
  const allLogs=sheetToObjects(getSheet(SHEET_LOGS)).map(l=>({
    id:l.id, userId:l.user_id, date:toDateStr(l.date),
    sessionType:String(l.session_type||'morning'), minutes:parseInt(l.minutes)||0,
    note:l.note, loggedAt:l.logged_at
  }));
  const allSessions=sheetToObjects(getSheet(SHEET_SESSIONS));
  const weekStart=getWeekStart(), todayStr=formatDate(new Date());
  const weekLogs=allLogs.filter(l=>new Date(l.date)>=weekStart);
  const totalMins=allLogs.reduce((s,l)=>s+l.minutes,0);
  const weekMins=weekLogs.reduce((s,l)=>s+l.minutes,0);
  const totalSessions=allLogs.filter(l=>l.minutes>0).length;
  const activeToday=new Set(allLogs.filter(l=>l.date===todayStr&&l.minutes>0).map(l=>l.userId)).size;
  const activeSessions=allSessions.filter(s=>s.status==='active'||s.status==='waiting').length;

  // Days elapsed in current week (Mon=1 … Sun=7)
  const dow=new Date().getDay(); // 0=Sun
  const daysElapsed=dow===0?7:dow;
  const maxWeekSessions=daysElapsed*2;

  const userStats=users.map(u=>{
    const ul=allLogs.filter(l=>l.userId===u.id);
    const wl=ul.filter(l=>new Date(l.date)>=weekStart);
    const todayLogU=ul.filter(l=>l.date===todayStr&&l.minutes>0);
    const streak=calcStreak(ul);
    const totalM=ul.reduce((s,l)=>s+l.minutes,0);
    const weekM=wl.reduce((s,l)=>s+l.minutes,0);
    const sessions=ul.filter(l=>l.minutes>0).length;
    const weekSessions=wl.filter(l=>l.minutes>0).length;
    const weekCompliance=maxWeekSessions>0?Math.round(weekSessions/maxWeekSessions*100):0;
    const sorted=[...ul].sort((a,b)=>b.date.localeCompare(a.date));
    const lastActive=sorted.length?sorted[0].date:'—';
    const best=ul.length?Math.max(...ul.map(l=>l.minutes)):0;
    // Morning/evening counts
    const morningDone=ul.filter(l=>l.sessionType==='morning'&&l.minutes>0).length;
    const eveningDone=ul.filter(l=>l.sessionType==='evening'&&l.minutes>0).length;
    const todayMorning=todayLogU.some(l=>String(l.sessionType||'morning')==='morning');
    const todayEvening=todayLogU.some(l=>l.sessionType==='evening');
    const todayMins=todayLogU.reduce((s,l)=>s+l.minutes,0);
    const san=sanitizeUser(u);
    return {...san,streak,totalMins:totalM,weekMins:weekM,sessions,weekSessions,weekCompliance,
      lastActive,best,morningDone,eveningDone,todayMorning,todayEvening,todayMins,
      recentLogs:sorted.slice(0,7)};
  });
  return {success:true,stats:{totalUsers:users.length,totalMins,weekMins,totalSessions,activeToday,activeSessions,userStats}};
}

