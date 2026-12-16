'use strict';

// Copyright © 2026 Jay. All rights reserved.
// Personal and authorized guild use only. See LICENSE.txt.

const VERSION='7.8.69';
const KEY='love_quilts_v1';
const RECOVERY_KEY='love_quilts_v1_recovery';
const CLOUD_KEY='love_quilts_cloud_v1';
const STATUS_KEY='love_quilts_status_v1';
const MAX_RECOVERY=20;
const MAX_RECOVERY_BYTES=3000000;
const DEFAULT_ORG='Faithful Circle Quilters';
const DEFAULT_APP='Love Quilts Manager';
const DEFAULT_ITEM='Love Quilts';
const DEFAULT_SPLASH_TAG='MADE WITH LOVE, SHARED WITH CARE';
const DEFAULT_HEADER_TAGLINE='Available quilts, requests, and quilts still to complete';
const DEFAULT_HOME_AT_A_GLANCE='At a Glance';
const DEFAULT_HOME_STORAGE_LABEL='Available in Storage';
const DEFAULT_HOME_NEEDED_LABEL='Quilts Requested';
const DEFAULT_HOME_DIFFERENCE_LABEL='Quilts Needed to be Completed';
const DEFAULT_HOME_CALENDAR_HEADING='All Quilts Calendar';
const DEFAULT_HOME_ACTIONS_HEADING='Choose an Action';
const DEFAULT_FUTURE_MESSAGE='Designed to grow with your quilting needs.';
const DEFAULT_NAV_HOME_LABEL='Home';
const DEFAULT_NAV_INVENTORY_LABEL='Inventory';
const DEFAULT_NAV_NEEDS_LABEL='Quilts Needed';
const DEFAULT_NAV_REPORTS_LABEL='Reports';
const DEFAULT_NAV_SETTINGS_LABEL='Settings';
const COPYRIGHT_TEXT='© 2026 Jay. Love Quilts Manager. All rights reserved.';
const COPYRIGHT_PDF='Copyright (c) 2026 Jay. Love Quilts Manager. All rights reserved.';
const DEFAULT_CHARITIES=['Grassroots','SHP','St. Agnes','Bridges','Project Holiday'];
const DEFAULT_SIZES=["Children's Large",'Adult Large','Medium'];
let mode='IN',qty=0,editTxId=null,editNeedId=null,editNeedMode='details',calendarModalNeedId=null,calendarActionNeedId=null,calendarDistributionNeedId=null,calendarDistributionMode='full',entryReviewAction=null,externalTimer=null,externalReason='Automatic save';

const el=id=>document.getElementById(id);
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
function today(){const d=new Date(),o=d.getTimezoneOffset();return new Date(d.getTime()-o*60000).toISOString().slice(0,10)}
function monthNow(){return today().slice(0,7)}
function parse(s){try{return JSON.parse(s)}catch{return null}}
function clone(v){return JSON.parse(JSON.stringify(v))}
function unique(a){return [...new Set((a||[]).filter(Boolean).map(v=>String(v).trim()).filter(Boolean))]}
function upgradedSummaryLabel(value,legacy,fallback){
  const clean=String(value||'').trim();
  return !clean||legacy.some(item=>clean.toLocaleLowerCase()===String(item).toLocaleLowerCase())?fallback:clean;
}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]))}
function fmtDate(s){if(!s)return'';const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}
function fmtMonth(s){if(!s)return'';const[y,m]=s.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString(undefined,{month:'long',year:'numeric'})}
function fmtMonthShort(s){if(!s)return'';const[y,m]=s.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString(undefined,{month:'short',year:'numeric'})}
function fmtDateTime(s){if(!s)return'Not yet';const d=new Date(s);return Number.isNaN(d.getTime())?'Not yet':d.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}
function notice(id,msg,good=false){const e=el(id);if(!e)return;e.textContent=msg;e.className='notice show'+(good?' good':'');clearTimeout(e.t);e.t=setTimeout(()=>e.className='notice',5000)}
function filePart(v){return String(v||'Quilt_Manager').trim().replace(/[^a-z0-9]+/gi,'_').replace(/^_+|_+$/g,'')||'Quilt_Manager'}
function lowerName(){return(data.itemName||DEFAULT_ITEM).toLocaleLowerCase()}
function currentUserEmail(){return String(window.lqFirebaseState?.email||'').trim()||'This device'}
function nowIso(){return new Date().toISOString()}
function effectiveReportTitle(){return String(data.reportTitle||'').trim()||`${data.itemName||DEFAULT_ITEM} Inventory and Quilts Needed Report`}
function auditText(record){
  if(!record)return'';
  const createdBy=String(record.createdBy||'').trim(),updatedBy=String(record.updatedBy||'').trim();
  const createdAt=String(record.createdAt||''),updatedAt=String(record.updatedAt||'');
  if(updatedBy&&updatedAt&&(updatedBy!==createdBy||updatedAt!==createdAt))return`Entered by ${createdBy||'earlier user'} · Last edited by ${updatedBy} ${fmtDateTime(updatedAt)}`;
  if(createdBy)return`Entered by ${createdBy}${createdAt?' '+fmtDateTime(createdAt):''}`;
  return'';
}
function normalizeAuditEntry(source={}){
  const safeObject=value=>{
    if(!value||typeof value!=='object')return null;
    try{return JSON.parse(JSON.stringify(value))}catch{return null}
  };
  return{
    id:String(source.id||uid()),timestamp:String(source.timestamp||source.createdAt||nowIso()),user:String(source.user||source.createdBy||''),
    action:String(source.action||'Changed'),recordType:String(source.recordType||'Record'),recordId:String(source.recordId||''),
    summary:String(source.summary||''),before:safeObject(source.before),after:safeObject(source.after)
  };
}
function isLinkedNeedDistributionTransaction(record){
  return !!record?.sourceNeedId&&['NEED_DISTRIBUTION','NEED_DISTRIBUTION_CORRECTION'].includes(String(record.sourceType||''));
}
function syncLinkedNeedDistributionDates(needId,effectiveDate,email='',stamp=''){
  if(!needId||!effectiveDate)return 0;
  let changed=0;
  data.transactions.forEach(record=>{
    if(record.sourceNeedId!==needId||!isLinkedNeedDistributionTransaction(record)||record.date===effectiveDate)return;
    record.date=effectiveDate;
    if(email)record.updatedBy=email;
    if(stamp)record.updatedAt=stamp;
    changed++;
  });
  return changed;
}

function normalizeCharitySizeMap(source={},charities=[],sizes=[]){
  const result={},validCharities=new Set((charities||[]).map(String)),validSizes=new Set((sizes||[]).map(String));
  if(!source||typeof source!=='object'||Array.isArray(source))return result;
  Object.entries(source).forEach(([charity,list])=>{
    if(!validCharities.has(String(charity))||!Array.isArray(list))return;
    result[String(charity)]=unique(list).filter(size=>validSizes.has(size));
  });
  return result;
}

function normalizeData(d={}){
  let tx=Array.isArray(d.transactions)?d.transactions.map(t=>({
    id:t.id||uid(),date:t.date||today(),type:['IN','OUT','ADJUST'].includes(t.type)?t.type:'IN',
    charity:String(t.charity||'Unknown'),size:String(t.size||'Other'),qty:Math.max(1,Number(t.qty||t.quantity||1)),
    adjustment:Number(t.adjustment||0),note:String(t.note||''),
    sourceNeedId:String(t.sourceNeedId||''),sourceHoldId:String(t.sourceHoldId||''),sourceType:String(t.sourceType||''),
    createdBy:String(t.createdBy||''),createdAt:String(t.createdAt||''),updatedBy:String(t.updatedBy||''),updatedAt:String(t.updatedAt||'')
  })):[];
  if(d.inv&&!tx.length){
    Object.entries(d.inv).forEach(([k,v])=>{
      const parts=k.includes(' | ')?k.split(' | '):k.split('|'),c=parts[0],s=parts[1],n=Number(v)||0;
      if(n)tx.push({id:uid(),date:today(),type:'ADJUST',charity:c||'Unknown',size:s||'Other',qty:Math.abs(n),adjustment:n,note:'Imported from original app'});
    });
  }
  const needs=Array.isArray(d.needs)?d.needs.map(n=>{
    const needQty=Math.max(1,Math.floor(Number(n.qty||1)));
    const legacyComplete=n.completed===true||String(n.status||'').toLocaleLowerCase()==='completed';
    const recordedFulfilled=Math.max(0,Math.floor(Number(n.fulfilledQty??(legacyComplete?needQty:0))||0));
    const autoOutQty=Math.max(0,Math.floor(Number(n.autoOutQty||0)));
    // 7.8.23 could clip fulfilledQty to the request during Firebase normalization.
    // autoOutQty can never legitimately exceed the current distributed amount, so use it to repair that copy.
    const fulfilled=Math.max(recordedFulfilled,autoOutQty);
    return{
      id:n.id||uid(),month:n.month||monthNow(),charity:String(n.charity||DEFAULT_CHARITIES[0]),
      size:String(n.size||DEFAULT_SIZES[0]),qty:needQty,note:String(n.note||''),
      fulfilledQty:fulfilled,fulfilledDate:String(n.fulfilledDate||n.completedDate||''),
      fulfilledBy:String(n.fulfilledBy||''),fulfilledAt:String(n.fulfilledAt||''),
      fulfilledHighWater:Math.max(fulfilled,Math.floor(Number(n.fulfilledHighWater??fulfilled)||0)),
      autoOutQty,
      createdBy:String(n.createdBy||''),createdAt:String(n.createdAt||''),updatedBy:String(n.updatedBy||''),updatedAt:String(n.updatedAt||'')
    };
  }):[];
  const holds=Array.isArray(d.holds)?d.holds.map(h=>{
    const holdQty=Math.max(1,Math.floor(Number(h.qty||1)));
    const returned=Math.max(0,Math.floor(Number(h.returnedQty||0))),distributed=Math.max(0,Math.floor(Number(h.distributedQty||0)));
    const used=Math.min(holdQty,returned+distributed),safeReturned=Math.min(returned,used),safeDistributed=Math.max(0,used-safeReturned);
    return{id:h.id||uid(),date:String(h.date||today()),charity:String(h.charity||DEFAULT_CHARITIES[0]),size:String(h.size||DEFAULT_SIZES[0]),qty:holdQty,location:String(h.location||h.reason||''),returnedQty:safeReturned,distributedQty:safeDistributed,createdBy:String(h.createdBy||''),createdAt:String(h.createdAt||''),updatedBy:String(h.updatedBy||''),updatedAt:String(h.updatedAt||'')};
  }):[];
  needs.forEach(n=>{
    let remaining=n.autoOutQty;if(remaining<=0)return;
    const expectedNote=`Distributed for ${fmtMonth(n.month)} charity request`;
    tx.filter(t=>!t.sourceNeedId&&t.type==='OUT'&&t.charity===n.charity&&t.size===n.size&&t.note===expectedNote)
      .sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||String(a.id||'').localeCompare(String(b.id||'')))
      .forEach(t=>{const amount=Math.max(1,Math.floor(Number(t.qty||1)));if(amount<=remaining){t.sourceNeedId=n.id;t.sourceType='NEED_DISTRIBUTION';remaining-=amount}});
  });
  // A charity request currently stores one effective distribution date. Keep every linked
  // inventory transaction on that selected date so reports and yearly totals reflect when
  // the quilts actually moved, not when the correction was entered.
  needs.forEach(n=>{
    if(!n.fulfilledDate)return;
    tx.forEach(t=>{if(t.sourceNeedId===n.id&&isLinkedNeedDistributionTransaction(t))t.date=n.fulfilledDate});
  });
  return{
    orgName:String(d.orgName||DEFAULT_ORG),appName:String(d.appName||DEFAULT_APP),itemName:String(d.itemName||DEFAULT_ITEM),
    reportTitle:String(d.reportTitle||''),headerTagline:String(d.headerTagline||DEFAULT_HEADER_TAGLINE),splashTag:String(d.splashTag||''),splashMessage:String(d.splashMessage||''),
    futureMessage:String(d.futureMessage||DEFAULT_FUTURE_MESSAGE),
    navHomeLabel:String(d.navHomeLabel||DEFAULT_NAV_HOME_LABEL),navInventoryLabel:String(d.navInventoryLabel||DEFAULT_NAV_INVENTORY_LABEL),
    navNeedsLabel:String(d.navNeedsLabel||DEFAULT_NAV_NEEDS_LABEL),navReportsLabel:String(d.navReportsLabel||DEFAULT_NAV_REPORTS_LABEL),
    navSettingsLabel:String(d.navSettingsLabel||DEFAULT_NAV_SETTINGS_LABEL),
    homeAtAGlance:String(d.homeAtAGlance||DEFAULT_HOME_AT_A_GLANCE),
    homeStorageLabel:upgradedSummaryLabel(d.homeStorageLabel,['Total Quilts in Storage','Quilts in Storage'],DEFAULT_HOME_STORAGE_LABEL),
    homeNeededLabel:upgradedSummaryLabel(d.homeNeededLabel,['Quilts Still Needed','Quilts Needed','Charity Requests'],DEFAULT_HOME_NEEDED_LABEL),
    homeDifferenceLabel:upgradedSummaryLabel(d.homeDifferenceLabel,['Difference','More to Make'],DEFAULT_HOME_DIFFERENCE_LABEL),
    homeCalendarHeading:String(d.homeCalendarHeading||DEFAULT_HOME_CALENDAR_HEADING),homeActionsHeading:String(d.homeActionsHeading||DEFAULT_HOME_ACTIONS_HEADING),
    // Once a list exists, keep it authoritative so renamed default choices do not reappear on the next load.
    charities:unique([...(Array.isArray(d.charities)&&d.charities.length?d.charities:DEFAULT_CHARITIES),...tx.map(t=>t.charity),...needs.map(n=>n.charity),...holds.map(h=>h.charity)]),
    sizes:unique([...(Array.isArray(d.sizes)&&d.sizes.length?d.sizes:DEFAULT_SIZES),...tx.map(t=>t.size),...needs.map(n=>n.size),...holds.map(h=>h.size)]),
    charitySizes:normalizeCharitySizeMap(d.charitySizes,unique([...(Array.isArray(d.charities)&&d.charities.length?d.charities:DEFAULT_CHARITIES),...tx.map(t=>t.charity),...needs.map(n=>n.charity),...holds.map(h=>h.charity)]),unique([...(Array.isArray(d.sizes)&&d.sizes.length?d.sizes:DEFAULT_SIZES),...tx.map(t=>t.size),...needs.map(n=>n.size),...holds.map(h=>h.size)])),
    customLogo:String(d.customLogo||''),
    auditLog:(Array.isArray(d.auditLog)?d.auditLog.map(normalizeAuditEntry):[]).sort((a,b)=>String(b.timestamp).localeCompare(String(a.timestamp))).slice(0,200),
    transactions:tx,needs,holds
  };
}
function loadData(){
  const raw=parse(localStorage.getItem(KEY))||parse(localStorage.getItem('cqt_v3'))||parse(localStorage.getItem('cqt_v2'))||parse(localStorage.getItem('cqt'))||{};
  return normalizeData(raw);
}
function loadCloud(){
  const c=parse(localStorage.getItem(CLOUD_KEY))||{};
  return{url:String(c.url||''),code:String(c.code||''),enabled:!!c.enabled,lastSentAt:String(c.lastSentAt||''),lastStatus:String(c.lastStatus||'')};
}
function loadStatus(){const s=parse(localStorage.getItem(STATUS_KEY))||{};return{lastSavedAt:String(s.lastSavedAt||'')}}
let data=loadData(),cloud=loadCloud(),status=loadStatus();

function persistCloud(){try{localStorage.setItem(CLOUD_KEY,JSON.stringify(cloud));return true}catch{return false}}
function persistStatus(){try{localStorage.setItem(STATUS_KEY,JSON.stringify(status));return true}catch{return false}}
function getRecovery(){const a=parse(localStorage.getItem(RECOVERY_KEY));return Array.isArray(a)?a:[]}
function storeRecovery(list){
  let a=list.slice(0,MAX_RECOVERY);
  while(a.length>1&&JSON.stringify(a).length>MAX_RECOVERY_BYTES)a.pop();
  localStorage.setItem(RECOVERY_KEY,JSON.stringify(a));
}
function createRecoverySnapshot(reason,source=data,force=false){
  try{
    const snap={id:uid(),createdAt:new Date().toISOString(),reason:String(reason||'Automatic recovery copy'),data:clone(source)};
    const list=getRecovery();
    if(!force&&list[0]&&JSON.stringify(list[0].data)===JSON.stringify(snap.data))return;
    list.unshift(snap);storeRecovery(list);
  }catch(error){console.warn('Recovery snapshot could not be saved.',error)}
}
function save(reason='Saved automatically',options={}){
  const snapshot=options.snapshot!==false,external=options.external!==false;
  try{
    localStorage.setItem(KEY,JSON.stringify(data));
    status.lastSavedAt=new Date().toISOString();persistStatus();
    if(snapshot)createRecoverySnapshot(reason,data);
    updateSaveStatus();renderRecoveryList();
    if(external)queueExternalBackup(reason);
    if(options.firebase!==false&&typeof window.lqFirebaseQueueSave==='function')window.lqFirebaseQueueSave(clone(data),reason);
    return true;
  }catch(error){alert('The app could not save to this browser. Please export a backup and check browser storage settings.');return false}
}
function splashSecondLine(){
  const item=(data.itemName||DEFAULT_ITEM).trim(),app=(data.appName||DEFAULT_APP).trim();
  if(app.toLocaleLowerCase().startsWith(item.toLocaleLowerCase()))return app.slice(item.length).trim()||'Manager';
  return app;
}
function applyNames(){
  data.orgName=(data.orgName||DEFAULT_ORG).trim()||DEFAULT_ORG;
  data.appName=(data.appName||DEFAULT_APP).trim()||DEFAULT_APP;
  data.itemName=(data.itemName||DEFAULT_ITEM).trim()||DEFAULT_ITEM;
  data.headerTagline=String(data.headerTagline||DEFAULT_HEADER_TAGLINE).trim()||DEFAULT_HEADER_TAGLINE;
  data.splashTag=String(data.splashTag||'').trim();
  data.splashMessage=String(data.splashMessage||'').trim();
  data.futureMessage=String(data.futureMessage||DEFAULT_FUTURE_MESSAGE).trim()||DEFAULT_FUTURE_MESSAGE;
  data.navHomeLabel=String(data.navHomeLabel||DEFAULT_NAV_HOME_LABEL).trim()||DEFAULT_NAV_HOME_LABEL;
  data.navInventoryLabel=String(data.navInventoryLabel||DEFAULT_NAV_INVENTORY_LABEL).trim()||DEFAULT_NAV_INVENTORY_LABEL;
  data.navNeedsLabel=String(data.navNeedsLabel||DEFAULT_NAV_NEEDS_LABEL).trim()||DEFAULT_NAV_NEEDS_LABEL;
  data.navReportsLabel=String(data.navReportsLabel||DEFAULT_NAV_REPORTS_LABEL).trim()||DEFAULT_NAV_REPORTS_LABEL;
  data.navSettingsLabel=String(data.navSettingsLabel||DEFAULT_NAV_SETTINGS_LABEL).trim()||DEFAULT_NAV_SETTINGS_LABEL;
  data.homeAtAGlance=String(data.homeAtAGlance||DEFAULT_HOME_AT_A_GLANCE).trim()||DEFAULT_HOME_AT_A_GLANCE;
  data.homeStorageLabel=String(data.homeStorageLabel||DEFAULT_HOME_STORAGE_LABEL).trim()||DEFAULT_HOME_STORAGE_LABEL;
  data.homeNeededLabel=String(data.homeNeededLabel||DEFAULT_HOME_NEEDED_LABEL).trim()||DEFAULT_HOME_NEEDED_LABEL;
  data.homeDifferenceLabel=String(data.homeDifferenceLabel||DEFAULT_HOME_DIFFERENCE_LABEL).trim()||DEFAULT_HOME_DIFFERENCE_LABEL;
  data.homeCalendarHeading=String(data.homeCalendarHeading||DEFAULT_HOME_CALENDAR_HEADING).trim()||DEFAULT_HOME_CALENDAR_HEADING;
  data.homeActionsHeading=String(data.homeActionsHeading||DEFAULT_HOME_ACTIONS_HEADING).trim()||DEFAULT_HOME_ACTIONS_HEADING;
  const automaticSplashMessage=`Keeping track of ${lowerName()}…\none quilt at a time.`;
  const shownSplashMessage=data.splashMessage||automaticSplashMessage;
  el('headerOrg').textContent=data.orgName;el('headerAppName').textContent=data.appName;el('headerSubtitle').textContent=data.headerTagline;
  el('splashOrg').textContent=data.orgName;el('splashItemName').textContent=data.itemName;el('splashManager').textContent=splashSecondLine();
  el('splashTag').textContent=data.splashTag||DEFAULT_SPLASH_TAG;
  el('splashMessage').innerHTML=esc(shownSplashMessage).replace(/\n/g,'<br>');
  el('splashGrowthMessage').textContent=data.futureMessage;el('homeGrowthMessage').textContent=data.futureMessage;
  el('splashVersion').textContent=`${data.appName} · Update ${VERSION}`;
  el('orgNameInput').value=data.orgName;el('appNameInput').value=data.appName;el('itemNameInput').value=data.itemName;el('headerTaglineInput').value=data.headerTagline;el('headerTaglineInput').placeholder=DEFAULT_HEADER_TAGLINE;
  el('homeAtAGlanceHeading').textContent=data.homeAtAGlance;el('homeStorageLabel').textContent=data.homeStorageLabel;
  el('homeNeededLabel').textContent=data.homeNeededLabel;el('homeDifferenceLabel').textContent=data.homeDifferenceLabel;
  el('homeCalendarHeading').textContent=data.homeCalendarHeading;if(el('homeActionsHeading'))el('homeActionsHeading').textContent=data.homeActionsHeading;
  el('homeAtAGlanceInput').value=data.homeAtAGlance;el('homeStorageLabelInput').value=data.homeStorageLabel;
  el('homeNeededLabelInput').value=data.homeNeededLabel;el('homeDifferenceLabelInput').value=data.homeDifferenceLabel;
  el('homeCalendarHeadingInput').value=data.homeCalendarHeading;if(el('homeActionsHeadingInput'))el('homeActionsHeadingInput').value=data.homeActionsHeading;
  el('futureMessageInput').value=data.futureMessage;
  const navLabels={home:data.navHomeLabel,inventory:data.navInventoryLabel,needs:data.navNeedsLabel,reports:data.navReportsLabel,settings:data.navSettingsLabel};
  Object.entries(navLabels).forEach(([view,label])=>{const span=el(`nav${view.charAt(0).toUpperCase()+view.slice(1)}Label`),button=document.querySelector(`.bottom-nav button[data-view="${view}"]`);if(span)span.textContent=label;if(button)button.setAttribute('aria-label',`Open ${label}`)});
  el('navHomeLabelInput').value=data.navHomeLabel;el('navInventoryLabelInput').value=data.navInventoryLabel;el('navNeedsLabelInput').value=data.navNeedsLabel;el('navReportsLabelInput').value=data.navReportsLabel;el('navSettingsLabelInput').value=data.navSettingsLabel;
  if(el('reportTitleInput')){el('reportTitleInput').value=data.reportTitle||'';el('reportTitleInput').placeholder=`${data.itemName} Inventory and Quilts Needed Report`}
  el('splashTagInput').value=data.splashTag;el('splashTagInput').placeholder=DEFAULT_SPLASH_TAG;
  el('splashMessageInput').value=data.splashMessage;el('splashMessageInput').placeholder=automaticSplashMessage;
  el('aboutAppName').textContent=data.appName;el('aboutItemName').textContent=data.itemName;el('aboutOrgName').textContent=data.orgName;
  if(el('homeRecordBtn'))el('homeRecordBtn').textContent=`Record ${data.itemName}`;el('recordHeading').textContent=`Record ${data.itemName}`;
  el('modeIn').textContent=`${data.itemName} In`;el('modeOut').textContent=`${data.itemName} Out`;
  el('historyInOption').textContent=`${data.itemName} In`;el('historyOutOption').textContent=`${data.itemName} Out`;if(el('modeSet'))el('modeSet').textContent='Set Current Count';
  el('inventoryNote').textContent=`Choose ${data.itemName} Out only when items physically leave storage. Use Set Current Count to enter the exact quantity now in storage, or Adjust for a known correction.`;
  el('needsNote').textContent=`Enter the number of ${lowerName()} needed by month. Available inventory and shortage are calculated in month order.`;if(el('needRecordOutName'))el('needRecordOutName').textContent=data.itemName;
  el('reportHeading').textContent=effectiveReportTitle();
  document.title=`${data.orgName} — ${data.appName}`;
  const appleTitle=document.querySelector('meta[name="apple-mobile-web-app-title"]');if(appleTitle)appleTitle.setAttribute('content',data.appName);
  setMode(mode);
}
function saveNames(){
  data.orgName=el('orgNameInput').value.trim()||DEFAULT_ORG;data.appName=el('appNameInput').value.trim()||DEFAULT_APP;data.itemName=el('itemNameInput').value.trim()||DEFAULT_ITEM;data.headerTagline=el('headerTaglineInput').value.trim()||DEFAULT_HEADER_TAGLINE;
  data.homeAtAGlance=el('homeAtAGlanceInput').value.trim()||DEFAULT_HOME_AT_A_GLANCE;data.homeStorageLabel=el('homeStorageLabelInput').value.trim()||DEFAULT_HOME_STORAGE_LABEL;
  data.homeNeededLabel=el('homeNeededLabelInput').value.trim()||DEFAULT_HOME_NEEDED_LABEL;data.homeDifferenceLabel=el('homeDifferenceLabelInput').value.trim()||DEFAULT_HOME_DIFFERENCE_LABEL;
  data.homeCalendarHeading=el('homeCalendarHeadingInput').value.trim()||DEFAULT_HOME_CALENDAR_HEADING;if(el('homeActionsHeadingInput'))data.homeActionsHeading=el('homeActionsHeadingInput').value.trim()||DEFAULT_HOME_ACTIONS_HEADING;
  data.reportTitle=el('reportTitleInput')?.value.trim()||'';data.splashTag=el('splashTagInput').value.trim();data.splashMessage=el('splashMessageInput').value.trim();
  data.futureMessage=el('futureMessageInput').value.trim()||DEFAULT_FUTURE_MESSAGE;
  data.navHomeLabel=el('navHomeLabelInput').value.trim()||DEFAULT_NAV_HOME_LABEL;data.navInventoryLabel=el('navInventoryLabelInput').value.trim()||DEFAULT_NAV_INVENTORY_LABEL;
  data.navNeedsLabel=el('navNeedsLabelInput').value.trim()||DEFAULT_NAV_NEEDS_LABEL;data.navReportsLabel=el('navReportsLabelInput').value.trim()||DEFAULT_NAV_REPORTS_LABEL;data.navSettingsLabel=el('navSettingsLabelInput').value.trim()||DEFAULT_NAV_SETTINGS_LABEL;
  save('Names, header tagline, Home wording, growth message, and tab labels changed');applyNames();renderAll();notice('nameNotice','Names, header tagline, wording, growth message, and tab labels saved.',true);
}
function closeSplash(){el('splash').classList.add('hidden');document.body.style.overflow=''}
function setupSingleOpenGroups(selector){
  const groups=[...document.querySelectorAll(selector)];
  groups.forEach(group=>group.addEventListener('toggle',()=>{
    if(!group.open)return;
    groups.forEach(other=>{if(other!==group)other.open=false});
  }));
}
function setupSettingsGroups(){setupSingleOpenGroups('#settings .settings-group')}
function setupRecordGroups(){
  setupSingleOpenGroups('#inventory .record-group');
  setupSingleOpenGroups('#needs .record-group');
  setupSingleOpenGroups('#reports .report-group');
}
function openRecordGroup(id){const group=el(id);if(group&&!group.open)group.open=true}
function openFutureModulesFromSplash(){
  closeSplash();showView('settings');
  const group=el('settingsFutureSection');if(group)group.open=true;
  window.setTimeout(()=>el('futureModulesCard')?.scrollIntoView({behavior:'smooth',block:'start'}),180);
}
function toggleChangeLog(){
  const card=el('changeLogCard'),button=el('changeLogToggle');if(!card||!button)return;
  const expanded=card.classList.toggle('change-log-show-all');
  button.textContent=expanded?'Show Fewer Updates':'Show All Updates';
  button.setAttribute('aria-expanded',String(expanded));
}
function showView(id){
  document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===id));
  document.querySelectorAll('.bottom-nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===id));
  if(id==='reports')renderReports();if(id==='needs')renderNeedsCalendar();if(id==='settings'){renderRecoveryList();updateSaveStatus();loadExternalFields()}
  window.scrollTo({top:0,behavior:'smooth'});
}
function fill(id,vals,first=''){const e=el(id);if(!e)return;const old=e.value;e.innerHTML=first+vals.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');if(vals.includes(old))e.value=old}
function refreshSelects(){
  data.charities=unique(data.charities).sort((a,b)=>a.localeCompare(b));data.sizes=unique(data.sizes).sort((a,b)=>a.localeCompare(b));
  fill('txCharity',data.charities,'<option value="">Select charity</option>');
  fill('needCharity',data.charities,'<option value="">Select charity</option>');
  fill('deleteCharity',data.charities);
  fill('renameCharitySelect',data.charities);
  fill('txSize',data.sizes,'<option value="">Select size</option>');
  fill('needSize',data.sizes,'<option value="">Select size</option>');
  fill('deleteSize',data.sizes);
  fill('renameSizeSelect',data.sizes);
  fill('historyCharity',data.charities,'<option value="">All charities</option>');
  fill('calendarCharity',data.charities,'<option value="">All charities</option>');
  fill('homeCalendarCharity',data.charities,'<option value="">All charities</option>');
  fill('calendarSize',data.sizes,'<option value="">All sizes</option>');
  fill('calendarNeedCharity',data.charities,'<option value="">Select charity</option>');
  fill('calendarNeedSize',data.sizes,'<option value="">Select size</option>');
  refreshCalendarYears();
}
function openAddQuilts(){
  cancelTxEdit();setMode('IN');showView('inventory');
  requestAnimationFrame(()=>{el('inventoryEntryCard')?.scrollIntoView({behavior:'smooth',block:'start'});el('txCharity')?.focus()});
}
function openInventoryDetails(){
  showView('inventory');openRecordGroup('inventoryCurrentSection');
  requestAnimationFrame(()=>el('inventoryCurrentSection')?.scrollIntoView({behavior:'smooth',block:'start'}));
}
function resetNeedEntryForm(){
  editNeedId=null;editNeedMode='details';
  if(el('needMonth'))el('needMonth').value=monthNow();
  if(el('needCharity'))el('needCharity').value='';
  if(el('needSize'))el('needSize').value='';
  if(el('needQty'))el('needQty').value=1;
  if(el('needNote'))el('needNote').value='';
  if(el('needFulfilledQty'))el('needFulfilledQty').value=0;
  if(el('needFulfilledDate'))el('needFulfilledDate').value='';
  if(el('needRecordOut'))el('needRecordOut').checked=false;
  if(el('saveNeedBtn'))el('saveNeedBtn').textContent='Add to Quilts Needed';
  if(el('cancelNeedBtn'))el('cancelNeedBtn').style.display='none';
}
function openAddNeed(){
  resetNeedEntryForm();showView('needs');renderNeeds();
  requestAnimationFrame(()=>{el('needsEntryCard')?.scrollIntoView({behavior:'smooth',block:'start'});el('needCharity')?.focus()});
}
function openNeedsDetails(){
  showView('needs');renderNeeds();openRecordGroup('needsCurrentSection');
  requestAnimationFrame(()=>el('needsCurrentSection')?.scrollIntoView({behavior:'smooth',block:'start'}));
}
function openDistributeQuilts(){
  editNeedId=null;editNeedMode='details';showView('needs');renderNeeds();openRecordGroup('needsCurrentSection');
  requestAnimationFrame(()=>{
    notice('needNotice','Choose a request below, then tap Mark Distributed.');
    const first=[...document.querySelectorAll('#needsList .need-card')].find(card=>!card.classList.contains('need-completed'));
    (first||el('needsList'))?.scrollIntoView({behavior:'smooth',block:'center'});
  });
}
function setMode(m){
  mode=m;el('modeIn').className=m==='IN'?'active-in':'';el('modeOut').className=m==='OUT'?'active-out':'';el('modeAdjust').className=m==='ADJUST'?'active-adjust':'';if(el('modeSet'))el('modeSet').className=m==='SET'?'active-set':'';
  el('dateLabel').textContent=m==='IN'?'Date In':m==='OUT'?'Date Out':m==='SET'?'Count Date':'Adjustment Date';
  const input=el('qtyInput');if(input){input.min=m==='SET'?'0':'1';input.placeholder=m==='SET'?'Enter current count':'Enter quantity'}
  if(el('adjustDirectionWrap'))el('adjustDirectionWrap').style.display=m==='ADJUST'?'block':'none';
  el('saveTxBtn').textContent=editTxId?'Save Changes':m==='IN'?'Add to Inventory':m==='OUT'?'Remove from Inventory':m==='SET'?'Set Current Count':'Review Adjustment';
}
function setQty(value){
  const parsed=Math.floor(Number(value)),minimum=mode==='SET'?0:1;
  qty=Number.isFinite(parsed)&&parsed>=minimum?parsed:minimum;
  if(el('qtyInput'))el('qtyInput').value=qty;
}
function clearQty(){qty=0;if(el('qtyInput'))el('qtyInput').value=''}
function syncQtyInput(){
  const input=el('qtyInput');if(!input)return;
  const raw=String(input.value??'').trim();
  if(raw===''){qty=0;return}
  const parsed=Math.floor(Number(raw)),minimum=mode==='SET'?0:1;
  qty=Number.isFinite(parsed)&&parsed>=minimum?parsed:-1;
}
function changeQty(d){syncQtyInput();const minimum=mode==='SET'?0:1;setQty(Math.max(minimum,(qty<minimum?minimum:qty)+d))}
function value(t){if(t.sourceType==='HOLD_DISTRIBUTION')return 0;if(t.type==='IN')return Number(t.qty)||0;if(t.type==='OUT')return-(Number(t.qty)||0);return Number(t.adjustment)||Number(t.qty)||0}
function activityValue(t){if(t.sourceType==='HOLD_DISTRIBUTION')return-(Number(t.qty)||0);return value(t)}
function transactionLabel(t){if(t.sourceType==='HOLD_TRANSFER_OUT')return'DEFERRED OUT';if(t.sourceType==='HOLD_RETURN')return'DEFERRED RETURN';if(t.sourceType==='HOLD_DISTRIBUTION')return'DEFERRED DISTRIBUTION';return t.type==='ADJUST'?'ADJUSTED':t.type}
function invMap(exclude=null){const m={};data.transactions.filter(t=>t.id!==exclude).forEach(t=>{const k=t.charity+'|'+t.size;m[k]=(m[k]||0)+value(t)});return m}
function onHand(c,s,exclude=null){return invMap(exclude)[c+'|'+s]||0}
function totalOnHand(exclude=null){return Object.values(invMap(exclude)).reduce((a,b)=>a+b,0)}
function saveTransaction(reviewed=false,reviewedAdjustment=null){
  const rawQuantity=String(el('qtyInput')?.value??'').trim();
  syncQtyInput();
  if(rawQuantity==='')return notice('txNotice',mode==='SET'?'Please enter the exact current count, including 0 when none remain.':'Please enter a quantity of 1 or more.');
  if(mode==='SET'?qty<0:qty<1)return notice('txNotice',mode==='SET'?'Current count must be zero or more.':'Please enter a quantity of 1 or more.');
  const c=el('txCharity').value,s=el('txSize').value,d=el('txDate').value||today(),noteText=el('txNote').value.trim();
  if(!c||!s)return notice('txNotice','Please select a charity and size.');
  const previous=editTxId?data.transactions.find(t=>t.id===editTxId):null;
  if(editTxId&&!previous)return notice('txNotice','This transaction could not be found. It may have changed on another device.');
  const current=onHand(c,s,editTxId);let adj=0,storedMode=mode,storedNote=noteText;
  if(mode==='SET'){
    adj=qty-current;
    if(adj===0)return notice('txNotice',`The current count is already ${qty} for ${c} — ${s}. No change was needed.`,true);
    storedMode='ADJUST';storedNote=`Set current count to ${qty}${noteText?' — '+noteText:''}`;
  }else if(mode==='ADJUST'){
    const direction=el('txAdjustmentDirection')?.value==='subtract'?-1:1;
    adj=reviewed&&Number.isFinite(reviewedAdjustment)?reviewedAdjustment:direction*qty;
  }
  const inventoryChange=storedMode==='IN'?qty:storedMode==='OUT'?-qty:adj;
  if(current+inventoryChange<0)return notice('txNotice',`This change would leave negative inventory for ${c} — ${s}. Current available after removing the old transaction is ${current}.`);
  const stamp=nowIso(),email=currentUserEmail();
  const draft={id:editTxId||uid(),date:d,type:storedMode,charity:c,size:s,qty:storedMode==='ADJUST'?Math.max(1,Math.abs(adj)):qty,adjustment:adj,note:storedNote,
    sourceNeedId:String(previous?.sourceNeedId||''),sourceHoldId:String(previous?.sourceHoldId||''),sourceType:String(previous?.sourceType||''),
    createdBy:previous?.createdBy||email,createdAt:previous?.createdAt||stamp,updatedBy:email,updatedAt:stamp};
  if(!reviewed){
    const editing=!!previous,typeLabel=mode==='IN'?`${data.itemName} In`:mode==='OUT'?`${data.itemName} Out`:mode==='SET'?'Set Current Count':'Inventory Adjustment';
    const metrics=transactionPreviewMetrics(previous,draft),beforeCategory=onHand(c,s),afterCategory=beforeCategory+(previous&&previous.charity===c&&previous.size===s?-value(previous):0)+value(draft);
    const sections=[homeReviewBubbles(metrics)];
    if(editing){
      sections.push('<div class="entry-review-details-heading">Current transaction</div>',transactionRecordSummary(previous));
      sections.push('<div class="entry-review-details-heading">Proposed transaction</div>',transactionRecordSummary(draft));
      if(previous.charity!==c||previous.size!==s){
        const oldBefore=onHand(previous.charity,previous.size),oldAfter=oldBefore-value(previous);
        sections.push(reviewTotals(`Inventory for ${previous.charity} — ${previous.size}`,oldBefore,oldAfter));
      }
    }else{
      sections.push('<div class="entry-review-details-heading">Inventory entry details</div>',transactionRecordSummary(draft));
    }
    sections.push(reviewTotals(`Inventory for ${c} — ${s}`,beforeCategory,afterCategory),reviewTotals(`Total ${lowerName()} in storage`,metrics.before.storage,metrics.after.storage));
    if(mode==='SET')sections.push(`<div class="entry-review-note">This records an adjustment of ${adj>0?'+':''}${adj} so the exact count becomes ${qty}.</div>`);
    openEntryReview(editing?'Review Inventory Changes':`Review ${typeLabel}`,sections.join(''),editing?'Save Inventory Changes':'Save Inventory Entry',()=>saveTransaction(true,adj));
    return;
  }
  if(editTxId){const i=data.transactions.findIndex(t=>t.id===editTxId);if(i<0)return notice('txNotice','This transaction no longer exists. Nothing was saved.');data.transactions[i]=draft}else data.transactions.push(draft);
  const editing=!!editTxId;
  save(editing?'Inventory transaction edited':mode==='SET'?'Current inventory count set':'Inventory transaction added');cancelTxEdit();renderAll();
  notice('txNotice',mode==='SET'?`Current count set to ${qty}. An adjustment of ${adj>0?'+':''}${adj} was recorded.`:editing?'Inventory changes saved.':'Saved successfully.',true);
  if(!editing)showView('home');
}
function editTx(id){
  const t=data.transactions.find(x=>x.id===id);if(!t)return;if(t.sourceNeedId){alert('This inventory transaction is linked to a charity distribution. Update it from Quilts Needed using Mark Distributed so the distribution and inventory stay matched.');prepareNeedDistribution(t.sourceNeedId);return}if(t.sourceHoldId){alert('This protected transaction belongs to an earlier deferred storage record, so it cannot be edited here.');return}editTxId=id;mode=t.type;qty=Math.abs(value(t))||1;refreshSelects();
  el('txCharity').value=t.charity;el('txSize').value=t.size;el('txDate').value=t.date;el('txNote').value=t.note||'';setQty(qty);
  if(el('txAdjustmentDirection'))el('txAdjustmentDirection').value=value(t)<0?'subtract':'add';
  el('cancelTxBtn').style.display='block';setMode(mode);showView('inventory');openRecordGroup('inventoryHistorySection');
}
function cancelTxEdit(){editTxId=null;clearQty();el('txCharity').value='';el('txSize').value='';el('txNote').value='';el('txDate').value=today();if(el('txAdjustmentDirection'))el('txAdjustmentDirection').value='add';el('cancelTxBtn').style.display='none';setMode(mode)}
function deleteTx(id){
  const t=data.transactions.find(x=>x.id===id);if(!t)return;
  if(t.sourceNeedId){alert('This inventory transaction is protected because it is linked to a charity distribution. Update the request with Mark Distributed instead.');prepareNeedDistribution(t.sourceNeedId);return}
  if(t.sourceHoldId){alert('This protected transaction belongs to an earlier deferred storage record, so it cannot be deleted here.');return}
  const metrics=transactionPreviewMetrics(t,null),beforeCategory=onHand(t.charity,t.size),afterCategory=beforeCategory-value(t);
  const summary=[
    homeReviewBubbles(metrics),
    '<div class="entry-review-details-heading">Transaction being deleted</div>',transactionRecordSummary(t),
    reviewTotals(`Inventory for ${t.charity} — ${t.size}`,beforeCategory,afterCategory),
    reviewTotals(`Total ${lowerName()} in storage`,metrics.before.storage,metrics.after.storage),
    '<div class="entry-review-warning">Deleting this transaction changes the calculated inventory. A recovery copy will be created before deletion.</div>'
  ].join('');
  openEntryReview('Review Inventory Deletion',summary,'Delete Inventory Transaction',()=>{
    const current=data.transactions.find(x=>x.id===id);if(!current){notice('txNotice','This transaction was already removed on another device.');return}
    createRecoverySnapshot('Before deleting an inventory transaction');data.transactions=data.transactions.filter(x=>x.id!==id);save('Inventory transaction deleted');renderAll();notice('txNotice','Inventory transaction deleted.',true);
  },'danger');
}
function renderInventory(){
  const groups={};Object.entries(invMap()).forEach(([k,n])=>{const split=k.lastIndexOf('|'),c=k.slice(0,split),s=k.slice(split+1);if(n!==0)(groups[c]??=[]).push({s,n})});
  const names=Object.keys(groups).sort(),total=totalOnHand();
  el('inventoryList').innerHTML=names.length?names.map(c=>`<div class="group"><div class="head"><div class="title">${esc(c)}</div><div class="badge">${groups[c].reduce((a,x)=>a+x.n,0)}</div></div>${groups[c].sort((a,b)=>a.s.localeCompare(b.s)).map(x=>`<div class="head" style="margin-top:8px"><div class="meta">${esc(x.s)}</div><b class="${x.n<0?'negative':''}">${x.n}</b></div>`).join('')}</div>`).join(''):`<div class="empty">No ${esc(lowerName())} currently in storage.</div>`;
  if(el('inventoryCurrentSummary'))el('inventoryCurrentSummary').textContent=`${total} ${lowerName()} currently in storage.`;
}
function renderHistory(){
  const c=el('historyCharity').value,t=el('historyType').value;
  const list=[...data.transactions].filter(x=>(!c||x.charity===c)&&(!t||x.type===t)).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
  el('historyList').innerHTML=list.length?list.map(x=>{const n=activityValue(x),inventoryEffect=value(x);return`<div class="item"><div class="head"><div><div class="title ${n<0?'negative':'positive'}">${n>0?'+':''}${n} ${esc(x.size)}</div><div class="meta">${esc(x.charity)} · Activity date ${fmtDate(x.date)}</div>${x.note?`<div class="meta">${esc(x.note)}</div>`:''}${x.sourceType==='HOLD_DISTRIBUTION'?'<div class="meta">Earlier deferred distribution record.</div>':''}${auditText(x)?`<div class="audit-meta">${esc(auditText(x))}</div>`:''}${x.type==='ADJUST'?'<div class="meta"><span class="flag">Adjusted inventory</span></div>':''}${x.sourceNeedId?'<div class="meta"><span class="flag distribution-link-flag">Linked distribution</span></div>':''}${x.sourceHoldId?'<div class="meta"><span class="flag">Deferred record</span></div>':''}</div><b>${transactionLabel(x)}</b></div>${['INVENTORY_TRANSFER_OUT','INVENTORY_TRANSFER_IN'].includes(x.sourceType)?'<div class="meta">Paired transfer · use Transfer Quilts to reverse.</div>':`<div class="actions"><button onclick="editTx('${x.id}')">Edit</button><button onclick="deleteTx('${x.id}')">Delete</button></div>`}</div>`}).join(''):'<div class="empty">No matching history.</div>';
  if(el('inventoryHistorySummary'))el('inventoryHistorySummary').textContent=`${list.length} matching ${list.length===1?'activity record':'activity records'}.`;
}
function fulfilledQty(n){return Math.max(0,Math.floor(Number(n?.fulfilledQty||0)))}
function remainingNeed(n){return Math.max(0,Math.max(1,Number(n?.qty||1))-fulfilledQty(n))}
function needIsComplete(n){return remainingNeed(n)===0}
function needIsPastDue(n){return String(n?.month||'')<monthNow()&&!needIsComplete(n)}
function distributionText(n){
  const sent=fulfilledQty(n);if(!sent)return'';
  return`Distributed ${sent}${n.fulfilledDate?' on '+fmtDate(n.fulfilledDate):''}${n.fulfilledBy?' by '+n.fulfilledBy:''}`;
}
function showNeedSaveMessage(target,msg,good=false){
  if(typeof target==='string')return notice(target,msg,good);
  if(!target)return;
  target.textContent=msg;target.className='notice show'+(good?' good':'');
  clearTimeout(target.t);target.t=setTimeout(()=>target.className='notice',5000);
}
function openEntryReview(title,summaryHtml,confirmLabel,action,tone='primary'){
  entryReviewAction=typeof action==='function'?action:null;
  el('entryReviewTitle').textContent=title;
  el('entryReviewSummary').innerHTML=summaryHtml;
  const confirmButton=el('entryReviewConfirm');
  confirmButton.textContent=confirmLabel||'Save Entry';
  confirmButton.className=tone==='danger'?'danger':'primary';
  modalOpen('entryReviewModal');
  requestAnimationFrame(()=>confirmButton?.focus());
}
function closeEntryReview(){modalClose('entryReviewModal');entryReviewAction=null}
function confirmEntryReview(){
  const action=entryReviewAction;entryReviewAction=null;modalClose('entryReviewModal');
  if(action)action();
}
function reviewLine(label,value){return`<div class="entry-review-row"><span>${esc(label)}</span><b>${esc(value)}</b></div>`}
function reviewTotals(label,current,next){const difference=Number(next)-Number(current),state=difference>0?'increase':difference<0?'decrease':'unchanged';return`<div class="entry-review-total change-${state}"><span>${esc(label)}</span><b>${esc(current)} → ${esc(next)}</b></div>`}
function reviewChangeText(label,current,next){
  const difference=Number(next)-Number(current),amount=Math.abs(difference);
  const wording=difference>0?`${amount} ${amount===1?'quilt':'quilts'} will be added to ${label}`:difference<0?`${amount} ${amount===1?'quilt':'quilts'} will be subtracted from ${label}`:`No change to ${label}`;
  return`<div class="entry-review-change ${difference>0?'increase':difference<0?'decrease':'unchanged'}">${esc(wording)}.</div>`
}
function sumMapValues(map){return Object.values(map||{}).reduce((sum,value)=>sum+Number(value||0),0)}
function homeMetricsFromMaps(afterInventory,afterRequested){
  const beforeStorage=totalOnHand(),beforeNeeded=totalNeeded(),beforeDifference=quiltsToCompleteTotal();
  const inventory=afterInventory||invMap(),requested=afterRequested||requestedNeedsMap();
  const keys=unique([...Object.keys(inventory),...Object.keys(requested)]);
  const afterDifference=keys.reduce((sum,key)=>sum+Math.max(0,Number(requested[key]||0)-Number(inventory[key]||0)),0);
  return{before:{storage:beforeStorage,needed:beforeNeeded,difference:beforeDifference},after:{storage:sumMapValues(inventory),needed:sumMapValues(requested),difference:afterDifference}}
}
function homePreviewMetrics(charity,size,inventoryChange=0,neededChange=0){
  const inventory=invMap(),requested=requestedNeedsMap(),key=charity+'|'+size;
  inventory[key]=(Number(inventory[key])||0)+Number(inventoryChange||0);
  requested[key]=(Number(requested[key])||0)+Number(neededChange||0);
  return homeMetricsFromMaps(inventory,requested)
}
function homeReviewBubbles(metrics){
  const cards=[
    {key:'storage',label:data.homeStorageLabel||DEFAULT_HOME_STORAGE_LABEL},
    {key:'needed',label:data.homeNeededLabel||DEFAULT_HOME_NEEDED_LABEL},
    {key:'difference',label:data.homeDifferenceLabel||DEFAULT_HOME_DIFFERENCE_LABEL}
  ];
  return`<div class="entry-review-home-wrap"><div class="entry-review-home-heading">Home screen preview</div><div class="entry-review-home-grid">${cards.map(card=>{const before=metrics.before[card.key],after=metrics.after[card.key],state=after>before?'increase':after<before?'decrease':'unchanged';return`<div class="entry-review-home-card change-${state}"><span>${esc(card.label)}</span><div class="entry-review-before-after"><div><small>Before</small><b>${before}</b></div><div class="entry-review-arrow">→</div><div><small>After</small><b>${after}</b></div></div>${reviewChangeText(card.label,before,after)}</div>`}).join('')}</div></div>`
}
function signedQuantity(number){const value=Number(number||0);return`${value>0?'+':''}${value}`}
function transactionPreviewMetrics(previous,draft){
  const inventory=invMap(),requested=requestedNeedsMap();
  const apply=(record,multiplier)=>{
    if(!record)return;
    const key=record.charity+'|'+record.size;
    inventory[key]=(Number(inventory[key])||0)+multiplier*value(record);
  };
  apply(previous,-1);apply(draft,1);
  return homeMetricsFromMaps(inventory,requested)
}
function needPreviewMetrics(previous,draft,inventoryChange=0){
  const inventory=invMap(),requested=requestedNeedsMap();
  if(inventoryChange){
    const key=draft.charity+'|'+draft.size;
    inventory[key]=(Number(inventory[key])||0)+Number(inventoryChange||0);
  }
  const applyNeed=(record,multiplier)=>{
    if(!record||String(record.month||'')<monthNow())return;
    const remaining=Math.max(0,Math.floor(Number(record.qty||0))-Math.floor(Number(record.fulfilledQty||0)));
    const key=record.charity+'|'+record.size;
    requested[key]=(Number(requested[key])||0)+multiplier*remaining;
  };
  applyNeed(previous,-1);applyNeed(draft,1);
  return homeMetricsFromMaps(inventory,requested)
}
function transactionRecordSummary(record,prefix=''){
  if(!record)return'';
  const label=transactionLabel(record),effect=value(record);
  return[
    reviewLine(`${prefix}Type`,label),reviewLine(`${prefix}Charity`,record.charity),reviewLine(`${prefix}Size`,record.size),
    reviewLine(`${prefix}Inventory effect`,signedQuantity(effect)),reviewLine(`${prefix}Date`,fmtDate(record.date)),
    record.note?reviewLine(`${prefix}Note`,record.note):''
  ].join('')
}
function needRecordSummary(record,prefix=''){
  if(!record)return'';
  const sent=Math.max(0,Math.floor(Number(record.fulfilledQty||0))),remaining=Math.max(0,Math.floor(Number(record.qty||0))-sent);
  return[
    reviewLine(`${prefix}Month needed`,fmtMonth(record.month)),reviewLine(`${prefix}Charity`,record.charity),reviewLine(`${prefix}Size`,record.size),
    reviewLine(`${prefix}Quilts needed`,String(record.qty)),reviewLine(`${prefix}Distributed`,String(sent)),reviewLine(`${prefix}Still needed`,String(remaining)),
    sent?reviewLine(`${prefix}Distribution date`,record.fulfilledDate?fmtDate(record.fulfilledDate):'Not entered'):'',record.note?reviewLine(`${prefix}Note`,record.note):''
  ].join('')
}
function needValuesFromMainForm(){
  return{
    month:el('needMonth').value||monthNow(),charity:el('needCharity').value,size:el('needSize').value,
    qty:el('needQty').value,note:el('needNote').value.trim(),fulfilledQty:0,fulfilledDate:'',recordOut:false
  };
}
function needValuesFromInlineForm(form){
  const field=name=>form.querySelector(`[name="${name}"]`);
  return{
    month:field('month')?.value||monthNow(),charity:field('charity')?.value||'',size:field('size')?.value||'',
    qty:field('qty')?.value,note:String(field('note')?.value||'').trim(),fulfilledQty:field('fulfilledQty')?.value,
    fulfilledDate:field('fulfilledDate')?.value||'',recordOut:!!field('recordOut')?.checked
  };
}
function persistNeedRecord(values,id=null,messageTarget='needNotice',options={}){
  const previous=id?data.needs.find(n=>n.id===id):null,stamp=nowIso(),email=currentUserEmail();
  if(id&&!previous){showNeedSaveMessage(messageTarget,'This charity request could not be found. It may have changed on another device.');editNeedId=null;renderNeeds();return false}
  const needQty=Math.floor(Number(values.qty));
  if(!Number.isFinite(needQty)||needQty<1){showNeedSaveMessage(messageTarget,'Quilts Needed must be 1 or more.');return false}
  const sentRaw=Math.floor(Number(values.fulfilledQty||0));
  if(!Number.isFinite(sentRaw)||sentRaw<0){showNeedSaveMessage(messageTarget,'Quantity Distributed must be zero or more.');return false}
  const sentDate=String(values.fulfilledDate||'');
  if(sentRaw>0&&!sentDate){showNeedSaveMessage(messageTarget,'Please enter the distribution date.');return false}
  const charity=String(values.charity||''),size=String(values.size||'');
  if(!charity||!size){showNeedSaveMessage(messageTarget,'Please select a charity and size.');return false}
  if(!id&&!options.reviewed){
    const month=String(values.month||monthNow());
    const monthCurrent=data.needs.filter(n=>String(n.month||'')===month).reduce((sum,n)=>sum+Math.max(1,Math.floor(Number(n.qty||1))),0);
    const monthAfter=monthCurrent+needQty,activeCurrent=totalNeeded(),activeAfter=activeCurrent+(month>=monthNow()?needQty:0);
    const activeNeededChange=month>=monthNow()?needQty:0;
    const homeMetrics=homePreviewMetrics(charity,size,0,activeNeededChange);
    const summary=[
      homeReviewBubbles(homeMetrics),
      '<div class="entry-review-details-heading">Need details</div>',
      reviewLine('Month needed',fmtMonth(month)),reviewLine('Charity',charity),reviewLine('Size',size),reviewLine('Quilts needed',String(needQty)),
      String(values.note||'').trim()?reviewLine('Note',String(values.note||'').trim()):'',
      reviewTotals(`Requests in ${fmtMonth(month)}`,monthCurrent,monthAfter),reviewTotals('Total active quilts requested',activeCurrent,activeAfter),
      '<div class="entry-review-note entry-review-distribution-note">Distribution is not part of this entry. After saving, use Mark Distributed on the request when quilts are delivered.</div>'
    ].join('');
    openEntryReview('Review New Charity Need',summary,'Save Charity Need',options.onConfirm||(()=>persistNeedRecord(values,null,messageTarget,{reviewed:true})));
    return false;
  }
  const previousSent=fulfilledQty(previous),priorAutoOut=Math.max(0,Math.floor(Number(previous?.autoOutQty||0)));
  if(previous&&priorAutoOut>0&&(charity!==previous.charity||size!==previous.size)){
    showNeedSaveMessage(messageTarget,'This request already has inventory linked to its distribution. Keep the same charity and size, or first reduce Quantity Distributed to 0 so the linked inventory can be restored safely.');return false
  }
  const fulfillmentChanged=sentRaw!==previousSent||sentDate!==String(previous?.fulfilledDate||'');
  const priorHighWater=Math.max(previousSent,Math.floor(Number(previous?.fulfilledHighWater??previousSent)||0));
  const recordOut=!!values.recordOut,autoRestoreNeeded=Math.max(0,priorAutoOut-sentRaw),autoOutNeeded=recordOut?Math.max(0,sentRaw-priorAutoOut):0;
  const recordId=id||uid();
  if(autoOutNeeded>0){
    const current=onHand(charity,size);
    if(autoOutNeeded>current){showNeedSaveMessage(messageTarget,`Only ${current} are in storage for ${charity} — ${size}. Leave the Inventory Out box unchecked only if this distribution was already recorded separately.`);return false}
  }
  const previewRecord={id:recordId,month:String(values.month||monthNow()),charity,size,qty:needQty,note:String(values.note||'').trim(),fulfilledQty:sentRaw,fulfilledDate:sentRaw?sentDate:'',autoOutQty:Math.max(0,priorAutoOut-autoRestoreNeeded)+autoOutNeeded};
  if(id&&!options.reviewed){
    const inventoryChange=autoRestoreNeeded-autoOutNeeded,metrics=needPreviewMetrics(previous,previewRecord,inventoryChange);
    const oldRemaining=Math.max(0,Math.floor(Number(previous.qty||0))-previousSent),newRemaining=Math.max(0,needQty-sentRaw);
    const summary=[
      homeReviewBubbles(metrics),
      '<div class="entry-review-details-heading">Current charity need</div>',needRecordSummary(previous),
      '<div class="entry-review-details-heading">Proposed charity need</div>',needRecordSummary(previewRecord),
      reviewTotals('Still needed for this request',oldRemaining,newRemaining)
    ];
    if(autoOutNeeded>0)summary.push(`<div class="entry-review-note">${autoOutNeeded} ${autoOutNeeded===1?'quilt':'quilts'} will be subtracted from inventory for ${esc(charity)} — ${esc(size)}.</div>`);
    else if(autoRestoreNeeded>0)summary.push(`<div class="entry-review-note">${autoRestoreNeeded} ${autoRestoreNeeded===1?'quilt':'quilts'} will be added back to inventory for ${esc(charity)} — ${esc(size)}.</div>`);
    else if(sentRaw>previousSent&&!recordOut)summary.push(`<div class="entry-review-note entry-review-distribution-note">Distribution increases by ${sentRaw-previousSent}, but inventory will not change. Continue only when those quilts were already recorded separately as Quilts Out.</div>`);
    else summary.push('<div class="entry-review-note entry-review-distribution-note">Inventory will not change as part of this edit.</div>');
    const distributionChange=sentRaw!==previousSent||sentDate!==String(previous.fulfilledDate||'');
    openEntryReview(distributionChange?'Review Distribution Changes':'Review Charity Need Changes',summary.join(''),distributionChange?'Save Distribution Changes':'Save Charity Need Changes',options.onConfirm||(()=>persistNeedRecord(values,id,messageTarget,{...options,reviewed:true})));
    return false;
  }
  const r={id:recordId,month:String(values.month||monthNow()),charity,size,qty:needQty,note:String(values.note||'').trim(),
    fulfilledQty:sentRaw,fulfilledDate:sentRaw?sentDate:'',fulfilledBy:fulfillmentChanged?(sentRaw?email:''):String(previous?.fulfilledBy||''),fulfilledAt:fulfillmentChanged?(sentRaw?stamp:''):String(previous?.fulfilledAt||''),
    fulfilledHighWater:Math.max(priorHighWater,sentRaw),autoOutQty:Math.max(0,priorAutoOut-autoRestoreNeeded),
    createdBy:previous?.createdBy||email,createdAt:previous?.createdAt||stamp,updatedBy:email,updatedAt:stamp};
  if(previous&&sentRaw>0&&sentDate&&sentDate!==String(previous.fulfilledDate||''))syncLinkedNeedDistributionDates(r.id,sentDate,email,stamp);
  const effectiveCorrectionDate=sentRaw>0&&sentDate?sentDate:String(previous?.fulfilledDate||sentDate||today());
  if(autoRestoreNeeded>0){
    data.transactions.push({id:uid(),date:effectiveCorrectionDate,type:'IN',charity:r.charity,size:r.size,qty:autoRestoreNeeded,adjustment:0,
      note:`Distribution correction for ${fmtMonth(r.month)} charity request`,sourceNeedId:r.id,sourceType:'NEED_DISTRIBUTION_CORRECTION',createdBy:email,createdAt:stamp,updatedBy:email,updatedAt:stamp});
  }
  if(autoOutNeeded>0){
    data.transactions.push({id:uid(),date:r.fulfilledDate,type:'OUT',charity:r.charity,size:r.size,qty:autoOutNeeded,adjustment:0,
      note:`Distributed for ${fmtMonth(r.month)} charity request`,sourceNeedId:r.id,sourceType:'NEED_DISTRIBUTION',createdBy:email,createdAt:stamp,updatedBy:email,updatedAt:stamp});
    r.autoOutQty+=autoOutNeeded;
  }
  if(id){const i=data.needs.findIndex(n=>n.id===id);if(i<0)return false;data.needs[i]=r}else data.needs.push(r);
  save(id?'Charity request edited':'Charity request added');editNeedId=null;editNeedMode='details';renderAll();
  const balance=onHand(r.charity,r.size);
  if(autoRestoreNeeded>0)notice('needNotice',`Distribution corrected. ${autoRestoreNeeded} added back to inventory; ${balance} now remain for ${r.charity} — ${r.size}.`,true);
  else if(autoOutNeeded>0)notice('needNotice',`Distribution saved. ${autoOutNeeded} removed from inventory; ${balance} now remain for ${r.charity} — ${r.size}.`,true);
  else if(id)notice('needNotice','Charity request changes saved. Inventory was not changed.',true);else notice('needNotice',sentRaw>=needQty?'Charity request marked distributed.':'Charity request saved.',true);
  if(!id)showView('home');
  return true;
}
function saveNeed(reviewed=false){
  const ok=persistNeedRecord(needValuesFromMainForm(),null,'needNotice',{reviewed,onConfirm:()=>saveNeed(true)});
  if(ok){
    el('needMonth').value=monthNow();el('needCharity').value='';el('needSize').value='';el('needQty').value=1;el('needNote').value='';
  }
  return ok;
}
function prepareNeedDistribution(id){editNeed(id,true)}
function editNeed(id,distribution=false){
  const n=data.needs.find(x=>x.id===id);if(!n)return;
  editNeedId=id;editNeedMode=distribution?'distribution':'details';showView('needs');renderNeeds();
  requestAnimationFrame(()=>{
    const form=[...document.querySelectorAll('.need-inline-editor')].find(x=>x.dataset.needEditId===id);if(!form)return;
    if(distribution){
      const qtyField=form.querySelector('[name="fulfilledQty"]'),dateField=form.querySelector('[name="fulfilledDate"]');
      const missingOut=Math.max(0,fulfilledQty(n)-Math.max(0,Math.floor(Number(n.autoOutQty||0))));
      showNeedSaveMessage(form.querySelector('.inline-need-notice'),missingOut>0?`${missingOut} distributed ${lowerName()} have not yet been removed from inventory. Leave the box checked and save to remove them now.`:`Edit the distribution directly in this card. Leave the box checked only for newly distributed quilts that have not already been entered as Quilts Out.`);
      qtyField?.focus();
    }else form.querySelector('[name="month"]')?.focus();
    form.scrollIntoView({behavior:'smooth',block:'center'});
  });
}
function saveInlineNeed(event,id){
  event?.preventDefault();
  const form=event?.currentTarget?.classList?.contains('need-inline-editor')?event.currentTarget:[...document.querySelectorAll('.need-inline-editor')].find(x=>x.dataset.needEditId===id);
  if(!form)return false;
  return persistNeedRecord(needValuesFromInlineForm(form),id,form.querySelector('.inline-need-notice'));
}
function updateInlineNeedPreview(form){
  if(!form)return;
  const qty=Math.max(1,Math.floor(Number(form.querySelector('[name="qty"]')?.value||1)));
  const sent=Math.max(0,Math.floor(Number(form.querySelector('[name="fulfilledQty"]')?.value||0)));
  const target=form.querySelector('[data-inline-remaining]');if(target)target.textContent=String(Math.max(0,qty-sent));
}
function cancelNeedEdit(){editNeedId=null;editNeedMode='details';renderNeeds()}
function deleteNeed(id){
  const n=data.needs.find(x=>x.id===id);if(!n)return;
  const linkedTransactions=data.transactions.filter(t=>t.sourceNeedId===id),linkedOut=Math.max(0,Math.floor(Number(n.autoOutQty||0)));
  if(linkedTransactions.length){
    const guidance=linkedOut>0?`Open Mark Distributed and correct the quantity there. The app will safely restore any inventory that should remain.`:`The linked inventory entries balance to zero, but the request is retained as the audit record for those corrections.`;
    alert(`This charity request cannot be deleted because ${linkedTransactions.length} protected inventory transaction${linkedTransactions.length===1?' is':'s are'} linked to it.\n\n${guidance}`);prepareNeedDistribution(id);return
  }
  const metrics=needPreviewMetrics(n,null,0),remaining=Math.max(0,Math.floor(Number(n.qty||0))-fulfilledQty(n));
  const summary=[
    homeReviewBubbles(metrics),
    '<div class="entry-review-details-heading">Charity need being deleted</div>',needRecordSummary(n),
    reviewTotals('Still needed for this request',remaining,0),
    '<div class="entry-review-warning">This removes the charity need. Inventory transactions are not deleted or changed. A recovery copy will be created first.</div>'
  ].join('');
  openEntryReview('Review Charity Need Deletion',summary,'Delete Charity Need',()=>{
    const current=data.needs.find(x=>x.id===id);if(!current){notice('needNotice','This charity need was already removed on another device.');return}
    if(data.transactions.some(t=>t.sourceNeedId===id)){notice('needNotice','This charity need now has protected inventory transactions and cannot be deleted.');prepareNeedDistribution(id);return}
    createRecoverySnapshot('Before deleting a charity request');data.needs=data.needs.filter(x=>x.id!==id);if(editNeedId===id){editNeedId=null;editNeedMode='details'}save('Charity request deleted');renderAll();if(calendarModalNeedId===id)closeCalendarNeedModal();notice('needNotice','Charity need deleted.',true);
  },'danger');
}
function upcoming(){return data.needs.filter(n=>n.month>=monthNow()&&remainingNeed(n)>0)}
function totalNeeded(){return upcoming().reduce((a,n)=>a+remainingNeed(n),0)}
function yearOf(value){const match=String(value||'').match(/^(\d{4})/);return match?Number(match[1]):0}
function statisticsYears(){
  const current=Number(monthNow().slice(0,4));
  return unique([current,...data.transactions.map(t=>yearOf(t.date)).filter(Boolean),...data.needs.map(n=>yearOf(n.fulfilledDate)).filter(Boolean)]).map(Number).sort((a,b)=>b-a);
}
function fillStatisticsYearSelect(){
  const select=el('reportStatsYear');if(!select)return Number(monthNow().slice(0,4));
  const current=Number(monthNow().slice(0,4)),years=statisticsYears(),old=Number(select.value)||current;
  select.innerHTML=years.map(year=>`<option value="${year}">${year}</option>`).join('');select.value=years.includes(old)?String(old):String(current);return Number(select.value)||current;
}
function selectedStatisticsYear(){return Number(el('reportStatsYear')?.value)||Number(monthNow().slice(0,4))}
function distributionActivityValue(record){
  const amount=Math.max(0,Number(record?.qty)||0);
  if(record?.type==='OUT'&&record.sourceType!=='HOLD_TRANSFER_OUT')return amount;
  if(record?.type==='IN'&&record.sourceType==='NEED_DISTRIBUTION_CORRECTION')return-amount;
  return 0;
}
function yearlyStatistics(year=Number(monthNow().slice(0,4))){
  const transactions=data.transactions.filter(t=>yearOf(t.date)===Number(year));
  const made=transactions.filter(t=>t.type==='IN'&&!['NEED_DISTRIBUTION_CORRECTION','HOLD_RETURN'].includes(t.sourceType)).reduce((sum,t)=>sum+Math.max(0,Number(t.qty)||0),0);
  const distributed=Math.max(0,transactions.reduce((sum,t)=>sum+distributionActivityValue(t),0));
  const netChange=transactions.reduce((sum,t)=>sum+value(t),0);
  const charityDistributionTotals={};
  transactions.forEach(t=>{const amount=distributionActivityValue(t);if(amount&&t.charity)charityDistributionTotals[t.charity]=(charityDistributionTotals[t.charity]||0)+amount});
  const charitiesServed=Object.values(charityDistributionTotals).filter(amount=>amount>0).length;
  const lifetimeDistributed=Math.max(0,data.transactions.reduce((sum,t)=>sum+distributionActivityValue(t),0));
  return{year:Number(year),made,distributed,netChange,currentInventory:totalOnHand(),charitiesServed,lifetimeDistributed,reportDate:today()};
}
function yearlyStatisticsHTML(stats){
  return`<div class="yearly-stat"><b>${stats.made}</b><span>Quilts Made in ${stats.year}</span></div><div class="yearly-stat"><b>${stats.distributed}</b><span>Quilts Distributed in ${stats.year}</span></div><div class="yearly-stat"><b class="${differenceClass(stats.netChange)}">${signedDifference(stats.netChange)}</b><span>Net Inventory Change</span></div><div class="yearly-stat"><b>${stats.currentInventory}</b><span>Current Inventory</span></div><div class="yearly-stat"><b>${stats.charitiesServed}</b><span>Charities Served</span></div><div class="yearly-stat"><b>${stats.lifetimeDistributed}</b><span>Lifetime Quilts Distributed</span></div>`;
}
function renderHomeYearStatistics(){
  const stats=yearlyStatistics();if(el('homeStatsYear'))el('homeStatsYear').textContent=String(stats.year);if(el('homeMadeThisYear'))el('homeMadeThisYear').textContent=String(stats.made);if(el('homeDistributedThisYear'))el('homeDistributedThisYear').textContent=String(stats.distributed);
}
function openYearlyStatistics(){showView('reports');renderReports();requestAnimationFrame(()=>el('yearlyStatsCard')?.scrollIntoView({behavior:'smooth',block:'start'}))}
function sortedNeedsForPlanning(list=data.needs){return[...list].sort((a,b)=>a.month.localeCompare(b.month)||a.charity.localeCompare(b.charity)||a.size.localeCompare(b.size)||String(a.createdAt||a.id).localeCompare(String(b.createdAt||b.id)))}
function allocateNeedsForPlanning(list=data.needs){
  const remaining=invMap();
  return sortedNeedsForPlanning(list).map(n=>{
    const key=n.charity+'|'+n.size,available=Math.max(0,Number(remaining[key]||0)),need=remainingNeed(n),shortage=Math.max(0,need-available);
    if(need>0)remaining[key]=Math.max(0,available-need);
    return{n,available,shortage,covered:Math.min(need,available),remaining:need,fulfilled:fulfilledQty(n)};
  });
}
function allocationForNeed(target,allocations=null){
  const available=Math.max(0,onHand(target.charity,target.size)),need=remainingNeed(target);
  return(allocations||allocateNeedsForPlanning()).find(item=>item.n.id===target.id)||{n:target,available,shortage:Math.max(0,need-available),covered:Math.min(need,available),remaining:need,fulfilled:fulfilledQty(target)};
}
function quiltsToCompleteTotal(){
  const inventory=invMap(),requested=requestedNeedsMap();
  return unique([...Object.keys(inventory),...Object.keys(requested)]).reduce((sum,key)=>sum+Math.max(0,Number(requested[key]||0)-Number(inventory[key]||0)),0);
}
function shortageTotal(){return quiltsToCompleteTotal()}
function needInlineEditor(n,stateClass,stateLabel,info,editorMode='details'){
  const charityOptions=data.charities.map(c=>`<option value="${esc(c)}"${c===n.charity?' selected':''}>${esc(c)}</option>`).join('');
  const sizeOptions=data.sizes.map(size=>`<option value="${esc(size)}"${size===n.size?' selected':''}>${esc(size)}</option>`).join('');
  const sent=fulfilledQty(n),remaining=remainingNeed(n),complete=remaining===0,pastDue=needIsPastDue(n),available=Math.max(0,Number(info?.available||0)),short=Math.max(0,Number(info?.shortage||0));
  let metricTwo='',metricThree='';
  if(complete){metricTwo=`<div><b>${sent}</b><span>Sent</span></div>`;metricThree=`<div><b class="positive">0</b><span>Still Needed</span></div>`}
  else if(sent>0||pastDue){metricTwo=`<div><b>${sent}</b><span>Sent</span></div>`;metricThree=`<div><b class="${pastDue?'negative':''}">${remaining}</b><span>Still Needed</span></div>`}
  else{metricTwo=`<div><b>${available}</b><span>Available for this request</span></div>`;metricThree=`<div><b class="${short?'negative':'positive'}">${short}</b><span>Shortage</span></div>`}
  const distributionQty=sent||Number(n.qty)||1,distributionDate=n.fulfilledDate||today();
  const planner=editorMode==='distribution'
    ?`<div class="planner-edit-cell"><input name="qty" type="number" inputmode="numeric" min="1" step="1" value="${Number(n.qty)||1}" oninput="updateInlineNeedPreview(this.form)" aria-label="Quilts requested"><span>Quilts Needed</span></div>
      <div class="planner-edit-cell"><input name="fulfilledQty" type="number" inputmode="numeric" min="0" step="1" value="${distributionQty}" oninput="updateInlineNeedPreview(this.form)" aria-label="Quantity sent"><span>Sent</span></div>
      <div><b data-inline-remaining>${Math.max(0,(Number(n.qty)||1)-distributionQty)}</b><span>Still Needed</span></div>`
    :`<div class="planner-edit-cell"><input name="qty" type="number" inputmode="numeric" min="1" step="1" value="${Number(n.qty)||1}" aria-label="Quilts requested"><span>Quilts Needed</span></div>${metricTwo}${metricThree}`;
  const distributionFields=editorMode==='distribution'
    ?`<div class="direct-distribution-row"><label>Date Distributed<input name="fulfilledDate" type="date" value="${esc(distributionDate)}"></label><label class="check-row inline-check"><input name="recordOut" type="checkbox" checked><span>Remove newly distributed quantity from ${esc(data.itemName)} inventory</span></label></div>
      <p class="small direct-edit-help">This is checked automatically. Uncheck it only when the same quilts were already entered as Quilts Out on the Inventory screen.</p>`
    :`<input name="fulfilledQty" type="hidden" value="${sent}"><input name="fulfilledDate" type="hidden" value="${esc(n.fulfilledDate||'')}"><input name="recordOut" type="checkbox" hidden>`;
  return`<form class="item need-card need-inline-editor ${stateClass}" data-need-edit-id="${esc(n.id)}" onsubmit="return saveInlineNeed(event,this.dataset.needEditId)">
    <div class="head direct-edit-head">
      <div class="direct-edit-identification">
        <div class="direct-title-row"><input class="direct-month" name="month" type="month" value="${esc(n.month)}" required aria-label="Month needed"><span>—</span><select class="direct-charity" name="charity" required aria-label="Charity">${charityOptions}</select></div>
        <div class="direct-meta-row"><select name="size" required aria-label="Size">${sizeOptions}</select><input name="note" value="${esc(n.note||'')}" placeholder="Optional note" aria-label="Note"></div>
        ${auditText(n)?`<div class="audit-meta">${esc(auditText(n))}</div>`:''}
      </div>
      <span class="need-status">${stateLabel}</span>
    </div>
    <div class="planner direct-edit-planner">${planner}</div>
    ${distributionFields}
    <div class="notice inline-need-notice"></div>
    <div class="inline-edit-actions"><button type="submit" class="inline-save">Save Changes</button><button type="button" class="inline-cancel" onclick="cancelNeedEdit()">Cancel</button><button type="button" class="need-delete-button" onclick="deleteNeed(this.closest('.need-inline-editor').dataset.needEditId)">Delete</button></div>
  </form>`;
}
function needCard(n,actions=true,allocation=null){
  const info=allocation||allocationForNeed(n),available=info.available,short=info.shortage,sent=fulfilledQty(n),remaining=remainingNeed(n),complete=remaining===0,pastDue=needIsPastDue(n);
  let stateClass,stateLabel,planner,detail='';
  if(complete){
    stateClass='need-completed';stateLabel='Distributed';
    planner=`<div><b>${n.qty}</b><span>Quilts Needed</span></div><div><b>${sent}</b><span>Sent</span></div><div><b class="positive">0</b><span>Still Needed</span></div>`;
    detail=`<div class="distribution-meta">✓ ${esc(distributionText(n)||'Distribution completed')}</div>`;
  }else if(sent>0||pastDue){
    stateClass=pastDue?'need-pastdue':'need-partial';stateLabel=pastDue?'Past Due': 'Partially Sent';
    planner=`<div><b>${n.qty}</b><span>Quilts Needed</span></div><div><b>${sent}</b><span>Sent</span></div><div><b class="${pastDue?'negative':''}">${remaining}</b><span>Still Needed</span></div>`;
    detail=`<div class="distribution-meta">${sent?esc(distributionText(n))+' · ':''}Available for this request ${available} · Short ${short}</div>`;
  }else{
    stateClass=short===0?'need-covered':available>0?'need-partial':'need-shortage';stateLabel=short===0?'Covered':available>0?'Partial':'Shortage';
    planner=`<div><b>${n.qty}</b><span>Quilts Needed</span></div><div><b>${available}</b><span>Available for this request</span></div><div><b class="${short?'negative':'positive'}">${short}</b><span>Shortage</span></div>`;
  }
  if(actions&&editNeedId===n.id)return needInlineEditor(n,stateClass,stateLabel,info,editNeedMode);
  const actionButtons=actions?`<div class="actions need-actions"><button class="need-edit-button" onclick="editNeed(this.closest('.need-card').dataset.needId)">Edit</button><button class="need-distribute-button" onclick="prepareNeedDistribution(this.closest('.need-card').dataset.needId)">${complete?'Update Distribution':'Mark Distributed'}</button><button class="need-delete-button" onclick="deleteNeed(this.closest('.need-card').dataset.needId)">Delete</button></div>`:'';
  return`<div class="item need-card ${stateClass}" data-need-id="${esc(n.id)}"><div class="head"><div><div class="title">${fmtMonth(n.month)} — ${esc(n.charity)}</div><div class="meta">${esc(n.size)}${n.note?' · '+esc(n.note):''}</div>${auditText(n)?`<div class="audit-meta">${esc(auditText(n))}</div>`:''}</div><span class="need-status">${stateLabel}</span></div><div class="planner">${planner}</div>${detail}${actionButtons}</div>`;
}
function calendarYears(){
  const current=Number(monthNow().slice(0,4));
  return unique([current-1,current,current+1,current+2,...data.needs.map(n=>Number(String(n.month).slice(0,4))).filter(Boolean)]).map(Number).sort((a,b)=>a-b);
}
function fillCalendarYearSelect(id){
  const select=el(id);if(!select)return;
  const current=Number(monthNow().slice(0,4)),years=calendarYears(),old=Number(select.value)||current;
  select.innerHTML=years.map(y=>`<option value="${y}">${y}</option>`).join('');select.value=years.includes(old)?String(old):String(current);
}
function refreshCalendarYears(){fillCalendarYearSelect('calendarYear')}
function calendarMarkup(year,charity='',size='',showAddButtons=true,interactive=true){
  const allocations=allocateNeedsForPlanning(),byId=new Map(allocations.map(item=>[item.n.id,item]));
  const monthNames=Array.from({length:12},(_,i)=>new Date(year,i,1).toLocaleDateString(undefined,{month:'short'}));
  return monthNames.map((name,index)=>{
    const month=`${year}-${String(index+1).padStart(2,'0')}`;
    const list=data.needs.filter(n=>n.month===month&&(!charity||n.charity===charity)&&(!size||n.size===size)).sort((a,b)=>a.charity.localeCompare(b.charity)||a.size.localeCompare(b.size)||String(a.createdAt||a.id).localeCompare(String(b.createdAt||b.id)));
    const rows=list.map(n=>byId.get(n.id)||allocationForNeed(n,allocations));
    const needed=list.reduce((sum,n)=>sum+Number(n.qty||0),0),sent=list.reduce((sum,n)=>sum+fulfilledQty(n),0),remainingTotal=list.reduce((sum,n)=>sum+remainingNeed(n),0),shortage=rows.reduce((sum,item)=>sum+item.shortage,0);
    const allComplete=list.length>0&&remainingTotal===0,isPast=month<monthNow(),isCurrent=month===monthNow();
    const hasPartial=rows.some(item=>item.available>0&&item.shortage>0),hasCovered=rows.some(item=>item.remaining>0&&item.shortage===0),hasShort=rows.some(item=>item.shortage>0);
    const futureCovered=list.length>0&&!hasShort;
    const isFuture=month>monthNow();
    const state=!list.length?(isFuture?'future-open empty-month':isCurrent?'current-open empty-month':'empty-month'):isPast?(allComplete?'completed':'past-unmet'):futureCovered?'covered':isCurrent?'current-open':'future-open';
    const label=!list.length?'No request':isPast?(allComplete?'Demand Met':'Demand Not Met'):allComplete?'Distributed':futureCovered?'Covered':(hasPartial||hasCovered||sent>0)?'Partial':'Shortage';
    const charityGroups=[];
    rows.forEach(item=>{
      let group=charityGroups.find(entry=>entry.charity===item.n.charity);
      if(!group){group={charity:item.n.charity,items:[]};charityGroups.push(group)}
      group.items.push(item);
    });
    const details=list.length?charityGroups.map(group=>{
      const groupMet=isPast?group.items.every(item=>remainingNeed(item.n)===0):group.items.every(item=>item.shortage===0);
      const lines=group.items.map(item=>{
        const n=item.n,nSent=fulfilledQty(n),nRemaining=remainingNeed(n);
        let summary;
        if(nRemaining===0)summary=`Quilts Needed ${n.qty} · Sent ${nSent} · Quilts Still Needed 0${n.fulfilledDate?' · '+fmtDate(n.fulfilledDate):''}`;
        else if(nSent>0||isPast)summary=`Quilts Needed ${n.qty} · Sent ${nSent} · Quilts Still Needed ${nRemaining} · Available in Storage ${item.available} · Short <strong class="calendar-short-number">${item.shortage}</strong>`;
        else summary=`Quilts Needed ${n.qty} · Available in Storage ${item.available} · Short <strong class="calendar-short-number">${item.shortage}</strong>`;
        return interactive?`<button type="button" class="month-need-line" onclick="openCalendarNeedActions('${n.id}')"><span class="month-need-size">${esc(n.size)}</span> · ${summary}</button>`:`<div class="month-need-line"><span class="month-need-size">${esc(n.size)}</span> · ${summary}</div>`;
      }).join('');
      return`<div class="month-charity-status ${groupMet?'charity-met':'charity-short'}"><div class="month-charity-heading"><b>${esc(group.charity)}</b><span>${groupMet?'Met':'Short'}</span></div>${lines}</div>`;
    }).join(''):'<div class="month-need">No quilts needed</div>';
    const totals=(allComplete||isPast||sent>0)?`<div class="month-totals three"><div><b>${needed}</b><span>Quilts Needed</span></div><div><b>${sent}</b><span>Sent</span></div><div class="short-total"><b class="${shortage?'short-number negative':'positive'}">${shortage}</b><span>Short</span></div></div>`:`<div class="month-totals"><div><b>${needed}</b><span>Quilts Needed</span></div><div class="short-total"><b class="${shortage?'short-number negative':'positive'}">${shortage}</b><span>Short</span></div></div>`;
    const editHint=interactive?'<div class="month-edit-hint">Tap charity to edit</div>':'';
    const currentBadge=isCurrent?'<span class="current-month-label">Current Month</span>':'';
    return`<div class="month-card ${state}${isCurrent?' current-month':''}" data-month="${month}"><h4><span class="month-name"><span>${name}</span>${currentBadge}</span><span class="month-status">${label}</span></h4>${totals}${details}${editHint}</div>`;
  }).join('');
}
function renderNeedsCalendar(){
  const box=el('needsCalendar');if(!box)return;refreshCalendarYears();
  const year=Number(el('calendarYear')?.value)||Number(monthNow().slice(0,4)),charity=el('calendarCharity')?.value||'',size=el('calendarSize')?.value||'';
  box.innerHTML=calendarMarkup(year,charity,size,true);
}
function renderHomeCalendar(){
  const box=el('homeNeedsCalendar');if(!box)return;
  const year=Number(monthNow().slice(0,4)),charity=el('homeCalendarCharity')?.value||'';
  box.innerHTML=calendarMarkup(year,charity,'',true);
}
function jumpToCurrentMonth(){
  const card=el('homeNeedsCalendar')?.querySelector(`[data-month="${monthNow()}"]`);
  if(!card)return;
  card.scrollIntoView({behavior:'smooth',block:'center'});
  card.setAttribute('tabindex','-1');
  window.setTimeout(()=>card.focus({preventScroll:true}),350);
}
function modalOpen(id){const modal=el(id);if(!modal)return;modal.classList.add('open');modal.setAttribute('aria-hidden','false');document.body.style.overflow='hidden'}
function modalClose(id){const modal=el(id);if(!modal)return;modal.classList.remove('open');modal.setAttribute('aria-hidden','true');if(!document.querySelector('.calendar-modal-backdrop.open'))document.body.style.overflow=''}
function openCalendarNeedActions(id){
  const n=data.needs.find(item=>item.id===id);if(!n)return;calendarActionNeedId=id;
  const info=allocationForNeed(n),sent=fulfilledQty(n),remaining=remainingNeed(n);
  el('calendarActionTitle').textContent=`${fmtMonth(n.month)} — ${n.charity}`;
  el('calendarActionSummary').innerHTML=`<b>${esc(n.size)} · ${n.qty} requested</b><span>${sent} distributed · ${remaining} still needed · ${info.available} available for this request · ${info.shortage} short${n.note?' · '+esc(n.note):''}</span>`;
  modalOpen('calendarActionModal');
}
function closeCalendarActionModal(){modalClose('calendarActionModal');calendarActionNeedId=null}
function calendarActionEdit(){const id=calendarActionNeedId;if(!id)return;closeCalendarActionModal();openCalendarNeedEditor(id)}
function calendarActionDistribute(){const id=calendarActionNeedId;if(!id)return;closeCalendarActionModal();openCalendarDistributionModal(id)}
function calendarActionViewDetails(){
  const id=calendarActionNeedId;if(!id)return;closeCalendarActionModal();showView('needs');renderNeeds();
  requestAnimationFrame(()=>document.querySelector(`[data-need-id="${CSS.escape(id)}"], [data-need-edit-id="${CSS.escape(id)}"]`)?.scrollIntoView({behavior:'smooth',block:'center'}));
}
function openCalendarDistributionModal(id,source='calendar'){
  const n=data.needs.find(item=>item.id===id);if(!n)return;calendarDistributionNeedId=id;calendarDistributionMode=source==='report-date'?'date-only':'full';
  const sent=fulfilledQty(n),remaining=remainingNeed(n),info=allocationForNeed(n),dateOnly=calendarDistributionMode==='date-only';
  el('calendarDistributionTitle').textContent=dateOnly?'Edit Date Distributed':'Distribute Quilts';
  el('calendarDistributionIdentity').textContent=`${fmtMonth(n.month)} · ${n.charity} · ${n.size}`;
  el('calendarDistributionSummary').innerHTML=dateOnly
    ?`<b>${sent} distributed${n.fulfilledDate?' on '+fmtDate(n.fulfilledDate):''}</b><span>Changing this date also updates the linked inventory activity and yearly statistics. Quantity and inventory will not change.</span>`
    :`<b>${n.qty} requested · ${sent} already distributed</b><span>${remaining} still needed · ${info.available} available for this request · ${info.shortage} short</span>`;
  el('calendarDistributionQty').value=String(sent||n.qty);el('calendarDistributionQty').removeAttribute('max');
  el('calendarDistributionDate').value=n.fulfilledDate||today();
  // When a distribution was entered separately as Quilts Out, do not silently deduct it again while editing.
  el('calendarDistributionRecordOut').checked=sent===0||Math.max(0,Number(n.autoOutQty||0))>0;
  if(el('calendarDistributionQtyWrap'))el('calendarDistributionQtyWrap').style.display=dateOnly?'none':'block';
  if(el('calendarDistributionRecordOutWrap'))el('calendarDistributionRecordOutWrap').style.display=dateOnly?'none':'flex';
  if(el('calendarDistributionSaveBtn'))el('calendarDistributionSaveBtn').textContent=dateOnly?'Save Date':'Save Distribution';
  const nb=el('calendarDistributionNotice');if(nb){nb.textContent='';nb.className='notice'}
  modalOpen('calendarDistributionModal');requestAnimationFrame(()=>(dateOnly?el('calendarDistributionDate'):el('calendarDistributionQty'))?.focus());
}
function openReportDistributionEditor(id){openCalendarDistributionModal(id,'report-date')}
function closeCalendarDistributionModal(){modalClose('calendarDistributionModal');calendarDistributionNeedId=null;calendarDistributionMode='full'}
function saveCalendarDistribution(reviewed=false){
  const id=calendarDistributionNeedId,n=id?data.needs.find(item=>item.id===id):null;if(!n)return;
  const dateOnly=calendarDistributionMode==='date-only';
  const values={month:n.month,charity:n.charity,size:n.size,qty:n.qty,note:n.note,fulfilledQty:dateOnly?fulfilledQty(n):el('calendarDistributionQty').value,fulfilledDate:el('calendarDistributionDate').value,recordOut:dateOnly?false:el('calendarDistributionRecordOut').checked};
  const ok=persistNeedRecord(values,id,'calendarDistributionNotice',{reviewed,onConfirm:()=>saveCalendarDistribution(true)});if(ok)closeCalendarDistributionModal();return ok;
}

function openCalendarNeedEditor(id='',month=''){
  const existing=id?data.needs.find(n=>n.id===id):null;if(id&&!existing)return;
  calendarModalNeedId=existing?.id||null;refreshSelects();
  el('calendarNeedModalTitle').textContent=existing?'Edit Quilts Needed':'Add Quilts Needed';
  el('calendarNeedMonth').value=existing?.month||month||monthNow();
  el('calendarNeedCharity').value=existing?.charity||'';el('calendarNeedSize').value=existing?.size||'';
  el('calendarNeedQty').value=existing?.qty||1;el('calendarNeedNote').value=existing?.note||'';
  el('calendarNeedDelete').style.display=existing?'block':'none';
  const noticeBox=el('calendarNeedNotice');if(noticeBox){noticeBox.textContent='';noticeBox.className='notice'}
  const modal=el('calendarNeedModal');modal.classList.add('open');modal.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';
  requestAnimationFrame(()=>el('calendarNeedCharity')?.focus());
}
function closeCalendarNeedModal(){
  const modal=el('calendarNeedModal');if(modal){modal.classList.remove('open');modal.setAttribute('aria-hidden','true')}
  calendarModalNeedId=null;document.body.style.overflow='';
}
function saveCalendarNeed(reviewed=false){
  const previous=calendarModalNeedId?data.needs.find(n=>n.id===calendarModalNeedId):null;
  const values={month:el('calendarNeedMonth').value||monthNow(),charity:el('calendarNeedCharity').value,size:el('calendarNeedSize').value,qty:el('calendarNeedQty').value,note:el('calendarNeedNote').value.trim(),fulfilledQty:previous?fulfilledQty(previous):0,fulfilledDate:previous?.fulfilledDate||'',recordOut:false};
  const ok=persistNeedRecord(values,calendarModalNeedId,'calendarNeedNotice',{reviewed,onConfirm:()=>saveCalendarNeed(true)});if(ok)closeCalendarNeedModal();return ok;
}
function deleteCalendarNeed(){
  const id=calendarModalNeedId;if(!id)return;deleteNeed(id);if(!data.needs.some(n=>n.id===id))closeCalendarNeedModal();
}
function renderNeeds(){
  if(editNeedId&&!data.needs.some(n=>n.id===editNeedId))editNeedId=null;
  renderNeedsCalendar();const allocations=allocateNeedsForPlanning();
  const current=allocations.filter(item=>remainingNeed(item.n)>0);
  const history=allocations.filter(item=>remainingNeed(item.n)===0).sort((a,b)=>String(b.n.fulfilledDate||b.n.month).localeCompare(String(a.n.fulfilledDate||a.n.month))||String(b.n.id).localeCompare(String(a.n.id)));
  el('needsList').innerHTML=current.length?current.map(item=>needCard(item.n,true,item)).join(''):'<div class="empty">No current quilts needed. Completed requests are available in Needs History.</div>';
  el('needsHistoryList').innerHTML=history.length?history.map(item=>needCard(item.n,true,item)).join(''):'<div class="empty">No completed requests yet.</div>';
  if(el('needsCurrentSummary'))el('needsCurrentSummary').textContent=`${current.length} current ${current.length===1?'request':'requests'} needing attention.`;
  if(el('needsHistorySummary'))el('needsHistorySummary').textContent=`${history.length} completed ${history.length===1?'request':'requests'}.`;
  if(editNeedId){const edited=data.needs.find(n=>n.id===editNeedId);openRecordGroup(edited&&remainingNeed(edited)===0?'needsHistorySection':'needsCurrentSection')}
}
function homeCharitySummaries(){
  const inventory=invMap(),remaining=requestedNeedsMap();
  const names=unique([
    ...data.charities,
    ...Object.keys(inventory).map(key=>key.slice(0,key.lastIndexOf('|'))),
    ...Object.keys(remaining).map(key=>key.slice(0,key.lastIndexOf('|')))
  ]).sort((a,b)=>a.localeCompare(b));
  return names.map(charity=>{
    const prefix=charity+'|';
    const keys=unique([...Object.keys(inventory),...Object.keys(remaining)]).filter(key=>key.startsWith(prefix));
    const onHand=keys.reduce((sum,key)=>sum+Number(inventory[key]||0),0);
    const requested=keys.reduce((sum,key)=>sum+Number(remaining[key]||0),0);
    const toComplete=keys.reduce((sum,key)=>sum+Math.max(0,Number(remaining[key]||0)-Number(inventory[key]||0)),0);
    return{charity,onHand,requested,toComplete};
  });
}
function renderHomeCharityBreakdown(){
  const box=el('homeCharityBreakdown');if(!box)return;
  const rows=homeCharitySummaries();
  box.innerHTML=rows.length?rows.map(row=>{
    const state=row.toComplete>0?'has-shortage':row.onHand>row.requested?'has-surplus':'balanced';
    return`<button type="button" class="home-charity-card ${state}" data-charity="${esc(row.charity)}" onclick="openHomeCharity(this.dataset.charity)"><div class="home-charity-heading"><strong>${esc(row.charity)}</strong><span>View details ›</span></div><div class="home-charity-metrics"><div><b>${row.onHand}</b><span>${esc(data.homeStorageLabel)}</span></div><div><b>${row.requested}</b><span>${esc(data.homeNeededLabel)}</span></div><div><b class="${row.toComplete?'negative':'positive'}">${row.toComplete}</b><span>${esc(data.homeDifferenceLabel)}</span></div></div></button>`;
  }).join(''):'<div class="empty">No charities have been entered yet.</div>';
}
function openHomeCharity(charity){
  const filter=el('calendarCharity');if(filter)filter.value=charity;
  showView('needs');
  if(filter){filter.value=charity;renderNeedsCalendar()}
}
function renderHomeSummaryReport(){
  const target=el('homeSummaryReport');if(!target)return;
  const rows=homeCharitySummaries(),onHand=totalOnHand(),requested=totalNeeded(),toComplete=quiltsToCompleteTotal();
  const generated=new Date().toLocaleString();
  const body=rows.length?rows.map(row=>`<tr><td>${esc(row.charity)}</td><td>${row.onHand}</td><td>${row.requested}</td><td><span class="difference-value ${row.toComplete?'negative':'positive'}">${row.toComplete}</span></td></tr>`).join(''):`<tr><td colspan="4">No charities have been entered.</td></tr>`;
  target.innerHTML=`<h1>${esc(data.appName)}</h1><div class="summary-meta">${esc(data.orgName)} · ${esc(data.homeAtAGlance)} Summary · Report generated ${esc(generated)}</div><div class="summary-metrics"><div class="summary-metric"><b>${onHand}</b><span>${esc(data.homeStorageLabel)}</span></div><div class="summary-metric"><b>${requested}</b><span>${esc(data.homeNeededLabel)}</span></div><div class="summary-metric"><b class="${toComplete?'negative':'positive'}">${toComplete}</b><span>${esc(data.homeDifferenceLabel)}</span></div></div><table><colgroup><col style="width:40%"><col style="width:18%"><col style="width:20%"><col style="width:22%"></colgroup><thead><tr><th>Charity</th><th>${esc(data.homeStorageLabel)}</th><th>${esc(data.homeNeededLabel)}</th><th>${esc(data.homeDifferenceLabel)}</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td>Grand Total</td><td>${onHand}</td><td>${requested}</td><td><span class="difference-value ${toComplete?'negative':'positive'}">${toComplete}</span></td></tr></tfoot></table><div class="print-copyright">${esc(COPYRIGHT_TEXT)} Personal and authorized guild use only.</div>`;
}
function renderHome(){
  const toComplete=quiltsToCompleteTotal();
  el('homeOnHand').textContent=totalOnHand();
  el('homeNeeded').textContent=totalNeeded();
  const differenceBox=el('homeDifference'),differenceStatus=el('homeDifferenceStatus');
  differenceBox.textContent=String(toComplete);
  differenceBox.className=toComplete?'negative':'positive';
  if(differenceStatus){
    differenceStatus.textContent=toComplete?'Still to Make':'All Requests Covered';
    differenceStatus.className=`difference-status ${toComplete?'negative':'positive'}`;
  }
  renderHomeYearStatistics();renderHomeCharityBreakdown();renderHomeCalendar();renderHomeSummaryReport();updateSaveStatus();
}
function inventoryGroups(){const inventory=invMap();return[...data.charities].sort((a,b)=>a.localeCompare(b)).map(c=>{const sizes=data.sizes.map(s=>({s,n:inventory[c+'|'+s]||0})).filter(x=>x.n!==0).sort((a,b)=>a.s.localeCompare(b.s));return{charity:c,sizes,total:sizes.reduce((sum,x)=>sum+x.n,0)}})}
function requestedNeedsMap(){
  const m={};
  upcoming().forEach(n=>{const key=n.charity+'|'+n.size;m[key]=(m[key]||0)+remainingNeed(n)});
  return m;
}
function reportComparisonGroups(){
  const inventory=invMap(),requested=requestedNeedsMap();
  const charities=unique([...data.charities,...Object.keys(inventory).map(k=>k.slice(0,k.lastIndexOf('|'))),...Object.keys(requested).map(k=>k.slice(0,k.lastIndexOf('|')))]).sort((a,b)=>a.localeCompare(b));
  return charities.map(charity=>{
    const prefix=charity+'|';
    const sizes=unique([...data.sizes,...Object.keys(inventory).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)),...Object.keys(requested).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length))])
      .map(size=>{const key=charity+'|'+size,onHand=Number(inventory[key]||0),requestedNeeds=Number(requested[key]||0),toComplete=Math.max(0,requestedNeeds-onHand);return{size,onHand,requestedNeeds,toComplete}})
      .filter(row=>row.onHand!==0||row.requestedNeeds!==0)
      .sort((a,b)=>a.size.localeCompare(b.size));
    if(!sizes.length)sizes.push({size:'',onHand:0,requestedNeeds:0,toComplete:0,empty:true});
    const totals=sizes.reduce((out,row)=>({onHand:out.onHand+row.onHand,requestedNeeds:out.requestedNeeds+row.requestedNeeds,toComplete:out.toComplete+row.toComplete}),{onHand:0,requestedNeeds:0,toComplete:0});
    return{charity,sizes,...totals};
  });
}
function signedDifference(n){return n>0?`+${n}`:String(n)}
function differenceClass(n){return n>0?'positive':n<0?'negative':''}
function reportComparisonRows(){
  const rows=[];
  reportComparisonGroups().forEach(group=>{
    group.sizes.forEach(row=>rows.push({type:'detail',charity:group.charity,size:row.empty?'None in storage':row.size,requestedNeeds:row.requestedNeeds,onHand:row.onHand,toComplete:row.toComplete,empty:!!row.empty}));
    rows.push({type:'subtotal',charity:`Total for ${group.charity}`,size:'',requestedNeeds:group.requestedNeeds,onHand:group.onHand,toComplete:group.toComplete});
  });
  rows.push({type:'grand',charity:'Grand Total',size:'',requestedNeeds:totalNeeded(),onHand:totalOnHand(),toComplete:quiltsToCompleteTotal()});
  return rows;
}
function reportInventoryHTML(){
  const rows=reportComparisonRows();if(!rows.length)return'<div class="empty">No charities available.</div>';
  const body=rows.filter(row=>row.type!=='grand').map(row=>{
    const isTotal=row.type==='subtotal';
    const rowClass=isTotal?' class="subtotal-row"':'';
    const charityCell=isTotal?esc(row.charity):esc(row.charity);
    const sizeCell=isTotal?'':(row.empty?'<span class="small">None in storage</span>':esc(row.size));
    const onHandCell=isTotal?`<b class="on-hand-value">${row.onHand}</b>`:String(row.onHand);
    const requestedCell=isTotal?`<b>${row.requestedNeeds}</b>`:String(row.requestedNeeds);
    const differenceCell=isTotal
      ?`<b><span class="difference-value ${row.toComplete?'negative':'positive'}">${row.toComplete}</span></b>`
      :`<span class="difference-value ${row.toComplete?'negative':'positive'}">${row.toComplete}</span>`;
    return`<tr${rowClass}><td>${charityCell}</td><td>${sizeCell}</td><td>${onHandCell}</td><td>${requestedCell}</td><td>${differenceCell}</td></tr>`;
  }).join('');
  const grand=rows.find(row=>row.type==='grand');
  return`<table class="report-summary-table"><colgroup><col class="col-charity"><col class="col-size"><col class="col-onhand"><col class="col-requested"><col class="col-difference"></colgroup><thead><tr><th>Charity</th><th>Size</th><th>${esc(data.homeStorageLabel)}</th><th>${esc(data.homeNeededLabel)}</th><th>${esc(data.homeDifferenceLabel)}</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td>Grand Total</td><td></td><td><b class="on-hand-value">${grand.onHand}</b></td><td><b>${grand.requestedNeeds}</b></td><td><b><span class="difference-value ${grand.toComplete?'negative':'positive'}">${grand.toComplete}</span></b></td></tr></tfoot></table><div class="small">Charity totals allow inventory to be swapped between sizes. Individual size rows show the exact current assignments.</div>`;
}
function reportNeedsHTML(){
  const list=allocateNeedsForPlanning().filter(item=>item.n.month>=monthNow()&&item.remaining>0);
  return list.length?`<table><thead><tr><th>Month</th><th>Charity / Size</th><th>${esc(data.homeNeededLabel)}</th><th>Sent / ${esc(data.homeNeededLabel)}</th><th>Available / Short</th></tr></thead><tbody>${list.map(item=>{const n=item.n;return`<tr><td>${fmtMonth(n.month)}</td><td>${esc(n.charity)}<br><span class="small">${esc(n.size)}</span></td><td>${n.qty}</td><td>${item.fulfilled} sent<br><span class="small">${item.remaining} still needed</span></td><td>${item.available} available<br><span class="small ${item.shortage?'negative':''}">${item.shortage} short</span></td></tr>`}).join('')}</tbody></table>`:'<div class="empty">No upcoming quilts needed.</div>';
}
function distributedNeedsForReport(){
  return data.needs.filter(n=>fulfilledQty(n)>0).sort((a,b)=>String(b.fulfilledDate||'').localeCompare(String(a.fulfilledDate||''))||String(b.month||'').localeCompare(String(a.month||''))||a.charity.localeCompare(b.charity)||a.size.localeCompare(b.size));
}
function distributionReportStatus(n){const sent=fulfilledQty(n),requested=Math.max(1,Number(n.qty)||1);return sent>requested?`Distributed (${sent-requested} over request)`:remainingNeed(n)===0?'Distributed':'Partially Sent'}
function holdDistributionsForReport(){return data.transactions.filter(t=>t.sourceType==='HOLD_DISTRIBUTION').sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||a.charity.localeCompare(b.charity)||a.size.localeCompare(b.size))}
function reportDistributedHTML(){
  const list=distributedNeedsForReport();
  if(!list.length)return'<div class="empty">No distributed charity requests recorded yet.</div>';
  const needsTable=list.length?`<table><thead><tr><th>Date Distributed</th><th>Month Needed</th><th>Charity / Size</th><th>Original Request</th><th>Sent / ${esc(data.homeNeededLabel)}</th><th>Status</th><th class="no-print report-edit-column">Edit</th></tr></thead><tbody>${list.map(n=>`<tr><td>${n.fulfilledDate?fmtDate(n.fulfilledDate):'<span class="small">Not entered</span>'}</td><td>${fmtMonth(n.month)}</td><td>${esc(n.charity)}<br><span class="small">${esc(n.size)}</span></td><td>${n.qty}</td><td>${fulfilledQty(n)} sent<br><span class="small">${remainingNeed(n)} ${esc(data.homeNeededLabel.toLocaleLowerCase())}</span></td><td><b>${distributionReportStatus(n)}</b></td><td class="no-print report-edit-column"><button type="button" class="report-edit-date-button" onclick="openReportDistributionEditor('${esc(n.id)}')">Edit Date</button></td></tr>`).join('')}</tbody></table>`:'';
  return needsTable;
}
function compactDistributedHTML(limit=6){
  const needRows=distributedNeedsForReport().map(n=>({date:n.fulfilledDate||'',charity:n.charity,size:n.size,qty:fulfilledQty(n),left:remainingNeed(n),deferred:false}));
  const deferredRows=holdDistributionsForReport().map(t=>({date:t.date||'',charity:t.charity,size:t.size,qty:Math.max(0,Number(t.qty)||0),left:0,deferred:true}));
  const combined=[...needRows,...deferredRows].sort((a,b)=>String(b.date).localeCompare(String(a.date))||a.charity.localeCompare(b.charity));
  const list=combined.slice(0,limit);if(!list.length)return'<div class="print-note">No distributed quilts recorded.</div>';
  return`<table><thead><tr><th>Date Distributed</th><th>Charity / Size</th><th>Sent</th></tr></thead><tbody>${list.map(row=>`<tr><td>${row.date?fmtDate(row.date):'—'}</td><td>${esc(row.charity)}<br>${esc(row.size)}</td><td>${row.qty}${row.deferred?'<br><span class="small">From On Hold / Storage</span>':row.left?`<br><span class="small">${row.left} left</span>`:''}</td></tr>`).join('')}</tbody></table>${combined.length>list.length?`<div class="print-note">Showing ${list.length} of ${combined.length} distribution records.</div>`:''}`;
}
function compactAdjustmentsHTML(){const list=data.transactions.filter(t=>t.type==='ADJUST').sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8);if(!list.length)return'<div class="print-note">No adjusted transactions.</div>';return`<table><thead><tr><th>Change Date</th><th>Charity / Size</th><th>Change</th></tr></thead><tbody>${list.map(t=>`<tr><td>${fmtDate(t.date)}</td><td>${esc(t.charity)}<br>${esc(t.size)}</td><td>${value(t)>0?'+':''}${value(t)}</td></tr>`).join('')}</tbody></table>${data.transactions.filter(t=>t.type==='ADJUST').length>list.length?`<div class="print-note">Showing the ${list.length} most recent adjustments.</div>`:''}`}
function renderMeetingReport(){
  const generated=new Date().toLocaleString(),toComplete=quiltsToCompleteTotal(),completionStatus=toComplete?'Still to Make':'All Requests Covered';
  const stats=yearlyStatistics(selectedStatisticsYear());
  el('meetingReport').innerHTML=`<h1>${esc(data.appName)}</h1><div class="print-meta">${esc(data.orgName)} · ${esc(effectiveReportTitle())} · Report generated ${esc(generated)}</div><div class="print-metrics"><div class="print-metric"><b>${totalOnHand()}</b>${esc(data.homeStorageLabel)}</div><div class="print-metric"><b>${totalNeeded()}</b>${esc(data.homeNeededLabel)}</div><div class="print-metric"><b class="${toComplete?'negative':'positive'}">${toComplete}</b>${esc(data.homeDifferenceLabel)} · ${completionStatus}</div></div><h2>${stats.year} Yearly Statistics</h2><div class="print-note">Made ${stats.made} · Distributed ${stats.distributed} · Net change ${signedDifference(stats.netChange)} · Current inventory ${stats.currentInventory} · Charities served ${stats.charitiesServed} · Lifetime distributed ${stats.lifetimeDistributed}</div><h2>${esc(data.homeStorageLabel)} and ${esc(data.homeNeededLabel)}</h2>${reportInventoryHTML()}<div class="print-columns"><div><h2>${esc(data.homeNeededLabel)}</h2>${reportNeedsHTML()}</div><div><h2>${esc(data.itemName)} Distributed</h2>${compactDistributedHTML()}<h2>Recent Adjustments</h2>${compactAdjustmentsHTML()}</div></div><div class="print-copyright">${esc(COPYRIGHT_TEXT)} Personal and authorized guild use only.</div>`;
}
function renderReports(){
  const statsYear=fillStatisticsYearSelect(),stats=yearlyStatistics(statsYear);
  const toComplete=quiltsToCompleteTotal(),completionStatus=toComplete?'Still to Make':'All Requests Covered';
  el('reportHeading').textContent=effectiveReportTitle();el('reportDate').textContent=`${data.orgName} · Report generated ${new Date().toLocaleString()} · Activity dates use the selected date of the actual change`;el('reportOnHand').textContent=totalOnHand();el('reportNeeded').textContent=totalNeeded();el('reportShortage').textContent=toComplete;
  if(el('reportStorageLabel'))el('reportStorageLabel').textContent=data.homeStorageLabel;if(el('reportNeededLabel'))el('reportNeededLabel').textContent=data.homeNeededLabel;if(el('reportDifferenceLabel'))el('reportDifferenceLabel').textContent=data.homeDifferenceLabel;if(el('reportDifferenceStatus')){el('reportDifferenceStatus').textContent=completionStatus;el('reportDifferenceStatus').className=`metric-status-line difference-status ${toComplete?'negative':'positive'}`}
  if(el('reportInventoryHeading'))el('reportInventoryHeading').textContent=`${data.homeStorageLabel} and ${data.homeNeededLabel}`;if(el('reportNeedsHeading'))el('reportNeedsHeading').textContent=data.homeNeededLabel;if(el('reportDistributedHeading'))el('reportDistributedHeading').textContent=`${data.itemName} Distributed`;
  if(el('reportYearlyStats'))el('reportYearlyStats').innerHTML=yearlyStatisticsHTML(stats);
  el('reportInventory').innerHTML=reportInventoryHTML();el('reportNeeds').innerHTML=reportNeedsHTML();el('reportDistributed').innerHTML=reportDistributedHTML();
  const a=data.transactions.filter(t=>t.type==='ADJUST').sort((x,y)=>y.date.localeCompare(x.date));
  el('reportAdjustments').innerHTML=a.length?a.map(x=>`<div class="item report-shaded-item"><div class="head"><div><div class="title">${value(x)>0?'+':''}${value(x)} ${esc(x.size)}</div><div class="meta">${esc(x.charity)} · Change date ${fmtDate(x.date)}${x.note?' · '+esc(x.note):''}</div></div><span class="flag">Adjusted</span></div></div>`).join(''):'<div class="empty">No adjusted transactions.</div>';
  renderMeetingReport();
}
function feedbackTypeChanged(){
  const type=el('feedbackType')?.value||'Bug Report',bug=type==='Bug Report';
  if(el('feedbackDetailsLabel'))el('feedbackDetailsLabel').textContent=bug?'What happened?':'What should change?';
  if(el('feedbackExpectedLabel'))el('feedbackExpectedLabel').textContent=bug?'What did you expect?':'Why would this help?';
  if(el('feedbackStepsLabel'))el('feedbackStepsLabel').textContent=bug?'Steps to reproduce':'Suggested workflow';
}
function feedbackFormValues(){
  return{
    type:String(el('feedbackType')?.value||'Bug Report'),screen:String(el('feedbackScreen')?.value||'Other'),priority:String(el('feedbackPriority')?.value||'Normal'),
    summary:String(el('feedbackSummary')?.value||'').trim(),details:String(el('feedbackDetails')?.value||'').trim(),expected:String(el('feedbackExpected')?.value||'').trim(),steps:String(el('feedbackSteps')?.value||'').trim()
  };
}
function currentViewName(){const id=document.querySelector('.view.active')?.id||'unknown';return({home:data.navHomeLabel,inventory:data.navInventoryLabel,needs:data.navNeedsLabel,reports:data.navReportsLabel,settings:data.navSettingsLabel})[id]||id}
function buildFeedbackRequest(){
  const f=feedbackFormValues();
  if(!f.summary||!f.details){notice('feedbackNotice','Please enter a short summary and the main details.');return''}
  const created=new Date().toLocaleString(),user=currentUserEmail(),device=String(navigator.userAgent||navigator.platform||'Unknown device');
  return[
    'LOVE QUILTS MANAGER — '+f.type.toUpperCase(),
    '',
    `Summary: ${f.summary}`,
    `Screen: ${f.screen}`,
    `Priority: ${f.priority}`,
    `App version: ${VERSION}`,
    `Created: ${created}`,
    `Signed in as: ${user}`,
    `Current app view: ${currentViewName()}`,
    `Device / browser: ${device}`,
    '',
    f.type==='Bug Report'?'WHAT HAPPENED':'REQUESTED CHANGE',
    f.details,
    '',
    f.type==='Bug Report'?'EXPECTED RESULT':'WHY THIS WOULD HELP',
    f.expected||'Not entered',
    '',
    f.type==='Bug Report'?'STEPS TO REPRODUCE':'SUGGESTED WORKFLOW',
    f.steps||'Not entered'
  ].join('\n');
}
async function copyFeedbackRequest(){
  const text=buildFeedbackRequest();if(!text)return;
  try{
    if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
    else{const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';document.body.appendChild(area);area.select();document.execCommand('copy');area.remove()}
    notice('feedbackNotice','Bug report or change request copied.',true);
  }catch(error){console.error('Feedback copy failed',error);notice('feedbackNotice','Could not copy the request. Use Download Request instead.')}
}
function downloadFeedbackRequest(){
  const text=buildFeedbackRequest();if(!text)return;
  const f=feedbackFormValues(),name=`Love_Quilts_${filePart(f.type)}_${today()}.txt`;
  downloadBlob(name,new Blob([text],{type:'text/plain;charset=utf-8'}));notice('feedbackNotice','Request file downloaded.',true);
}
async function shareFeedbackRequest(){
  const text=buildFeedbackRequest();if(!text)return;
  const f=feedbackFormValues(),title=`Love Quilts Manager ${f.type}: ${f.summary}`;
  try{
    if(navigator.share){await navigator.share({title,text});notice('feedbackNotice','Share sheet opened.',true)}
    else await copyFeedbackRequest();
  }catch(error){if(error?.name!=='AbortError'){console.error('Feedback share failed',error);notice('feedbackNotice','Could not open sharing. The request can still be copied or downloaded.')}}
}
function clearFeedbackForm(){
  if(el('feedbackType'))el('feedbackType').value='Bug Report';if(el('feedbackScreen'))el('feedbackScreen').value=currentViewName()==='Settings'?'Settings':'Other';if(el('feedbackPriority'))el('feedbackPriority').value='Normal';
  ['feedbackSummary','feedbackDetails','feedbackExpected','feedbackSteps'].forEach(id=>{if(el(id))el(id).value=''});feedbackTypeChanged();notice('feedbackNotice','Form cleared.',true);
}
function collectAppCheckIssues(){
  const issues=[];
  [['inventory activity',data.transactions],['charity request',data.needs],['deferred record',data.holds||[]]].forEach(([label,records])=>{
    const seen=new Set();records.forEach(record=>{const id=String(record.id||'');if(!id)issues.push(`A saved ${label} is missing its identification number.`);else if(seen.has(id))issues.push(`Duplicate ${label} identification found: ${id}.`);else seen.add(id)});
  });
  data.transactions.forEach(t=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(t.date||'')))issues.push(`Inventory activity for ${t.charity} — ${t.size} has an invalid activity date.`);
    if(!Number.isFinite(Number(t.qty))||Number(t.qty)<=0)issues.push(`Inventory activity for ${t.charity} — ${t.size} has an invalid quantity.`);
    if(t.sourceNeedId&&!data.needs.some(n=>n.id===t.sourceNeedId))issues.push(`A linked inventory activity for ${t.charity} — ${t.size} no longer has its charity request.`);
  });
  data.needs.forEach(n=>{
    const sent=fulfilledQty(n),linked=data.transactions.filter(t=>t.sourceNeedId===n.id&&isLinkedNeedDistributionTransaction(t));
    if(!/^\d{4}-\d{2}$/.test(String(n.month||'')))issues.push(`The charity request for ${n.charity} — ${n.size} has an invalid month.`);
    if(!Number.isFinite(Number(n.qty))||Number(n.qty)<1)issues.push(`The charity request for ${n.charity} — ${n.size} has an invalid requested quantity.`);
    if(sent>0&&!/^\d{4}-\d{2}-\d{2}$/.test(String(n.fulfilledDate||'')))issues.push(`The distribution for ${n.charity} — ${n.size} is missing a valid Date Distributed.`);
    if(Math.max(0,Number(n.autoOutQty||0))>sent)issues.push(`The linked inventory quantity is greater than the distributed quantity for ${n.charity} — ${n.size}.`);
    linked.forEach(t=>{if(n.fulfilledDate&&t.date!==n.fulfilledDate)issues.push(`A linked inventory date does not match Date Distributed for ${n.charity} — ${n.size}.`)})
  });
  Object.entries(invMap()).forEach(([key,count])=>{if(Number(count)<0)issues.push(`Negative inventory found for ${key.replace('|',' — ')} (${count}).`)});
  return unique(issues);
}
function runAppCheck(){
  const issues=collectAppCheckIssues(),box=el('appCheckResults');if(!box)return;
  if(!issues.length){box.innerHTML='<div class="app-check-good"><b>✓ No common data problems found.</b><span>Inventory links, quantities, and activity dates passed the check.</span></div>';return}
  box.innerHTML=`<div class="app-check-warning"><b>${issues.length} possible ${issues.length===1?'problem':'problems'} found</b><span>This check does not change any records.</span></div><ol>${issues.map(issue=>`<li>${esc(issue)}</li>`).join('')}</ol>`;
}

function sameName(a,b){return String(a||'').trim().toLocaleLowerCase()===String(b||'').trim().toLocaleLowerCase()}
function renameImpactSummary(kind,name){
  if(kind==='charity'){
    const tx=data.transactions.filter(t=>t.charity===name),needs=data.needs.filter(n=>n.charity===name),holds=(data.holds||[]).filter(h=>h.charity===name);
    const inventory=Object.entries(invMap()).filter(([key])=>key.startsWith(name+'|')).reduce((sum,[,amount])=>sum+Number(amount||0),0);
    return{transactions:tx.length,needs:needs.length,holds:holds.length,inventory};
  }
  const tx=data.transactions.filter(t=>t.size===name),needs=data.needs.filter(n=>n.size===name),holds=(data.holds||[]).filter(h=>h.size===name);
  const inventory=Object.entries(invMap()).filter(([key])=>key.endsWith('|'+name)).reduce((sum,[,amount])=>sum+Number(amount||0),0);
  return{transactions:tx.length,needs:needs.length,holds:holds.length,inventory};
}
function renameCharity(){
  const oldName=String(el('renameCharitySelect')?.value||'').trim(),newName=String(el('renameCharityName')?.value||'').trim();
  if(!oldName)return notice('listNotice','Select the charity to rename.');
  if(!newName)return notice('listNotice','Enter the new charity name.');
  if(oldName===newName)return notice('listNotice','The charity name is already exactly the same. No change is needed.',true);
  const duplicate=data.charities.find(name=>name!==oldName&&sameName(name,newName));
  if(duplicate)return notice('listNotice',`A charity named “${duplicate}” already exists.`);
  const impact=renameImpactSummary('charity',oldName),metrics=homeMetricsFromMaps(invMap(),requestedNeedsMap());
  const summary=[
    homeReviewBubbles(metrics),
    '<div class="entry-review-details-heading">Charity name change</div>',
    reviewLine('Current name',oldName),reviewLine('New name',newName),
    reviewLine('Inventory transactions kept',String(impact.transactions)),reviewLine('Charity needs kept',String(impact.needs)),
    reviewLine('Current quilts in storage kept',String(impact.inventory)),impact.holds?reviewLine('Preserved deferred records kept',String(impact.holds)):'',
    '<div class="entry-review-note">Only the displayed charity name will change. All quantities, dates, needs, distributions, and totals will stay connected and unchanged.</div>'
  ].join('');
  openEntryReview('Review Charity Rename',summary,'Rename Charity',()=>{
    if(!data.charities.includes(oldName)){notice('listNotice','That charity is no longer available. It may have changed on another device.');return}
    const conflict=data.charities.find(name=>name!==oldName&&sameName(name,newName));if(conflict){notice('listNotice',`A charity named “${conflict}” now exists. Nothing was renamed.`);return}
    createRecoverySnapshot('Before renaming a charity');
    data.charities=unique(data.charities.map(name=>name===oldName?newName:name));
    if(data.charitySizes&&Object.prototype.hasOwnProperty.call(data.charitySizes,oldName)){data.charitySizes[newName]=data.charitySizes[oldName];delete data.charitySizes[oldName]}
    data.transactions.forEach(t=>{if(t.charity===oldName)t.charity=newName});
    data.needs.forEach(n=>{if(n.charity===oldName)n.charity=newName});
    (data.holds||[]).forEach(h=>{if(h.charity===oldName)h.charity=newName});
    save(`Charity renamed from ${oldName} to ${newName}`);if(el('renameCharityName'))el('renameCharityName').value='';renderAll();notice('listNotice',`Charity renamed to “${newName}.” All existing numbers were kept.`,true);
  });
}
function renameSize(){
  const oldName=String(el('renameSizeSelect')?.value||'').trim(),newName=String(el('renameSizeName')?.value||'').trim();
  if(!oldName)return notice('listNotice','Select the quilt size to rename.');
  if(!newName)return notice('listNotice','Enter the new quilt size name.');
  if(oldName===newName)return notice('listNotice','The quilt size name is already exactly the same. No change is needed.',true);
  const duplicate=data.sizes.find(name=>name!==oldName&&sameName(name,newName));
  if(duplicate)return notice('listNotice',`A quilt size named “${duplicate}” already exists.`);
  const impact=renameImpactSummary('size',oldName),metrics=homeMetricsFromMaps(invMap(),requestedNeedsMap());
  const summary=[
    homeReviewBubbles(metrics),
    '<div class="entry-review-details-heading">Quilt size name change</div>',
    reviewLine('Current size name',oldName),reviewLine('New size name',newName),
    reviewLine('Inventory transactions kept',String(impact.transactions)),reviewLine('Charity needs kept',String(impact.needs)),
    reviewLine('Current quilts in storage kept',String(impact.inventory)),impact.holds?reviewLine('Preserved deferred records kept',String(impact.holds)):'',
    '<div class="entry-review-note">Only the displayed quilt-size name will change. All quantities, dates, needs, distributions, and totals will stay connected and unchanged.</div>'
  ].join('');
  openEntryReview('Review Quilt Size Rename',summary,'Rename Quilt Size',()=>{
    if(!data.sizes.includes(oldName)){notice('listNotice','That quilt size is no longer available. It may have changed on another device.');return}
    const conflict=data.sizes.find(name=>name!==oldName&&sameName(name,newName));if(conflict){notice('listNotice',`A quilt size named “${conflict}” now exists. Nothing was renamed.`);return}
    createRecoverySnapshot('Before renaming a quilt size');
    data.sizes=unique(data.sizes.map(name=>name===oldName?newName:name));
    Object.keys(data.charitySizes||{}).forEach(charity=>{data.charitySizes[charity]=unique((data.charitySizes[charity]||[]).map(name=>name===oldName?newName:name))});
    data.transactions.forEach(t=>{if(t.size===oldName)t.size=newName});
    data.needs.forEach(n=>{if(n.size===oldName)n.size=newName});
    (data.holds||[]).forEach(h=>{if(h.size===oldName)h.size=newName});
    save(`Quilt size renamed from ${oldName} to ${newName}`);if(el('renameSizeName'))el('renameSizeName').value='';renderAll();notice('listNotice',`Quilt size renamed to “${newName}.” All existing numbers were kept.`,true);
  });
}
function addCharity(){const n=el('newCharity').value.trim();if(!n)return;if(data.charities.some(x=>x.toLocaleLowerCase()===n.toLocaleLowerCase()))return alert('That charity is already in the list.');data.charities.push(n);el('newCharity').value='';save('Charity added');renderAll()}
function removeCharity(){
  const n=el('deleteCharity').value;if(!n)return;if(data.transactions.some(t=>t.charity===n)||data.needs.some(x=>x.charity===n)||(data.holds||[]).some(h=>h.charity===n))return alert('This charity is being used in inventory, needs, or preserved deferred records. Remove those entries first.');
  if(confirm(`Delete the charity “${n}”?\n\nThis removes it from the choices. A recovery copy will be kept.`)){createRecoverySnapshot('Before deleting a charity');data.charities=data.charities.filter(x=>x!==n);if(data.charitySizes)delete data.charitySizes[n];save('Charity deleted');renderAll()}
}
function addSize(){const n=el('newSize').value.trim();if(!n)return;if(data.sizes.some(x=>x.toLocaleLowerCase()===n.toLocaleLowerCase()))return alert('That size is already in the list.');data.sizes.push(n);el('newSize').value='';save('Quilt size added');renderAll()}
function removeSize(){
  const n=el('deleteSize').value;if(!n)return;if(data.transactions.some(t=>t.size===n)||data.needs.some(x=>x.size===n)||(data.holds||[]).some(h=>h.size===n))return alert('This size is being used in inventory, needs, or preserved deferred records. Remove those entries first.');
  if(confirm(`Delete the size “${n}”?\n\nThis removes it from the choices. A recovery copy will be kept.`)){createRecoverySnapshot('Before deleting a quilt size');data.sizes=data.sizes.filter(x=>x!==n);Object.keys(data.charitySizes||{}).forEach(charity=>{data.charitySizes[charity]=(data.charitySizes[charity]||[]).filter(size=>size!==n)});save('Quilt size deleted');renderAll()}
}
function downloadBlob(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1500)}
function download(name,text,type){downloadBlob(name,new Blob([text],{type}))}
function exportBackup(){download(`${filePart(data.itemName)}_Backup_${today()}.json`,JSON.stringify(data,null,2),'application/json');notice('settingsNotice','Backup file created.',true)}
function importBackup(e){
  const f=e.target.files[0];if(!f)return;const r=new FileReader();
  r.onload=()=>{const d=parse(r.result);if(!d||!Array.isArray(d.transactions)||!Array.isArray(d.charities)){notice('settingsNotice',`That is not a valid ${data.appName} backup.`);e.target.value='';return}
    const imported=normalizeData(d),dates=imported.transactions.map(t=>t.date).filter(Boolean).sort(),range=dates.length?`${fmtDate(dates[0])} through ${fmtDate(dates[dates.length-1])}`:'No transaction dates';
    createRecoverySnapshot(`Automatic backup before restoring ${f.name}`,data,true);
    const answer=prompt(`RESTORE SHARED BACKUP\n\nFile: ${f.name}\nTransactions: ${imported.transactions.length}\nQuilts needed: ${imported.needs.length}\nDate range: ${range}\n\nThis will replace the shared information on every synced device. The current data has already been saved as a recovery copy on this device.\n\nType RESTORE SHARED DATA to continue:`);
    if(answer==='RESTORE SHARED DATA'){
      data=imported;save(`Shared backup restored: ${f.name}`);renderAll();notice('settingsNotice','Shared backup restored and queued to sync.',true)
    }else notice('settingsNotice','Restore canceled. Current shared data was not changed.');
    e.target.value='';};r.readAsText(f);
}
function exportCSV(){const rows=[['Activity Date','Activity','Charity','Size','Activity Quantity','Inventory Change','Note','Source','Entered By','Entered At','Last Edited By','Last Edited At']];data.transactions.forEach(t=>rows.push([t.date,transactionLabel(t),t.charity,t.size,activityValue(t),value(t),t.note||'',t.sourceType||'',t.createdBy||'',t.createdAt||'',t.updatedBy||'',t.updatedAt||'']));const csv=rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');download(`${filePart(data.itemName)}_Transactions_${today()}.csv`,csv,'text/csv')}

function renderRecoveryList(){
  const box=el('recoveryList');if(!box)return;const list=getRecovery().slice(0,10);
  box.innerHTML=list.length?list.map(s=>`<div class="recovery-item"><div><b>${esc(s.reason||'Recovery copy')}</b><div class="meta">${esc(fmtDateTime(s.createdAt))} · ${Number(s.data?.transactions?.length||0)} transactions · ${Number(s.data?.needs?.length||0)} needs</div></div><button onclick="restoreRecovery('${s.id}')">Restore</button></div>`).join(''):'<div class="empty">No recovery copies yet.</div>';
}
function restoreRecovery(id){
  const snap=getRecovery().find(s=>s.id===id);if(!snap)return alert('That recovery copy is no longer available.');
  if(confirm(`Restore this version?\n\n${snap.reason}\n${fmtDateTime(snap.createdAt)}\n\nThe current data will be saved as another recovery copy first.`)){
    createRecoverySnapshot('Before restoring a previous version');data=normalizeData(snap.data);save(`Restored: ${snap.reason}`);renderAll();notice('settingsNotice','Previous version restored.',true)
  }
}
function clearRecoveryHistory(){if(confirm('Delete all local recovery copies?\n\nThis does not delete the current inventory, needs, settings, or exported backup files.')){localStorage.removeItem(RECOVERY_KEY);renderRecoveryList();notice('settingsNotice','Recovery history cleared.',true)}}

function clearInventoryCounts(){
  if(!data.transactions.length&&!(data.holds||[]).length)return notice('dangerNotice','Inventory counts are already empty.');
  if(confirm(`Clear all inventory counts?\n\nThis deletes ${data.transactions.length} transaction record(s). Quilts needed, names, charities, and sizes will be kept. Any deferred test records are cleared with the inventory history.\n\nA recovery copy will be created first.`)){
    createRecoverySnapshot('Before clearing inventory counts');data.transactions=[];data.holds=[];save('Inventory counts cleared');renderAll();notice('dangerNotice','Inventory counts were cleared. Quilts needed and settings were kept.',true)
  }
}
function startFreshForRealUse(){
  const answer=prompt(`START FRESH FOR REAL USE\n\nThis deletes all ${data.transactions.length} inventory transaction(s) and ${data.needs.length} charity request(s). Names, charities, and sizes will be kept.\n\nA recovery copy will be created first.\n\nType START FRESH to continue:`);
  if(answer!=='START FRESH')return notice('dangerNotice','Start Fresh canceled. Nothing was deleted.');
  createRecoverySnapshot('Before starting fresh for real use');data.transactions=[];data.needs=[];data.holds=[];save('Started fresh for real use');renderAll();notice('dangerNotice','All test numbers and needs were cleared. Names and lists were kept.',true);
}
function resetEntireApp(){
  const answer=prompt(`RESET ENTIRE APP\n\nThis deletes inventory, needs, custom names, charity/size changes, and Google backup settings.\n\nA local recovery copy will be created first.\n\nType RESET EVERYTHING to continue:`);
  if(answer!=='RESET EVERYTHING')return notice('dangerNotice','Entire-app reset canceled. Nothing was deleted.');
  createRecoverySnapshot('Before resetting the entire app');data=normalizeData({});cloud={url:'',code:'',enabled:false,lastSentAt:'',lastStatus:''};persistCloud();save('Entire app reset to defaults',{external:false});loadExternalFields();renderAll();notice('dangerNotice','The app was reset to its original defaults.',true);
}

function loadExternalFields(){
  if(el('externalBackupUrl'))el('externalBackupUrl').value=cloud.url;if(el('externalBackupCode'))el('externalBackupCode').value=cloud.code;
  if(el('externalBackupEnabled'))el('externalBackupEnabled').checked=cloud.enabled;updateSaveStatus();
}
function validExternalUrl(v){try{const u=new URL(v);return u.protocol==='https:'&&/script\.google\.com$/i.test(u.hostname)&&/\/macros\/s\//.test(u.pathname)}catch{return false}}
function saveExternalBackupSettings(){
  const url=el('externalBackupUrl').value.trim(),code=el('externalBackupCode').value.trim(),enabled=el('externalBackupEnabled').checked;
  if((url||enabled)&&!validExternalUrl(url))return notice('externalBackupNotice','Paste the deployed Google Apps Script web-app address ending in /exec.');
  if(enabled&&!code)return notice('externalBackupNotice','Enter the same backup code used in the Google script.');
  cloud.url=url;cloud.code=code;cloud.enabled=enabled;persistCloud();updateSaveStatus();notice('externalBackupNotice',enabled?'Automatic Google backup enabled.':'Backup settings saved. Automatic sending is off.',true);
  if(enabled)sendExternalBackup(true,'Backup connection saved');
}
function queueExternalBackup(reason){
  if(!cloud.enabled||!cloud.url||!cloud.code)return;externalReason=reason||'Automatic save';clearTimeout(externalTimer);externalTimer=setTimeout(()=>sendExternalBackup(false,externalReason),1800);
}
function syncNow(){
  if(typeof window.lqFirebaseForceSync==='function'){window.lqFirebaseForceSync();return}
  notice('firebaseSettingsNotice','Shared-device sync is still loading.');
}
async function sendExternalBackup(manual=false,reason='Manual backup'){
  if(!cloud.url||!cloud.code){if(manual)notice('externalBackupNotice','Save the Apps Script address and backup code first.');return false}
  if(!navigator.onLine){cloud.lastStatus='Waiting for internet';persistCloud();updateSaveStatus();if(manual)notice('externalBackupNotice','No internet connection. The local copy is still saved.');return false}
  const payload={backupCode:cloud.code,appName:data.appName,organization:data.orgName,version:VERSION,generatedAt:new Date().toISOString(),reason,summary:{onHand:totalOnHand(),upcomingNeeds:totalNeeded(),transactions:data.transactions.length,needs:data.needs.length},data};
  try{
    await fetch(cloud.url,{method:'POST',mode:'no-cors',cache:'no-store',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(payload),keepalive:true});
    cloud.lastSentAt=new Date().toISOString();cloud.lastStatus='Request sent';persistCloud();updateSaveStatus();if(manual)notice('externalBackupNotice','Backup request sent. Check the Love Quilts Backups folder in Google Drive.',true);return true;
  }catch(error){cloud.lastStatus='Send failed';persistCloud();updateSaveStatus();if(manual)notice('externalBackupNotice','The external backup could not be sent. The local copy is still safe.');return false}
}
function sendExternalBackupNow(){sendExternalBackup(true,'Manual backup')}
function updateSaveStatus(){
  const local=status.lastSavedAt?`Last saved ${fmtDateTime(status.lastSavedAt)}`:'Saved automatically on this device';
  const external=cloud.url?(cloud.lastSentAt?`Last backup request ${fmtDateTime(cloud.lastSentAt)}`:(cloud.enabled?'Connected; not sent yet':'Connected; automatic sending off')):'Not connected';
  const firebaseState=window.lqFirebaseState||{},firebase=firebaseState.message||'Checking shared-device sync';
  if(el('localSaveStatus'))el('localSaveStatus').textContent=local;
  if(el('externalSaveStatus'))el('externalSaveStatus').textContent=external;
  if(el('firebaseSaveStatus'))el('firebaseSaveStatus').textContent=firebase;
}
function pdfPlain(v){
  return String(v??'')
    .replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/…/g,'...').replace(/→/g,'->').replace(/·/g,'-')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7E]/g,'?');
}
function pdfEscape(v){return pdfPlain(v).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)')}
function pdfFit(v,max){const s=pdfPlain(v);return s.length<=max?s:s.slice(0,Math.max(0,max-3))+'...'}
function makeOnePagePDF(){
  const commands=[];
  const text=(x,y,value,size=8,bold=false,color='')=>{
    if(color)commands.push(`${color} rg`);
    commands.push(`BT /${bold?'F2':'F1'} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfEscape(value)}) Tj ET`);
    if(color)commands.push('0 0 0 rg');
  };
  const line=(x1,y1,x2,y2,w=.5)=>commands.push(`${w} w ${x1} ${y1} m ${x2} ${y2} l S`);
  const rect=(x,y,w,h)=>commands.push(`0.6 w ${x} ${y} ${w} ${h} re S`);
  const shade=(x,y,w,h)=>commands.push(`0.965 g ${x} ${y} ${w} ${h} re f 0 g`);
  const diffColor=n=>n>0?'0.18 0.49 0.29':n<0?'0.71 0.23 0.28':'';

  text(36,758,pdfFit(data.orgName.toUpperCase(),82),7.2,true);
  text(36,742,pdfFit(data.appName,68),16,true);
  text(36,728,pdfFit(effectiveReportTitle(),92),9.2,true);
  text(36,716,`Generated ${new Date().toLocaleString()} - Update ${VERSION}`,6.8,false);
  line(36,708,576,708,.8);

  const metricY=684,metricH=32,metricW=166;
  const toComplete=quiltsToCompleteTotal();
  [[36,data.homeStorageLabel,totalOnHand()],[223,data.homeNeededLabel,totalNeeded()],[410,data.homeDifferenceLabel,toComplete]].forEach(([x,label,num])=>{
    rect(x,metricY,metricW,metricH);text(x+8,metricY+18,String(num),14,true);
    pdfWrap(label,24).slice(0,2).forEach((part,i)=>text(x+42,metricY+21-i*9,pdfFit(part,24),6.8,true));
  });

  const stats=yearlyStatistics(selectedStatisticsYear());
  text(36,668,pdfFit(`${stats.year}: Projected Year-End Made ${stats.projectedYearEndMade} | Made ${stats.made} | Still to Make ${stats.stillToMake} | Storage Used ${stats.inventoryApplied}`,92),7.2,true);
  text(36,653,pdfFit(`${data.homeStorageLabel.toUpperCase()} AND ${data.homeNeededLabel.toUpperCase()}`,74),10,true);line(36,647,576,647,.7);
  const xCharity=36,xSize=180,xOnHand=365,xRequested=455,xDifference=525;
  let y=633;
  const drawSummaryHeader=(x,label,maxChars,size)=>pdfWrap(label.toUpperCase(),maxChars).slice(0,3).forEach((part,i)=>text(x,y+7-i*7,pdfFit(part,maxChars),size,true));
  text(xCharity,y,'CHARITY',7,true);text(xSize,y,'SIZE',7,true);drawSummaryHeader(xOnHand-9,data.homeStorageLabel,14,5.5);drawSummaryHeader(xRequested-8,data.homeNeededLabel,14,5.5);drawSummaryHeader(xDifference-15,data.homeDifferenceLabel,13,5.5);line(36,y-14,576,y-14,.5);y-=29;
  const allRows=reportComparisonRows(),maxSummaryRows=20,shownRows=allRows.slice(0,maxSummaryRows);
  shownRows.forEach((row,rowIndex)=>{
    const bold=row.type!=='detail';
    if(rowIndex%2===1)shade(36,y-4,540,12);
    if(row.type!=='detail')line(36,y+8,576,y+8,.35);
    text(xCharity,y,pdfFit(row.charity,row.type==='detail'?25:34),7.2,bold);
    if(row.type==='detail')text(xSize,y,pdfFit(row.size,28),7.2,false);
    text(xOnHand,y,String(row.onHand),7.2,bold);
    text(xRequested,y,String(row.requestedNeeds),7.2,bold);
    text(xDifference,y,String(row.toComplete),7.2,row.type!=='detail',row.toComplete?'0.71 0.23 0.28':'0.18 0.49 0.29');
    y-=12;
  });
  if(allRows.length>shownRows.length){text(36,y,`+ ${allRows.length-shownRows.length} summary rows not shown`,7,true);y-=12}
  line(36,y+5,576,y+5,.7);

  const lowerTop=y-14;
  text(36,lowerTop,pdfFit(data.homeNeededLabel.toUpperCase(),40),9,true);line(36,lowerTop-5,294,lowerTop-5,.6);
  text(318,lowerTop,'RECENT ACTIVITY',9,true);line(318,lowerTop-5,576,lowerTop-5,.6);

  const needsRows=[];
  const needs=allocateNeedsForPlanning().filter(item=>item.n.month>=monthNow()&&item.remaining>0);
  if(!needs.length)needsRows.push({text:'No upcoming quilts needed.',bold:false});
  needs.forEach(item=>{
    const n=item.n;
    needsRows.push({text:`${fmtMonthShort(n.month)} - ${n.charity}`,bold:true});
    needsRows.push({text:`  ${n.size} | Quilts Needed ${n.qty} | Still Needed ${item.remaining}`,bold:false});
    needsRows.push({text:`  Available ${item.available} | Short ${item.shortage}`,bold:false});
  });

  const activityRows=[];
  const distributed=distributedNeedsForReport(),heldDistributed=holdDistributionsForReport();
  activityRows.push({text:`DISTRIBUTION RECORDS: ${distributed.length+heldDistributed.length}`,bold:true});
  const recentDistributionRows=[
    ...distributed.map(n=>({date:n.fulfilledDate||'',charity:n.charity,size:n.size,qty:fulfilledQty(n),left:remainingNeed(n),deferred:false})),
    ...heldDistributed.map(t=>({date:t.date||'',charity:t.charity,size:t.size,qty:Math.max(0,Number(t.qty)||0),left:0,deferred:true}))
  ].sort((a,b)=>String(b.date).localeCompare(String(a.date))||a.charity.localeCompare(b.charity));
  recentDistributionRows.slice(0,6).forEach(row=>{
    activityRows.push({text:`${row.date?fmtDate(row.date):'Date not entered'} - ${row.charity}`,bold:true});
    activityRows.push({text:`  ${row.size} | Sent ${row.qty}${row.deferred?' | From On Hold / Storage':row.left?` | Still Needed ${row.left}`:''}`,bold:false});
  });
  if(recentDistributionRows.length>6)activityRows.push({text:`  + ${recentDistributionRows.length-6} earlier distribution records`,bold:false});
  const adjustments=data.transactions.filter(t=>t.type==='ADJUST').sort((a,b)=>b.date.localeCompare(a.date));
  activityRows.push({text:'',bold:false});
  activityRows.push({text:`ADJUSTMENTS ON RECORD: ${adjustments.length}`,bold:true});
  adjustments.slice(0,8).forEach(t=>activityRows.push({text:`${fmtDate(t.date)} - ${t.charity} / ${t.size}: ${value(t)>0?'+':''}${value(t)}`,bold:false}));
  if(adjustments.length>8)activityRows.push({text:`  + ${adjustments.length-8} earlier adjustments`,bold:false});

  const drawRows=(rows,x,maxChars)=>{
    const rowH=10,startY=lowerTop-18,maxRows=Math.max(1,Math.floor((startY-38)/rowH));
    rows.slice(0,maxRows).forEach((r,i)=>text(x,startY-i*rowH,pdfFit(r.text,maxChars),7.2,!!r.bold));
    if(rows.length>maxRows)text(x,startY-(maxRows-1)*rowH,pdfFit(`+ ${rows.length-maxRows+1} more rows not shown`,maxChars),7.2,true);
  };
  drawRows(needsRows,36,48);
  drawRows(activityRows,318,48);
  text(36,24,pdfFit(COPYRIGHT_PDF,82),6.2,false);
  text(36,14,'Personal and authorized guild use only.',6.2,false);
  text(500,14,`Update ${VERSION}`,6.2,false);

  const content=commands.join('\n')+'\n';
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    `<< /Length ${content.length} >>\nstream\n${content}endstream`
  ];
  let pdf='%PDF-1.4\n%1234\n';
  const offsets=[0];
  objects.forEach((obj,i)=>{offsets[i+1]=pdf.length;pdf+=`${i+1} 0 obj\n${obj}\nendobj\n`});
  const xref=pdf.length;
  pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  for(let i=1;i<=objects.length;i++)pdf+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;
  pdf+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes=new Uint8Array(pdf.length);
  for(let i=0;i<pdf.length;i++)bytes[i]=pdf.charCodeAt(i)&255;
  return bytes;
}
function pdfWrap(v,maxChars){
  const words=pdfPlain(v).trim().split(/\s+/).filter(Boolean),lines=[];
  let line='';
  words.forEach(word=>{
    if(word.length>maxChars){
      if(line){lines.push(line);line=''}
      for(let i=0;i<word.length;i+=maxChars)lines.push(word.slice(i,i+maxChars));
      return;
    }
    const next=line?`${line} ${word}`:word;
    if(next.length<=maxChars)line=next;
    else{if(line)lines.push(line);line=word}
  });
  if(line)lines.push(line);
  return lines.length?lines:[''];
}
function makeFullPDF(){
  const generated=new Date().toLocaleString();
  const pages=[];
  let page=null,currentSection='';
  const newPage=()=>{
    page={commands:[],y:704};pages.push(page);
    const text=(x,y,value,size=8,bold=false,color='')=>{if(color)page.commands.push(`${color} rg`);page.commands.push(`BT /${bold?'F2':'F1'} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfEscape(value)}) Tj ET`);if(color)page.commands.push('0 0 0 rg')};
    const line=(x1,y1,x2,y2,w=.5)=>page.commands.push(`${w} w ${x1} ${y1} m ${x2} ${y2} l S`);
    text(36,758,pdfFit(data.orgName.toUpperCase(),82),7.2,true);
    text(36,742,pdfFit(data.appName,68),16,true);
    text(36,728,pdfFit(effectiveReportTitle(),96),9.2,true);
    text(36,716,`Generated ${generated} - Update ${VERSION}`,6.8,false);
    line(36,708,576,708,.8);
    return page;
  };
  const text=(x,y,value,size=8,bold=false,color='')=>{if(color)page.commands.push(`${color} rg`);page.commands.push(`BT /${bold?'F2':'F1'} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfEscape(value)}) Tj ET`);if(color)page.commands.push('0 0 0 rg')};
  const line=(x1,y1,x2,y2,w=.5)=>page.commands.push(`${w} w ${x1} ${y1} m ${x2} ${y2} l S`);
  const rect=(x,y,w,h)=>page.commands.push(`0.6 w ${x} ${y} ${w} ${h} re S`);
  const shade=(x,y,w,h)=>page.commands.push(`0.965 g ${x} ${y} ${w} ${h} re f 0 g`);
  const sectionHeader=(label,continued=false)=>{
    const title=continued?`${label} (continued)`:label;
    text(36,page.y,title,11,true);line(36,page.y-6,576,page.y-6,.7);page.y-=22;
  };
  const ensure=(height)=>{
    if(page.y-height<48){newPage();if(currentSection)sectionHeader(currentSection,true)}
  };
  const addParagraph=(value,{size=8,bold=false,indent=0,after=4,lineHeight=null}={})=>{
    const lh=lineHeight||Math.max(10,size+3);
    const maxChars=Math.max(12,Math.floor((540-indent)/(size*.56)));
    const lines=pdfWrap(value,maxChars);
    ensure(lines.length*lh+after);
    lines.forEach((part,i)=>{text(36+indent,page.y-i*lh,part,size,bold)});
    page.y-=lines.length*lh+after;
  };
  const beginSection=label=>{
    currentSection=label;
    ensure(30);
    sectionHeader(label,false);
  };

  newPage();
  const metricY=656,metricH=36,metricW=166;
  const toComplete=quiltsToCompleteTotal();
  [[36,data.homeStorageLabel,totalOnHand()],[223,data.homeNeededLabel,totalNeeded()],[410,data.homeDifferenceLabel,toComplete]].forEach(([x,label,num])=>{
    rect(x,metricY,metricW,metricH);text(x+9,metricY+20,String(num),15,true);
    pdfWrap(label,24).slice(0,2).forEach((part,i)=>text(x+49,metricY+23-i*9,pdfFit(part,24),6.8,true));
  });
  page.y=632;

  const stats=yearlyStatistics(selectedStatisticsYear());
  beginSection(`${stats.year} YEARLY QUILT SUMMARY`);
  addParagraph(`Projected Total Quilts Made by Year End: ${stats.projectedYearEndMade} | Made So Far: ${stats.made} | Still to Be Made: ${stats.stillToMake} | Distributed: ${stats.distributed}`,{size:8.5,bold:true,after:3});
  addParagraph(`${stats.stillToMake} still to be made = ${stats.remainingCalendarNeed} remaining calendar need - ${stats.inventoryApplied} inventory matching the exact charity and size. ${stats.unmatchedInventory||0} other current quilts remain in storage but do not reduce this exact-match shortage.`,{size:8.2,after:3});
  addParagraph(`Projected year-end made = ${stats.made} made so far + ${stats.stillToMake} still to be made = ${stats.projectedYearEndMade} | Current usable inventory: ${stats.usableInventory} | Charities Served: ${stats.charitiesServed} | Lifetime Quilts Distributed: ${stats.lifetimeDistributed}`,{size:8.5,after:9});

  const ytdByCharity=lqm7851DistributionByCharity(stats.year);
  beginSection(`QUILTS DISTRIBUTED BY CHARITY - ${stats.year} YTD`);
  addParagraph(`Through ${fmtDate(ytdByCharity.cutoff)} | Overall YTD Distributed: ${ytdByCharity.total}`,{size:8.5,bold:true,after:5});
  if(!ytdByCharity.rows.length)addParagraph('No distributed quilts recorded for this period.');
  ytdByCharity.rows.forEach(row=>addParagraph(`${row.charity}: ${row.amount}`,{indent:16,after:3}));

  beginSection(`${data.homeStorageLabel.toUpperCase()} AND ${data.homeNeededLabel.toUpperCase()}`);
  const comparisonRows=reportComparisonRows(),diffColor=n=>n>0?'0.18 0.49 0.29':n<0?'0.71 0.23 0.28':'';
  const drawComparisonHeader=()=>{
    const headerY=page.y,drawHeader=(x,label,maxChars,size)=>pdfWrap(label.toUpperCase(),maxChars).slice(0,3).forEach((part,i)=>text(x,headerY+7-i*7,pdfFit(part,maxChars),size,true));
    text(36,headerY,'CHARITY',7,true);text(185,headerY,'SIZE',7,true);drawHeader(356,data.homeStorageLabel,14,5.5);drawHeader(447,data.homeNeededLabel,14,5.5);drawHeader(510,data.homeDifferenceLabel,13,5.5);
    line(36,headerY-14,576,headerY-14,.5);page.y-=30;
  };
  drawComparisonHeader();
  comparisonRows.forEach((row,rowIndex)=>{
    if(page.y-15<48){newPage();sectionHeader(currentSection,true);drawComparisonHeader()}
    const bold=row.type!=='detail';
    if(rowIndex%2===1)shade(36,page.y-4,540,14);
    if(row.type!=='detail')line(36,page.y+8,576,page.y+8,.35);
    text(36,page.y,pdfFit(row.charity,row.type==='detail'?25:34),7.6,bold);
    if(row.type==='detail')text(185,page.y,pdfFit(row.size,29),7.6,false);
    text(365,page.y,String(row.onHand),7.6,bold);
    text(455,page.y,String(row.requestedNeeds),7.6,bold);
    text(525,page.y,String(row.toComplete),7.6,row.type!=='detail',row.toComplete?'0.71 0.23 0.28':'0.18 0.49 0.29');
    page.y-=14;
  });
  page.y-=8;

  beginSection(data.homeNeededLabel.toUpperCase());
  const needs=allocateNeedsForPlanning().filter(item=>item.n.month>=monthNow()&&item.remaining>0);
  if(!needs.length)addParagraph('No upcoming quilts needed.');
  needs.forEach(item=>{
    const n=item.n;
    addParagraph(`${fmtMonth(n.month)} - ${n.charity}`,{size:9,bold:true,after:2});
    addParagraph(`${n.size} | Quilts Needed: ${n.qty} | Sent: ${item.fulfilled} | Still Needed: ${item.remaining} | Available: ${item.available} | Shortage: ${item.shortage}`,{indent:16,after:n.note?1:6});
    if(n.note)addParagraph(`Note: ${n.note}`,{indent:16,size:7.5,after:6});
  });

  beginSection('DISTRIBUTED QUILTS');
  const distributed=distributedNeedsForReport();
  if(!distributed.length)addParagraph('No distributed quilts recorded.');
  distributed.forEach(n=>{
    addParagraph(`${n.fulfilledDate?fmtDate(n.fulfilledDate):'Date not entered'} - ${n.charity}`,{size:9,bold:true,after:2});
    addParagraph(`${n.size} | Month Needed: ${fmtMonth(n.month)} | Quilts Needed: ${n.qty} | Sent: ${fulfilledQty(n)} | Still Needed: ${remainingNeed(n)} | Status: ${distributionReportStatus(n)}`,{indent:16,after:n.note?1:6});
    if(n.note)addParagraph(`Note: ${n.note}`,{indent:16,size:7.5,after:6});
  });

  beginSection('ADJUSTED TRANSACTIONS');
  const adjustments=data.transactions.filter(t=>t.type==='ADJUST').sort((a,b)=>b.date.localeCompare(a.date)||a.charity.localeCompare(b.charity));
  if(!adjustments.length)addParagraph('No adjusted transactions.');
  adjustments.forEach(t=>{
    addParagraph(`${fmtDate(t.date)} - ${t.charity}`,{size:9,bold:true,after:2});
    addParagraph(`${t.size} | Change: ${value(t)>0?'+':''}${value(t)}`,{indent:16,after:t.note?1:6});
    if(t.note)addParagraph(`Note: ${t.note}`,{indent:16,size:7.5,after:6});
  });

  pages.forEach((p,i)=>{
    p.commands.push(`0.5 w 36 34 m 576 34 l S`);
    p.commands.push(`BT /F1 6.2 Tf 1 0 0 1 36 22 Tm (${pdfEscape(pdfFit(COPYRIGHT_PDF,82))}) Tj ET`);
    p.commands.push(`BT /F1 6.2 Tf 1 0 0 1 36 12 Tm (${pdfEscape('Personal and authorized guild use only.')}) Tj ET`);
    p.commands.push(`BT /F1 6.2 Tf 1 0 0 1 500 12 Tm (${pdfEscape(`Page ${i+1} of ${pages.length} - v${VERSION}`)}) Tj ET`);
  });

  const pageCount=pages.length;
  const pageIds=pages.map((_,i)=>5+i*2);
  const objects=[];
  objects[1]='<< /Type /Catalog /Pages 2 0 R >>';
  objects[2]=`<< /Type /Pages /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] /Count ${pageCount} >>`;
  objects[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  objects[4]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';
  pages.forEach((p,i)=>{
    const pageId=5+i*2,contentId=pageId+1;
    const content=p.commands.join('\n')+'\n';
    objects[pageId]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId]=`<< /Length ${content.length} >>\nstream\n${content}endstream`;
  });
  let pdf='%PDF-1.4\n%1234\n';
  const offsets=[0];
  for(let i=1;i<objects.length;i++){
    offsets[i]=pdf.length;
    pdf+=`${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref=pdf.length;
  pdf+=`xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for(let i=1;i<objects.length;i++)pdf+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;
  pdf+=`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes=new Uint8Array(pdf.length);
  for(let i=0;i<pdf.length;i++)bytes[i]=pdf.charCodeAt(i)&255;
  return bytes;
}

function exportFullPDF(){renderReports();const bytes=makeFullPDF();downloadBlob(`${filePart(data.itemName)}_Full_Report_${today()}.pdf`,new Blob([bytes],{type:'application/pdf'}))}
function exportCompactPDF(){try{renderReports();const bytes=makeOnePagePDF();downloadBlob(`${filePart(data.itemName)}_Compact_Report_${today()}.pdf`,new Blob([bytes],{type:'application/pdf'}));notice('reportNotice','Compact one-page PDF created.',true)}catch(error){console.error('Compact PDF export failed',error);notice('reportNotice','The compact PDF could not be created. Refresh the app and try again.')}}
async function shareReport(kind){
  renderReports();const full=kind==='full',bytes=full?makeFullPDF():makeOnePagePDF();
  const filename=`${filePart(data.itemName)}_${full?'Full':'Compact'}_Report_${today()}.pdf`,blob=new Blob([bytes],{type:'application/pdf'}),file=new File([blob],filename,{type:'application/pdf'});
  if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){
    try{await navigator.share({title:`${data.itemName} ${full?'Full':'Compact'} Report`,text:`${data.orgName} ${data.itemName} report`,files:[file]});notice('reportNotice','Report shared.',true);return}catch(error){if(error&&error.name==='AbortError')return}
  }
  downloadBlob(filename,blob);notice('reportNotice','This device could not attach the PDF directly. The report was downloaded instead.');
}
function shareFullReport(){shareReport('full')}
function shareCompactReport(){shareReport('compact')}
function clearPrintMode(){
  document.body.classList.remove('print-full','print-compact','print-home-summary','print-calendar');
  el('lqmPrintPageStyle')?.remove();
}
function runPrintMode(className,pageSize='letter portrait',margin='.35in'){
  clearPrintMode();document.body.classList.add(className);
  const style=document.createElement('style');style.id='lqmPrintPageStyle';style.textContent=`@media print{@page{size:${pageSize};margin:${margin}}`;document.head.appendChild(style);
  void document.body.offsetHeight;
  requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(()=>window.print(),180)));
}
function calendarLegendHTML(){return'<div class="calendar-legend" aria-label="Calendar color key"><span><i class="calendar-swatch met"></i>Demand met / covered early</span><span><i class="calendar-swatch unmet"></i>Past demand not met</span><span><i class="calendar-swatch future"></i>Future month</span><span><i class="calendar-swatch current"></i>Current month</span><span><i class="calendar-swatch charity-met"></i>Charity met</span><span><i class="calendar-swatch charity-short"></i>Charity short</span></div>'}
function renderCalendarPrintReport(source='needs'){
  const home=source==='home',year=home?Number(monthNow().slice(0,4)):(Number(el('calendarYear')?.value)||Number(monthNow().slice(0,4)));
  const charity=home?(el('homeCalendarCharity')?.value||''):(el('calendarCharity')?.value||''),size=home?'':(el('calendarSize')?.value||'');
  const filters=[charity?`Charity: ${charity}`:'All charities',size?`Size: ${size}`:'All sizes'].join(' · ');
  const target=el('calendarPrintReport');if(!target)return;
  target.innerHTML=`<div class="calendar-print-header"><div><h1>${esc(data.appName)} — ${year} Calendar</h1><div class="small">${esc(data.orgName)} · ${esc(data.homeCalendarHeading)}</div></div><div class="calendar-print-meta">${esc(filters)}<br>Generated ${esc(new Date().toLocaleString())}</div></div><div class="needs-calendar">${calendarMarkup(year,charity,size,false,false)}</div>${calendarLegendHTML()}<div class="print-copyright">${esc(COPYRIGHT_TEXT)} Personal and authorized guild use only.</div>`;
}
function printCalendar(source='needs'){renderCalendarPrintReport(source);runPrintMode('print-calendar','letter portrait','.25in')}
function printHomeSummary(){renderHomeSummaryReport();runPrintMode('print-home-summary','letter portrait','.3in')}
function printFullReport(){renderReports();runPrintMode('print-full','letter portrait','.45in')}
function printMeetingReport(){renderReports();runPrintMode('print-compact','letter portrait','.3in')}
function exportMeetingPDF(){exportCompactPDF()}
window.addEventListener('afterprint',clearPrintMode);
document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;if(el('unsavedEntryModal')?.classList.contains('open'))lqm7861StayUnsaved();else if(el('entryReviewModal')?.classList.contains('open'))closeEntryReview();else if(el('calendarDistributionModal')?.classList.contains('open'))closeCalendarDistributionModal();else if(el('calendarActionModal')?.classList.contains('open'))closeCalendarActionModal();else if(el('calendarNeedModal')?.classList.contains('open'))closeCalendarNeedModal()});
window.addEventListener('online',()=>queueExternalBackup('Internet connection restored'));
function renderAll(){refreshSelects();applyNames();renderHome();renderInventory();renderHistory();renderNeeds();renderReports();renderRecoveryList();updateSaveStatus()}


window.lqGetData=()=>clone(data);
window.lqApplyRemoteData=(remoteData,reason='shared-device update')=>{
  try{
    const normalized=normalizeData(remoteData||{});
    const current=JSON.stringify(data);
    const incoming=JSON.stringify(normalized);
    if(current===incoming)return false;
    createRecoverySnapshot(`Before ${reason}`,data);
    data=normalized;
    localStorage.setItem(KEY,JSON.stringify(data));
    status.lastSavedAt=new Date().toISOString();persistStatus();
    renderAll();
    return true;
  }catch(error){console.error('Could not apply shared-device data.',error);return false}
};
window.lqRefreshSaveStatus=updateSaveStatus;

document.addEventListener('DOMContentLoaded',()=>{
  document.body.style.overflow='hidden';setupSettingsGroups();setupRecordGroups();el('continueBtn').addEventListener('click',closeSplash);el('txDate').value=today();el('needMonth').value=monthNow();
  localStorage.setItem(KEY,JSON.stringify(data));if(!status.lastSavedAt){status.lastSavedAt=new Date().toISOString();persistStatus()}createRecoverySnapshot('Update 7.8.69 opened',data);
  loadExternalFields();renderAll();setMode('IN');
  if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js?v=7.8.69',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{}));
});


// ===== Love Quilts Manager Update 7.8.44 =====
const LQM_CUSTOM_PRESET_KEY='love_quilts_custom_report_presets_v1';
const lqm7843BaseYearlyStatistics=yearlyStatistics;
const lqm7843BaseRenderMeetingReport=renderMeetingReport;
const lqm7843BaseRenderReports=renderReports;
const lqm7843BaseClearPrintMode=clearPrintMode;

function lqmYearEndProjectionSummary(year){
  const selectedYear=Number(year)||Number(monthNow().slice(0,4));
  const yearNeeds=sortedNeedsForPlanning(data.needs.filter(n=>yearOf(n.month)===selectedYear));
  const allocations=allocateNeedsForPlanning();
  const stillToMake=allocations.filter(item=>yearOf(item.n.month)===selectedYear).reduce((sum,item)=>sum+Math.max(0,Number(item.shortage)||0),0);
  const requested=yearNeeds.reduce((sum,n)=>sum+Math.max(0,Number(n.qty)||0),0);
  return{
    year:selectedYear,
    requested,
    stillToMake
  };
}

statisticsYears=function(){
  const current=Number(monthNow().slice(0,4));
  return unique([
    current,
    ...data.transactions.map(t=>yearOf(t.date)).filter(Boolean),
    ...data.needs.map(n=>yearOf(n.month)).filter(Boolean),
    ...data.needs.map(n=>yearOf(n.fulfilledDate)).filter(Boolean)
  ]).map(Number).sort((a,b)=>b-a);
};

yearlyStatistics=function(year=Number(monthNow().slice(0,4))){
  const base=lqm7843BaseYearlyStatistics(year);
  const summary=lqmYearEndProjectionSummary(year);
  return Object.assign({},base,summary,{projectedYearEndMade:base.made+summary.stillToMake});
};

yearlyStatisticsHTML=function(stats){
  return`
    <div class="yearly-stat yearly-primary year-end-projection"><b>${stats.projectedYearEndMade}</b><span>Projected Total Quilts Made by Year End</span></div>
    <div class="yearly-stat yearly-primary"><b>${stats.made}</b><span>Quilts Made So Far in ${stats.year}</span></div>
    <div class="yearly-stat yearly-primary"><b class="${stats.stillToMake?'negative':'positive'}">${stats.stillToMake}</b><span>Quilts Still to Be Made for ${stats.year}</span></div>
    <div class="yearly-stat yearly-primary"><b>${stats.distributed}</b><span>Quilts Distributed in ${stats.year}</span></div>
    <div class="yearly-stat"><b class="${differenceClass(stats.netChange)}">${signedDifference(stats.netChange)}</b><span>Net Inventory Change</span></div>
    <div class="yearly-stat"><b>${stats.currentInventory}</b><span>Current Inventory</span></div>
    <div class="yearly-stat"><b>${stats.charitiesServed}</b><span>Charities Served</span></div>
    <div class="yearly-stat"><b>${stats.lifetimeDistributed}</b><span>Lifetime Quilts Distributed</span></div>`;
};

renderMeetingReport=function(){
  lqm7843BaseRenderMeetingReport();
  const box=el('meetingReport');if(!box)return;
  const stats=yearlyStatistics(selectedStatisticsYear());
  const heading=[...box.querySelectorAll('h2')].find(node=>node.textContent.includes('Yearly Statistics'));
  if(!heading)return;
  heading.textContent=`${stats.year} Yearly Quilt Summary`;
  const oldNote=heading.nextElementSibling;
  if(oldNote&&oldNote.classList.contains('print-note'))oldNote.remove();
  heading.insertAdjacentHTML('afterend',`
    <div class="print-note yearly-print-summary">
      <b>Projected total made by year end: ${stats.projectedYearEndMade}</b> · Made so far ${stats.made} · Still to be made ${stats.stillToMake} · Distributed ${stats.distributed}<br>
      Projection for ${stats.year} = ${stats.made} made so far + ${stats.stillToMake} still to be made.
      Net change ${signedDifference(stats.netChange)} · Current inventory ${stats.currentInventory} · Charities served ${stats.charitiesServed} · Lifetime distributed ${stats.lifetimeDistributed}
    </div>`);
};

renderReports=function(){
  lqm7843BaseRenderReports();
  const stats=yearlyStatistics(selectedStatisticsYear());
  const note=el('yearlyProjectionFormulaNote');
  if(note)note.innerHTML=`<b>${stats.projectedYearEndMade} projected quilts made by the end of ${stats.year}</b> = ${stats.made} quilt${stats.made===1?'':'s'} made so far + ${stats.stillToMake} quilt${stats.stillToMake===1?'':'s'} still to be made. Quilts distributed (${stats.distributed}) are shown separately and are not added to this projection.`;
  initializeCustomReportBuilder();
  if(el('customReportPreview')?.dataset.rendered==='true')renderCustomReportPreview(false);
};

function lqmPresetList(){
  const parsed=parse(localStorage.getItem(LQM_CUSTOM_PRESET_KEY));
  return Array.isArray(parsed)?parsed:[];
}
function lqmStorePresetList(list){
  localStorage.setItem(LQM_CUSTOM_PRESET_KEY,JSON.stringify(list.slice(0,20)));
}
function lqmSelectedValues(selector){
  return [...document.querySelectorAll(selector)].filter(input=>input.checked).map(input=>input.value);
}
function lqmSetSelectedValues(selector,values){
  const selected=new Set(values||[]);
  document.querySelectorAll(selector).forEach(input=>{input.checked=selected.has(input.value)});
}
function lqmDefaultCustomDates(){
  const year=Number(monthNow().slice(0,4));
  return{start:`${year}-01-01`,end:today()};
}
function initializeCustomReportBuilder(){
  const preview=el('customReportPreview'),title=el('customReportTitle');
  if(!preview||!title)return;
  if(preview.dataset.initialized!=='true'){
    const dates=lqmDefaultCustomDates();
    title.value=`${data.orgName} ${data.itemName} Newsletter Report`;
    if(el('customReportStart'))el('customReportStart').value=dates.start;
    if(el('customReportEnd'))el('customReportEnd').value=dates.end;
    preview.dataset.initialized='true';
  }
  refreshCustomReportPresets();
}
function captureCustomReportOptions(){
  return{
    title:String(el('customReportTitle')?.value||'').trim()||`${data.orgName} ${data.itemName} Newsletter Report`,
    start:String(el('customReportStart')?.value||''),
    end:String(el('customReportEnd')?.value||''),
    sections:lqmSelectedValues('.custom-report-section'),
    fields:lqmSelectedValues('.custom-report-field')
  };
}
function applyCustomReportOptions(options={}){
  if(el('customReportTitle'))el('customReportTitle').value=String(options.title||'');
  if(el('customReportStart'))el('customReportStart').value=String(options.start||'');
  if(el('customReportEnd'))el('customReportEnd').value=String(options.end||'');
  lqmSetSelectedValues('.custom-report-section',options.sections||[]);
  lqmSetSelectedValues('.custom-report-field',options.fields||[]);
}
function refreshCustomReportPresets(selectedName=''){
  const select=el('customReportPreset');if(!select)return;
  const current=selectedName||select.value;
  const list=lqmPresetList();
  select.innerHTML='<option value="">Choose a saved preset</option>'+list.map(item=>`<option value="${esc(item.name)}">${esc(item.name)}</option>`).join('');
  if(list.some(item=>item.name===current))select.value=current;
}
function saveCustomReportPreset(){
  const name=String(el('customReportPresetName')?.value||'').trim();
  if(!name)return notice('customReportNotice','Enter a preset name first.');
  const list=lqmPresetList().filter(item=>item.name.toLocaleLowerCase()!==name.toLocaleLowerCase());
  list.unshift({name,options:captureCustomReportOptions(),savedAt:nowIso()});
  lqmStorePresetList(list);refreshCustomReportPresets(name);
  if(el('customReportPresetName'))el('customReportPresetName').value='';
  notice('customReportNotice',`Preset “${name}” saved on this device.`,true);
}
function loadCustomReportPreset(){
  const name=String(el('customReportPreset')?.value||'');
  const preset=lqmPresetList().find(item=>item.name===name);
  if(!preset)return;
  applyCustomReportOptions(preset.options||{});renderCustomReportPreview();
  notice('customReportNotice',`Preset “${name}” loaded.`,true);
}
function deleteCustomReportPreset(){
  const name=String(el('customReportPreset')?.value||'');
  if(!name)return notice('customReportNotice','Choose a preset to delete.');
  if(!confirm(`Delete the saved preset “${name}”?`))return;
  lqmStorePresetList(lqmPresetList().filter(item=>item.name!==name));refreshCustomReportPresets();
  notice('customReportNotice','Preset deleted.',true);
}
function lqmInDateRange(value,start,end){
  const date=String(value||'');
  if(!date)return false;
  return(!start||date>=start)&&(!end||date<=end);
}
function lqmInMonthRange(value,start,end){
  const month=String(value||'').slice(0,7),startMonth=String(start||'').slice(0,7),endMonth=String(end||'').slice(0,7);
  if(!month)return false;
  return(!startMonth||month>=startMonth)&&(!endMonth||month<=endMonth);
}
function lqmCustomReportYear(options){
  const startYear=yearOf(options.start),endYear=yearOf(options.end);
  return startYear&&startYear===endYear?startYear:selectedStatisticsYear();
}
function lqmCustomRangeLabel(options){
  if(options.start&&options.end)return`${fmtDate(options.start)} through ${fmtDate(options.end)}`;
  if(options.start)return`Beginning ${fmtDate(options.start)}`;
  if(options.end)return`Through ${fmtDate(options.end)}`;
  return'All available dates';
}
function lqmCustomTable(rows,definitions,fieldSet,emptyText){
  const chosen=definitions.filter(def=>fieldSet.has(def.key));
  const columns=chosen.length?chosen:[definitions.find(def=>def.key==='quantity')||definitions[0]];
  if(!rows.length)return`<div class="custom-empty">${esc(emptyText)}</div>`;
  return`<table><thead><tr>${columns.map(def=>`<th>${esc(def.label)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${columns.map(def=>`<td>${esc(typeof def.value==='function'?def.value(row):row[def.key]??'')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function lqmCustomSection(title,content,subtitle=''){
  return`<section class="newsletter-section"><div class="newsletter-section-heading"><h2>${esc(title)}</h2>${subtitle?`<span>${esc(subtitle)}</span>`:''}</div>${content}</section>`;
}
function buildCustomReportHTML(options){
  const sections=new Set(options.sections),fields=new Set(options.fields);
  const selectedYear=lqmCustomReportYear(options),stats=yearlyStatistics(selectedYear);
  const transactions=data.transactions.filter(t=>lqmInDateRange(t.date,options.start,options.end));
  const made=transactions.filter(t=>t.type==='IN'&&!['NEED_DISTRIBUTION_CORRECTION','HOLD_RETURN'].includes(t.sourceType)).reduce((sum,t)=>sum+Math.max(0,Number(t.qty)||0),0);
  const distributed=Math.max(0,transactions.reduce((sum,t)=>sum+distributionActivityValue(t),0));
  const netChange=transactions.reduce((sum,t)=>sum+value(t),0);
  const parts=[];
  if(sections.has('highlights')){
    parts.push(`<section class="newsletter-highlights">
      <div><b>${made}</b><span>Quilts Made</span></div>
      <div><b>${distributed}</b><span>Quilts Distributed</span></div>
      <div><b>${totalOnHand()}</b><span>${esc(data.homeStorageLabel)}</span></div>
      <div><b class="${quiltsToCompleteTotal()?'negative':'positive'}">${quiltsToCompleteTotal()}</b><span>${esc(data.homeDifferenceLabel)}</span></div>
    </section>`);
  }
  if(sections.has('yearly')){
    parts.push(lqmCustomSection(`${selectedYear} Yearly Quilt Summary`,`
      <div class="newsletter-year-grid">
        <div class="projection"><b>${stats.projectedYearEndMade}</b><span>Projected Total Made by Year End</span></div>
        <div><b>${stats.made}</b><span>Quilts Made So Far</span></div>
        <div><b class="${stats.stillToMake?'negative':'positive'}">${stats.stillToMake}</b><span>Still to Be Made</span></div>
        <div><b>${stats.distributed}</b><span>Quilts Distributed</span></div>
      </div>
      <p class="newsletter-formula"><b>${stats.stillToMake} quilts still to be made</b> = ${stats.remainingCalendarNeed} remaining calendar need - ${stats.inventoryApplied} inventory matching the exact charity and size. ${stats.unmatchedInventory||0} other current quilts remain in storage but do not reduce this exact-match shortage.</p>
      <p class="newsletter-small"><b>Projected total quilts made by year end: ${stats.projectedYearEndMade}</b> = ${stats.made} made so far + ${stats.stillToMake} still to be made. Quilts distributed remain a separate activity total.</p>`));
  }
  if(sections.has('charity')){
    const rows=homeCharitySummaries().map(row=>({charity:row.charity,size:'All sizes',quantity:`${row.onHand} in storage`,status:`${row.requested} requested · ${row.toComplete} still to make`,notes:''}));
    parts.push(lqmCustomSection('Charity Overview',lqmCustomTable(rows,[
      {key:'charity',label:'Charity'},{key:'size',label:'Size'},{key:'quantity',label:'Inventory'},{key:'status',label:'Requests / Status'},{key:'notes',label:'Notes'}
    ],fields,'No charity totals are available.')));
  }
  if(sections.has('inventory')){
    const inventory=invMap(),grouped=new Map(),showCharity=fields.has('charity'),showSize=fields.has('size');
    Object.entries(inventory).filter(([,amount])=>Number(amount)!==0).forEach(([key,amount])=>{
      const split=key.lastIndexOf('|'),charity=key.slice(0,split),size=key.slice(split+1).trim().replace(/\s+/g,' ');
      const sizeKey=size.toLocaleLowerCase(),groupKey=JSON.stringify([showCharity?charity:'',showSize?sizeKey:'']);
      const row=grouped.get(groupKey)||{date:'Current',charity:showCharity?charity:'',size:showSize?size:'',quantity:0,status:'In storage',notes:''};
      row.quantity+=Number(amount)||0;grouped.set(groupKey,row);
    });
    const rows=[...grouped.values()].filter(row=>row.quantity!==0).sort((a,b)=>a.charity.localeCompare(b.charity)||a.size.localeCompare(b.size)).map(row=>({...row,quantity:String(row.quantity)}));
    parts.push(lqmCustomSection(data.homeStorageLabel,lqmCustomTable(rows,[
      {key:'date',label:'Date'},{key:'charity',label:'Charity'},{key:'size',label:'Size'},{key:'quantity',label:'Quantity'},{key:'status',label:'Status'},{key:'notes',label:'Notes'}
    ],fields,'No quilts are currently in storage.'),'Current inventory snapshot'));
  }
  if(sections.has('needs')){
    const allocations=allocateNeedsForPlanning();
    const rows=allocations.filter(item=>lqmInMonthRange(item.n.month,options.start,options.end)).map(item=>({
      date:fmtMonth(item.n.month),charity:item.n.charity,size:item.n.size,quantity:`${item.n.qty} requested`,
      status:`${item.fulfilled} sent · ${item.remaining} still needed · ${item.shortage} short`,notes:item.n.note||''
    }));
    parts.push(lqmCustomSection(data.homeNeededLabel,lqmCustomTable(rows,[
      {key:'date',label:'Month Needed'},{key:'charity',label:'Charity'},{key:'size',label:'Size'},{key:'quantity',label:'Requested'},{key:'status',label:'Status'},{key:'notes',label:'Notes'}
    ],fields,'No requests fall within this date range.')));
  }
  if(sections.has('distributed')){
    const rows=distributedNeedsForReport().filter(n=>lqmInDateRange(n.fulfilledDate,options.start,options.end)).map(n=>({
      date:n.fulfilledDate?fmtDate(n.fulfilledDate):'Date not entered',charity:n.charity,size:n.size,quantity:String(fulfilledQty(n)),
      status:`${remainingNeed(n)} still needed · ${distributionReportStatus(n)}`,notes:n.note||''
    }));
    parts.push(lqmCustomSection(`${data.itemName} Distributed`,lqmCustomTable(rows,[
      {key:'date',label:'Date Distributed'},{key:'charity',label:'Charity'},{key:'size',label:'Size'},{key:'quantity',label:'Quantity'},{key:'status',label:'Status'},{key:'notes',label:'Notes'}
    ],fields,'No distributed quilts fall within this date range.')));
  }
  if(sections.has('adjustments')){
    const rows=transactions.filter(t=>t.type==='ADJUST').sort((a,b)=>b.date.localeCompare(a.date)).map(t=>({
      date:fmtDate(t.date),charity:t.charity,size:t.size,quantity:`${value(t)>0?'+':''}${value(t)}`,status:'Inventory adjustment',notes:t.note||''
    }));
    parts.push(lqmCustomSection('Inventory Adjustments',lqmCustomTable(rows,[
      {key:'date',label:'Change Date'},{key:'charity',label:'Charity'},{key:'size',label:'Size'},{key:'quantity',label:'Change'},{key:'status',label:'Status'},{key:'notes',label:'Notes'}
    ],fields,'No adjustments fall within this date range.')));
  }
  return`<article class="newsletter-report">
    <header class="newsletter-header">
      <div class="newsletter-kicker">${esc(data.orgName)}</div>
      <h1>${esc(options.title)}</h1>
      <div class="newsletter-range">${esc(lqmCustomRangeLabel(options))} · Generated ${esc(new Date().toLocaleString())}</div>
    </header>
    ${parts.join('')||'<div class="custom-empty">Choose at least one report section.</div>'}
    <footer>${esc(COPYRIGHT_TEXT)} Personal and authorized guild use only. · Love Quilts Manager v${VERSION}</footer>
  </article>`;
}
function renderCustomReportPreview(showNotice=true){
  const preview=el('customReportPreview');if(!preview)return false;
  const options=captureCustomReportOptions();
  if(options.start&&options.end&&options.start>options.end){
    if(showNotice)notice('customReportNotice','The start date must be before the end date.');
    return false;
  }
  if(!options.sections.length){
    if(showNotice)notice('customReportNotice','Choose at least one report section.');
    return false;
  }
  if(!options.fields.length){
    if(showNotice)notice('customReportNotice','Choose at least one table field.');
    return false;
  }
  preview.innerHTML=buildCustomReportHTML(options);preview.dataset.rendered='true';preview.setAttribute('aria-hidden','false');
  if(showNotice)notice('customReportNotice','Custom report preview updated.',true);
  return true;
}
function customReportStandaloneCSS(){
  return`*{box-sizing:border-box}body{margin:0;background:#f3f7f8;color:#253238;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}.newsletter-report{max-width:900px;margin:24px auto;background:#fff;padding:34px;border:1px solid #cfdfe2}.newsletter-header{border-bottom:5px solid #236f75;padding-bottom:18px;margin-bottom:22px}.newsletter-kicker{font-size:12px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:#236f75}.newsletter-header h1{font-family:Georgia,"Times New Roman",serif;font-size:34px;line-height:1.08;margin:8px 0}.newsletter-range,.newsletter-small{color:#66737a;font-size:12px;line-height:1.5}.newsletter-highlights,.newsletter-year-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}.newsletter-highlights>div,.newsletter-year-grid>div{border:1px solid #cedee1;border-radius:12px;padding:13px;text-align:center;background:#f5f8f9}.newsletter-highlights b,.newsletter-year-grid b{display:block;font-size:25px;color:#184f58}.newsletter-highlights span,.newsletter-year-grid span{display:block;font-size:11px;font-weight:800;margin-top:4px}.newsletter-year-grid .annual{background:#e9f4f6;border-color:#70a9b3}.newsletter-section{margin:24px 0;break-inside:auto}.newsletter-section-heading{display:flex;justify-content:space-between;align-items:end;gap:12px;border-bottom:2px solid #236f75;margin-bottom:9px}.newsletter-section-heading h2{font:700 21px Georgia,"Times New Roman",serif;margin:0 0 6px}.newsletter-section-heading span{font-size:11px;color:#66737a;margin-bottom:7px}.newsletter-formula{background:#edf6f8;border-left:5px solid #236f75;padding:10px 12px;font-size:12px;line-height:1.5}table{width:100%;border-collapse:collapse;font-size:12px}th{text-align:left;background:#e7f1f3;color:#184f58}th,td{padding:7px 6px;border-bottom:1px solid #ddd}tr{break-inside:avoid}.negative{color:#a83442}.positive{color:#267a44}.custom-empty{padding:18px;text-align:center;border:1px dashed #b8ccd0;color:#66737a}footer{margin-top:28px;border-top:1px solid #cedee1;padding-top:10px;font-size:9px;color:#66737a}@media(max-width:650px){.newsletter-highlights,.newsletter-year-grid{grid-template-columns:repeat(2,1fr)}.newsletter-report{margin:0;padding:20px}.newsletter-header h1{font-size:28px}}@media print{@page{size:letter portrait;margin:.4in}body{background:#fff}.newsletter-report{max-width:none;margin:0;padding:0;border:0}.newsletter-header h1{font-size:28px}.newsletter-highlights,.newsletter-year-grid{grid-template-columns:repeat(4,1fr)}.newsletter-section-heading h2{font-size:17px}table{font-size:9px}th,td{padding:4px}.newsletter-section{break-inside:auto}}`;
}
function downloadCustomReport(){
  if(!renderCustomReportPreview(false))return notice('customReportNotice','Preview the report before downloading it.');
  const preview=el('customReportPreview'),options=captureCustomReportOptions();
  const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(options.title)}</title><style>${customReportStandaloneCSS()}</style></head><body>${preview.innerHTML}</body></html>`;
  download(`${filePart(options.title)}_${today()}.html`,html,'text/html');
  notice('customReportNotice','Custom report file downloaded. Open it to print or save as PDF.',true);
}

let lqmPrintBusy=false,lqmPrintTimer=null;
function lqmSetPrintButtons(disabled){
  document.querySelectorAll('button[onclick*="print"],button[onclick*="Print"]').forEach(button=>{button.disabled=disabled});
}
function clearPrintMode(){
  lqm7843BaseClearPrintMode();
  document.body.classList.remove('lqm-print-stage-active','print-custom');
  el('lqmPrintStage')?.remove();el('lqmPrintSnapshotStyle')?.remove();
  if(lqmPrintTimer){clearTimeout(lqmPrintTimer);lqmPrintTimer=null}
  lqmPrintBusy=false;lqmSetPrintButtons(false);
}
function lqmPrintSnapshot(markup,className,pageSize='letter portrait',margin='.35in',noticeId='reportNotice'){
  if(lqmPrintBusy){notice(noticeId,'The print window is already opening. Please wait for it to finish.');return}
  clearPrintMode();lqmPrintBusy=true;lqmSetPrintButtons(true);
  document.body.classList.add(className,'lqm-print-stage-active');
  const stage=document.createElement('div');stage.id='lqmPrintStage';stage.innerHTML=markup;document.body.appendChild(stage);
  const style=document.createElement('style');style.id='lqmPrintSnapshotStyle';
  style.textContent=`@media screen{#lqmPrintStage{display:none}}@media print{@page{size:${pageSize};margin:${margin}}body.lqm-print-stage-active>*:not(#lqmPrintStage){display:none!important}body.lqm-print-stage-active #lqmPrintStage{display:block!important;width:100%!important;margin:0!important;padding:0!important}}`;
  document.head.appendChild(style);
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const fonts=document.fonts?.ready||Promise.resolve();
  Promise.resolve(fonts).catch(()=>{}).then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))).then(()=>{
    setTimeout(()=>{try{window.print()}catch(error){console.error(error);notice(noticeId,'Printing could not open on this device.')}},ios?420:80);
  });
  lqmPrintTimer=setTimeout(clearPrintMode,60000);
}
function lqmFullReportMarkup(){
  const reports=el('reports');if(!reports)return'';
  const top=reports.children[0]?.outerHTML||'';
  const yearly=el('yearlyStatsCard')?.outerHTML||'';
  const inventory=el('reportsInventorySection')?.querySelector('.report-group-body')?.innerHTML||'';
  const activity=el('reportsActivitySection')?.querySelector('.report-group-body')?.innerHTML||'';
  const copyright=reports.querySelector('.report-copyright')?.outerHTML||'';
  return`<section id="reports" class="view">${top}${yearly}${inventory}${activity}${copyright}</section>`;
}
function printCalendar(source='needs'){
  renderCalendarPrintReport(source);
  lqmPrintSnapshot(el('calendarPrintReport')?.outerHTML||'','print-calendar','letter portrait','.25in','reportNotice');
}
function printHomeSummary(){
  renderHomeSummaryReport();
  lqmPrintSnapshot(`<section id="home" class="view">${el('homeSummaryReport')?.outerHTML||''}</section>`,'print-home-summary','letter portrait','.3in','reportNotice');
}
function printFullReport(){
  renderReports();
  lqmPrintSnapshot(lqmFullReportMarkup(),'print-full','letter portrait','.45in','reportNotice');
}
function printMeetingReport(){
  renderReports();
  lqmPrintSnapshot(`<section id="reports" class="view">${el('meetingReport')?.outerHTML||''}</section>`,'print-compact','letter portrait','.3in','reportNotice');
}
function printCustomReport(){
  if(!renderCustomReportPreview(false))return notice('customReportNotice','Preview the custom report before printing.');
  lqmPrintSnapshot(el('customReportPreview')?.outerHTML||'','print-custom','letter portrait','.4in','customReportNotice');
}
window.addEventListener('afterprint',clearPrintMode);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&lqmPrintBusy)setTimeout(clearPrintMode,500)});

document.addEventListener('DOMContentLoaded',()=>{
  initializeCustomReportBuilder();
  const section=el('reportsCustomSection');
  if(section)section.addEventListener('toggle',()=>{if(section.open&&el('customReportPreview')?.dataset.rendered!=='true')renderCustomReportPreview(false)});
});
// ===== End Update 7.8.44 =====


// ===== Love Quilts Manager Update 7.8.45 =====
// Guild planning totals pool inventory across sizes within each charity.
// Calendar rows still preserve exact size detail so coordinators can see
// where a size swap may be needed.
const lqm7844RenderMeetingReport=renderMeetingReport;
const lqm7844RenderReports=renderReports;

function lqmIsTestingStorageCharity(name){
  const normalized=String(name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  return normalized.startsWith('unas')&&normalized.includes('storage');
}
function lqmOfficialTransaction(record){return !lqmIsTestingStorageCharity(record?.charity)}
function lqmOfficialInventoryTotal(exclude=null){
  return data.transactions.filter(t=>t.id!==exclude&&lqmOfficialTransaction(t)).reduce((sum,t)=>sum+value(t),0);
}
function lqmRemainingCalendarNeed(year){
  const selectedYear=Number(year)||Number(monthNow().slice(0,4));
  return data.needs.filter(n=>yearOf(n.month)===selectedYear).reduce((sum,n)=>sum+remainingNeed(n),0);
}

// Unassigned/Storage is a testing area and is excluded from official totals.
totalOnHand=function(exclude=null){return lqmOfficialInventoryTotal(exclude)};

// The headline planning shortage pools sizes within each charity. Inventory
// is not moved between different charities by this calculation.
function lqmPlanningTotalsByCharity(needs=data.needs.filter(n=>n.month>=monthNow()&&remainingNeed(n)>0)){
  const inventory=invMap(),requested={};
  needs.forEach(n=>{if(lqmIsTestingStorageCharity(n.charity))return;requested[n.charity]=(requested[n.charity]||0)+remainingNeed(n)});
  const onHand={};
  Object.entries(inventory).forEach(([key,amount])=>{const split=key.lastIndexOf('|'),charity=key.slice(0,split);if(lqmIsTestingStorageCharity(charity))return;onHand[charity]=(onHand[charity]||0)+Number(amount||0)});
  const charities=unique([...Object.keys(requested),...Object.keys(onHand)]);
  return charities.map(charity=>{
    const needed=Math.max(0,Number(requested[charity]||0)),available=Math.max(0,Number(onHand[charity]||0));
    return{charity,needed,available,applied:Math.min(needed,available),shortage:Math.max(0,needed-available)};
  });
}
quiltsToCompleteTotal=function(){return lqmPlanningTotalsByCharity().reduce((sum,row)=>sum+row.shortage,0)};
shortageTotal=function(){return quiltsToCompleteTotal()};

homeCharitySummaries=function(){
  const inventory=invMap(),remaining=requestedNeedsMap();
  const names=unique([
    ...data.charities,
    ...Object.keys(inventory).map(key=>key.slice(0,key.lastIndexOf('|'))),
    ...Object.keys(remaining).map(key=>key.slice(0,key.lastIndexOf('|')))
  ]).filter(charity=>!lqmIsTestingStorageCharity(charity)).sort((a,b)=>a.localeCompare(b));
  return names.map(charity=>{
    const prefix=charity+'|';
    const keys=unique([...Object.keys(inventory),...Object.keys(remaining)]).filter(key=>key.startsWith(prefix));
    const onHand=keys.reduce((sum,key)=>sum+Number(inventory[key]||0),0);
    const requested=keys.reduce((sum,key)=>sum+Number(remaining[key]||0),0);
    return{charity,onHand,requested,toComplete:Math.max(0,requested-onHand)};
  });
};

reportComparisonGroups=function(){
  const inventory=invMap(),requested=requestedNeedsMap();
  const charities=unique([...data.charities,...Object.keys(inventory).map(k=>k.slice(0,k.lastIndexOf('|'))),...Object.keys(requested).map(k=>k.slice(0,k.lastIndexOf('|')))])
    .filter(charity=>!lqmIsTestingStorageCharity(charity)).sort((a,b)=>a.localeCompare(b));
  return charities.map(charity=>{
    const prefix=charity+'|';
    const sizes=unique([...data.sizes,...Object.keys(inventory).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)),...Object.keys(requested).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length))])
      .map(size=>{const key=charity+'|'+size,onHand=Number(inventory[key]||0),requestedNeeds=Number(requested[key]||0),toComplete=Math.max(0,requestedNeeds-onHand);return{size,onHand,requestedNeeds,toComplete}})
      .filter(row=>row.onHand!==0||row.requestedNeeds!==0)
      .sort((a,b)=>a.size.localeCompare(b.size));
    if(!sizes.length)sizes.push({size:'',onHand:0,requestedNeeds:0,toComplete:0,empty:true});
    const totals=sizes.reduce((out,row)=>({onHand:out.onHand+row.onHand,requestedNeeds:out.requestedNeeds+row.requestedNeeds}),{onHand:0,requestedNeeds:0});
    return{charity,sizes,onHand:totals.onHand,requestedNeeds:totals.requestedNeeds,toComplete:Math.max(0,totals.requestedNeeds-totals.onHand)};
  });
};

statisticsYears=function(){
  const current=Number(monthNow().slice(0,4));
  return unique([
    current,
    ...data.transactions.filter(lqmOfficialTransaction).map(t=>yearOf(t.date)).filter(Boolean),
    ...data.needs.map(n=>yearOf(n.month)).filter(Boolean),
    ...data.needs.map(n=>yearOf(n.fulfilledDate)).filter(Boolean)
  ]).map(Number).sort((a,b)=>b-a);
};

yearlyStatistics=function(year=Number(monthNow().slice(0,4))){
  const selectedYear=Number(year)||Number(monthNow().slice(0,4));
  const transactions=data.transactions.filter(t=>lqmOfficialTransaction(t)&&yearOf(t.date)===selectedYear);
  const made=transactions.filter(t=>t.type==='IN'&&!['NEED_DISTRIBUTION_CORRECTION','HOLD_RETURN'].includes(t.sourceType)).reduce((sum,t)=>sum+Math.max(0,Number(t.qty)||0),0);
  const distributed=Math.max(0,transactions.reduce((sum,t)=>sum+distributionActivityValue(t),0));
  const charityDistributionTotals={};
  transactions.forEach(t=>{const amount=distributionActivityValue(t);if(amount&&t.charity)charityDistributionTotals[t.charity]=(charityDistributionTotals[t.charity]||0)+amount});
  const charitiesServed=Object.values(charityDistributionTotals).filter(amount=>amount>0).length;
  const lifetimeDistributed=Math.max(0,data.transactions.filter(lqmOfficialTransaction).reduce((sum,t)=>sum+distributionActivityValue(t),0));
  const yearNeeds=data.needs.filter(n=>yearOf(n.month)===selectedYear);
  const planningRows=lqmPlanningTotalsByCharity(yearNeeds);
  const usableInventory=Math.max(0,lqmOfficialInventoryTotal());
  const remainingCalendarNeed=planningRows.reduce((sum,row)=>sum+row.needed,0);
  const inventoryApplied=planningRows.reduce((sum,row)=>sum+row.applied,0);
  const stillToMake=planningRows.reduce((sum,row)=>sum+row.shortage,0);
  const requested=yearNeeds.reduce((sum,n)=>sum+Math.max(0,Number(n.qty)||0),0);
  return{
    year:selectedYear,made,distributed,
    netChange:transactions.reduce((sum,t)=>sum+value(t),0),
    currentInventory:usableInventory,usableInventory,remainingCalendarNeed,inventoryApplied,stillToMake,requested,
    projectedYearEndMade:made+stillToMake,charitiesServed,lifetimeDistributed,reportDate:today()
  };
};

yearlyStatisticsHTML=function(stats){
  return`
    <div class="yearly-stat yearly-primary year-end-projection"><b>${stats.projectedYearEndMade}</b><span>Projected Total Quilts Made by Year End</span></div>
    <div class="yearly-stat yearly-primary"><b>${stats.made}</b><span>Quilts Made So Far in ${stats.year}</span></div>
    <div class="yearly-stat yearly-primary"><b class="${stats.stillToMake?'negative':'positive'}">${stats.stillToMake}</b><span>Quilts Still to Be Made for ${stats.year}</span></div>
    <div class="yearly-stat yearly-primary"><b>${stats.distributed}</b><span>Quilts Distributed in ${stats.year}</span></div>
    <div class="yearly-stat"><b>${stats.remainingCalendarNeed}</b><span>Remaining Calendar Need</span></div>
    <div class="yearly-stat"><b>${stats.inventoryApplied}</b><span>Current Inventory Counted Toward Need</span></div>
    <div class="yearly-stat"><b>${stats.charitiesServed}</b><span>Charities Served</span></div>
    <div class="yearly-stat"><b>${stats.lifetimeDistributed}</b><span>Lifetime Quilts Distributed</span></div>`;
};

renderMeetingReport=function(){
  lqm7844RenderMeetingReport();
  const box=el('meetingReport');if(!box)return;
  const stats=yearlyStatistics(selectedStatisticsYear());
  const note=box.querySelector('.yearly-print-summary');
  if(note)note.innerHTML=`
    <b>Projected total made by year end: ${stats.projectedYearEndMade}</b> · Made so far ${stats.made} · Still to be made ${stats.stillToMake} · Distributed ${stats.distributed}<br>
    ${stats.stillToMake} still to be made = ${stats.remainingCalendarNeed} remaining calendar need - ${stats.inventoryApplied} inventory matching the exact charity and size. ${stats.unmatchedInventory||0} other current quilts remain in storage but do not reduce this exact-match shortage.<br>
    Projection for ${stats.year} = ${stats.made} made so far + ${stats.stillToMake} still to be made.`;
};

renderReports=function(){
  lqm7844RenderReports();
  const stats=yearlyStatistics(selectedStatisticsYear());
  const note=el('yearlyProjectionFormulaNote');
  if(note)note.innerHTML=`<b>${stats.stillToMake} quilts still to be made</b> = ${stats.remainingCalendarNeed} remaining calendar need - ${stats.inventoryApplied} current usable inventory. Inventory for each charity is pooled across sizes because the guild may swap sizes as needed.<br><b>${stats.projectedYearEndMade} projected quilts made by the end of ${stats.year}</b> = ${stats.made} made so far + ${stats.stillToMake} still to be made. Quilts distributed (${stats.distributed}) remain separate.`;
  if(el('customReportPreview')?.dataset.rendered==='true')renderCustomReportPreview(false);
};
// ===== End Update 7.8.45 =====


// ===== Love Quilts Manager Update 7.8.46 =====
// Guild planning totals use exact charity-and-size matching. Inventory remains
// in its recorded size and does not automatically reduce demand for another size.
const lqm7845RenderMeetingReport=renderMeetingReport;
const lqm7845RenderReports=renderReports;

function lqmOfficialInvMap(exclude=null){
  const map={};
  data.transactions.filter(t=>t.id!==exclude&&lqmOfficialTransaction(t)).forEach(t=>{
    const key=t.charity+'|'+t.size;
    map[key]=(map[key]||0)+value(t);
  });
  return map;
}
function lqmExactRequestedMap(needs){
  const map={};
  (needs||[]).forEach(n=>{
    if(lqmIsTestingStorageCharity(n.charity))return;
    const remaining=remainingNeed(n);
    if(remaining<=0)return;
    const key=n.charity+'|'+n.size;
    map[key]=(map[key]||0)+remaining;
  });
  return map;
}
function lqmPlanningTotalsExact(needs=data.needs.filter(n=>n.month>=monthNow()&&remainingNeed(n)>0)){
  const inventory=lqmOfficialInvMap();
  const requested=lqmExactRequestedMap(needs);
  return Object.keys(requested).sort().map(key=>{
    const split=key.lastIndexOf('|');
    const charity=key.slice(0,split),size=key.slice(split+1);
    const needed=Math.max(0,Number(requested[key]||0));
    const available=Math.max(0,Number(inventory[key]||0));
    return{key,charity,size,needed,available,applied:Math.min(needed,available),shortage:Math.max(0,needed-available)};
  });
}

quiltsToCompleteTotal=function(){
  return lqmPlanningTotalsExact().reduce((sum,row)=>sum+row.shortage,0);
};
shortageTotal=function(){return quiltsToCompleteTotal()};

homeCharitySummaries=function(){
  const inventory=lqmOfficialInvMap(),requested=lqmExactRequestedMap(upcoming());
  const names=unique([
    ...data.charities,
    ...Object.keys(inventory).map(key=>key.slice(0,key.lastIndexOf('|'))),
    ...Object.keys(requested).map(key=>key.slice(0,key.lastIndexOf('|')))
  ]).filter(charity=>!lqmIsTestingStorageCharity(charity)).sort((a,b)=>a.localeCompare(b));
  return names.map(charity=>{
    const prefix=charity+'|';
    const keys=unique([...Object.keys(inventory),...Object.keys(requested)]).filter(key=>key.startsWith(prefix));
    const onHand=keys.reduce((sum,key)=>sum+Number(inventory[key]||0),0);
    const requestedTotal=keys.reduce((sum,key)=>sum+Number(requested[key]||0),0);
    const toComplete=keys.reduce((sum,key)=>sum+Math.max(0,Number(requested[key]||0)-Math.max(0,Number(inventory[key]||0))),0);
    return{charity,onHand,requested:requestedTotal,toComplete};
  });
};

reportComparisonGroups=function(){
  const inventory=lqmOfficialInvMap(),requested=lqmExactRequestedMap(upcoming());
  const charities=unique([
    ...data.charities,
    ...Object.keys(inventory).map(k=>k.slice(0,k.lastIndexOf('|'))),
    ...Object.keys(requested).map(k=>k.slice(0,k.lastIndexOf('|')))
  ]).filter(charity=>!lqmIsTestingStorageCharity(charity)).sort((a,b)=>a.localeCompare(b));
  return charities.map(charity=>{
    const prefix=charity+'|';
    const sizes=unique([
      ...data.sizes,
      ...Object.keys(inventory).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)),
      ...Object.keys(requested).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length))
    ]).map(size=>{
      const key=charity+'|'+size;
      const onHand=Number(inventory[key]||0),requestedNeeds=Number(requested[key]||0);
      return{size,onHand,requestedNeeds,toComplete:Math.max(0,requestedNeeds-Math.max(0,onHand))};
    }).filter(row=>row.onHand!==0||row.requestedNeeds!==0).sort((a,b)=>a.size.localeCompare(b.size));
    if(!sizes.length)sizes.push({size:'',onHand:0,requestedNeeds:0,toComplete:0,empty:true});
    const totals=sizes.reduce((out,row)=>({
      onHand:out.onHand+row.onHand,
      requestedNeeds:out.requestedNeeds+row.requestedNeeds,
      toComplete:out.toComplete+row.toComplete
    }),{onHand:0,requestedNeeds:0,toComplete:0});
    return{charity,sizes,...totals};
  });
};

yearlyStatistics=function(year=Number(monthNow().slice(0,4))){
  const selectedYear=Number(year)||Number(monthNow().slice(0,4));
  const transactions=data.transactions.filter(t=>lqmOfficialTransaction(t)&&yearOf(t.date)===selectedYear);
  const made=transactions.filter(t=>t.type==='IN'&&!['NEED_DISTRIBUTION_CORRECTION','HOLD_RETURN'].includes(t.sourceType)).reduce((sum,t)=>sum+Math.max(0,Number(t.qty)||0),0);
  const distributed=Math.max(0,transactions.reduce((sum,t)=>sum+distributionActivityValue(t),0));
  const charityDistributionTotals={};
  transactions.forEach(t=>{const amount=distributionActivityValue(t);if(amount&&t.charity)charityDistributionTotals[t.charity]=(charityDistributionTotals[t.charity]||0)+amount});
  const charitiesServed=Object.values(charityDistributionTotals).filter(amount=>amount>0).length;
  const lifetimeDistributed=Math.max(0,data.transactions.filter(lqmOfficialTransaction).reduce((sum,t)=>sum+distributionActivityValue(t),0));
  const yearNeeds=data.needs.filter(n=>yearOf(n.month)===selectedYear&&!lqmIsTestingStorageCharity(n.charity));
  const planningRows=lqmPlanningTotalsExact(yearNeeds);
  const usableInventory=Math.max(0,lqmOfficialInventoryTotal());
  const remainingCalendarNeed=planningRows.reduce((sum,row)=>sum+row.needed,0);
  const inventoryApplied=planningRows.reduce((sum,row)=>sum+row.applied,0);
  const stillToMake=planningRows.reduce((sum,row)=>sum+row.shortage,0);
  const unmatchedInventory=Math.max(0,usableInventory-inventoryApplied);
  const requested=yearNeeds.reduce((sum,n)=>sum+Math.max(0,Number(n.qty)||0),0);
  return{
    year:selectedYear,made,distributed,
    netChange:transactions.reduce((sum,t)=>sum+value(t),0),
    currentInventory:usableInventory,usableInventory,remainingCalendarNeed,inventoryApplied,unmatchedInventory,stillToMake,requested,
    projectedYearEndMade:made+stillToMake,charitiesServed,lifetimeDistributed,reportDate:today()
  };
};

yearlyStatisticsHTML=function(stats){
  return`
    <div class="yearly-stat yearly-primary year-end-projection"><b>${stats.projectedYearEndMade}</b><span>Projected Total Quilts Made by Year End</span></div>
    <div class="yearly-stat yearly-primary"><b>${stats.made}</b><span>Quilts Made So Far in ${stats.year}</span></div>
    <div class="yearly-stat yearly-primary"><b class="${stats.stillToMake?'negative':'positive'}">${stats.stillToMake}</b><span>Quilts Still to Be Made for ${stats.year}</span></div>
    <div class="yearly-stat yearly-primary"><b>${stats.distributed}</b><span>Quilts Distributed in ${stats.year}</span></div>
    <div class="yearly-stat"><b>${stats.remainingCalendarNeed}</b><span>Remaining Calendar Need</span></div>
    <div class="yearly-stat"><b>${stats.usableInventory}</b><span>Current Usable Inventory</span></div>
    <div class="yearly-stat"><b>${stats.inventoryApplied}</b><span>Inventory Matching Exact Charity and Size</span></div>
    <div class="yearly-stat"><b>${stats.unmatchedInventory}</b><span>Other Inventory Not Matched to Current Need</span></div>
    <div class="yearly-stat"><b>${stats.charitiesServed}</b><span>Charities Served</span></div>
    <div class="yearly-stat"><b>${stats.lifetimeDistributed}</b><span>Lifetime Quilts Distributed</span></div>`;
};

renderMeetingReport=function(){
  lqm7845RenderMeetingReport();
  const box=el('meetingReport');if(!box)return;
  const stats=yearlyStatistics(selectedStatisticsYear());
  const note=box.querySelector('.yearly-print-summary');
  if(note)note.innerHTML=`
    <b>Projected total made by year end: ${stats.projectedYearEndMade}</b> · Made so far ${stats.made} · Still to be made ${stats.stillToMake} · Distributed ${stats.distributed}<br>
    ${stats.stillToMake} still to be made = ${stats.remainingCalendarNeed} remaining calendar need - ${stats.inventoryApplied} inventory matching the exact charity and size.<br>
    ${stats.unmatchedInventory} other current quilts remain in storage but do not reduce an exact charity-and-size shortage.<br>
    Projection for ${stats.year} = ${stats.made} made so far + ${stats.stillToMake} still to be made.`;
};

renderReports=function(){
  lqm7845RenderReports();
  const stats=yearlyStatistics(selectedStatisticsYear());
  const note=el('yearlyProjectionFormulaNote');
  if(note)note.innerHTML=`<b>${stats.stillToMake} quilts still to be made</b> = ${stats.remainingCalendarNeed} remaining calendar need - ${stats.inventoryApplied} inventory matching the exact charity and size.<br><b>${stats.unmatchedInventory} other current quilts</b> remain in storage but do not reduce demand for a different charity or size.<br><b>${stats.projectedYearEndMade} projected quilts made by the end of ${stats.year}</b> = ${stats.made} made so far + ${stats.stillToMake} still to be made. Quilts distributed (${stats.distributed}) remain separate.`;
  if(el('customReportPreview')?.dataset.rendered==='true')renderCustomReportPreview(false);
};
// ===== End Update 7.8.46 =====

// ===== Love Quilts Manager Update 7.8.47 =====
// iPhone direct printing, active-record totals, shared audit history,
// printable blank inventory sheet, and a customizable organization logo.

const LQM_DEFAULT_LOGO='icons/love-quilts-manager-512-v7818.png?v=7.8.69';
const LQM_AUDIT_LIMIT=200;

// Unassigned/Storage is now a valid active inventory category. It counts in
// inventory and yearly activity, but exact-match planning still requires the
// same charity and quilt size before inventory reduces a calendar shortage.
lqmIsTestingStorageCharity=function(){return false};

function lqmStable(value){try{return JSON.stringify(value)}catch{return''}}
function lqmAuditRecordSnapshot(record,type){
  if(!record)return null;
  if(type==='Inventory')return{
    id:record.id,date:record.date,type:record.type,charity:record.charity,size:record.size,qty:Number(record.qty||0),
    adjustment:Number(record.adjustment||0),note:record.note||'',sourceNeedId:record.sourceNeedId||'',sourceType:record.sourceType||'',
    createdBy:record.createdBy||'',createdAt:record.createdAt||'',updatedBy:record.updatedBy||'',updatedAt:record.updatedAt||''
  };
  if(type==='Charity Need')return{
    id:record.id,month:record.month,charity:record.charity,size:record.size,qty:Number(record.qty||0),note:record.note||'',
    fulfilledQty:Number(record.fulfilledQty||0),fulfilledDate:record.fulfilledDate||'',autoOutQty:Number(record.autoOutQty||0),
    createdBy:record.createdBy||'',createdAt:record.createdAt||'',updatedBy:record.updatedBy||'',updatedAt:record.updatedAt||''
  };
  return clone(record);
}
function lqmAuditSnapshot(source=data){
  return{
    transactions:(source.transactions||[]).map(record=>lqmAuditRecordSnapshot(record,'Inventory')),
    needs:(source.needs||[]).map(record=>lqmAuditRecordSnapshot(record,'Charity Need')),
    charities:[...(source.charities||[])],sizes:[...(source.sizes||[])],
    settings:{
      orgName:source.orgName||'',appName:source.appName||'',itemName:source.itemName||'',reportTitle:source.reportTitle||'',headerTagline:source.headerTagline||'',
      splashTag:source.splashTag||'',splashMessage:source.splashMessage||'',futureMessage:source.futureMessage||'',
      navHomeLabel:source.navHomeLabel||'',navInventoryLabel:source.navInventoryLabel||'',navNeedsLabel:source.navNeedsLabel||'',
      navReportsLabel:source.navReportsLabel||'',navSettingsLabel:source.navSettingsLabel||'',homeAtAGlance:source.homeAtAGlance||'',
      homeStorageLabel:source.homeStorageLabel||'',homeNeededLabel:source.homeNeededLabel||'',homeDifferenceLabel:source.homeDifferenceLabel||'',
      homeCalendarHeading:source.homeCalendarHeading||'',homeActionsHeading:source.homeActionsHeading||'',customLogo:!!source.customLogo,
      charitySizes:clone(source.charitySizes||{})
    }
  };
}
function lqmAuditSummary(record,type){
  if(type==='Inventory'){
    const amount=record.type==='ADJUST'?(Number(record.adjustment)||Number(record.qty)||0):Number(record.qty||0);
    return`${record.type==='ADJUST'?'Adjustment':record.type} ${amount} · ${record.charity} · ${record.size} · ${fmtDate(record.date)}`;
  }
  if(type==='Charity Need')return`${record.charity} · ${record.size} · ${record.qty} requested for ${fmtMonth(record.month)} · ${record.fulfilledQty||0} distributed`;
  return'';
}
function lqmAppendAudit(action,recordType,recordId,summary,before=null,after=null){
  if(!Array.isArray(data.auditLog))data.auditLog=[];
  data.auditLog.unshift(normalizeAuditEntry({id:uid(),timestamp:nowIso(),user:currentUserEmail(),action,recordType,recordId,summary,before,after}));
  data.auditLog=data.auditLog.slice(0,LQM_AUDIT_LIMIT);
}
function lqmAuditMap(list){const map=new Map();(list||[]).forEach(item=>map.set(String(item.id||''),item));return map}
function lqmAuditRecordChanges(beforeList,afterList,type,reason){
  const before=lqmAuditMap(beforeList),after=lqmAuditMap(afterList),ids=unique([...before.keys(),...after.keys()]);
  ids.forEach(id=>{
    const oldRecord=before.get(id),newRecord=after.get(id);
    if(!oldRecord&&newRecord)lqmAppendAudit('Created',type,id,lqmAuditSummary(newRecord,type),null,newRecord);
    else if(oldRecord&&!newRecord)lqmAppendAudit('Deleted',type,id,lqmAuditSummary(oldRecord,type),oldRecord,null);
    else if(oldRecord&&newRecord&&lqmStable(oldRecord)!==lqmStable(newRecord))lqmAppendAudit('Edited',type,id,`${lqmAuditSummary(newRecord,type)} · ${reason}`,oldRecord,newRecord);
  });
}
function lqmRecordAuditDiff(before,after,reason='Saved automatically'){
  const lower=String(reason||'').toLowerCase();
  const bulk=['restored','reset','cleared','started fresh','renamed from'].some(term=>lower.includes(term));
  if(bulk){
    lqmAppendAudit('Bulk Change','System','',String(reason),
      {inventoryRecords:before.transactions.length,needRecords:before.needs.length,charities:before.charities.length,sizes:before.sizes.length},
      {inventoryRecords:after.transactions.length,needRecords:after.needs.length,charities:after.charities.length,sizes:after.sizes.length});
    return;
  }
  lqmAuditRecordChanges(before.transactions,after.transactions,'Inventory',reason);
  lqmAuditRecordChanges(before.needs,after.needs,'Charity Need',reason);
  if(lqmStable(before.charities)!==lqmStable(after.charities)||lqmStable(before.sizes)!==lqmStable(after.sizes)){
    lqmAppendAudit('List Changed','Settings','',String(reason),{charities:before.charities,sizes:before.sizes},{charities:after.charities,sizes:after.sizes});
  }
  if(lqmStable(before.settings)!==lqmStable(after.settings)){
    const logoChanged=before.settings.customLogo!==after.settings.customLogo;
    lqmAppendAudit('Settings Changed','Settings','',logoChanged?(after.settings.customLogo?'Custom logo added or replaced':'Custom logo reset to the original'):String(reason),before.settings,after.settings);
  }
}

let lqm7847AuditBaseline=lqmAuditSnapshot();
let lqm7847AuditHistoryBaseline=clone(data.auditLog||[]);
const lqm7847BaseSave=save;
save=function(reason='Saved automatically',options={}){
  const lower=String(reason||'').toLowerCase();
  if(['restored','reset'].some(term=>lower.includes(term))&&lqm7847AuditHistoryBaseline.length){
    const merged=new Map();[...(data.auditLog||[]),...lqm7847AuditHistoryBaseline].forEach(entry=>{if(entry?.id&&!merged.has(entry.id))merged.set(entry.id,normalizeAuditEntry(entry))});
    data.auditLog=[...merged.values()].sort((a,b)=>String(b.timestamp).localeCompare(String(a.timestamp))).slice(0,LQM_AUDIT_LIMIT);
  }
  const next=lqmAuditSnapshot();
  if(lqm7847AuditBaseline)lqmRecordAuditDiff(lqm7847AuditBaseline,next,reason);
  const result=lqm7847BaseSave(reason,options);
  lqm7847AuditBaseline=lqmAuditSnapshot();lqm7847AuditHistoryBaseline=clone(data.auditLog||[]);
  renderAuditHistory();
  return result;
};
const lqm7847BaseApplyRemoteData=window.lqApplyRemoteData;
window.lqApplyRemoteData=(remoteData,reason='shared-device update')=>{
  const changed=lqm7847BaseApplyRemoteData(remoteData,reason);
  lqm7847AuditBaseline=lqmAuditSnapshot();lqm7847AuditHistoryBaseline=clone(data.auditLog||[]);
  applyCustomLogo();renderAuditHistory();
  return changed;
};

function lqmAuditDetail(value){return value?`<pre>${esc(JSON.stringify(value,null,2))}</pre>`:''}
function renderAuditHistory(){
  const target=el('auditHistoryList'),count=el('auditHistoryCount');if(!target)return;
  const list=[...(data.auditLog||[])].sort((a,b)=>String(b.timestamp).localeCompare(String(a.timestamp)));
  if(count)count.textContent=`${list.length} ${list.length===1?'audit entry':'audit entries'} retained and synchronized.`;
  target.innerHTML=list.length?list.map(entry=>`<details class="audit-history-entry"><summary><span><b>${esc(entry.action)} · ${esc(entry.recordType)}</b><small>${esc(entry.summary||'Recorded change')}</small></span><time>${esc(fmtDateTime(entry.timestamp))}</time></summary><div class="audit-history-body"><div><b>User</b><span>${esc(entry.user||'This device')}</span></div>${entry.recordId?`<div><b>Record ID</b><span>${esc(entry.recordId)}</span></div>`:''}${entry.before?`<h4>Before</h4>${lqmAuditDetail(entry.before)}`:''}${entry.after?`<h4>After</h4>${lqmAuditDetail(entry.after)}`:''}</div></details>`).join(''):'<div class="empty">No audited changes have been recorded yet.</div>';
}
function lqmAuditHistoryMarkup(){
  const list=[...(data.auditLog||[])].sort((a,b)=>String(b.timestamp).localeCompare(String(a.timestamp)));
  return`<section class="audit-print-sheet">${lqmReportBrandHTML('Audit History')}<h1>Audit History</h1><div class="small">Generated ${esc(new Date().toLocaleString())} · ${list.length} entries</div><table><thead><tr><th>Date</th><th>User</th><th>Action</th><th>Record</th><th>Summary</th></tr></thead><tbody>${list.map(entry=>`<tr><td>${esc(fmtDateTime(entry.timestamp))}</td><td>${esc(entry.user||'')}</td><td>${esc(entry.action)}</td><td>${esc(entry.recordType)}${entry.recordId?`<br><small>${esc(entry.recordId)}</small>`:''}</td><td>${esc(entry.summary||'')}</td></tr>`).join('')||'<tr><td colspan="5">No audit entries.</td></tr>'}</tbody></table></section>`;
}
function printAuditHistory(){lqmPrintSnapshot(lqmAuditHistoryMarkup(),'print-audit','letter portrait','.4in','auditNotice')}
function downloadAuditHistory(){
  const rows=[['Date and Time','User','Action','Record Type','Record ID','Summary','Before','After']];
  [...(data.auditLog||[])].sort((a,b)=>String(b.timestamp).localeCompare(String(a.timestamp))).forEach(entry=>rows.push([entry.timestamp,entry.user,entry.action,entry.recordType,entry.recordId,entry.summary,entry.before?JSON.stringify(entry.before):'',entry.after?JSON.stringify(entry.after):'']));
  const csv=rows.map(row=>row.map(value=>`"${String(value??'').replace(/"/g,'""')}"`).join(',')).join('\n');
  download(`${filePart(data.itemName)}_Audit_History_${today()}.csv`,csv,'text/csv');notice('auditNotice','Audit History downloaded.',true);
}

function lqmEffectiveLogo(){const custom=String(data.customLogo||'').trim();if(custom)return custom;const builtIn=el('splashAppLogo');return String(builtIn?.currentSrc||builtIn?.src||LQM_DEFAULT_LOGO)}
function applyCustomLogo(){
  const source=lqmEffectiveLogo();
  ['splashAppLogo','headerAppLogo','customLogoPreview'].forEach(id=>{const image=el(id);if(image&&image.getAttribute('src')!==source)image.setAttribute('src',source)});
  const status=el('customLogoStatus');if(status)status.textContent=data.customLogo?'Custom logo is active and shared with approved devices.':'The original Love Quilts logo is active.';
}
function lqmLoadImage(source){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('The image could not be opened.'));image.src=source})}
function lqmReadFile(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('The image could not be read.'));reader.readAsDataURL(file)})}
async function lqmResizeLogo(file){
  if(!file||!String(file.type||'').startsWith('image/'))throw new Error('Choose a PNG, JPG, or WebP image.');
  if(file.size>8*1024*1024)throw new Error('The selected image is too large. Choose an image under 8 MB.');
  const source=await lqmReadFile(file),image=await lqmLoadImage(source);
  const attempts=[[512,.86],[420,.78],[340,.70],[280,.62]];
  for(const [limit,quality] of attempts){
    const scale=Math.min(1,limit/Math.max(image.naturalWidth||image.width,image.naturalHeight||image.height));
    const width=Math.max(1,Math.round((image.naturalWidth||image.width)*scale)),height=Math.max(1,Math.round((image.naturalHeight||image.height)*scale));
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d');context.fillStyle='#ffffff';context.fillRect(0,0,width,height);context.drawImage(image,0,0,width,height);
    const result=canvas.toDataURL('image/jpeg',quality);if(result.length<=350000)return result;
  }
  throw new Error('The logo could not be reduced enough for safe synchronization. Try a smaller image.');
}
async function handleCustomLogoUpload(event){
  const input=event?.target,file=input?.files?.[0];if(!file)return;
  try{
    notice('customLogoNotice','Preparing the logo…');
    data.customLogo=await lqmResizeLogo(file);save('Custom logo changed');applyCustomLogo();renderAll();notice('customLogoNotice','Custom logo saved and queued for synchronization.',true);
  }catch(error){console.error(error);notice('customLogoNotice',error.message||'The logo could not be saved.')}finally{if(input)input.value=''}
}
function resetCustomLogo(){
  if(!data.customLogo)return notice('customLogoNotice','The original logo is already active.',true);
  data.customLogo='';save('Custom logo reset');applyCustomLogo();renderAll();notice('customLogoNotice','Original Love Quilts logo restored.',true);
}
function lqmReportBrandHTML(title=''){
  return`<div class="lqm-report-brand"><img src="${esc(lqmEffectiveLogo())}" alt="Organization logo"><div><b>${esc(data.orgName)}</b><span>${esc(title||data.appName)}</span></div></div>`;
}

const lqm7847BaseRenderCalendarPrintReport=renderCalendarPrintReport;
renderCalendarPrintReport=function(source='needs'){
  lqm7847BaseRenderCalendarPrintReport(source);const target=el('calendarPrintReport');
  if(target&&!target.querySelector('.lqm-report-brand'))target.insertAdjacentHTML('afterbegin',lqmReportBrandHTML(`${data.homeCalendarHeading}`));
};
const lqm7847BaseRenderHomeSummaryReport=renderHomeSummaryReport;
renderHomeSummaryReport=function(){lqm7847BaseRenderHomeSummaryReport();const target=el('homeSummaryReport');if(target&&!target.querySelector('.lqm-report-brand'))target.insertAdjacentHTML('afterbegin',lqmReportBrandHTML('Home Summary'))};
const lqm7847BaseRenderMeetingReport=renderMeetingReport;
renderMeetingReport=function(){lqm7847BaseRenderMeetingReport();const target=el('meetingReport');if(target&&!target.querySelector('.lqm-report-brand'))target.insertAdjacentHTML('afterbegin',lqmReportBrandHTML('Compact Meeting Report'))};
const lqm7847BaseFullReportMarkup=lqmFullReportMarkup;
lqmFullReportMarkup=function(){return lqmReportBrandHTML('Full Report')+lqm7847BaseFullReportMarkup()};
const lqm7847BaseBuildCustomReportHTML=buildCustomReportHTML;
buildCustomReportHTML=function(options){
  const html=lqm7847BaseBuildCustomReportHTML(options),logo=`<img class="newsletter-logo" src="${esc(lqmEffectiveLogo())}" alt="Organization logo">`;
  return html.replace('<header class="newsletter-header">',`<header class="newsletter-header">${logo}`);
};

function lqmBlankInventoryMatrix(){
  const sizes=[...(data.sizes||[])].sort((a,b)=>a.localeCompare(b)),charities=[...(data.charities||[])].sort((a,b)=>a.localeCompare(b));
  return`<table class="blank-inventory-table"><thead><tr><th>Charity / Storage</th>${sizes.map(size=>`<th>${esc(size)}</th>`).join('')}<th>Total</th></tr></thead><tbody>${charities.map(charity=>`<tr><th>${esc(charity)}</th>${sizes.map(()=>'<td><span></span></td>').join('')}<td><span></span></td></tr>`).join('')}</tbody></table>`;
}
function blankInventorySheetHTML(){
  return`<section class="blank-inventory-sheet">${lqmReportBrandHTML('Blank Inventory and Needs Worksheet')}<div class="blank-sheet-heading"><div><h1>Blank Inventory and Needs Worksheet</h1><p>Use this paper form to collect counts before entering them into the app.</p></div><div class="blank-sheet-fields"><span>Date: __________________</span><span>Completed by: __________________</span></div></div><h2>Current Inventory Count</h2>${lqmBlankInventoryMatrix()}<h2>Quilts Needed</h2><table class="blank-needs-table"><thead><tr><th>Month Needed</th><th>Charity</th><th>Quilt Size</th><th>Quantity</th><th>Notes</th></tr></thead><tbody>${Array.from({length:10},()=>'<tr><td></td><td></td><td></td><td></td><td></td></tr>').join('')}</tbody></table><div class="blank-notes"><b>Additional Notes</b><span></span><span></span><span></span></div><footer>${esc(COPYRIGHT_TEXT)} Personal and authorized guild use only.</footer></section>`;
}
function printBlankInventorySheet(){lqmPrintSnapshot(blankInventorySheetHTML(),'print-blank-sheet','letter portrait','.3in','reportNotice')}

// On iPhone/iPad, call print directly from the original tap instead of waiting
// for document.fonts.ready and a timer. The asynchronous wait was the remaining
// source of the noticeable print-dialog delay.
lqmPrintSnapshot=function(markup,className,pageSize='letter portrait',margin='.35in',noticeId='reportNotice'){
  if(lqmPrintBusy){notice(noticeId,'The print window is already opening. Please wait for it to finish.');return}
  clearPrintMode();lqmPrintBusy=true;lqmSetPrintButtons(true);
  document.body.classList.add(className,'lqm-print-stage-active');
  const stage=document.createElement('div');stage.id='lqmPrintStage';stage.innerHTML=markup;document.body.appendChild(stage);
  const style=document.createElement('style');style.id='lqmPrintSnapshotStyle';
  style.textContent=`@media screen{#lqmPrintStage{display:none}}@media print{@page{size:${pageSize};margin:${margin}}body.lqm-print-stage-active>*:not(#lqmPrintStage){display:none!important}body.lqm-print-stage-active #lqmPrintStage{display:block!important;width:100%!important;margin:0!important;padding:0!important}}`;
  document.head.appendChild(style);
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const openPrint=()=>{try{stage.getBoundingClientRect();window.print()}catch(error){console.error(error);notice(noticeId,'Printing could not open on this device.');clearPrintMode()}};
  if(ios)openPrint();else requestAnimationFrame(()=>setTimeout(openPrint,20));
  lqmPrintTimer=setTimeout(clearPrintMode,60000);
};

const lqm7847BaseRenderAll=renderAll;
renderAll=function(){lqm7847BaseRenderAll();applyCustomLogo();renderAuditHistory()};
applyCustomLogo();renderAuditHistory();
// ===== End Update 7.8.48 =====



// ===== Love Quilts Manager Update 7.8.48 =====
// Corrects the blank worksheet action by using the proven PDF path.
// The custom logo remains synchronized and is displayed in the shared header
// on every main tab with an improved integrated layout.

function makeBlankInventoryPDF(){
  const charities=[...(data.charities||[])].sort((a,b)=>a.localeCompare(b));
  const sizes=[...(data.sizes||[])].sort((a,b)=>a.localeCompare(b));
  const pages=[];
  const addPage=()=>{const page={commands:[]};pages.push(page);return page};
  const text=(page,x,y,value,size=9,bold=false)=>page.commands.push(`BT /${bold?'F2':'F1'} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfEscape(value)}) Tj ET`);
  const line=(page,x1,y1,x2,y2,w=.5)=>page.commands.push(`${w} w ${x1} ${y1} m ${x2} ${y2} l S`);
  const rect=(page,x,y,w,h,weight=.6)=>page.commands.push(`${weight} w ${x} ${y} ${w} ${h} re S`);
  const shade=(page,x,y,w,h)=>page.commands.push(`0.94 g ${x} ${y} ${w} ${h} re f 0 g`);
  const header=(page,title,subtitle='')=>{
    text(page,36,580,pdfFit(data.orgName.toUpperCase(),90),8,true);
    text(page,36,564,pdfFit(data.appName,90),15,true);
    text(page,36,546,pdfFit(title,90),18,true);
    if(subtitle)text(page,36,533,pdfFit(subtitle,110),8,false);
    text(page,575,576,'Date: ____________________',9,false);
    text(page,575,560,'Completed by: ____________________',9,false);
    line(page,36,525,756,525,.8);
  };

  // Inventory matrix pages. Repeat headers when the charity list needs more space.
  const maxRowsPerPage=11;
  const groups=[];
  for(let i=0;i<Math.max(1,charities.length);i+=maxRowsPerPage)groups.push(charities.slice(i,i+maxRowsPerPage));
  if(!charities.length)groups[0]=[];
  groups.forEach((group,pageIndex)=>{
    const page=addPage();
    header(page,'Blank Inventory Count Worksheet',pageIndex?`Inventory page ${pageIndex+1}`:'Write the current quantity for each charity and quilt size.');
    const left=36,right=756,top=512,rowH=34;
    const charityW=180,totalW=66;
    const sizeCount=Math.max(1,sizes.length);
    const sizeW=(right-left-charityW-totalW)/sizeCount;
    shade(page,left,top-rowH,right-left,rowH);
    rect(page,left,top-rowH,right-left,rowH);
    let x=left;
    text(page,x+7,top-21,'CHARITY / STORAGE',8,true);x+=charityW;line(page,x,top,x,top-rowH,.5);
    (sizes.length?sizes:['Quilt Size']).forEach(size=>{text(page,x+6,top-21,pdfFit(size,Math.max(10,Math.floor(sizeW/5.2))),7.5,true);x+=sizeW;line(page,x,top,x,top-rowH,.5)});
    text(page,x+12,top-21,'TOTAL',8,true);
    let y=top-rowH;
    const rows=group.length?group:[''];
    rows.forEach((charity,rowIndex)=>{
      const next=y-rowH;if(rowIndex%2===1)shade(page,left,next,right-left,rowH);
      rect(page,left,next,right-left,rowH);
      let cx=left+charityW;line(page,cx,y,cx,next,.5);
      text(page,left+7,next+12,pdfFit(charity,31),8.5,!!charity);
      for(let i=0;i<sizeCount;i++){cx+=sizeW;line(page,cx,y,cx,next,.5)}
      y=next;
    });
    text(page,36,67,'Inventory notes:',9,true);
    [55,41,27].forEach(py=>line(page,36,py,756,py,.5));
    text(page,36,18,pdfFit(COPYRIGHT_PDF,88),6.2,false);text(page,36,8,'Personal and authorized guild use only.',6.2,false);text(page,710,8,`v${VERSION}`,6.2,false);
  });

  // Needs worksheet page.
  const needs=addPage();
  header(needs,'Blank Quilts Needed Worksheet','Record requests before entering them into the app.');
  const left=36,right=756,top=512,rowH=29;
  const widths=[92,170,155,70,right-left-92-170-155-70];
  const headings=['MONTH NEEDED','CHARITY','QUILT SIZE','QUANTITY','NOTES'];
  shade(needs,left,top-rowH,right-left,rowH);rect(needs,left,top-rowH,right-left,rowH);
  let x=left;
  headings.forEach((heading,i)=>{text(needs,x+6,top-18,heading,7.5,true);x+=widths[i];if(i<headings.length-1)line(needs,x,top,x,top-rowH,.5)});
  let y=top-rowH;
  for(let row=0;row<13;row++){
    const next=y-rowH;if(row%2===1)shade(needs,left,next,right-left,rowH);rect(needs,left,next,right-left,rowH);
    let cx=left;for(let i=0;i<widths.length-1;i++){cx+=widths[i];line(needs,cx,y,cx,next,.5)}y=next;
  }
  text(needs,36,67,'Additional notes:',9,true);[55,41,27].forEach(py=>line(needs,36,py,756,py,.5));
  text(needs,36,18,pdfFit(COPYRIGHT_PDF,88),6.2,false);text(needs,36,8,'Personal and authorized guild use only.',6.2,false);text(needs,710,8,`v${VERSION}`,6.2,false);

  const pageIds=pages.map((_,i)=>5+i*2),objects=[];
  objects[1]='<< /Type /Catalog /Pages 2 0 R >>';
  objects[2]=`<< /Type /Pages /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  objects[4]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';
  pages.forEach((page,i)=>{
    const pageId=5+i*2,contentId=pageId+1,content=page.commands.join('\n')+'\n';
    objects[pageId]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId]=`<< /Length ${content.length} >>\nstream\n${content}endstream`;
  });
  let pdf='%PDF-1.4\n%1234\n';const offsets=[0];
  for(let i=1;i<objects.length;i++){offsets[i]=pdf.length;pdf+=`${i} 0 obj\n${objects[i]}\nendobj\n`}
  const xref=pdf.length;pdf+=`xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for(let i=1;i<objects.length;i++)pdf+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;
  pdf+=`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes=new Uint8Array(pdf.length);for(let i=0;i<pdf.length;i++)bytes[i]=pdf.charCodeAt(i)&255;return bytes;
}
function exportBlankInventoryPDF(){
  try{
    const bytes=makeBlankInventoryPDF();
    downloadBlob(`${filePart(data.itemName)}_Blank_Inventory_and_Needs_${today()}.pdf`,new Blob([bytes],{type:'application/pdf'}));
    notice('reportNotice','Blank inventory-and-needs PDF created. Open the PDF to print it.',true);
  }catch(error){console.error('Blank worksheet PDF failed',error);notice('reportNotice','The blank worksheet PDF could not be created. Refresh the app and try again.')}
}
// Preserve compatibility with the 7.8.47 button and any cached screen markup.
printBlankInventorySheet=function(){exportBlankInventoryPDF()};
// ===== End Update 7.8.48 =====

// ===== Love Quilts Manager Update 7.8.49 =====
// Data-accuracy correction for historical Unassigned/Storage test records.
// Active Unassigned/Storage inventory remains valid current inventory, but an
// unlinked OUT from that holding category is not a charity distribution.

const LQM_7849_ARCHIVED_STORAGE_TRANSACTION_IDS=new Set([
  'ms09m2475yy1ui','ms09ogku6us9ix','ms0acgq68fcv48','ms0acxm7jj7rcz'
]);
const LQM_7849_SYNC_FLAG='love_quilts_7849_accuracy_sync_v1';

function lqm7849IsUnassignedStorageCharity(name){
  const normalized=String(name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  return normalized.startsWith('unas')&&normalized.includes('storage');
}

function lqm7849ArchiveDeletedStorageTests(target){
  if(!target||!Array.isArray(target.transactions))return false;
  const removed=target.transactions.filter(record=>LQM_7849_ARCHIVED_STORAGE_TRANSACTION_IDS.has(String(record.id||'')));
  if(!removed.length)return false;
  target.transactions=target.transactions.filter(record=>!LQM_7849_ARCHIVED_STORAGE_TRANSACTION_IDS.has(String(record.id||'')));
  if(!Array.isArray(target.auditLog))target.auditLog=[];
  const existing=new Set(target.auditLog.map(entry=>String(entry.id||'')));
  removed.forEach(record=>{
    const auditId=`lqm7849-archive-${record.id}`;
    if(existing.has(auditId))return;
    target.auditLog.push(normalizeAuditEntry({
      id:auditId,
      timestamp:nowIso(),
      user:record.updatedBy||record.createdBy||currentUserEmail(),
      action:'Archived from Totals',
      recordType:'Inventory',
      recordId:String(record.id||''),
      summary:`Historical Unassigned/Storage test record removed from operational totals: ${record.type} ${Number(record.qty||0)} · ${record.size||''} · ${fmtDate(record.date||'')}`,
      before:clone(record),
      after:null
    }));
    existing.add(auditId);
  });
  target.auditLog=target.auditLog.sort((a,b)=>String(b.timestamp||'').localeCompare(String(a.timestamp||''))).slice(0,LQM_AUDIT_LIMIT);
  return true;
}

// Every remaining transaction is an active record and therefore counts in
// current inventory. Unassigned/Storage is excluded only from charity-need
// matching and from unlinked distribution activity.
lqmIsTestingStorageCharity=lqm7849IsUnassignedStorageCharity;
lqmOfficialTransaction=record=>!!record;
lqmOfficialInventoryTotal=function(exclude=null){
  return data.transactions.filter(record=>record.id!==exclude).reduce((sum,record)=>sum+value(record),0);
};
totalOnHand=function(exclude=null){return lqmOfficialInventoryTotal(exclude)};

const lqm7848BaseDistributionActivityValue=distributionActivityValue;
distributionActivityValue=function(record){
  if(!record)return 0;
  const amount=Math.max(0,Number(record.qty)||0);
  if(record.type==='IN'&&record.sourceType==='NEED_DISTRIBUTION_CORRECTION')return-amount;
  if(record.type!=='OUT'||record.sourceType==='HOLD_TRANSFER_OUT')return 0;
  if(lqm7849IsUnassignedStorageCharity(record.charity)&&!record.sourceNeedId&&record.sourceType!=='HOLD_DISTRIBUTION')return 0;
  return amount;
};

// Normalize imported, restored, and Firebase data through the same correction
// so archived records cannot re-enter operational totals from another device.
const lqm7848BaseNormalizeData=normalizeData;
normalizeData=function(source={}){
  const normalized=lqm7848BaseNormalizeData(source);
  lqm7849ArchiveDeletedStorageTests(normalized);
  return normalized;
};

const lqm7849CurrentDataChanged=lqm7849ArchiveDeletedStorageTests(data);
if(lqm7849CurrentDataChanged){
  lqm7847AuditBaseline=lqmAuditSnapshot();
  lqm7847AuditHistoryBaseline=clone(data.auditLog||[]);
}

function lqm7849QueueAccuracySync(){
  if(localStorage.getItem(LQM_7849_SYNC_FLAG)==='complete')return;
  let attempts=0;
  const queue=()=>{
    if(typeof window.lqFirebaseQueueSave==='function'){
      save('7.8.49 data accuracy correction: archived deleted Unassigned/Storage test records');
      localStorage.setItem(LQM_7849_SYNC_FLAG,'complete');
      return;
    }
    if(attempts++<120)setTimeout(queue,100);
  };
  setTimeout(queue,250);
}
document.addEventListener('DOMContentLoaded',lqm7849QueueAccuracySync,{once:true});
// ===== End Update 7.8.49 =====



// ===== Love Quilts Manager Update 7.8.50 =====
// iPhone PDF printing correction. Native window.print() does not reliably open
// from the installed iPhone PWA. Every user-facing print action below now uses
// the same direct PDF-download path already proven to open immediately on iPhone.
// This update changes output only; inventory, needs, audit, and total calculations
// remain exactly as verified in Update 7.8.49.

function lqm7850PdfDocument(title,subtitle,items,{landscape=false,filename='Love_Quilts_Report.pdf'}={}){
  const width=landscape?792:612,height=landscape?612:792,left=36,right=width-36,top=height-94,bottom=46;
  const pages=[];let page=null,y=top;
  const newPage=()=>{page={commands:[]};pages.push(page);y=top;return page};
  const put=(x,py,value,size=8,bold=false)=>page.commands.push(`BT /${bold?'F2':'F1'} ${size} Tf 1 0 0 1 ${x} ${py} Tm (${pdfEscape(value)}) Tj ET`);
  const rule=(py,w=.55)=>page.commands.push(`${w} w ${left} ${py} m ${right} ${py} l S`);
  const header=()=>{
    put(left,height-30,pdfFit(data.orgName.toUpperCase(),landscape?115:82),7.2,true);
    put(left,height-46,pdfFit(data.appName,landscape?95:70),15,true);
    put(left,height-61,pdfFit(title,landscape?120:92),9.5,true);
    if(subtitle)put(left,height-73,pdfFit(subtitle,landscape?130:100),7,false);
    rule(height-79,.8);
  };
  const ensure=(needed=14)=>{if(!page)newPage();if(y-needed<bottom){newPage();header()}};
  const addText=(value,{size=8,bold=false,indent=0,after=4,lineHeight=null}={})=>{
    const lh=lineHeight||Math.max(10,size+3),usable=right-left-indent,maxChars=Math.max(14,Math.floor(usable/(size*.55)));
    const lines=pdfWrap(String(value??''),maxChars);ensure(lines.length*lh+after);
    lines.forEach((part,index)=>put(left+indent,y-index*lh,part,size,bold));y-=lines.length*lh+after;
  };
  const addSection=value=>{ensure(28);put(left,y,String(value||'').toUpperCase(),10.5,true);rule(y-6,.65);y-=22};
  const addSpace=(amount=8)=>{ensure(amount);y-=amount};
  newPage();header();
  (items||[]).forEach(item=>{
    if(!item)return;
    if(item.type==='section')addSection(item.text);
    else if(item.type==='space')addSpace(item.amount||8);
    else addText(item.text,item);
  });
  pages.forEach((p,index)=>{
    p.commands.push(`0.5 w ${left} 34 m ${right} 34 l S`);
    p.commands.push(`BT /F1 6.2 Tf 1 0 0 1 ${left} 22 Tm (${pdfEscape(pdfFit(COPYRIGHT_PDF,landscape?105:82))}) Tj ET`);
    p.commands.push(`BT /F1 6.2 Tf 1 0 0 1 ${left} 12 Tm (${pdfEscape('Personal and authorized guild use only.')}) Tj ET`);
    p.commands.push(`BT /F1 6.2 Tf 1 0 0 1 ${right-96} 12 Tm (${pdfEscape(`Page ${index+1} of ${pages.length} - v${VERSION}`)}) Tj ET`);
  });
  const pageIds=pages.map((_,i)=>5+i*2),objects=[];
  objects[1]='<< /Type /Catalog /Pages 2 0 R >>';
  objects[2]=`<< /Type /Pages /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  objects[4]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';
  pages.forEach((p,i)=>{
    const pageId=5+i*2,contentId=pageId+1,content=p.commands.join('\n')+'\n';
    objects[pageId]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId]=`<< /Length ${content.length} >>\nstream\n${content}endstream`;
  });
  let pdf='%PDF-1.4\n%1234\n';const offsets=[0];
  for(let i=1;i<objects.length;i++){offsets[i]=pdf.length;pdf+=`${i} 0 obj\n${objects[i]}\nendobj\n`}
  const xref=pdf.length;pdf+=`xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for(let i=1;i<objects.length;i++)pdf+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;
  pdf+=`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes=new Uint8Array(pdf.length);for(let i=0;i<pdf.length;i++)bytes[i]=pdf.charCodeAt(i)&255;
  downloadBlob(filename,new Blob([bytes],{type:'application/pdf'}));return bytes;
}

function lqm7850HomeSummaryItems(){
  const stats=yearlyStatistics(Number(monthNow().slice(0,4))),items=[];
  items.push({type:'section',text:'At a Glance'});
  items.push({text:`${data.homeStorageLabel}: ${totalOnHand()} | ${data.homeNeededLabel}: ${totalNeeded()} | ${data.homeDifferenceLabel}: ${quiltsToCompleteTotal()}`,size:10,bold:true,after:8});
  items.push({text:`${stats.year} made: ${stats.made} | Distributed: ${stats.distributed} | Still to make: ${stats.stillToMake} | Projected made by year end: ${stats.projectedYearEndMade}`,size:8.5,after:8});
  items.push({type:'section',text:'Charity Summary'});
  const rows=homeCharitySummaries();
  if(!rows.length)items.push({text:'No active charity records.'});
  rows.forEach(row=>items.push({text:`${row.charity}: ${row.onHand} in storage | ${row.requested} needed | ${row.toComplete} still to make`,bold:true,after:3}));
  items.push({type:'section',text:'Upcoming Needs'});
  const needs=allocateNeedsForPlanning().filter(item=>item.n.month>=monthNow()&&item.remaining>0);
  if(!needs.length)items.push({text:'No upcoming quilts are currently needed.'});
  needs.forEach(item=>items.push({text:`${fmtMonth(item.n.month)} - ${item.n.charity} - ${item.n.size}: ${item.n.qty} requested, ${item.fulfilled} sent, ${item.remaining} still needed, ${item.available} available, ${item.shortage} short`,after:3}));
  return items;
}

function lqm7850CalendarItems(source='needs'){
  const home=source==='home',year=home?Number(monthNow().slice(0,4)):(Number(el('calendarYear')?.value)||Number(monthNow().slice(0,4)));
  const charity=home?(el('homeCalendarCharity')?.value||''):(el('calendarCharity')?.value||'');
  const size=home?'':(el('calendarSize')?.value||'');
  const allocations=allocateNeedsForPlanning(),byId=new Map(allocations.map(item=>[item.n.id,item]));
  const records=sortedNeedsForPlanning(data.needs.filter(n=>yearOf(n.month)===year&&(!charity||n.charity===charity)&&(!size||n.size===size)));
  const items=[];
  for(let month=1;month<=12;month++){
    const key=`${year}-${String(month).padStart(2,'0')}`,monthRows=records.filter(n=>n.month===key);
    items.push({type:'section',text:fmtMonth(key)});
    if(!monthRows.length){items.push({text:'No requests.',after:4});continue}
    monthRows.forEach(n=>{
      const info=byId.get(n.id)||allocationForNeed(n),sent=fulfilledQty(n),remaining=remainingNeed(n);
      const status=remaining===0?'Completed':(needIsPastDue(n)?'Past due':(info.shortage>0?'Short':'Covered'));
      items.push({text:`${n.charity} - ${n.size}: Need ${n.qty} | Sent ${sent} | Still ${remaining} | Available ${info.available} | Short ${info.shortage} | ${status}`,bold:true,after:n.note?1:4});
      if(n.note)items.push({text:`Note: ${n.note}`,indent:14,size:7.5,after:4});
    });
  }
  return{year,charity,size,items};
}

function lqm7850CustomRow(row,fields){
  const parts=[];
  if(fields.has('date')&&row.date)parts.push(row.date);
  if(fields.has('charity')&&row.charity)parts.push(row.charity);
  if(fields.has('size')&&row.size)parts.push(row.size);
  if(fields.has('quantity')&&row.quantity)parts.push(`Quantity: ${row.quantity}`);
  if(fields.has('status')&&row.status)parts.push(row.status);
  if(fields.has('notes')&&row.notes)parts.push(`Notes: ${row.notes}`);
  return parts.join(' | ');
}
function lqm7850CustomReportItems(options){
  const sections=new Set(options.sections),fields=new Set(options.fields),items=[];
  const selectedYear=lqmCustomReportYear(options),stats=yearlyStatistics(selectedYear);
  const transactions=data.transactions.filter(t=>lqmInDateRange(t.date,options.start,options.end));
  const made=transactions.filter(t=>t.type==='IN'&&!['NEED_DISTRIBUTION_CORRECTION','HOLD_RETURN'].includes(t.sourceType)).reduce((sum,t)=>sum+Math.max(0,Number(t.qty)||0),0);
  const distributed=Math.max(0,transactions.reduce((sum,t)=>sum+distributionActivityValue(t),0));
  if(sections.has('highlights')){
    items.push({type:'section',text:'Highlights'});
    items.push({text:`Made ${made} | Distributed ${distributed} | ${data.homeStorageLabel} ${totalOnHand()} | ${data.homeDifferenceLabel} ${quiltsToCompleteTotal()}`,size:9,bold:true});
  }
  if(sections.has('yearly')){
    items.push({type:'section',text:`${selectedYear} Yearly Quilt Summary`});
    items.push({text:`Projected made by year end ${stats.projectedYearEndMade} | Made so far ${stats.made} | Still to make ${stats.stillToMake} | Distributed ${stats.distributed}`,bold:true});
    items.push({text:`Still to make ${stats.stillToMake} = ${stats.remainingCalendarNeed} remaining calendar need - ${stats.inventoryApplied} exact charity-and-size inventory. ${stats.unmatchedInventory||0} other current quilts remain in storage.`});
  }
  if(sections.has('charity')){
    items.push({type:'section',text:'Charity Overview'});
    const rows=homeCharitySummaries();if(!rows.length)items.push({text:'No charity totals are available.'});
    rows.forEach(row=>items.push({text:lqm7850CustomRow({charity:row.charity,size:'All sizes',quantity:`${row.onHand} in storage`,status:`${row.requested} requested; ${row.toComplete} still to make`,notes:''},fields),after:3}));
  }
  if(sections.has('inventory')){
    items.push({type:'section',text:data.homeStorageLabel});
    const rows=[];Object.entries(invMap()).filter(([,amount])=>Number(amount)!==0).sort(([a],[b])=>a.localeCompare(b)).forEach(([key,amount])=>{const split=key.lastIndexOf('|');rows.push({date:'Current',charity:key.slice(0,split),size:key.slice(split+1),quantity:String(amount),status:'In storage',notes:''})});
    if(!rows.length)items.push({text:'No quilts are currently in storage.'});else rows.forEach(row=>items.push({text:lqm7850CustomRow(row,fields),after:3}));
  }
  if(sections.has('needs')){
    items.push({type:'section',text:data.homeNeededLabel});
    const rows=allocateNeedsForPlanning().filter(item=>lqmInMonthRange(item.n.month,options.start,options.end));
    if(!rows.length)items.push({text:'No requests fall within this date range.'});
    rows.forEach(item=>items.push({text:lqm7850CustomRow({date:fmtMonth(item.n.month),charity:item.n.charity,size:item.n.size,quantity:`${item.n.qty} requested`,status:`${item.fulfilled} sent; ${item.remaining} still needed; ${item.shortage} short`,notes:item.n.note||''},fields),after:3}));
  }
  if(sections.has('distributed')){
    items.push({type:'section',text:`${data.itemName} Distributed`});
    const rows=distributedNeedsForReport().filter(n=>lqmInDateRange(n.fulfilledDate,options.start,options.end));
    if(!rows.length)items.push({text:'No distributed quilts fall within this date range.'});
    rows.forEach(n=>items.push({text:lqm7850CustomRow({date:n.fulfilledDate?fmtDate(n.fulfilledDate):'Date not entered',charity:n.charity,size:n.size,quantity:String(fulfilledQty(n)),status:`${remainingNeed(n)} still needed; ${distributionReportStatus(n)}`,notes:n.note||''},fields),after:3}));
  }
  if(sections.has('adjustments')){
    items.push({type:'section',text:'Inventory Adjustments'});
    const rows=transactions.filter(t=>t.type==='ADJUST').sort((a,b)=>b.date.localeCompare(a.date));
    if(!rows.length)items.push({text:'No adjustments fall within this date range.'});
    rows.forEach(t=>items.push({text:lqm7850CustomRow({date:fmtDate(t.date),charity:t.charity,size:t.size,quantity:`${value(t)>0?'+':''}${value(t)}`,status:'Inventory adjustment',notes:t.note||''},fields),after:3}));
  }
  return items;
}

printHomeSummary=function(){
  try{lqm7850PdfDocument('Home Summary',`Generated ${new Date().toLocaleString()}`,lqm7850HomeSummaryItems(),{filename:`${filePart(data.itemName)}_Home_Summary_${today()}.pdf`});notice('reportNotice','Home Summary PDF opened. Use the PDF share menu to print.',true)}
  catch(error){console.error(error);notice('reportNotice','The Home Summary PDF could not be created. Refresh and try again.')}
};
printCalendar=function(source='needs'){
  try{const report=lqm7850CalendarItems(source),filters=[report.charity?`Charity: ${report.charity}`:'All charities',report.size?`Size: ${report.size}`:'All sizes'].join(' - ');lqm7850PdfDocument(`${report.year} Calendar`,filters,report.items,{landscape:true,filename:`${filePart(data.itemName)}_${report.year}_Calendar_${today()}.pdf`});notice('reportNotice','Calendar PDF opened. Use the PDF share menu to print.',true)}
  catch(error){console.error(error);notice('reportNotice','The Calendar PDF could not be created. Refresh and try again.')}
};
printFullReport=function(){
  try{renderReports();downloadBlob(`${filePart(data.itemName)}_Full_Report_${today()}.pdf`,new Blob([makeFullPDF()],{type:'application/pdf'}));notice('reportNotice','Full Report PDF opened. Use the PDF share menu to print.',true)}
  catch(error){console.error(error);notice('reportNotice','The Full Report PDF could not be created. Refresh and try again.')}
};
printMeetingReport=function(){
  try{renderReports();downloadBlob(`${filePart(data.itemName)}_Compact_Report_${today()}.pdf`,new Blob([makeOnePagePDF()],{type:'application/pdf'}));notice('reportNotice','Compact Report PDF opened. Use the PDF share menu to print.',true)}
  catch(error){console.error(error);notice('reportNotice','The Compact Report PDF could not be created. Refresh and try again.')}
};
printCustomReport=function(){
  try{
    if(!renderCustomReportPreview(false))return notice('customReportNotice','Preview the custom report before opening the PDF.');
    const options=captureCustomReportOptions();
    lqm7850PdfDocument(options.title,lqmCustomRangeLabel(options),lqm7850CustomReportItems(options),{filename:`${filePart(options.title)}_${today()}.pdf`});
    notice('customReportNotice','Custom Report PDF opened. Use the PDF share menu to print.',true);
  }catch(error){console.error(error);notice('customReportNotice','The Custom Report PDF could not be created. Refresh and try again.')}
};
printAuditHistory=function(){
  try{
    const list=[...(data.auditLog||[])].sort((a,b)=>String(b.timestamp).localeCompare(String(a.timestamp))),items=[];
    items.push({type:'section',text:'Audit Entries'});
    if(!list.length)items.push({text:'No audit entries have been recorded.'});
    list.forEach(entry=>items.push({text:`${fmtDateTime(entry.timestamp)} | ${entry.user||'This device'} | ${entry.action} ${entry.recordType}${entry.recordId?` (${entry.recordId})`:''} | ${entry.summary||'Recorded change'}`,after:4}));
    lqm7850PdfDocument('Audit History',`${list.length} entries - Generated ${new Date().toLocaleString()}`,items,{filename:`${filePart(data.itemName)}_Audit_History_${today()}.pdf`});notice('auditNotice','Audit History PDF opened. Use the PDF share menu to print.',true);
  }catch(error){console.error(error);notice('auditNotice','The Audit History PDF could not be created. Refresh and try again.')}
};
// ===== End Update 7.8.50 =====


// ===== Love Quilts Manager Update 7.8.52 =====
// Adds a clear no-current-need inventory entry path and a selected-year
// Quilts Distributed by Charity YTD report. Existing data paths and schemas
// remain unchanged; Unassigned/Storage continues to use exact-match rules.

const LQM_UNASSIGNED_STORAGE='Unassigned/Storage';

function lqm7851NormalizeStorageLabels(target){
  if(!target)return target;
  const canonical=value=>lqm7849IsUnassignedStorageCharity(value)?LQM_UNASSIGNED_STORAGE:value;
  target.charities=unique((target.charities||[]).map(canonical));
  (target.transactions||[]).forEach(record=>{record.charity=canonical(record.charity)});
  (target.needs||[]).forEach(record=>{record.charity=canonical(record.charity)});
  (target.holds||[]).forEach(record=>{record.charity=canonical(record.charity)});
  return target;
}
const lqm7851BaseNormalizeData=normalizeData;
normalizeData=function(source={}){return lqm7851NormalizeStorageLabels(lqm7851BaseNormalizeData(source))};
lqm7851NormalizeStorageLabels(data);
if(typeof lqm7847AuditBaseline!=='undefined')lqm7847AuditBaseline=lqmAuditSnapshot();
if(typeof lqm7847AuditHistoryBaseline!=='undefined')lqm7847AuditHistoryBaseline=clone(data.auditLog||[]);

function lqm7851CanonicalStorageCharity(){return LQM_UNASSIGNED_STORAGE}

function lqm7851EnsureStorageOption(){
  const select=el('txCharity');if(!select)return LQM_UNASSIGNED_STORAGE;
  let name=lqm7851CanonicalStorageCharity();
  if(!data.charities.some(item=>item===name))data.charities.push(name);
  [...select.options].filter(option=>lqm7849IsUnassignedStorageCharity(option.value)&&option.value!==name).forEach(option=>option.remove());
  if(![...select.options].some(option=>option.value===name))select.add(new Option(name,name));
  return name;
}
function toggleNoCurrentNeed(force){
  const checkbox=el('txNoCurrentNeed'),select=el('txCharity'),wrap=el('txNoCurrentNeedWrap');if(!checkbox||!select)return;
  if(typeof force==='boolean')checkbox.checked=force;
  const active=checkbox.checked&&mode==='IN';
  wrap?.classList.toggle('is-active',active);
  if(active){
    if(!select.dataset.previousCharity&&!lqm7849IsUnassignedStorageCharity(select.value))select.dataset.previousCharity=select.value||'';
    const storage=lqm7851EnsureStorageOption();select.value=storage;select.disabled=true;
  }else{
    select.disabled=false;
    if(lqm7849IsUnassignedStorageCharity(select.value))select.value=select.dataset.previousCharity||'';
    delete select.dataset.previousCharity;
  }
}
function lqm7851SyncNoNeedVisibility(){
  const wrap=el('txNoCurrentNeedWrap'),checkbox=el('txNoCurrentNeed');if(!wrap||!checkbox)return;
  const allowed=mode==='IN';wrap.classList.toggle('is-hidden',!allowed);
  if(!allowed&&checkbox.checked)toggleNoCurrentNeed(false);
}
const lqm7851BaseRefreshSelects=refreshSelects;
refreshSelects=function(){
  lqm7851BaseRefreshSelects();
  if(el('txNoCurrentNeed')?.checked){const storage=lqm7851EnsureStorageOption();el('txCharity').value=storage;el('txCharity').disabled=true}
};
const lqm7851BaseSetMode=setMode;
setMode=function(nextMode){lqm7851BaseSetMode(nextMode);lqm7851SyncNoNeedVisibility()};
const lqm7851BaseOpenAddQuilts=openAddQuilts;
openAddQuilts=function(){lqm7851BaseOpenAddQuilts();toggleNoCurrentNeed(false);lqm7851SyncNoNeedVisibility()};
const lqm7851BaseCancelTxEdit=cancelTxEdit;
cancelTxEdit=function(){lqm7851BaseCancelTxEdit();toggleNoCurrentNeed(false);lqm7851SyncNoNeedVisibility()};
const lqm7851BaseEditTx=editTx;
editTx=function(id){
  lqm7851BaseEditTx(id);
  const record=data.transactions.find(item=>item.id===id);
  if(record?.type==='IN'&&lqm7849IsUnassignedStorageCharity(record.charity)){toggleNoCurrentNeed(true)}else{toggleNoCurrentNeed(false)}
  lqm7851SyncNoNeedVisibility();
};

function lqm7851DistributionCutoff(year){
  const selected=Number(year)||Number(monthNow().slice(0,4)),current=Number(today().slice(0,4));
  if(selected===current)return today();
  return `${selected}-12-31`;
}
function lqm7851DistributionByCharity(year=selectedStatisticsYear()){
  const selected=Number(year)||Number(monthNow().slice(0,4)),cutoff=lqm7851DistributionCutoff(selected),totals={};
  data.transactions.forEach(record=>{
    if(yearOf(record.date)!==selected||String(record.date||'')>cutoff)return;
    const amount=distributionActivityValue(record);if(!amount||!record.charity)return;
    totals[record.charity]=(totals[record.charity]||0)+amount;
  });
  const rows=Object.entries(totals).filter(([,amount])=>amount>0).map(([charity,amount])=>({charity,amount:Math.round(amount)})).sort((a,b)=>b.amount-a.amount||a.charity.localeCompare(b.charity));
  return{year:selected,cutoff,rows,total:rows.reduce((sum,row)=>sum+row.amount,0)};
}
function lqm7851RenderDistributionByCharity(){
  const target=el('reportDistributionByCharity'),total=el('reportDistributionByCharityTotal'),range=el('reportDistributionByCharityRange');if(!target||!total)return;
  const report=lqm7851DistributionByCharity(selectedStatisticsYear());
  total.textContent=String(report.total);
  if(range)range.textContent=`${report.year} through ${fmtDate(report.cutoff)} · Uses the actual distribution activity date`;
  target.innerHTML=report.rows.length?report.rows.map(row=>`<div class="ytd-charity-row"><span>${esc(row.charity)}</span><span>${row.amount}</span></div>`).join(''):`<div class="empty">No quilts distributed in ${report.year} through ${fmtDate(report.cutoff)}.</div>`;
}
const lqm7851BaseRenderReports=renderReports;
renderReports=function(){lqm7851BaseRenderReports();lqm7851RenderDistributionByCharity()};

const lqm7851BaseCustomReportItems=lqm7850CustomReportItems;
lqm7850CustomReportItems=function(options){
  const items=lqm7851BaseCustomReportItems(options),sections=new Set(options.sections||[]);
  if(sections.has('yearly')||sections.has('distributed')){
    const report=lqm7851DistributionByCharity(lqmCustomReportYear(options));
    items.push({type:'section',text:`${report.year} Quilts Distributed by Charity YTD`});
    items.push({text:`Through ${fmtDate(report.cutoff)} | Overall YTD Distributed: ${report.total}`,bold:true});
    if(!report.rows.length)items.push({text:'No distributed quilts are recorded for this period.'});
    report.rows.forEach(row=>items.push({text:`${row.charity}: ${row.amount}`,after:3}));
  }
  return items;
};

document.addEventListener('DOMContentLoaded',()=>{lqm7851SyncNoNeedVisibility();lqm7851RenderDistributionByCharity()},{once:true});
// ===== End Update 7.8.52 =====


// ===== Love Quilts Manager Update 7.8.53 =====
// Adds one-step Create Need & Distribute Now from Add Quilts and makes the
// final review action impossible to miss. Records are committed together in
// one local/Firebase save; no database schema or Firebase path changes.

let lqm7853SuccessTimer=null;
function lqm7853ShowSuccess(message){
  const toast=el('lqmSaveSuccess'),text=el('lqmSaveSuccessText');if(!toast||!text)return;
  text.textContent=String(message||'Your entry has been saved.');toast.classList.add('show');toast.setAttribute('aria-hidden','false');
  clearTimeout(lqm7853SuccessTimer);lqm7853SuccessTimer=setTimeout(()=>{toast.classList.remove('show');toast.setAttribute('aria-hidden','true')},7500);
}
function lqm7853ImmediateNeedActive(){return mode==='IN'&&!editTxId&&!!el('txCreateNeed')?.checked}
function lqm7853UpdateNeedPreview(){
  const target=el('txCreateNeedPreview');if(!target)return;
  syncQtyInput();
  const incoming=Math.max(0,Math.floor(Number(qty)||0)),needed=Math.max(0,Math.floor(Number(el('txCreateNeedQty')?.value)||0)),remaining=Math.max(0,needed-incoming);
  target.textContent=incoming&&needed?`${incoming} will be recorded as made and distributed now. Need ${needed}; still needed ${remaining}; added to storage 0.`:'Enter the incoming quantity and total need to see the result.';
}
function lqm7853SyncImmediateDistributionDate(){
  const date=el('txDate')?.value||today(),distribution=el('txCreateNeedDate');
  if(distribution&&!distribution.dataset.changed)distribution.value=date;
}
function lqm7853MarkDistributionDateChanged(){const field=el('txCreateNeedDate');if(field)field.dataset.changed='true'}
function lqm7853ResetImmediateNeed(){
  const checkbox=el('txCreateNeed'),fields=el('txCreateNeedFields'),wrap=el('txCreateNeedWrap'),date=el('txCreateNeedDate');
  if(checkbox)checkbox.checked=false;if(fields)fields.hidden=true;if(wrap)wrap.classList.remove('is-active');
  if(el('txCreateNeedQty'))el('txCreateNeedQty').value='';if(el('txCreateNeedMonth'))el('txCreateNeedMonth').value=monthNow();
  if(date){date.value=el('txDate')?.value||today();delete date.dataset.changed}if(el('txCreateNeedNote'))el('txCreateNeedNote').value='';
  lqm7853UpdateNeedPreview();
}
function toggleCreateNeedNow(force){
  const checkbox=el('txCreateNeed'),fields=el('txCreateNeedFields'),wrap=el('txCreateNeedWrap'),charity=el('txCharity');if(!checkbox||!fields)return;
  if(typeof force==='boolean')checkbox.checked=force;
  const active=checkbox.checked&&mode==='IN'&&!editTxId;
  if(active){
    if(el('txNoCurrentNeed')?.checked)toggleNoCurrentNeed(false);
    if(charity){charity.disabled=false;if(lqm7849IsUnassignedStorageCharity(charity.value))charity.value=''}
    if(!el('txCreateNeedMonth')?.value)el('txCreateNeedMonth').value=monthNow();
    if(!el('txCreateNeedDate')?.value)el('txCreateNeedDate').value=el('txDate')?.value||today();
  }
  fields.hidden=!active;wrap?.classList.toggle('is-active',active);lqm7853UpdateNeedPreview();
  if(active)requestAnimationFrame(()=>el('txCreateNeedQty')?.focus());
  lqm7853UpdateInventoryActionLabel();
}
function lqm7853UpdateInventoryActionLabel(){
  const button=el('saveTxBtn');if(!button)return;
  if(lqm7853ImmediateNeedActive())button.textContent='Review Need & Distribution';
  else if(!editTxId&&mode==='IN')button.textContent='Add to Inventory';
}
function lqm7853SyncIncomingChoices(){
  const action=el('txIncomingActionWrap'),allowed=mode==='IN'&&!editTxId;action?.classList.toggle('is-hidden',!allowed);
  if(!allowed){if(el('txCreateNeed')?.checked)lqm7853ResetImmediateNeed()}
  lqm7853UpdateInventoryActionLabel();
}
const lqm7853BaseToggleNoCurrentNeed=toggleNoCurrentNeed;
toggleNoCurrentNeed=function(force){
  const willActivate=typeof force==='boolean'?force:!!el('txNoCurrentNeed')?.checked;
  if(willActivate&&el('txCreateNeed')?.checked)lqm7853ResetImmediateNeed();
  lqm7853BaseToggleNoCurrentNeed(force);lqm7853UpdateInventoryActionLabel();
};
const lqm7853BaseSetMode=setMode;
setMode=function(nextMode){lqm7853BaseSetMode(nextMode);lqm7853SyncIncomingChoices()};
const lqm7853BaseOpenAddQuilts=openAddQuilts;
openAddQuilts=function(){lqm7853BaseOpenAddQuilts();lqm7853ResetImmediateNeed();lqm7853SyncIncomingChoices()};
const lqm7853BaseCancelTxEdit=cancelTxEdit;
cancelTxEdit=function(){lqm7853BaseCancelTxEdit();lqm7853ResetImmediateNeed();lqm7853SyncIncomingChoices()};
const lqm7853BaseEditTx=editTx;
editTx=function(id){lqm7853BaseEditTx(id);lqm7853ResetImmediateNeed();lqm7853SyncIncomingChoices()};

function lqm7853ImmediateNeedDraft(){
  syncQtyInput();
  return{
    incomingQty:Math.floor(Number(qty)),charity:String(el('txCharity')?.value||''),size:String(el('txSize')?.value||''),
    dateIn:String(el('txDate')?.value||today()),incomingNote:String(el('txNote')?.value||'').trim(),
    needQty:Math.floor(Number(el('txCreateNeedQty')?.value)),month:String(el('txCreateNeedMonth')?.value||monthNow()),
    distributedDate:String(el('txCreateNeedDate')?.value||''),needNote:String(el('txCreateNeedNote')?.value||'').trim()
  };
}
function lqm7853ValidateImmediateNeed(draft){
  if(!Number.isFinite(draft.incomingQty)||draft.incomingQty<1)return'Please enter the number of quilts received.';
  if(!draft.charity||!draft.size)return'Please select the charity and size.';
  if(lqm7849IsUnassignedStorageCharity(draft.charity))return'Select the actual charity before creating its need.';
  if(!Number.isFinite(draft.needQty)||draft.needQty<1)return'Please enter the charity’s total need.';
  if(!draft.month)return'Please select the month needed.';
  if(!draft.distributedDate)return'Please enter the distribution date.';
  const duplicate=data.needs.find(n=>n.charity===draft.charity&&n.size===draft.size&&n.month===draft.month&&remainingNeed(n)>0);
  if(duplicate)return`A current need already exists for ${draft.charity} — ${draft.size} in ${fmtMonth(draft.month)}. Open that Calendar entry and use Distribute Quilts instead.`;
  return'';
}
function lqm7853ImmediateNeedReview(draft){
  const remaining=Math.max(0,draft.needQty-draft.incomingQty),activeChange=draft.month>=monthNow()?remaining:0;
  const metrics=homePreviewMetrics(draft.charity,draft.size,0,activeChange),category=onHand(draft.charity,draft.size),activeBefore=totalNeeded();
  const summary=[
    homeReviewBubbles(metrics),
    '<div class="entry-review-details-heading">Create need and distribute incoming quilts</div>',
    reviewLine('Charity',draft.charity),reviewLine('Size',draft.size),reviewLine('Month needed',fmtMonth(draft.month)),
    reviewLine('Quilts received / made',String(draft.incomingQty)),reviewLine('Total quilts needed',String(draft.needQty)),
    reviewLine('Distributed immediately',String(draft.incomingQty)),reviewLine('Still needed',String(remaining)),reviewLine('Added to storage','0'),
    reviewLine('Date received',fmtDate(draft.dateIn)),reviewLine('Date distributed',fmtDate(draft.distributedDate)),
    draft.incomingNote?reviewLine('Inventory note',draft.incomingNote):'',draft.needNote?reviewLine('Need note',draft.needNote):'',
    reviewTotals(`Inventory for ${draft.charity} — ${draft.size}`,category,category),
    reviewTotals('Total active quilts still needed',activeBefore,activeBefore+activeChange),
    `<div class="entry-review-note">One save will create the need for ${draft.needQty}, record ${draft.incomingQty} as made, record ${draft.incomingQty} as distributed, and leave ${remaining} still needed on the Calendar.</div>`
  ];
  return summary.join('');
}
function lqm7853SaveImmediateNeed(reviewed=false){
  const draft=lqm7853ImmediateNeedDraft(),problem=lqm7853ValidateImmediateNeed(draft);
  if(problem){notice('txNotice',problem);return false}
  if(!reviewed){
    openEntryReview('Review Need & Immediate Distribution',lqm7853ImmediateNeedReview(draft),'Confirm & Save All',()=>lqm7853SaveImmediateNeed(true));
    return false;
  }
  // Recheck immediately before committing in case another device added the same need.
  const currentProblem=lqm7853ValidateImmediateNeed(draft);if(currentProblem){notice('txNotice',currentProblem);return false}
  const stamp=nowIso(),email=currentUserEmail(),needId=uid();
  const incoming={id:uid(),date:draft.dateIn,type:'IN',charity:draft.charity,size:draft.size,qty:draft.incomingQty,adjustment:0,note:draft.incomingNote||`Received and immediately distributed for ${fmtMonth(draft.month)} charity request`,sourceNeedId:needId,sourceHoldId:'',sourceType:'NEED_IMMEDIATE_IN',createdBy:email,createdAt:stamp,updatedBy:email,updatedAt:stamp};
  const outgoing={id:uid(),date:draft.distributedDate,type:'OUT',charity:draft.charity,size:draft.size,qty:draft.incomingQty,adjustment:0,note:`Distributed immediately for ${fmtMonth(draft.month)} charity request`,sourceNeedId:needId,sourceHoldId:'',sourceType:'NEED_DISTRIBUTION',createdBy:email,createdAt:stamp,updatedBy:email,updatedAt:stamp};
  const need={id:needId,month:draft.month,charity:draft.charity,size:draft.size,qty:draft.needQty,note:draft.needNote,fulfilledQty:draft.incomingQty,fulfilledDate:draft.distributedDate,fulfilledBy:email,fulfilledAt:stamp,fulfilledHighWater:draft.incomingQty,autoOutQty:draft.incomingQty,createdBy:email,createdAt:stamp,updatedBy:email,updatedAt:stamp};
  const backup=clone(data);
  data.transactions.push(incoming,outgoing);data.needs.push(need);
  if(!save('Need created and incoming quilts distributed immediately')){data=backup;renderAll();notice('txNotice','Nothing was saved. Please check browser storage and try again.');return false}
  const stillNeeded=Math.max(0,draft.needQty-draft.incomingQty);
  cancelTxEdit();renderAll();showView('home');
  lqm7853ShowSuccess(`${draft.incomingQty} quilts saved as made and distributed for ${draft.charity}. Need ${draft.needQty}; ${stillNeeded} still needed.`);
  return true;
}
const lqm7853BaseSaveTransaction=saveTransaction;
saveTransaction=function(reviewed=false,reviewedAdjustment=null){
  if(lqm7853ImmediateNeedActive())return lqm7853SaveImmediateNeed(reviewed);
  return lqm7853BaseSaveTransaction(reviewed,reviewedAdjustment);
};

// Keep the final action visible and make leaving an unsaved review deliberate.
const lqm7853BaseOpenEntryReview=openEntryReview;
openEntryReview=function(title,summaryHtml,confirmLabel,action,tone='primary'){
  lqm7853BaseOpenEntryReview(title,summaryHtml,confirmLabel||'Confirm & Save',action,tone);
  const pending=el('entryReviewPendingText'),scroll=el('entryReviewScroll'),button=el('entryReviewConfirm');
  if(pending){pending.textContent=tone==='danger'?'NOT DELETED YET':'NOT SAVED YET';pending.className='entry-review-pending'}
  if(button){button.disabled=false;if(!confirmLabel)button.textContent='Confirm & Save'}
  if(scroll)scroll.scrollTop=0;
};
closeEntryReview=function(force=false){
  if(!force&&entryReviewAction&&el('entryReviewModal')?.classList.contains('open')){
    if(!window.confirm('This entry has not been saved. Go back without saving?'))return false;
  }
  modalClose('entryReviewModal');entryReviewAction=null;return true;
};
confirmEntryReview=function(){
  const action=entryReviewAction;if(!action)return;
  const button=el('entryReviewConfirm'),pending=el('entryReviewPendingText');
  if(button){button.disabled=true;button.textContent='Saving…'}
  if(pending){pending.textContent='SAVING…';pending.className='entry-review-pending'}
  entryReviewAction=null;modalClose('entryReviewModal');
  try{action()}catch(error){console.error(error);notice('txNotice','The entry could not be saved. Please review it and try again.')}finally{if(button)button.disabled=false}
};
window.addEventListener('beforeunload',event=>{if(entryReviewAction&&el('entryReviewModal')?.classList.contains('open')){event.preventDefault();event.returnValue=''}});

document.addEventListener('DOMContentLoaded',()=>{
  const date=el('txCreateNeedDate');date?.addEventListener('change',lqm7853MarkDistributionDateChanged);
  lqm7853ResetImmediateNeed();lqm7853SyncIncomingChoices();
},{once:true});
// ===== End Update 7.8.53 =====


// ===== Love Quilts Manager Update 7.8.54 =====
// Simplifies the combined entry to Received -> Total Need -> Distribute Now.
// The distributed quantity may differ from the received quantity. Any net
// difference is applied to the exact charity-and-size inventory.

function lqm7854NumberField(id){
  const raw=String(el(id)?.value??'').trim();
  if(raw==='')return Number.NaN;
  return Math.floor(Number(raw));
}
function lqm7854StorageWording(change){
  if(change>0)return`${change} ${change===1?'quilt':'quilts'} added to storage`;
  if(change<0)return`${Math.abs(change)} ${Math.abs(change)===1?'quilt':'quilts'} taken from existing storage`;
  return'no storage change';
}
function lqm7854UpdateQuantityLabel(){
  const label=el('txQtyLabel'),active=lqm7853ImmediateNeedActive();
  if(label)label.textContent=mode==='SET'?'Current Count':'Quantity';
  el('txQtyStepWrap')?.classList.toggle('guided-source-hidden',active);
}
function lqm7854SyncReceivedFromGuided(){
  const guided=el('txCreateNeedReceivedQty'),source=el('qtyInput');if(!guided||!source)return;
  source.value=guided.value;syncQtyInput();lqm7853UpdateNeedPreview();
}

lqm7853UpdateNeedPreview=function(){
  const target=el('txCreateNeedPreview');if(!target)return;
  syncQtyInput();
  const received=Math.max(0,Math.floor(Number(qty)||0));
  const needed=lqm7854NumberField('txCreateNeedQty');
  const distribute=lqm7854NumberField('txCreateNeedDistributeQty');
  if(!received||!Number.isFinite(needed)||needed<1||!Number.isFinite(distribute)||distribute<0){
    target.textContent='Enter Received, Total Need, and Distribute Now to see the result.';return;
  }
  const remaining=Math.max(0,needed-distribute),storageChange=received-distribute;
  target.innerHTML=`<strong>Received ${received} · Need ${needed} · Distribute ${distribute}</strong><br>Still needed ${remaining} · ${esc(lqm7854StorageWording(storageChange))}.`;
};

lqm7853ResetImmediateNeed=function(){
  const checkbox=el('txCreateNeed'),fields=el('txCreateNeedFields'),wrap=el('txCreateNeedWrap'),date=el('txCreateNeedDate');
  if(checkbox)checkbox.checked=false;if(fields)fields.hidden=true;if(wrap)wrap.classList.remove('is-active');
  if(el('txCreateNeedReceivedQty'))el('txCreateNeedReceivedQty').value='';
  if(el('txCreateNeedQty'))el('txCreateNeedQty').value='';
  if(el('txCreateNeedDistributeQty'))el('txCreateNeedDistributeQty').value='';
  if(el('txCreateNeedMonth'))el('txCreateNeedMonth').value=monthNow();
  if(date){date.value=el('txDate')?.value||today();delete date.dataset.changed}
  if(el('txCreateNeedNote'))el('txCreateNeedNote').value='';
  lqm7853UpdateNeedPreview();lqm7854UpdateQuantityLabel();
};

const lqm7854BaseToggleCreateNeedNow=toggleCreateNeedNow;
toggleCreateNeedNow=function(force){
  lqm7854BaseToggleCreateNeedNow(force);
  const active=lqm7853ImmediateNeedActive(),received=el('txCreateNeedReceivedQty');
  if(active){
    if(received&&!String(received.value||'').trim()&&qty>0)received.value=qty;
    if(!String(el('txCreateNeedDistributeQty')?.value||'').trim()&&qty>0)el('txCreateNeedDistributeQty').value=qty;
    requestAnimationFrame(()=>received?.focus());
  }
  lqm7853UpdateNeedPreview();lqm7854UpdateQuantityLabel();
};

lqm7853UpdateInventoryActionLabel=function(){
  const button=el('saveTxBtn');if(!button)return;
  if(lqm7853ImmediateNeedActive())button.textContent='Continue';
  else if(!editTxId&&mode==='IN')button.textContent='Add to Inventory';
  lqm7854UpdateQuantityLabel();
};

lqm7853ImmediateNeedDraft=function(){
  syncQtyInput();
  return{
    incomingQty:Math.floor(Number(qty)),charity:String(el('txCharity')?.value||''),size:String(el('txSize')?.value||''),
    dateIn:String(el('txDate')?.value||today()),incomingNote:String(el('txNote')?.value||'').trim(),
    needQty:lqm7854NumberField('txCreateNeedQty'),distributedQty:lqm7854NumberField('txCreateNeedDistributeQty'),
    month:String(el('txCreateNeedMonth')?.value||monthNow()),distributedDate:String(el('txCreateNeedDate')?.value||''),
    needNote:String(el('txCreateNeedNote')?.value||'').trim()
  };
};

lqm7853ValidateImmediateNeed=function(draft){
  if(!Number.isFinite(draft.incomingQty)||draft.incomingQty<1)return'Please enter the number of quilts received.';
  if(!draft.charity||!draft.size)return'Please select the charity and size.';
  if(lqm7849IsUnassignedStorageCharity(draft.charity))return'Select the actual charity before creating its need.';
  if(!Number.isFinite(draft.needQty)||draft.needQty<1)return'Please enter the total number of quilts needed.';
  if(!Number.isFinite(draft.distributedQty)||draft.distributedQty<0)return'Please enter how many quilts should be distributed now, including 0 if none are going out today.';
  if(!draft.month)return'Please select the month needed.';
  if(draft.distributedQty>0&&!draft.distributedDate)return'Please enter the distribution date.';
  const availableAfterReceipt=onHand(draft.charity,draft.size)+draft.incomingQty;
  if(draft.distributedQty>availableAfterReceipt)return`Only ${availableAfterReceipt} ${availableAfterReceipt===1?'quilt is':'quilts are'} available for ${draft.charity} — ${draft.size} after adding the received quilts.`;
  const duplicate=data.needs.find(n=>n.charity===draft.charity&&n.size===draft.size&&n.month===draft.month&&remainingNeed(n)>0);
  if(duplicate)return`A current need already exists for ${draft.charity} — ${draft.size} in ${fmtMonth(draft.month)}. Open that Calendar entry and use Distribute Quilts instead.`;
  return'';
};

lqm7853ImmediateNeedReview=function(draft){
  const remaining=Math.max(0,draft.needQty-draft.distributedQty),inventoryChange=draft.incomingQty-draft.distributedQty;
  const activeChange=draft.month>=monthNow()?remaining:0;
  const metrics=homePreviewMetrics(draft.charity,draft.size,inventoryChange,activeChange),category=onHand(draft.charity,draft.size),activeBefore=totalNeeded();
  const distributionDate=draft.distributedQty>0?fmtDate(draft.distributedDate):'None now';
  return[
    homeReviewBubbles(metrics),
    '<div class="entry-review-details-heading">Received, Need, and Distribution</div>',
    reviewLine('Charity',draft.charity),reviewLine('Size',draft.size),reviewLine('Month needed',fmtMonth(draft.month)),
    reviewLine('1. Quilts received / made',String(draft.incomingQty)),reviewLine('2. Total quilts needed',String(draft.needQty)),
    reviewLine('3. Quilts to distribute now',String(draft.distributedQty)),reviewLine('Still needed',String(remaining)),
    reviewLine('Storage result',lqm7854StorageWording(inventoryChange)),
    reviewLine('Date received',fmtDate(draft.dateIn)),reviewLine('Date distributed',distributionDate),
    draft.incomingNote?reviewLine('Inventory note',draft.incomingNote):'',draft.needNote?reviewLine('Need note',draft.needNote):'',
    reviewTotals(`Inventory for ${draft.charity} — ${draft.size}`,category,category+inventoryChange),
    reviewTotals('Total active quilts still needed',activeBefore,activeBefore+activeChange),
    `<div class="entry-review-note">One save will record ${draft.incomingQty} received, create the need for ${draft.needQty}, distribute ${draft.distributedQty} now, and leave ${remaining} still needed on the Calendar.</div>`
  ].join('');
};

lqm7853SaveImmediateNeed=function(reviewed=false){
  const draft=lqm7853ImmediateNeedDraft(),problem=lqm7853ValidateImmediateNeed(draft);
  if(problem){notice('txNotice',problem);return false}
  if(!reviewed){
    openEntryReview('Review Received, Need & Distribution',lqm7853ImmediateNeedReview(draft),'Confirm & Save All',()=>lqm7853SaveImmediateNeed(true));
    return false;
  }
  const currentProblem=lqm7853ValidateImmediateNeed(draft);if(currentProblem){notice('txNotice',currentProblem);return false}
  const stamp=nowIso(),email=currentUserEmail(),needId=uid();
  const incoming={id:uid(),date:draft.dateIn,type:'IN',charity:draft.charity,size:draft.size,qty:draft.incomingQty,adjustment:0,note:draft.incomingNote||`Received for ${fmtMonth(draft.month)} charity request`,sourceNeedId:needId,sourceHoldId:'',sourceType:'NEED_IMMEDIATE_IN',createdBy:email,createdAt:stamp,updatedBy:email,updatedAt:stamp};
  const outgoing=draft.distributedQty>0?{id:uid(),date:draft.distributedDate,type:'OUT',charity:draft.charity,size:draft.size,qty:draft.distributedQty,adjustment:0,note:`Distributed for ${fmtMonth(draft.month)} charity request`,sourceNeedId:needId,sourceHoldId:'',sourceType:'NEED_DISTRIBUTION',createdBy:email,createdAt:stamp,updatedBy:email,updatedAt:stamp}:null;
  const need={id:needId,month:draft.month,charity:draft.charity,size:draft.size,qty:draft.needQty,note:draft.needNote,fulfilledQty:draft.distributedQty,fulfilledDate:draft.distributedQty>0?draft.distributedDate:'',fulfilledBy:draft.distributedQty>0?email:'',fulfilledAt:draft.distributedQty>0?stamp:'',fulfilledHighWater:draft.distributedQty,autoOutQty:draft.distributedQty,createdBy:email,createdAt:stamp,updatedBy:email,updatedAt:stamp};
  const backup=clone(data);
  data.transactions.push(incoming);if(outgoing)data.transactions.push(outgoing);data.needs.push(need);
  if(!save('Need created with received and distributed quantities')){data=backup;renderAll();notice('txNotice','Nothing was saved. Please check browser storage and try again.');return false}
  const stillNeeded=Math.max(0,draft.needQty-draft.distributedQty),storageChange=draft.incomingQty-draft.distributedQty;
  cancelTxEdit();renderAll();showView('home');
  lqm7853ShowSuccess(`${draft.incomingQty} received, ${draft.distributedQty} distributed for ${draft.charity}. ${stillNeeded} still needed; ${lqm7854StorageWording(storageChange)}.`);
  return true;
};

const lqm7854BaseSetMode=setMode;
setMode=function(nextMode){lqm7854BaseSetMode(nextMode);lqm7854UpdateQuantityLabel()};

document.addEventListener('DOMContentLoaded',()=>{lqm7854UpdateQuantityLabel()},{once:true});
// ===== End Update 7.8.54 =====


// ===== Love Quilts Manager Update 7.8.55 =====
// Visual-only clarity update: meaningful colors, stronger current-month calendar treatment,
// bold Short values, and a quick jump to the current month. No data-schema or Firebase changes.
// ===== End Update 7.8.55 =====


// ===== Love Quilts Manager Update 7.8.56 =====
// Visual-only correction: restores plum branding and neutralizes blue-heavy normal surfaces.
// No workflow, calculation, Firebase path, or saved-data schema changes.
// ===== End Update 7.8.56 =====


// ===== Love Quilts Manager Update 7.8.57 =====
// Adds a synchronized editable header tagline under Names, Wording & Tabs.
// No inventory, need, report, or calculation changes.
// ===== End Update 7.8.57 =====


// ===== Love Quilts Manager Update 7.8.58 =====
// Coordinated report presentation only. Existing calculations, navigation,
// Firebase paths, and saved-data schema remain unchanged.

function lqm7858ReportHeaderHTML(title='',subtitle=''){
  const generated=new Date().toLocaleString();
  return`<div class="lqm-report-brand"><img src="${esc(lqmEffectiveLogo())}" alt="Organization logo"><div><span class="lqm-report-org">${esc(data.orgName)}</span><b class="lqm-report-app">${esc(data.appName)}</b></div><div class="lqm-report-generated">Generated<br>${esc(generated)}<br>Update ${esc(VERSION)}</div></div><div class="lqm-report-title-band"><span>Report</span><h1>${esc(title||effectiveReportTitle())}</h1>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div>`;
}
lqmReportBrandHTML=function(title='',subtitle=''){return lqm7858ReportHeaderHTML(title,subtitle)};

function lqm7858ApplyHomeReportStyle(){
  const yearCard=el('homeStatsYear')?.closest('.card'),charityCard=el('homeCharityBreakdown')?.closest('.card');
  [yearCard,charityCard].forEach(card=>card?.classList.add('home-report-card'));
  if(yearCard&&!el('homeReportSnapshotHeading'))yearCard.insertAdjacentHTML('beforebegin',`<div id="homeReportSnapshotHeading" class="home-report-snapshot-header"><div><span>Reports</span><h3>Reports Snapshot</h3></div><button type="button" class="ghost" onclick="showView('reports')">Open Reports</button></div>`);
}
function lqm7858ApplyReportScreenStyle(){
  const reports=el('reports'),top=reports?.children?.[0];if(!top)return;
  top.classList.add('report-overview-card');
  if(!top.querySelector('.report-screen-banner')){
    const title=el('reportHeading')?.textContent||effectiveReportTitle(),meta=el('reportDate')?.textContent||'';
    top.insertAdjacentHTML('afterbegin',`<div class="report-screen-banner"><img src="${esc(lqmEffectiveLogo())}" alt="Organization logo"><div><span>Report Center</span><b>${esc(title)}</b><small>${esc(meta)}</small></div></div>`);
  }else{
    const banner=top.querySelector('.report-screen-banner');banner.querySelector('img').src=lqmEffectiveLogo();banner.querySelector('b').textContent=el('reportHeading')?.textContent||effectiveReportTitle();banner.querySelector('small').textContent=el('reportDate')?.textContent||'';
  }
  reports.querySelectorAll('.report-group-body>.card,#yearlyStatsCard').forEach(card=>card.classList.add('standard-report-card'));
}

const lqm7858BaseRenderAll=renderAll;
renderAll=function(){const result=lqm7858BaseRenderAll();lqm7858ApplyHomeReportStyle();lqm7858ApplyReportScreenStyle();return result};
const lqm7858BaseRenderReports=renderReports;
renderReports=function(){const result=lqm7858BaseRenderReports();lqm7858ApplyReportScreenStyle();return result};

const lqm7858BaseRenderHomeSummaryReport=renderHomeSummaryReport;
renderHomeSummaryReport=function(){
  lqm7858BaseRenderHomeSummaryReport();const target=el('homeSummaryReport');if(!target)return;
  target.classList.add('lqm-standard-report');
  const old=target.querySelector('.lqm-report-brand');if(old){const band=old.nextElementSibling;if(band?.classList.contains('lqm-report-title-band'))band.remove();old.remove()}
  target.insertAdjacentHTML('afterbegin',lqmReportBrandHTML('Home Summary',`${data.homeAtAGlance} · Current totals and charity overview`));
};
const lqm7858BaseRenderMeetingReport=renderMeetingReport;
renderMeetingReport=function(){
  lqm7858BaseRenderMeetingReport();const target=el('meetingReport');if(!target)return;
  target.classList.add('lqm-standard-report');
  const old=target.querySelector('.lqm-report-brand');if(old){const band=old.nextElementSibling;if(band?.classList.contains('lqm-report-title-band'))band.remove();old.remove()}
  target.insertAdjacentHTML('afterbegin',lqmReportBrandHTML('Compact Meeting Report',`${selectedStatisticsYear()} summary · Current inventory, needs, and recent activity`));
};
const lqm7858BaseRenderCalendarPrintReport=renderCalendarPrintReport;
renderCalendarPrintReport=function(source='needs'){
  lqm7858BaseRenderCalendarPrintReport(source);const target=el('calendarPrintReport');if(!target)return;
  target.classList.add('lqm-standard-report');
  const year=source==='home'?Number(monthNow().slice(0,4)):(Number(el('calendarYear')?.value)||Number(monthNow().slice(0,4)));
  const old=target.querySelector('.lqm-report-brand');if(old){const band=old.nextElementSibling;if(band?.classList.contains('lqm-report-title-band'))band.remove();old.remove()}
  target.insertAdjacentHTML('afterbegin',lqmReportBrandHTML(`${year} Needs Calendar`,data.homeCalendarHeading));
};

const lqm7858BaseFullReportMarkup=lqmFullReportMarkup;
lqmFullReportMarkup=function(){
  const reports=el('reports');if(!reports)return'';
  const top=reports.children[0]?.cloneNode(true);if(top){top.querySelector('.report-screen-banner')?.remove();top.querySelector('#reportHeading')?.remove();top.querySelector('#reportDate')?.remove();top.classList.remove('report-overview-card');top.classList.add('report-summary-card')}
  const yearly=el('yearlyStatsCard')?.outerHTML||'';
  const inventory=el('reportsInventorySection')?.querySelector('.report-group-body')?.innerHTML||'';
  const activity=el('reportsActivitySection')?.querySelector('.report-group-body')?.innerHTML||'';
  const copyright=reports.querySelector('.report-copyright')?.outerHTML||'';
  return`${lqmReportBrandHTML('Full Report',effectiveReportTitle())}<section id="reports" class="view lqm-standard-report">${top?.outerHTML||''}${yearly}${inventory}${activity}${copyright}</section>`;
};
const lqm7858BaseBuildCustomReportHTML=buildCustomReportHTML;
buildCustomReportHTML=function(options){
  let html=lqm7858BaseBuildCustomReportHTML(options);
  html=html.replace(/<header class="newsletter-header">[\s\S]*?<\/header>/,lqmReportBrandHTML(options.title,lqmCustomRangeLabel(options)));
  return html.replace('<article class="newsletter-report">','<article class="newsletter-report lqm-standard-report">');
};
const lqm7858BaseAuditHistoryMarkup=lqmAuditHistoryMarkup;
lqmAuditHistoryMarkup=function(){
  let html=lqm7858BaseAuditHistoryMarkup();
  html=html.replace('<section class="audit-print-sheet">','<section class="audit-print-sheet lqm-standard-report">');
  if(!html.includes('lqm-report-footer'))html=html.replace('</section>',`<div class="lqm-report-footer">${esc(COPYRIGHT_TEXT)} Personal and authorized guild use only.</div></section>`);
  return html;
};
const lqm7858BaseBlankInventorySheetHTML=blankInventorySheetHTML;
blankInventorySheetHTML=function(){return lqm7858BaseBlankInventorySheetHTML().replace('<section class="blank-inventory-sheet">','<section class="blank-inventory-sheet lqm-standard-report">')};

lqm7858ApplyHomeReportStyle();lqm7858ApplyReportScreenStyle();
// ===== End Update 7.8.58 =====


// ===== Love Quilts Manager Update 7.8.59 =====
// Focused Home/PDF cleanup. Removes the added Reports Snapshot heading,
// compacts the Home PDF controls, and gives the actual Home Summary and
// 12-Month Calendar PDF files a coordinated plum-branded layout.
// Calculations, navigation, Firebase paths, and saved-data schema are unchanged.

lqm7858ApplyHomeReportStyle=function(){
  el('homeReportSnapshotHeading')?.remove();
  const yearCard=el('homeStatsYear')?.closest('.card'),charityCard=el('homeCharityBreakdown')?.closest('.card');
  [yearCard,charityCard].forEach(card=>card?.classList.remove('home-report-card'));
};
lqm7858ApplyHomeReportStyle();

function lqm7859PdfDownload(filename,pages,width,height){
  pages.forEach((page,index)=>{
    page.commands.push(`0.78 0.75 0.79 RG 0.45 w 30 34 m ${width-30} 34 l S`);
    page.commands.push(`0.38 0.35 0.40 rg BT /F1 6.2 Tf 1 0 0 1 30 22 Tm (${pdfEscape(pdfFit(COPYRIGHT_PDF,width>700?112:82))}) Tj ET`);
    page.commands.push(`0.38 0.35 0.40 rg BT /F1 6.2 Tf 1 0 0 1 30 12 Tm (${pdfEscape('Personal and authorized guild use only.')}) Tj ET`);
    page.commands.push(`0.38 0.35 0.40 rg BT /F1 6.2 Tf 1 0 0 1 ${width-126} 12 Tm (${pdfEscape(`Page ${index+1} of ${pages.length} - Update ${VERSION}`)}) Tj ET`);
  });
  const pageIds=pages.map((_,i)=>5+i*2),objects=[];
  objects[1]='<< /Type /Catalog /Pages 2 0 R >>';
  objects[2]=`<< /Type /Pages /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  objects[4]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';
  pages.forEach((page,i)=>{
    const pageId=5+i*2,contentId=pageId+1,content=page.commands.join('\n')+'\n';
    objects[pageId]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId]=`<< /Length ${content.length} >>\nstream\n${content}endstream`;
  });
  let pdf='%PDF-1.4\n%1234\n';const offsets=[0];
  for(let i=1;i<objects.length;i++){offsets[i]=pdf.length;pdf+=`${i} 0 obj\n${objects[i]}\nendobj\n`}
  const xref=pdf.length;pdf+=`xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for(let i=1;i<objects.length;i++)pdf+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;
  pdf+=`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes=new Uint8Array(pdf.length);for(let i=0;i<pdf.length;i++)bytes[i]=pdf.charCodeAt(i)&255;
  downloadBlob(filename,new Blob([bytes],{type:'application/pdf'}));return bytes;
}

function lqm7859PdfEngine({title,subtitle='',landscape=false}){
  const width=landscape?792:612,height=landscape?612:792,left=30,right=width-30,bottom=46;
  const C={plum:'0.42 0.21 0.47',plumDark:'0.29 0.13 0.34',lavender:'0.96 0.94 0.97',cream:'0.99 0.98 0.95',gray:'0.95 0.95 0.96',line:'0.80 0.76 0.82',text:'0.16 0.14 0.17',muted:'0.40 0.37 0.42',white:'1 1 1',teal:'0.14 0.44 0.46',green:'0.20 0.49 0.30',red:'0.72 0.23 0.28',gold:'0.72 0.52 0.15'};
  const pages=[];let page=null,y=0;
  const cmd=value=>page.commands.push(value);
  const fillRect=(x,py,w,h,color)=>cmd(`${color} rg ${x} ${py} ${w} ${h} re f`);
  const strokeRect=(x,py,w,h,color=C.line,lineWidth=.55)=>cmd(`${color} RG ${lineWidth} w ${x} ${py} ${w} ${h} re S`);
  const line=(x1,y1,x2,y2,color=C.line,lineWidth=.55)=>cmd(`${color} RG ${lineWidth} w ${x1} ${y1} m ${x2} ${y2} l S`);
  const text=(x,py,value,size=8,bold=false,color=C.text)=>cmd(`${color} rg BT /${bold?'F2':'F1'} ${size} Tf 1 0 0 1 ${x} ${py} Tm (${pdfEscape(value)}) Tj ET`);
  const wrapped=(value,maxChars)=>pdfWrap(String(value??''),Math.max(6,maxChars));
  const drawHeader=()=>{
    fillRect(0,height-82,width,82,C.plumDark);
    fillRect(0,height-82,7,82,C.plum);
    text(left,height-25,pdfFit(data.orgName.toUpperCase(),landscape?120:82),7.4,true,C.white);
    text(left,height-44,pdfFit(data.appName,landscape?100:72),16,true,C.white);
    text(left,height-62,pdfFit(title,landscape?118:88),10,true,C.white);
    text(width-205,height-28,pdfFit(`Generated ${new Date().toLocaleString()}`,31),6.4,false,C.white);
    text(width-205,height-43,pdfFit(`Update ${VERSION}`,31),6.4,true,C.white);
    if(subtitle)text(left,height-96,pdfFit(subtitle,landscape?124:92),7.3,false,C.muted);
    line(left,height-103,right,height-103,C.line,.65);
    y=height-118;
  };
  const newPage=()=>{page={commands:[]};pages.push(page);drawHeader();return page};
  const ensure=needed=>{if(!page)newPage();if(y-needed<bottom){newPage();return true}return false};
  const paragraph=(value,{size=8,bold=false,color=C.text,indent=0,after=4,lineHeight=10,maxChars=null}={})=>{
    const chars=maxChars||Math.max(18,Math.floor((right-left-indent)/(size*.54))),lines=wrapped(value,chars);ensure(lines.length*lineHeight+after);
    lines.forEach((part,i)=>text(left+indent,y-i*lineHeight,part,size,bold,color));y-=lines.length*lineHeight+after;
  };
  const section=(label,{accent=C.plum,current=false}={})=>{
    ensure(29);fillRect(left,y-17,right-left,23,C.lavender);fillRect(left,y-17,5,23,accent);strokeRect(left,y-17,right-left,23,C.line,.45);
    text(left+12,y-3,pdfFit(String(label).toUpperCase(),landscape?100:72),9.5,true,C.plumDark);
    if(current){fillRect(right-90,y-13,80,15,C.teal);text(right-82,y-8,'CURRENT MONTH',6.2,true,C.white)}
    y-=31;
  };
  const metricCards=(items,{compact=false}={})=>{
    const gap=8,count=items.length,w=(right-left-gap*(count-1))/count,h=compact?42:54;ensure(h+12);
    items.forEach((item,i)=>{
      const x=left+i*(w+gap),fill=item.fill||C.cream,border=item.border||C.line,valueColor=item.valueColor||C.plumDark;
      fillRect(x,y-h,w,h,fill);strokeRect(x,y-h,w,h,border,.65);
      text(x+10,y-(compact?18:22),String(item.value),compact?13:17,true,valueColor);
      const labelLines=wrapped(item.label,Math.max(10,Math.floor((w-56)/5))).slice(0,2);
      labelLines.forEach((part,j)=>text(x+(compact?38:47),y-(compact?15:18)-j*9,pdfFit(part,28),compact?6.5:7,true,C.muted));
    });
    y-=h+12;
  };
  const table=({title:tableTitle,headers,rows,widths,align=[],rowAccent=null,showSection=true,sectionOptions={}})=>{
    const xPositions=[left];for(let i=0;i<widths.length-1;i++)xPositions.push(xPositions[i]+widths[i]);
    const total=widths.reduce((s,n)=>s+n,0),font=7.1,lineHeight=8.5;
    const drawTableHeader=()=>{
      fillRect(left,y-19,total,19,C.plumDark);strokeRect(left,y-19,total,19,C.plumDark,.5);
      headers.forEach((header,i)=>{
        const tx=xPositions[i]+5;text(tx,y-12,pdfFit(String(header).toUpperCase(),Math.max(7,Math.floor((widths[i]-8)/4.6))),6.1,true,C.white);
      });
      y-=19;
    };
    const continued=()=>{section(`${tableTitle} (continued)`);drawTableHeader()};
    if(showSection)section(tableTitle,sectionOptions);drawTableHeader();
    if(!rows.length){paragraph('No records.',{indent:7,after:8});return}
    rows.forEach((row,rowIndex)=>{
      const cells=row.map(cell=>typeof cell==='object'&&cell!==null?cell:{text:String(cell??'')});
      const lineSets=cells.map((cell,i)=>wrapped(cell.text,Math.max(5,Math.floor((widths[i]-10)/(font*.53)))));
      const rowH=Math.max(19,Math.max(...lineSets.map(lines=>lines.length))*lineHeight+8);
      if(y-rowH<bottom){newPage();continued()}
      const bg=rowIndex%2?C.cream:C.white;fillRect(left,y-rowH,total,rowH,bg);strokeRect(left,y-rowH,total,rowH,C.line,.35);
      if(rowAccent){const accent=rowAccent(row,rowIndex);if(accent)fillRect(left,y-rowH,4,rowH,accent)}
      cells.forEach((cell,i)=>{
        lineSets[i].forEach((part,j)=>{
          const color=cell.color||C.text,bold=!!cell.bold;
          let tx=xPositions[i]+6;
          if(align[i]==='right')tx=xPositions[i]+widths[i]-6-Math.min(widths[i]-12,pdfPlain(part).length*font*.50);
          text(tx,y-12-j*lineHeight,pdfFit(part,Math.max(5,Math.floor((widths[i]-10)/(font*.50)))),font,bold,color);
        });
      });
      y-=rowH;
    });
    y-=10;
  };
  newPage();
  return{C,pages,width,height,left,right,bottom,get y(){return y},set y(v){y=v},newPage,ensure,text,line,fillRect,strokeRect,paragraph,section,metricCards,table,download(filename){return lqm7859PdfDownload(filename,pages,width,height)}};
}

function lqm7859HomeSummaryPDF(){
  const stats=yearlyStatistics(Number(monthNow().slice(0,4))),short=quiltsToCompleteTotal();
  const pdf=lqm7859PdfEngine({title:'Home Summary',subtitle:`${data.homeAtAGlance} - Current inventory, needs, and charity overview`}),C=pdf.C;
  pdf.metricCards([
    {label:data.homeStorageLabel,value:totalOnHand()},
    {label:data.homeNeededLabel,value:totalNeeded()},
    {label:data.homeDifferenceLabel,value:short,valueColor:short?C.red:C.green,border:short?C.red:C.green,fill:short?'0.99 0.94 0.95':'0.93 0.98 0.95'}
  ]);
  pdf.metricCards([
    {label:'Made This Year',value:stats.made,fill:C.lavender},
    {label:'Distributed This Year',value:stats.distributed,fill:C.lavender},
    {label:'Still to Make',value:stats.stillToMake,valueColor:stats.stillToMake?C.red:C.green,fill:C.lavender},
    {label:'Projected Made by Year End',value:stats.projectedYearEndMade,fill:C.lavender}
  ],{compact:true});
  const charityRows=homeCharitySummaries().map(row=>[
    {text:row.charity,bold:true},
    {text:String(row.onHand),bold:true},
    {text:String(row.requested),bold:true},
    {text:String(row.toComplete),bold:true,color:row.toComplete?C.red:C.green}
  ]);
  pdf.table({title:'Charity Summary',headers:['Charity','In Storage','Requested','Still to Make'],rows:charityRows,widths:[250,96,96,110],align:['left','right','right','right'],rowAccent:row=>Number(row[3]?.text)>0?C.red:null});
  const needs=allocateNeedsForPlanning().filter(item=>item.n.month>=monthNow()&&item.remaining>0);
  const needRows=needs.map(item=>[
    {text:fmtMonthShort(item.n.month),bold:true},
    {text:`${item.n.charity} / ${item.n.size}`,bold:true},
    {text:String(item.n.qty)},
    {text:String(item.fulfilled)},
    {text:String(item.available)},
    {text:String(item.shortage),bold:true,color:item.shortage?C.red:C.green}
  ]);
  pdf.table({title:'Upcoming Needs',headers:['Month','Charity / Size','Need','Sent','Available','Short'],rows:needRows,widths:[74,232,58,58,70,60],align:['left','left','right','right','right','right'],rowAccent:row=>Number(row[5]?.text)>0?C.red:null});
  return pdf.download(`${filePart(data.itemName)}_Home_Summary_${today()}.pdf`);
}

function lqm7859CalendarPDF(source='needs'){
  const home=source==='home',year=home?Number(monthNow().slice(0,4)):(Number(el('calendarYear')?.value)||Number(monthNow().slice(0,4)));
  const charity=home?(el('homeCalendarCharity')?.value||''):(el('calendarCharity')?.value||'');
  const size=home?'':(el('calendarSize')?.value||'');
  const allocations=allocateNeedsForPlanning(),byId=new Map(allocations.map(item=>[item.n.id,item]));
  const records=sortedNeedsForPlanning(data.needs.filter(n=>yearOf(n.month)===year&&(!charity||n.charity===charity)&&(!size||n.size===size)));
  const requested=records.reduce((sum,n)=>sum+(Number(n.qty)||0),0),sent=records.reduce((sum,n)=>sum+fulfilledQty(n),0),remaining=records.reduce((sum,n)=>sum+remainingNeed(n),0),short=records.reduce((sum,n)=>sum+(byId.get(n.id)||allocationForNeed(n)).shortage,0);
  const filters=[charity?`Charity: ${charity}`:'All charities',size?`Size: ${size}`:'All sizes'].join(' - ');
  const pdf=lqm7859PdfEngine({title:`${year} 12-Month Needs Calendar`,subtitle:filters,landscape:true}),C=pdf.C;
  pdf.metricCards([
    {label:'Total Requested',value:requested},
    {label:'Distributed',value:sent},
    {label:'Still Needed',value:remaining,valueColor:remaining?C.red:C.green},
    {label:'Short',value:short,valueColor:short?C.red:C.green,border:short?C.red:C.green,fill:short?'0.99 0.94 0.95':'0.93 0.98 0.95'}
  ],{compact:true});
  for(let month=1;month<=12;month++){
    const key=`${year}-${String(month).padStart(2,'0')}`,monthRows=records.filter(n=>n.month===key),current=key===monthNow();
    const monthRemaining=monthRows.reduce((sum,n)=>sum+remainingNeed(n),0),monthShort=monthRows.reduce((sum,n)=>sum+(byId.get(n.id)||allocationForNeed(n)).shortage,0);
    let accent=C.gold;if(current)accent=C.teal;else if(monthRows.length&&!monthRemaining)accent=C.green;else if(monthRows.length&&key<monthNow()&&monthRemaining)accent=C.red;
    pdf.ensure(monthRows.length?90:48);
    pdf.section(`${fmtMonth(key)}${monthRows.length?` - Need ${monthRows.reduce((s,n)=>s+(Number(n.qty)||0),0)} - Sent ${monthRows.reduce((s,n)=>s+fulfilledQty(n),0)} - Still ${monthRemaining} - Short ${monthShort}`:''}`,{accent,current});
    if(!monthRows.length){pdf.paragraph('No requests.',{indent:8,color:C.muted,after:9});continue}
    const rows=monthRows.map(n=>{
      const info=byId.get(n.id)||allocationForNeed(n),sentQty=fulfilledQty(n),left=remainingNeed(n),status=left===0?'Completed':(needIsPastDue(n)?'Past due':(info.shortage>0?'Short':'Covered'));
      return[
        {text:n.charity,bold:true},
        {text:n.size},
        {text:String(n.qty)},
        {text:String(sentQty)},
        {text:String(info.available)},
        {text:String(info.shortage),bold:true,color:info.shortage?C.red:C.green},
        {text:status,bold:true,color:status==='Past due'||status==='Short'?C.red:(status==='Completed'?C.green:C.teal)}
      ];
    });
    pdf.table({title:`${fmtMonth(key)} Details`,headers:['Charity','Size','Need','Sent','Available','Short','Status'],rows,widths:[190,155,58,58,70,58,112],align:['left','left','right','right','right','right','left'],rowAccent:row=>Number(row[5]?.text)>0?C.red:null,showSection:false});
  }
  return pdf.download(`${filePart(data.itemName)}_${year}_Calendar_${today()}.pdf`);
}

printHomeSummary=function(){
  try{lqm7859HomeSummaryPDF();notice('reportNotice','Home Summary PDF opened. Use the PDF share menu to print.',true)}
  catch(error){console.error(error);notice('reportNotice','The Home Summary PDF could not be created. Refresh and try again.')}
};
printCalendar=function(source='needs'){
  try{lqm7859CalendarPDF(source);notice('reportNotice','Calendar PDF opened. Use the PDF share menu to print.',true)}
  catch(error){console.error(error);notice('reportNotice','The Calendar PDF could not be created. Refresh and try again.')}
};
// ===== End Update 7.8.59 =====


// ===== Love Quilts Manager Update 7.8.60 =====
// Adds charity-specific eligible quilt sizes and a reviewed Bulk Quilt Intake /
// Bulk Storage Entry workflow. Existing records remain editable and the new
// charity-size settings are additive and synchronized through the existing
// settings document; Firebase collection paths are unchanged.

function lqm7860IsStorageCharity(charity){return typeof lqm7849IsUnassignedStorageCharity==='function'&&lqm7849IsUnassignedStorageCharity(charity)}
function lqm7860ManagedCharities(){return unique((data.charities||[]).filter(charity=>!lqm7860IsStorageCharity(charity))).sort((a,b)=>a.localeCompare(b))}
function lqm7860EligibleSizes(charity){
  if(!charity||lqm7860IsStorageCharity(charity))return [...data.sizes].sort((a,b)=>a.localeCompare(b));
  const configured=data.charitySizes&&Object.prototype.hasOwnProperty.call(data.charitySizes,charity)?data.charitySizes[charity]:null;
  return unique(Array.isArray(configured)?configured:data.sizes).filter(size=>data.sizes.includes(size)).sort((a,b)=>a.localeCompare(b));
}
function lqm7860SizeIsEligible(charity,size){return !!size&&lqm7860EligibleSizes(charity).includes(size)}
function lqm7860InventorySizeChoices(charity,preserve=''){
  let choices=lqm7860EligibleSizes(charity);
  if(charity&&mode!=='IN')data.sizes.forEach(size=>{if(onHand(charity,size)!==0&&!choices.includes(size))choices.push(size)});
  if(preserve&&data.sizes.includes(preserve)&&!choices.includes(preserve))choices.push(preserve);
  return unique(choices).sort((a,b)=>a.localeCompare(b));
}
function lqm7860SetSizeSelect(select,charity,choices,preserve='',placeholder='Select size'){
  if(!select)return;
  const old=preserve||select.value||'';
  if(!charity){select.innerHTML='<option value="">Select charity first</option>';select.value='';select.disabled=true;return}
  select.disabled=false;
  select.innerHTML=`<option value="">${esc(placeholder)}</option>`+choices.map(size=>`<option value="${esc(size)}">${esc(size)}</option>`).join('');
  if(old&&choices.includes(old))select.value=old;else select.value='';
  if(!choices.length){select.innerHTML='<option value="">No eligible sizes configured</option>';select.disabled=true}
}
function lqm7860SyncTxSize(preserve=''){
  const charity=el('txCharity')?.value||'',select=el('txSize');
  lqm7860SetSizeSelect(select,charity,lqm7860InventorySizeChoices(charity,preserve),preserve);
}
function lqm7860SyncNeedSize(charityId,sizeId,preserve=''){
  const charity=el(charityId)?.value||'',select=el(sizeId),choices=lqm7860EligibleSizes(charity);
  if(preserve&&data.sizes.includes(preserve)&&!choices.includes(preserve))choices.push(preserve);
  lqm7860SetSizeSelect(select,charity,unique(choices).sort((a,b)=>a.localeCompare(b)),preserve);
}
function lqm7860SyncInlineNeedSize(form,preserve=''){
  if(!form)return;const charity=form.querySelector('[name="charity"]')?.value||'',select=form.querySelector('[name="size"]'),old=preserve||select?.value||'';
  const choices=lqm7860EligibleSizes(charity);if(old&&data.sizes.includes(old)&&!choices.includes(old))choices.push(old);
  lqm7860SetSizeSelect(select,charity,unique(choices).sort((a,b)=>a.localeCompare(b)),old);
}
function lqm7860RenderEligibleSizeEditor(){
  const select=el('eligibleSizeCharity'),box=el('eligibleSizeChecklist'),summary=el('eligibleSizeSummary');if(!select||!box)return;
  const charities=lqm7860ManagedCharities(),old=select.value;
  select.innerHTML='<option value="">Select charity</option>'+charities.map(charity=>`<option value="${esc(charity)}">${esc(charity)}</option>`).join('');
  if(charities.includes(old))select.value=old;
  const charity=select.value;if(!charity){box.innerHTML='<div class="empty">Select a charity to choose its eligible quilt sizes.</div>';if(summary)summary.textContent='';return}
  const configured=data.charitySizes&&Object.prototype.hasOwnProperty.call(data.charitySizes,charity),eligible=lqm7860EligibleSizes(charity);
  box.innerHTML=data.sizes.length?data.sizes.map(size=>`<label class="eligible-size-option"><input type="checkbox" value="${esc(size)}" ${eligible.includes(size)?'checked':''}><span>${esc(size)}</span></label>`).join(''):'<div class="empty">Add quilt sizes above first.</div>';
  if(summary)summary.textContent=configured?`${eligible.length} of ${data.sizes.length} sizes are eligible for ${charity}.`:`All ${data.sizes.length} current sizes are eligible by default.`;
}
function saveEligibleSizes(){
  const charity=el('eligibleSizeCharity')?.value||'';if(!charity)return notice('listNotice','Select a charity first.');
  const selected=[...document.querySelectorAll('#eligibleSizeChecklist input[type="checkbox"]:checked')].map(input=>input.value).filter(size=>data.sizes.includes(size));
  if(!selected.length)return notice('listNotice',`Select at least one eligible quilt size for ${charity}.`);
  if(!data.charitySizes||typeof data.charitySizes!=='object')data.charitySizes={};data.charitySizes[charity]=unique(selected);
  save(`Eligible sizes updated for ${charity}`);refreshSelects();el('eligibleSizeCharity').value=charity;lqm7860RenderEligibleSizeEditor();notice('listNotice',`Eligible sizes saved for ${charity}.`,true);
}
function resetEligibleSizes(){
  const charity=el('eligibleSizeCharity')?.value||'';if(!charity)return notice('listNotice','Select a charity first.');
  if(data.charitySizes)delete data.charitySizes[charity];save(`Eligible sizes reset for ${charity}`);refreshSelects();el('eligibleSizeCharity').value=charity;lqm7860RenderEligibleSizeEditor();notice('listNotice',`${charity} now allows all current quilt sizes.`,true);
}

const lqm7860BaseRefreshSelects=refreshSelects;
refreshSelects=function(){
  lqm7860BaseRefreshSelects();
  const managed=lqm7860ManagedCharities();
  fill('needCharity',managed,'<option value="">Select charity</option>');
  fill('calendarNeedCharity',managed,'<option value="">Select charity</option>');
  lqm7860SyncTxSize();lqm7860SyncNeedSize('needCharity','needSize');lqm7860SyncNeedSize('calendarNeedCharity','calendarNeedSize');lqm7860RenderEligibleSizeEditor();
};
const lqm7860BaseSetMode=setMode;
setMode=function(nextMode){const preserve=el('txSize')?.value||'';lqm7860BaseSetMode(nextMode);lqm7860SyncTxSize(preserve)};
const lqm7860BaseToggleNoCurrentNeed=toggleNoCurrentNeed;
toggleNoCurrentNeed=function(force){lqm7860BaseToggleNoCurrentNeed(force);lqm7860SyncTxSize()};
const lqm7860BaseToggleCreateNeedNow=toggleCreateNeedNow;
toggleCreateNeedNow=function(force){lqm7860BaseToggleCreateNeedNow(force);lqm7860SyncTxSize()};
const lqm7860BaseOpenAddQuilts=openAddQuilts;
openAddQuilts=function(){lqm7860BaseOpenAddQuilts();lqm7860SyncTxSize()};
const lqm7860BaseOpenAddNeed=openAddNeed;
openAddNeed=function(){lqm7860BaseOpenAddNeed();lqm7860SyncNeedSize('needCharity','needSize')};
const lqm7860BaseEditTx=editTx;
editTx=function(id){lqm7860BaseEditTx(id);const record=data.transactions.find(item=>item.id===id);lqm7860SyncTxSize(record?.size||'')};
const lqm7860BaseOpenCalendarNeedEditor=openCalendarNeedEditor;
openCalendarNeedEditor=function(id='',month=''){lqm7860BaseOpenCalendarNeedEditor(id,month);const record=id?data.needs.find(item=>item.id===id):null;lqm7860SyncNeedSize('calendarNeedCharity','calendarNeedSize',record?.size||'')};

const lqm7860BasePersistNeedRecord=persistNeedRecord;
persistNeedRecord=function(values,id=null,messageTarget='needNotice',options={}){
  const previous=id?data.needs.find(item=>item.id===id):null,charity=String(values?.charity||''),size=String(values?.size||'');
  const changed=!previous||previous.charity!==charity||previous.size!==size;
  if(changed&&charity&&size&&!lqm7860SizeIsEligible(charity,size)){showNeedSaveMessage(messageTarget,`${size} is not an eligible size for ${charity}. Choose one of that charity’s eligible sizes.`);return false}
  return lqm7860BasePersistNeedRecord(values,id,messageTarget,options);
};
const lqm7860BaseSaveTransaction=saveTransaction;
saveTransaction=function(reviewed=false,reviewedAdjustment=null){
  const charity=String(el('txCharity')?.value||''),size=String(el('txSize')?.value||''),previous=editTxId?data.transactions.find(item=>item.id===editTxId):null;
  const changed=!previous||previous.charity!==charity||previous.size!==size;
  if(mode==='IN'&&changed&&charity&&size&&!lqm7860SizeIsEligible(charity,size)){notice('txNotice',`${size} is not an eligible size for ${charity}. Choose one of that charity’s eligible sizes.`);return false}
  return lqm7860BaseSaveTransaction(reviewed,reviewedAdjustment);
};

let lqm7860BulkRowCounter=0;
function lqm7860BulkCharityOptions(selected=''){
  const charities=unique([...lqm7860ManagedCharities(),LQM_UNASSIGNED_STORAGE]);
  return '<option value="">Select charity / storage</option>'+charities.map(charity=>`<option value="${esc(charity)}"${charity===selected?' selected':''}>${esc(charity)}</option>`).join('');
}
function lqm7860BulkRowHTML(values={}){
  const id=++lqm7860BulkRowCounter,charity=String(values.charity||''),size=String(values.size||''),qty=values.qty||'';
  return`<div class="bulk-intake-row" data-bulk-row="${id}"><div class="bulk-row-number">${id}</div><label>Charity / Storage<select class="bulk-charity" onchange="lqm7860SyncBulkRow(this.closest('.bulk-intake-row'))">${lqm7860BulkCharityOptions(charity)}</select></label><label>Size<select class="bulk-size"><option value="">${charity?'Select size':'Select charity first'}</option></select></label><label>Quantity<input class="bulk-qty" type="number" inputmode="numeric" min="1" step="1" value="${esc(qty)}" placeholder="0" oninput="lqm7860UpdateBulkTotal()"></label><button type="button" class="bulk-remove" aria-label="Remove row" onclick="lqm7860RemoveBulkRow(this.closest('.bulk-intake-row'))">×</button></div>`;
}
function lqm7860SyncBulkRow(row,preserve=''){
  if(!row)return;const charity=row.querySelector('.bulk-charity')?.value||'',select=row.querySelector('.bulk-size'),old=preserve||select?.value||'',choices=lqm7860EligibleSizes(charity);
  lqm7860SetSizeSelect(select,charity,choices,old);lqm7860UpdateBulkTotal();
}
function lqm7860AddBulkRow(values={}){const box=el('bulkIntakeRows');if(!box)return;box.insertAdjacentHTML('beforeend',lqm7860BulkRowHTML(values));const row=box.lastElementChild;lqm7860SyncBulkRow(row,String(values.size||''));lqm7860UpdateBulkTotal()}
function lqm7860RemoveBulkRow(row){if(!row)return;row.remove();if(!el('bulkIntakeRows')?.children.length)lqm7860AddBulkRow();lqm7860UpdateBulkTotal()}
function lqm7860ResetBulkRows(count=3){const box=el('bulkIntakeRows');if(!box)return;box.innerHTML='';lqm7860BulkRowCounter=0;for(let i=0;i<count;i++)lqm7860AddBulkRow();if(el('bulkIntakeDate'))el('bulkIntakeDate').value=today();if(el('bulkIntakeNote'))el('bulkIntakeNote').value='';lqm7860UpdateBulkTotal()}
function lqm7860UpdateBulkTotal(){
  const rows=[...document.querySelectorAll('#bulkIntakeRows .bulk-intake-row')],total=rows.reduce((sum,row)=>sum+Math.max(0,Math.floor(Number(row.querySelector('.bulk-qty')?.value)||0)),0),target=el('bulkIntakeTotal');
  if(target)target.textContent=`${total} ${total===1?'quilt':'quilts'} in ${rows.filter(row=>Math.floor(Number(row.querySelector('.bulk-qty')?.value)||0)>0).length} filled ${rows.filter(row=>Math.floor(Number(row.querySelector('.bulk-qty')?.value)||0)>0).length===1?'row':'rows'}`;
}
function openBulkIntake(){
  showView('inventory');const section=el('bulkIntakeSection');if(section)section.open=true;if(!el('bulkIntakeRows')?.children.length)lqm7860ResetBulkRows();
  requestAnimationFrame(()=>{section?.scrollIntoView({behavior:'smooth',block:'start'});el('bulkIntakeDate')?.focus()});
}
function lqm7860ReadBulkRows(){
  const result=[],problems=[];
  [...document.querySelectorAll('#bulkIntakeRows .bulk-intake-row')].forEach((row,index)=>{
    const charity=String(row.querySelector('.bulk-charity')?.value||''),size=String(row.querySelector('.bulk-size')?.value||''),raw=String(row.querySelector('.bulk-qty')?.value||'').trim(),qty=Math.floor(Number(raw));
    const empty=!charity&&!size&&!raw;if(empty)return;
    if(!charity||!size||!Number.isFinite(qty)||qty<1){problems.push(`Row ${index+1}: choose charity/storage, size, and a quantity of 1 or more.`);return}
    if(!lqm7860SizeIsEligible(charity,size)){problems.push(`Row ${index+1}: ${size} is not eligible for ${charity}.`);return}
    result.push({charity,size,qty});
  });
  return{rows:result,problems};
}
function reviewBulkIntake(){
  const date=el('bulkIntakeDate')?.value||today(),note=String(el('bulkIntakeNote')?.value||'').trim(),parsed=lqm7860ReadBulkRows();
  if(parsed.problems.length)return notice('bulkIntakeNotice',parsed.problems[0]);if(!parsed.rows.length)return notice('bulkIntakeNotice','Enter at least one complete bulk-intake row.');
  const inventory=invMap(),requested=requestedNeedsMap();parsed.rows.forEach(row=>{const key=row.charity+'|'+row.size;inventory[key]=(Number(inventory[key])||0)+row.qty});
  const metrics=homeMetricsFromMaps(inventory,requested),total=parsed.rows.reduce((sum,row)=>sum+row.qty,0);
  const details=parsed.rows.map((row,index)=>reviewLine(`Row ${index+1}`,`${row.charity} · ${row.size} · ${row.qty}`)).join('');
  const summary=[homeReviewBubbles(metrics),'<div class="entry-review-details-heading">Bulk intake details</div>',reviewLine('Date received',fmtDate(date)),reviewLine('Rows',String(parsed.rows.length)),reviewLine('Total quilts',String(total)),note?reviewLine('Batch note',note):'',details,'<div class="entry-review-note">Nothing has been saved yet. Confirm once to add every row to inventory together.</div>'].join('');
  openEntryReview('Review Bulk Quilt Intake',summary,'Confirm & Save Batch',()=>lqm7860SaveBulkIntake(date,note));
}
function lqm7860SaveBulkIntake(date,note){
  const parsed=lqm7860ReadBulkRows();if(parsed.problems.length||!parsed.rows.length){notice('bulkIntakeNotice',parsed.problems[0]||'The bulk intake is empty. Nothing was saved.');return false}
  const stamp=nowIso(),email=currentUserEmail(),records=parsed.rows.map(row=>({id:uid(),date:date||today(),type:'IN',charity:row.charity,size:row.size,qty:row.qty,adjustment:0,note:note||'Bulk quilt intake',sourceNeedId:'',sourceHoldId:'',sourceType:'BULK_INTAKE',createdBy:email,createdAt:stamp,updatedBy:email,updatedAt:stamp}));
  const backup=clone(data);data.transactions.push(...records);const total=records.reduce((sum,row)=>sum+row.qty,0);
  if(!save(`Bulk quilt intake: ${records.length} rows, ${total} quilts`)){data=backup;renderAll();notice('bulkIntakeNotice','Nothing was saved. Please check browser storage and try again.');return false}
  lqm7860ResetBulkRows();renderAll();const section=el('bulkIntakeSection');if(section)section.open=false;notice('txNotice',`${total} quilts saved from ${records.length} bulk-intake ${records.length===1?'row':'rows'}.`,true);lqm7853ShowSuccess(`${total} quilts saved in one bulk intake.`);return true;
}

// Update generated inline need editors so charity changes immediately refresh eligible sizes.
const lqm7860BaseNeedInlineEditor=needInlineEditor;
needInlineEditor=function(n,stateClass,stateLabel,info,editorMode='details'){
  let html=lqm7860BaseNeedInlineEditor(n,stateClass,stateLabel,info,editorMode);
  const managed=lqm7860ManagedCharities(),charityOptions=managed.map(c=>`<option value="${esc(c)}"${c===n.charity?' selected':''}>${esc(c)}</option>`).join('');
  const eligible=lqm7860EligibleSizes(n.charity);if(!eligible.includes(n.size)&&data.sizes.includes(n.size))eligible.push(n.size);
  const sizeOptions=unique(eligible).sort((a,b)=>a.localeCompare(b)).map(size=>`<option value="${esc(size)}"${size===n.size?' selected':''}>${esc(size)}</option>`).join('');
  html=html.replace(/<select class="direct-charity" name="charity" required aria-label="Charity">[\s\S]*?<\/select>/,`<select class="direct-charity" name="charity" required aria-label="Charity" onchange="lqm7860SyncInlineNeedSize(this.form)">${charityOptions}</select>`);
  html=html.replace(/<select name="size" required aria-label="Size">[\s\S]*?<\/select>/,`<select name="size" required aria-label="Size">${sizeOptions}</select>`);
  return html;
};

// Keep dynamic size selectors correct after full renders and on first load.
document.addEventListener('DOMContentLoaded',()=>{refreshSelects();if(!el('bulkIntakeRows')?.children.length)lqm7860ResetBulkRows(3)},{once:true});
// ===== End Update 7.8.60 =====


// ===== Love Quilts Manager Update 7.8.61 =====
// Adds unsaved-entry protection across the main data-entry workflows and
// automatically selects the quilt size when a charity has exactly one eligible
// size. No Firebase paths, saved record schema, inventory math, or report math
// are changed.

let lqm7861Baselines=Object.create(null);
let lqm7861UnsavedContinuation=null;
let lqm7861UnsavedDiscard=null;
let lqm7861ReturnFocus=null;
let lqm7861SuppressProtection=0;

function lqm7861FieldState(id){
  const node=el(id);if(!node)return null;
  if(node.type==='checkbox'||node.type==='radio')return !!node.checked;
  return String(node.value??'');
}
function lqm7861SnapshotIds(ids,extra={}){
  const values={};ids.forEach(id=>{values[id]=lqm7861FieldState(id)});return JSON.stringify({...extra,values});
}
const LQM7861_INVENTORY_FIELDS=['txAdjustmentDirection','txDate','txCharity','txSize','qtyInput','txNoCurrentNeed','txCreateNeed','txCreateNeedReceivedQty','txCreateNeedQty','txCreateNeedDistributeQty','txCreateNeedMonth','txCreateNeedDate','txCreateNeedNote','txNote'];
const LQM7861_NEED_FIELDS=['needMonth','needCharity','needSize','needQty','needNote'];
const LQM7861_CALENDAR_NEED_FIELDS=['calendarNeedMonth','calendarNeedCharity','calendarNeedSize','calendarNeedQty','calendarNeedNote'];
const LQM7861_DISTRIBUTION_FIELDS=['calendarDistributionQty','calendarDistributionDate','calendarDistributionRecordOut'];
function lqm7861InventorySnapshot(){return lqm7861SnapshotIds(LQM7861_INVENTORY_FIELDS,{editing:String(editTxId||'')})}
function lqm7861NeedSnapshot(){return lqm7861SnapshotIds(LQM7861_NEED_FIELDS)}
function lqm7861CalendarNeedSnapshot(){return lqm7861SnapshotIds(LQM7861_CALENDAR_NEED_FIELDS,{record:String(calendarModalNeedId||'')})}
function lqm7861DistributionSnapshot(){return lqm7861SnapshotIds(LQM7861_DISTRIBUTION_FIELDS,{record:String(calendarDistributionNeedId||''),mode:String(calendarDistributionMode||'full')})}
function lqm7861BulkSnapshot(){
  const rows=[...document.querySelectorAll('#bulkIntakeRows .bulk-intake-row')].map(row=>({
    charity:String(row.querySelector('.bulk-charity')?.value||''),size:String(row.querySelector('.bulk-size')?.value||''),qty:String(row.querySelector('.bulk-qty')?.value||'')
  })).filter(row=>row.charity||row.size||row.qty);
  return JSON.stringify({date:String(el('bulkIntakeDate')?.value||''),note:String(el('bulkIntakeNote')?.value||''),rows});
}
function lqm7861InlineSnapshot(form){
  if(!form)return'';const values=[];
  [...form.querySelectorAll('input,select,textarea')].forEach(field=>{if(!field.name)return;values.push([field.name,field.type==='checkbox'||field.type==='radio'?!!field.checked:String(field.value??'')])});
  return JSON.stringify(values);
}
function lqm7861Capture(name){
  if(name==='inventory')lqm7861Baselines.inventory=lqm7861InventorySnapshot();
  else if(name==='needs')lqm7861Baselines.needs=lqm7861NeedSnapshot();
  else if(name==='bulk')lqm7861Baselines.bulk=lqm7861BulkSnapshot();
  else if(name==='calendarNeed')lqm7861Baselines.calendarNeed=lqm7861CalendarNeedSnapshot();
  else if(name==='distribution')lqm7861Baselines.distribution=lqm7861DistributionSnapshot();
}
function lqm7861Changed(name){
  const current=name==='inventory'?lqm7861InventorySnapshot():name==='needs'?lqm7861NeedSnapshot():name==='bulk'?lqm7861BulkSnapshot():name==='calendarNeed'?lqm7861CalendarNeedSnapshot():name==='distribution'?lqm7861DistributionSnapshot():'';
  if(!(name in lqm7861Baselines)){lqm7861Baselines[name]=current;return false}
  return current!==lqm7861Baselines[name];
}
function lqm7861InlineChanged(){
  const form=document.querySelector('.need-inline-editor');if(!form)return false;
  const current=lqm7861InlineSnapshot(form),baseline=form.dataset.lqm7861Baseline;
  if(!baseline){form.dataset.lqm7861Baseline=current;return false}
  return current!==baseline;
}
function lqm7861CaptureInline(){const form=document.querySelector('.need-inline-editor');if(form)form.dataset.lqm7861Baseline=lqm7861InlineSnapshot(form)}
function lqm7861ViewUnsaved(viewId){
  if(viewId==='inventory'){
    const inventory=lqm7861Changed('inventory'),bulk=lqm7861Changed('bulk');
    if(inventory&&bulk)return{label:'Inventory entry and Bulk Intake',discard:()=>{cancelTxEdit();lqm7860ResetBulkRows();lqm7861Capture('inventory');lqm7861Capture('bulk')}};
    if(inventory)return{label:'Inventory entry',discard:()=>{cancelTxEdit();lqm7861Capture('inventory')}};
    if(bulk)return{label:'Bulk Quilt Intake',discard:()=>{lqm7860ResetBulkRows();lqm7861Capture('bulk')}};
  }
  if(viewId==='needs'){
    const inline=lqm7861InlineChanged(),main=lqm7861Changed('needs');
    if(inline&&main)return{label:'Add Quilts Needed entry and charity need edit',discard:()=>{lqm7861BaseCancelNeedEdit();resetNeedEntryForm();lqm7860SyncNeedSize('needCharity','needSize');lqm7861Capture('needs')}};
    if(inline)return{label:'charity need edit',discard:()=>{lqm7861BaseCancelNeedEdit();lqm7861CaptureInline()}};
    if(main)return{label:'Add Quilts Needed entry',discard:()=>{resetNeedEntryForm();lqm7860SyncNeedSize('needCharity','needSize');lqm7861Capture('needs')}};
  }
  return null;
}
function lqm7861ModalUnsaved(){
  if(el('calendarNeedModal')?.classList.contains('open')&&lqm7861Changed('calendarNeed'))return{label:'Calendar need entry',discard:()=>lqm7861BaseCloseCalendarNeedModal()};
  if(el('calendarDistributionModal')?.classList.contains('open')&&lqm7861Changed('distribution'))return{label:'distribution entry',discard:()=>lqm7861BaseCloseCalendarDistributionModal()};
  return null;
}
function lqm7861AnyUnsaved(){
  if(entryReviewAction&&el('entryReviewModal')?.classList.contains('open'))return true;
  if(lqm7861ModalUnsaved())return true;
  if(lqm7861Changed('inventory')||lqm7861Changed('bulk')||lqm7861Changed('needs')||lqm7861InlineChanged())return true;
  return false;
}
function lqm7861OpenUnsaved(label,continuation,discard){
  if(lqm7861SuppressProtection)return false;
  lqm7861UnsavedContinuation=typeof continuation==='function'?continuation:null;lqm7861UnsavedDiscard=typeof discard==='function'?discard:null;lqm7861ReturnFocus=document.activeElement;
  const detail=el('unsavedEntryDetail');if(detail)detail.textContent=`You have changes in ${label} that have not been saved. Do you want to continue without saving?`;
  modalOpen('unsavedEntryModal');requestAnimationFrame(()=>el('unsavedEntryStay')?.focus());return true;
}
function lqm7861StayUnsaved(){
  modalClose('unsavedEntryModal');const focus=lqm7861ReturnFocus;lqm7861UnsavedContinuation=null;lqm7861UnsavedDiscard=null;lqm7861ReturnFocus=null;
  requestAnimationFrame(()=>{try{focus?.focus?.()}catch(_){}});return false;
}
function lqm7861DiscardAndContinue(){
  const continuation=lqm7861UnsavedContinuation,discard=lqm7861UnsavedDiscard;modalClose('unsavedEntryModal');lqm7861UnsavedContinuation=null;lqm7861UnsavedDiscard=null;lqm7861ReturnFocus=null;
  lqm7861SuppressProtection++;
  try{discard?.();continuation?.()}finally{lqm7861SuppressProtection=Math.max(0,lqm7861SuppressProtection-1)}
  return true;
}

// Auto-select the only eligible size. Multiple-size charities still require a choice.
const lqm7861BaseSetSizeSelect=lqm7860SetSizeSelect;
lqm7860SetSizeSelect=function(select,charity,choices,preserve='',placeholder='Select size'){
  lqm7861BaseSetSizeSelect(select,charity,choices,preserve,placeholder);
  if(select&&!select.disabled&&!select.value&&Array.isArray(choices)&&choices.length===1)select.value=choices[0];
};

// Protect bottom-tab and other in-app navigation away from dirty entry screens.
const lqm7861BaseShowView=showView;
showView=function(id){
  if(lqm7861SuppressProtection)return lqm7861BaseShowView(id);
  const current=document.querySelector('.view.active')?.id||'';
  if(current&&id!==current){const unsaved=lqm7861ViewUnsaved(current);if(unsaved){lqm7861OpenUnsaved(unsaved.label,()=>lqm7861BaseShowView(id),unsaved.discard);return false}}
  return lqm7861BaseShowView(id);
};

// Main form reset/cancel paths. Programmatic resets after a successful save stay clean;
// user-triggered cancel/start-over actions go through the warning helpers below.
const lqm7861BaseCancelTxEdit=cancelTxEdit;
cancelTxEdit=function(){const result=lqm7861BaseCancelTxEdit();lqm7861Capture('inventory');return result};
function lqm7861RequestCancelTxEdit(){
  if(lqm7861Changed('inventory'))return lqm7861OpenUnsaved('Inventory entry',()=>cancelTxEdit(),()=>{});
  return cancelTxEdit();
}
const lqm7861BaseResetNeedEntryForm=resetNeedEntryForm;
resetNeedEntryForm=function(){const result=lqm7861BaseResetNeedEntryForm();lqm7860SyncNeedSize('needCharity','needSize');lqm7861Capture('needs');return result};
const lqm7861BaseOpenAddQuilts=openAddQuilts;
openAddQuilts=function(){
  if(!lqm7861SuppressProtection&&document.querySelector('.view.active')?.id==='inventory'){
    const unsaved=lqm7861ViewUnsaved('inventory');if(unsaved)return lqm7861OpenUnsaved(unsaved.label,()=>lqm7861BaseOpenAddQuilts(),unsaved.discard);
  }
  const result=lqm7861BaseOpenAddQuilts();lqm7861Capture('inventory');return result;
};
const lqm7861BaseOpenAddNeed=openAddNeed;
openAddNeed=function(){
  if(!lqm7861SuppressProtection&&document.querySelector('.view.active')?.id==='needs'){
    const unsaved=lqm7861ViewUnsaved('needs');if(unsaved)return lqm7861OpenUnsaved(unsaved.label,()=>lqm7861BaseOpenAddNeed(),unsaved.discard);
  }
  const result=lqm7861BaseOpenAddNeed();lqm7861Capture('needs');return result;
};
function lqm7861RequestBulkReset(){
  if(lqm7861Changed('bulk'))return lqm7861OpenUnsaved('Bulk Quilt Intake',()=>{lqm7860ResetBulkRows();lqm7861Capture('bulk')},()=>{});
  lqm7860ResetBulkRows();lqm7861Capture('bulk');return true;
}

// Inline need edits are generated dynamically, so store their original form values
// on the form itself and protect Cancel / switching to another need.
const lqm7861BaseCancelNeedEdit=cancelNeedEdit;
cancelNeedEdit=function(){
  if(!lqm7861SuppressProtection&&lqm7861InlineChanged())return lqm7861OpenUnsaved('charity need edit',()=>lqm7861BaseCancelNeedEdit(),()=>{});
  return lqm7861BaseCancelNeedEdit();
};
const lqm7861BaseEditNeed=editNeed;
editNeed=function(id,distribution=false){
  if(!lqm7861SuppressProtection&&!editNeedId&&lqm7861Changed('needs'))return lqm7861OpenUnsaved('Add Quilts Needed entry',()=>{resetNeedEntryForm();lqm7861BaseEditNeed(id,distribution);requestAnimationFrame(lqm7861CaptureInline)},()=>{});
  if(!lqm7861SuppressProtection&&editNeedId&&editNeedId!==id&&lqm7861InlineChanged())return lqm7861OpenUnsaved('charity need edit',()=>{lqm7861BaseEditNeed(id,distribution);requestAnimationFrame(lqm7861CaptureInline)},()=>{});
  const result=lqm7861BaseEditNeed(id,distribution);requestAnimationFrame(lqm7861CaptureInline);return result;
};

// Protect Calendar entry and distribution dialogs when X, Cancel, backdrop, or Escape is used.
const lqm7861BaseOpenCalendarNeedEditor=openCalendarNeedEditor;
openCalendarNeedEditor=function(id='',month=''){const result=lqm7861BaseOpenCalendarNeedEditor(id,month);lqm7861Capture('calendarNeed');return result};
const lqm7861BaseCloseCalendarNeedModal=closeCalendarNeedModal;
closeCalendarNeedModal=function(force=false){
  if(!force&&!lqm7861SuppressProtection&&el('calendarNeedModal')?.classList.contains('open')&&lqm7861Changed('calendarNeed'))return lqm7861OpenUnsaved('Calendar need entry',()=>lqm7861BaseCloseCalendarNeedModal(),()=>{});
  const result=lqm7861BaseCloseCalendarNeedModal();delete lqm7861Baselines.calendarNeed;return result;
};
const lqm7861BaseOpenCalendarDistributionModal=openCalendarDistributionModal;
openCalendarDistributionModal=function(id,source='calendar'){const result=lqm7861BaseOpenCalendarDistributionModal(id,source);lqm7861Capture('distribution');return result};
const lqm7861BaseCloseCalendarDistributionModal=closeCalendarDistributionModal;
closeCalendarDistributionModal=function(force=false){
  if(!force&&!lqm7861SuppressProtection&&el('calendarDistributionModal')?.classList.contains('open')&&lqm7861Changed('distribution'))return lqm7861OpenUnsaved('distribution entry',()=>lqm7861BaseCloseCalendarDistributionModal(),()=>{});
  const result=lqm7861BaseCloseCalendarDistributionModal();delete lqm7861Baselines.distribution;return result;
};

// Saving is an intentional exit. Suppress the warning only during the confirmed save call,
// then capture the now-clean entry state.
const lqm7861BaseSaveTransaction=saveTransaction;
saveTransaction=function(reviewed=false,reviewedAdjustment=null){
  if(reviewed)lqm7861SuppressProtection++;let result;
  try{result=lqm7861BaseSaveTransaction(reviewed,reviewedAdjustment)}finally{if(reviewed)lqm7861SuppressProtection=Math.max(0,lqm7861SuppressProtection-1)}
  return result;
};
const lqm7861BaseImmediateNeedSave=lqm7853SaveImmediateNeed;
lqm7853SaveImmediateNeed=function(reviewed=false){
  if(reviewed)lqm7861SuppressProtection++;let result;
  try{result=lqm7861BaseImmediateNeedSave(reviewed)}finally{if(reviewed)lqm7861SuppressProtection=Math.max(0,lqm7861SuppressProtection-1)}
  return result;
};
const lqm7861BaseSaveNeed=saveNeed;
saveNeed=function(reviewed=false){
  if(reviewed)lqm7861SuppressProtection++;let result;
  try{result=lqm7861BaseSaveNeed(reviewed)}finally{if(reviewed)lqm7861SuppressProtection=Math.max(0,lqm7861SuppressProtection-1)}
  if(result)lqm7861Capture('needs');return result;
};
const lqm7861BaseSaveCalendarNeed=saveCalendarNeed;
saveCalendarNeed=function(reviewed=false){
  if(reviewed)lqm7861SuppressProtection++;let result;
  try{result=lqm7861BaseSaveCalendarNeed(reviewed)}finally{if(reviewed)lqm7861SuppressProtection=Math.max(0,lqm7861SuppressProtection-1)}
  if(result)delete lqm7861Baselines.calendarNeed;return result;
};
const lqm7861BaseSaveCalendarDistribution=saveCalendarDistribution;
saveCalendarDistribution=function(reviewed=false){
  if(reviewed)lqm7861SuppressProtection++;let result;
  try{result=lqm7861BaseSaveCalendarDistribution(reviewed)}finally{if(reviewed)lqm7861SuppressProtection=Math.max(0,lqm7861SuppressProtection-1)}
  if(result)delete lqm7861Baselines.distribution;return result;
};
const lqm7861BaseSaveBulkIntake=lqm7860SaveBulkIntake;
lqm7860SaveBulkIntake=function(date,note){
  lqm7861SuppressProtection++;let result;
  try{result=lqm7861BaseSaveBulkIntake(date,note)}finally{lqm7861SuppressProtection=Math.max(0,lqm7861SuppressProtection-1)}
  if(result)lqm7861Capture('bulk');return result;
};

// Browser/tab close or refresh uses the browser's native leave-page warning.
window.addEventListener('beforeunload',event=>{if(lqm7861AnyUnsaved()){event.preventDefault();event.returnValue=''}});

document.addEventListener('DOMContentLoaded',()=>{
  lqm7861Capture('inventory');lqm7861Capture('needs');lqm7861Capture('bulk');
  // Re-run the dynamic selectors so a one-size charity is auto-selected immediately.
  lqm7860SyncTxSize();lqm7860SyncNeedSize('needCharity','needSize');lqm7860SyncNeedSize('calendarNeedCharity','calendarNeedSize');
},{once:true});
// ===== End Update 7.8.61 =====

// ===== Love Quilts Manager Update 7.8.62 =====
// Read-only Today's Activity / Daily Changes report built from synchronized Audit History.
// No operational record, Firebase path, or calculation schema changes are introduced here.
function lqm7862LocalDateKey(timestamp){
  const d=new Date(timestamp);if(Number.isNaN(d.getTime()))return'';
  const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return`${y}-${m}-${day}`;
}
function lqm7862Time(timestamp){
  const d=new Date(timestamp);if(Number.isNaN(d.getTime()))return'';
  return d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
}
function lqm7862Signed(number){const n=Number(number)||0;return`${n>0?'+':''}${n}`}
function lqm7862Record(entry){return entry?.after||entry?.before||null}
function lqm7862InventoryValue(record){return record?value(record):0}
function lqm7862MadeValue(record){
  if(!record||record.type!=='IN'||['NEED_DISTRIBUTION_CORRECTION','HOLD_RETURN'].includes(String(record.sourceType||'')))return 0;
  return Math.max(0,Number(record.qty)||0);
}
function lqm7862DistributionValue(record){return record?distributionActivityValue(record):0}
function lqm7862Effects(entry){
  if(entry?.recordType!=='Inventory')return{inventory:0,made:0,distributed:0};
  const before=entry.before||null,after=entry.after||null;
  return{
    inventory:lqm7862InventoryValue(after)-lqm7862InventoryValue(before),
    made:lqm7862MadeValue(after)-lqm7862MadeValue(before),
    distributed:lqm7862DistributionValue(after)-lqm7862DistributionValue(before)
  };
}
function lqm7862ActivityEntries(dateKey){
  return [...(data.auditLog||[])].filter(entry=>lqm7862LocalDateKey(entry.timestamp)===dateKey).sort((a,b)=>String(a.timestamp).localeCompare(String(b.timestamp)));
}
function lqm7862EntryLabel(entry){
  const record=lqm7862Record(entry),action=String(entry?.action||'Changed'),type=String(entry?.recordType||'Record');
  if(type==='Charity Need')return action==='Created'?'Need Added':action==='Deleted'?'Need Deleted':'Need Edited';
  if(type==='Inventory'&&record){
    const source=String(record.sourceType||'');
    if(source==='BULK_INTAKE')return action==='Created'?'Bulk Intake':`Bulk Intake ${action}`;
    if(record.type==='ADJUST')return action==='Created'?'Inventory Adjustment':`Adjustment ${action}`;
    if(source==='HOLD_TRANSFER_OUT')return action==='Deleted'?'Hold / Storage Move Deleted':'Moved to Hold / Storage';
    if(source==='HOLD_RETURN')return action==='Deleted'?'Hold Return Deleted':'Returned from Hold / Storage';
    if(source==='NEED_DISTRIBUTION_CORRECTION')return`Distribution Correction ${action}`;
    if(lqm7862DistributionValue(record)>0||source==='HOLD_DISTRIBUTION')return action==='Created'?'Quilts Distributed':`Distribution ${action}`;
    if(record.type==='IN')return action==='Created'?'Quilts Added':action==='Deleted'?'Quilts Added Record Deleted':'Inventory In Edited';
    if(record.type==='OUT')return action==='Created'?'Quilts Out':action==='Deleted'?'Quilts Out Record Deleted':'Inventory Out Edited';
  }
  if(type==='Settings')return entry.action==='List Changed'?'Charity / Size List Changed':'Settings Changed';
  if(type==='System')return String(entry.summary||entry.action||'System Change');
  return`${action} ${type}`;
}
function lqm7862BadgeClass(entry){
  const record=lqm7862Record(entry),label=lqm7862EntryLabel(entry).toLowerCase();
  if(String(record?.sourceType||'')==='BULK_INTAKE')return'bulk';
  if(label.includes('distribut'))return'distributed';
  if(label.includes('adjust')||label.includes('correction'))return'adjust';
  if(String(entry?.action||'').toLowerCase().includes('deleted'))return'deleted';return'';
}
function lqm7862RecordMeta(entry){
  const r=lqm7862Record(entry);if(!r)return esc(entry?.summary||'Recorded change');
  if(entry.recordType==='Inventory'){
    const amount=r.type==='ADJUST'?(Number(r.adjustment)||Number(r.qty)||0):Number(r.qty||0),parts=[];
    if(r.charity)parts.push(esc(r.charity));if(r.size)parts.push(esc(r.size));
    parts.push(`${r.type==='ADJUST'?'Change':'Quantity'} ${esc(String(amount))}`);if(r.date)parts.push(`Activity date ${esc(fmtDate(r.date))}`);if(r.note)parts.push(esc(r.note));
    return parts.join(' · ');
  }
  if(entry.recordType==='Charity Need'){
    const parts=[];if(r.charity)parts.push(esc(r.charity));if(r.size)parts.push(esc(r.size));if(r.qty!=null)parts.push(`${esc(String(r.qty))} requested`);if(r.month)parts.push(`Needed ${esc(fmtMonth(r.month))}`);if(Number(r.fulfilledQty)||r.fulfilledDate)parts.push(`${esc(String(Number(r.fulfilledQty)||0))} distributed${r.fulfilledDate?' · '+esc(fmtDate(r.fulfilledDate)):''}`);if(r.note)parts.push(esc(r.note));return parts.join(' · ');
  }
  return esc(entry?.summary||'Recorded change');
}
function lqm7862ChangedFields(entry){
  const before=entry?.before,after=entry?.after;if(!before||!after)return'';
  const changes=[],add=(label,a,b,formatter=v=>String(v??''))=>{if(String(a??'')!==String(b??''))changes.push(`${label}: ${esc(formatter(a)||'—')} → ${esc(formatter(b)||'—')}`)};
  if(entry.recordType==='Inventory'){
    add('Date',before.date,after.date,v=>v?fmtDate(v):'');add('Charity',before.charity,after.charity);add('Size',before.size,after.size);add('Type',before.type,after.type);
    const b=before.type==='ADJUST'?(Number(before.adjustment)||Number(before.qty)||0):Number(before.qty||0),c=after.type==='ADJUST'?(Number(after.adjustment)||Number(after.qty)||0):Number(after.qty||0);add('Quantity',b,c);add('Note',before.note,after.note);
  }else if(entry.recordType==='Charity Need'){
    add('Month',before.month,after.month,v=>v?fmtMonth(v):'');add('Charity',before.charity,after.charity);add('Size',before.size,after.size);add('Requested',before.qty,after.qty);add('Distributed',before.fulfilledQty,after.fulfilledQty);add('Distribution date',before.fulfilledDate,after.fulfilledDate,v=>v?fmtDate(v):'');add('Note',before.note,after.note);
  }
  return changes.slice(0,5).join(' · ')+(changes.length>5?' · …':'');
}
function renderDailyActivity(){
  const dateInput=el('dailyActivityDate'),summary=el('dailyActivitySummary'),breakdown=el('dailyActivityBreakdown'),listTarget=el('dailyActivityList'),retention=el('dailyActivityRetention');
  if(!dateInput||!summary||!listTarget)return;
  if(!dateInput.value)dateInput.value=today();const selected=dateInput.value,entries=lqm7862ActivityEntries(selected);
  const totals=entries.reduce((acc,entry)=>{const effects=lqm7862Effects(entry);acc.inventory+=effects.inventory;acc.made+=effects.made;acc.distributed+=effects.distributed;if(entry.recordType==='Charity Need')acc.needs++;return acc},{inventory:0,made:0,distributed:0,needs:0});
  const metric=(number,label,signed=false)=>{const n=Number(number)||0,cls=signed?(n>0?'daily-positive':n<0?'daily-negative':''):'';return`<div class="daily-activity-metric"><b class="${cls}">${esc(signed?lqm7862Signed(n):String(n))}</b><span>${esc(label)}</span></div>`};
  summary.innerHTML=metric(entries.length,'Record Changes')+metric(totals.inventory,'Net Inventory Effect',true)+metric(totals.made,'Quilts Made / Received Effect',true)+metric(totals.distributed,'Distributed Effect',true)+metric(totals.needs,'Need Records Changed');
  const counts={bulk:0,needAdd:0,needEdit:0,needDelete:0,adjust:0,settings:0,distribution:0};
  entries.forEach(entry=>{const r=lqm7862Record(entry),effect=lqm7862Effects(entry);if(r?.sourceType==='BULK_INTAKE')counts.bulk++;if(entry.recordType==='Charity Need'){if(entry.action==='Created')counts.needAdd++;else if(entry.action==='Deleted')counts.needDelete++;else counts.needEdit++}if(entry.recordType==='Inventory'&&r?.type==='ADJUST')counts.adjust++;if(entry.recordType==='Settings')counts.settings++;if(effect.distributed)counts.distribution++});
  if(breakdown)breakdown.innerHTML=`<b>Change breakdown:</b> Bulk intake rows ${counts.bulk} · Needs added ${counts.needAdd} · Needs edited ${counts.needEdit} · Needs deleted ${counts.needDelete} · Distribution changes ${counts.distribution} · Adjustments ${counts.adjust} · Settings/list changes ${counts.settings}`;
  listTarget.innerHTML=entries.length?entries.map(entry=>{const label=lqm7862EntryLabel(entry),badge=lqm7862BadgeClass(entry),diff=lqm7862ChangedFields(entry),effect=lqm7862Effects(entry),effects=[];if(effect.inventory)effects.push(`Inventory ${lqm7862Signed(effect.inventory)}`);if(effect.made)effects.push(`Made/received ${lqm7862Signed(effect.made)}`);if(effect.distributed)effects.push(`Distributed ${lqm7862Signed(effect.distributed)}`);const effectText=effects.length?`<div class="daily-activity-entry-diff">Net effect: ${esc(effects.join(' · '))}</div>`:'';return`<div class="daily-activity-entry"><div class="daily-activity-entry-head"><div><div class="daily-activity-entry-title"><span class="daily-activity-badge ${badge}">${esc(entry.action||'Changed')}</span><b>${esc(label)}</b></div><div class="daily-activity-entry-meta">${lqm7862RecordMeta(entry)}</div>${diff?`<div class="daily-activity-entry-diff">${diff}</div>`:''}${effectText}</div><div class="daily-activity-entry-who"><b>${esc(lqm7862Time(entry.timestamp))}</b><br>${esc(entry.user||'This device')}</div></div></div>`}).join(''):`<div class="daily-activity-empty">No saved changes are present in retained Audit History for ${esc(fmtDate(selected))}.</div>`;
  if(retention){const retained=(data.auditLog||[]).length,limit=typeof LQM_AUDIT_LIMIT==='number'?LQM_AUDIT_LIMIT:200;retention.textContent=retained>=limit?`Accuracy note: Audit History currently retains the latest ${limit} synchronized entries. An older selected date may be incomplete after that limit is reached.`:`Based on all ${retained} currently retained synchronized Audit History ${retained===1?'entry':'entries'}.`;}
}
function lqm7862UseToday(){const input=el('dailyActivityDate');if(input)input.value=today();renderDailyActivity()}
function downloadDailyActivity(){
  const input=el('dailyActivityDate');if(!input)return;const selected=input.value||today(),entries=lqm7862ActivityEntries(selected);
  const rows=[['Saved Time','User','Action','Record Type','Summary','Net Inventory Effect','Net Made/Received Effect','Net Distributed Effect']];
  entries.forEach(entry=>{const effect=lqm7862Effects(entry);rows.push([entry.timestamp,entry.user||'',lqm7862EntryLabel(entry),entry.recordType||'',entry.summary||'',effect.inventory,effect.made,effect.distributed])});
  const csv=rows.map(row=>row.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\n');download(`${filePart(data.itemName)}_Daily_Changes_${selected}.csv`,csv,'text/csv');notice('dailyActivityNotice',`Daily changes for ${fmtDate(selected)} downloaded.`,true);
}
const lqm7862BaseRenderReports=renderReports;
renderReports=function(){const result=lqm7862BaseRenderReports();renderDailyActivity();return result};
document.addEventListener('DOMContentLoaded',()=>{if(el('dailyActivityDate'))el('dailyActivityDate').value=today();renderDailyActivity()},{once:true});
// ===== End Update 7.8.62 =====



// ===== Love Quilts Manager Update 7.8.64 =====
// Home charity summary is collapsed by default, includes current-year distributions,
// and Today's Activity adds a read-only per-charity daily roll-up.
// No Firebase paths, operational schemas, or inventory/need calculations are changed.
function lqm7863CharityDailyTotals(entries){
  const totals={};
  const ensure=charity=>{if(!charity||lqmIsTestingStorageCharity(charity))return null;return totals[charity]||(totals[charity]={charity,changes:0,made:0,distributed:0,inventory:0})};
  const addSide=(record,sign)=>{if(!record)return;const row=ensure(record.charity);if(!row)return;row.inventory+=sign*lqm7862InventoryValue(record);row.made+=sign*lqm7862MadeValue(record);row.distributed+=sign*lqm7862DistributionValue(record)};
  entries.forEach(entry=>{
    const before=entry?.before||null,after=entry?.after||null;
    if(entry.recordType==='Inventory'){addSide(before,-1);addSide(after,1)}
    const charities=unique([before?.charity,after?.charity,lqm7862Record(entry)?.charity].filter(Boolean)).filter(c=>!lqmIsTestingStorageCharity(c));
    charities.forEach(charity=>{const row=ensure(charity);if(row)row.changes++});
  });
  return Object.values(totals).sort((x,y)=>x.charity.localeCompare(y.charity));
}
function lqm7863RenderDailyCharityTotals(entries){
  const target=el('dailyActivityCharityTotals');if(!target)return;const rows=lqm7863CharityDailyTotals(entries);
  if(!rows.length){target.innerHTML='<div class="daily-charity-totals-head"><b>Totals by Charity</b><span>Quick daily roll-up from saved activity.</span></div><div class="daily-charity-empty">No charity-specific saved changes for this date.</div>';return}
  const sum=key=>rows.reduce((total,row)=>total+Number(row[key]||0),0),signed=n=>esc(lqm7862Signed(Number(n)||0));
  const body=rows.map(row=>`<tr><td>${esc(row.charity)}</td><td>${row.changes}</td><td class="${row.made>0?'daily-positive':row.made<0?'daily-negative':''}">${signed(row.made)}</td><td class="${row.distributed>0?'daily-positive':row.distributed<0?'daily-negative':''}">${signed(row.distributed)}</td><td class="${row.inventory>0?'daily-positive':row.inventory<0?'daily-negative':''}">${signed(row.inventory)}</td></tr>`).join('');
  target.innerHTML=`<div class="daily-charity-totals-head"><b>Totals by Charity</b><span>Only charities with saved activity on the selected day are shown.</span></div><table class="daily-charity-table"><thead><tr><th>Charity</th><th>Changes</th><th>Made / Received</th><th>Distributed</th><th>Net Inventory</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td>Overall</td><td>${sum('changes')}</td><td>${signed(sum('made'))}</td><td>${signed(sum('distributed'))}</td><td>${signed(sum('inventory'))}</td></tr></tfoot></table>`;
}
const lqm7863BaseRenderDailyActivity=renderDailyActivity;
renderDailyActivity=function(){const result=lqm7863BaseRenderDailyActivity();const selected=el('dailyActivityDate')?.value||today();lqm7863RenderDailyCharityTotals(lqm7862ActivityEntries(selected));return result};

function lqm7863RenderHomeDistribution(){
  const target=el('homeDistributionByCharity'),total=el('homeDistributionTotal'),range=el('homeDistributionRange');if(!target||!total)return;
  const report=lqm7851DistributionByCharity(Number(monthNow().slice(0,4)));
  total.textContent=String(report.total);
  if(range)range.textContent=`${report.year} through ${fmtDate(report.cutoff)} · Uses the actual distribution activity date`;
  target.innerHTML=report.rows.length?report.rows.map(row=>`<div class="ytd-charity-row"><span>${esc(row.charity)}</span><span>${row.amount}</span></div>`).join(''):`<div class="empty">No quilts distributed in ${report.year} through ${fmtDate(report.cutoff)}.</div>`;
}
function openHomeDistributionSummary(){
  const section=el('homeDistributionDrilldown');if(!section)return;
  lqm7863RenderHomeDistribution();section.hidden=false;
  requestAnimationFrame(()=>section.scrollIntoView({behavior:'smooth',block:'nearest'}));
}
function closeHomeDistributionSummary(){const section=el('homeDistributionDrilldown');if(section)section.hidden=true}
const lqm7863BaseRenderHome=renderHome;
renderHome=function(){const result=lqm7863BaseRenderHome();if(el('homeDistributionDrilldown')&&!el('homeDistributionDrilldown').hidden)lqm7863RenderHomeDistribution();return result};

document.addEventListener('DOMContentLoaded',()=>{renderDailyActivity()},{once:true});
// ===== End Update 7.8.64 =====



// ===== Love Quilts Manager Update 7.8.65 =====
// Polished section-specific PDFs, direct sharing, and a persistent recent-report
// shortcut. Report generation is read-only and does not change operational data.
const LQM_7865_RECENT_REPORT_KEY='love_quilts_recent_report_v1';
let lqm7865LastReport=null;

function lqm7865PdfDocument({title,subtitle='',metrics=[],sections=[]}){
  const width=612,height=792,left=36,right=576,bottom=48,usable=right-left;
  const colors={plum:'.31 .16 .35',plum2:'.43 .25 .48',plumSoft:'.95 .93 .96',teal:'.20 .51 .54',tealSoft:'.91 .96 .96',sageSoft:'.93 .96 .91',ink:'.19 .17 .20',muted:'.39 .36 .41',line:'.82 .79 .83',red:'.66 .18 .23',redSoft:'.99 .93 .94',white:'1 1 1'};
  const pages=[];let page=null,y=0;
  const fill=(x,py,w,h,color)=>page.commands.push(`${color} rg ${x} ${py} ${w} ${h} re f`);
  const stroke=(x,py,w,h,color=colors.line,lineWidth=.5)=>page.commands.push(`${color} RG ${lineWidth} w ${x} ${py} ${w} ${h} re S`);
  const line=(x1,y1,x2,y2,color=colors.line,lineWidth=.5)=>page.commands.push(`${color} RG ${lineWidth} w ${x1} ${y1} m ${x2} ${y2} l S`);
  const put=(x,py,value,size=8,bold=false,color=colors.ink)=>page.commands.push(`${color} rg BT /${bold?'F2':'F1'} ${size} Tf 1 0 0 1 ${x} ${py} Tm (${pdfEscape(value)}) Tj ET`);
  const header=()=>{
    fill(0,height-72,width,72,colors.plum);
    put(left,height-25,pdfFit(data.orgName.toUpperCase(),80),7.5,true,colors.white);
    put(left,height-45,pdfFit(title,64),17,true,colors.white);
    put(left,height-61,pdfFit(`${data.appName}  |  ${subtitle||effectiveReportTitle()}`,92),7.5,false,colors.white);
    put(left,height-88,`Prepared ${new Date().toLocaleString()}  |  Update ${VERSION}`,7,false,colors.muted);
    line(left,height-96,right,height-96,colors.plum2,1.1);
    y=height-112;
  };
  const newPage=()=>{page={commands:[]};pages.push(page);header()};
  const ensure=needed=>{if(!page)newPage();if(y-needed<bottom){newPage();return true}return false};
  const sectionBand=(label,continued=false)=>{
    ensure(34);fill(left,y-5,usable,25,colors.plumSoft);fill(left,y-5,5,25,colors.plum2);put(left+13,y+3,`${String(label).toUpperCase()}${continued?' (CONTINUED)':''}`,9.5,true,colors.plum);y-=35;
  };
  const paragraph=(value,{bold=false,size=8,color=colors.ink,after=7}={})=>{
    const lines=pdfWrap(value,Math.max(25,Math.floor(usable/(size*.53))));ensure(lines.length*(size+3)+after);
    lines.forEach((part,index)=>put(left,y-index*(size+3),part,size,bold,color));y-=lines.length*(size+3)+after;
  };
  const metricCards=()=>{
    if(!metrics.length)return;
    ensure(62);const gap=9,cardWidth=(usable-gap*(metrics.length-1))/metrics.length,cardY=y-48;
    metrics.forEach((metric,index)=>{const x=left+index*(cardWidth+gap),fillColor=index%3===0?colors.tealSoft:index%3===1?colors.sageSoft:colors.plumSoft;fill(x,cardY,cardWidth,48,fillColor);stroke(x,cardY,cardWidth,48,colors.line,.55);put(x+10,cardY+25,String(metric.value),17,true,index===2&&Number(metric.value)>0?colors.red:colors.plum);pdfWrap(metric.label,24).slice(0,2).forEach((part,lineIndex)=>put(x+44,cardY+29-lineIndex*9,part,6.8,true,colors.muted))});
    y=cardY-17;
  };
  const table=(section)=>{
    const headers=section.headers||[],rows=section.rows||[],widths=section.widths||[],aligns=section.aligns||headers.map(()=> 'left');
    sectionBand(section.title);
    if(section.note)paragraph(section.note,{size:7.2,color:colors.muted,after:8});
    if(!rows.length){paragraph(section.empty||'No records to show.',{color:colors.muted,after:10});return}
    const drawHeader=()=>{const h=25;fill(left,y-h+5,usable,h,colors.plum2);let x=left;headers.forEach((label,index)=>{const w=widths[index];pdfWrap(label,Math.max(5,Math.floor((w-8)/4))).slice(0,2).forEach((part,lineIndex)=>put(x+5,y-5-lineIndex*7,part,6.2,true,colors.white));x+=w});y-=h};
    if(y-25<bottom){newPage();sectionBand(section.title,true)}
    drawHeader();
    rows.forEach((row,rowIndex)=>{
      const cells=row.cells||row;const cellLines=cells.map((cell,index)=>pdfWrap(cell,Math.max(5,Math.floor((widths[index]-9)/(7.1*.51)))).slice(0,3));const rowHeight=Math.max(20,Math.max(...cellLines.map(parts=>parts.length))*9+7);
      if(y-rowHeight<bottom){newPage();sectionBand(section.title,true);drawHeader()}
      const style=row.style||'';if(style==='total')fill(left,y-rowHeight+4,usable,rowHeight,colors.plumSoft);else if(style==='warning')fill(left,y-rowHeight+4,usable,rowHeight,colors.redSoft);else if(rowIndex%2===1)fill(left,y-rowHeight+4,usable,rowHeight,'.985 .98 .987');
      let x=left;cellLines.forEach((parts,index)=>{const w=widths[index],numeric=aligns[index]==='right';parts.forEach((part,lineIndex)=>{const fontSize=7.1,estimated=pdfPlain(part).length*fontSize*.49,textX=numeric?Math.max(x+5,x+w-6-estimated):x+5;put(textX,y-9-lineIndex*9,part,fontSize,style==='total',style==='warning'&&index===cells.length-1?colors.red:colors.ink)});x+=w});
      line(left,y-rowHeight+4,right,y-rowHeight+4,colors.line,.35);y-=rowHeight;
    });
    y-=12;
  };

  newPage();metricCards();
  sections.forEach(section=>{if(section.headers)table(section);else{sectionBand(section.title);(section.paragraphs||[]).forEach(item=>paragraph(typeof item==='string'?item:item.text,typeof item==='string'?{}:item));}});
  pages.forEach((p,index)=>{
    p.commands.push(`${colors.line} RG .5 w ${left} 35 m ${right} 35 l S`);
    p.commands.push(`${colors.muted} rg BT /F1 6.2 Tf 1 0 0 1 ${left} 22 Tm (${pdfEscape(pdfFit(COPYRIGHT_PDF,82))}) Tj ET`);
    p.commands.push(`${colors.muted} rg BT /F1 6.2 Tf 1 0 0 1 ${left} 12 Tm (${pdfEscape('Personal and authorized guild use only.')}) Tj ET`);
    p.commands.push(`${colors.muted} rg BT /F1 6.2 Tf 1 0 0 1 500 12 Tm (${pdfEscape(`Page ${index+1} of ${pages.length}`)}) Tj ET`);
  });
  const pageIds=pages.map((_,index)=>5+index*2),objects=[];
  objects[1]='<< /Type /Catalog /Pages 2 0 R >>';objects[2]=`<< /Type /Pages /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;objects[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';objects[4]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';
  pages.forEach((p,index)=>{const pageId=5+index*2,contentId=pageId+1,content=p.commands.join('\n')+'\n';objects[pageId]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;objects[contentId]=`<< /Length ${content.length} >>\nstream\n${content}endstream`});
  let pdf='%PDF-1.4\n%1234\n';const offsets=[0];for(let index=1;index<objects.length;index++){offsets[index]=pdf.length;pdf+=`${index} 0 obj\n${objects[index]}\nendobj\n`}const xref=pdf.length;pdf+=`xref\n0 ${objects.length}\n0000000000 65535 f \n`;for(let index=1;index<objects.length;index++)pdf+=`${String(offsets[index]).padStart(10,'0')} 00000 n \n`;pdf+=`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes=new Uint8Array(pdf.length);for(let index=0;index<pdf.length;index++)bytes[index]=pdf.charCodeAt(index)&255;return bytes;
}

function lqm7865InventoryNeedsSections(){
  const comparison=reportComparisonRows();
  const inventoryRows=comparison.map(row=>({cells:[row.charity,row.type==='detail'?row.size:'',row.onHand,row.requestedNeeds,row.toComplete],style:row.type==='grand'?'total':row.toComplete>0?'warning':''}));
  const needs=allocateNeedsForPlanning().filter(item=>item.n.month>=monthNow()&&item.remaining>0);
  const needRows=needs.map(item=>({cells:[fmtMonthShort(item.n.month),item.n.charity,item.n.size,item.n.qty,item.fulfilled,item.available,item.shortage],style:item.shortage>0?'warning':''}));
  return[
    {title:`${data.homeStorageLabel} and ${data.homeNeededLabel}`,headers:['Charity','Quilt Size',data.homeStorageLabel,data.homeNeededLabel,data.homeDifferenceLabel],widths:[138,112,88,88,114],aligns:['left','left','right','right','right'],rows:inventoryRows,note:'Charity totals summarize current storage and requests. Size rows show exact current assignments.'},
    {title:'Upcoming Requests Still Open',headers:['Month','Charity','Size','Requested','Sent','Available','Short'],widths:[67,103,105,70,55,70,70],aligns:['left','left','left','right','right','right','right'],rows:needRows,empty:'No upcoming requests still need quilts.'}
  ];
}
function lqm7865YearlySections(){
  const stats=yearlyStatistics(selectedStatisticsYear()),ytd=lqm7851DistributionByCharity(stats.year);
  return[
    {title:`${stats.year} Planning Details`,headers:['Measure','Total'],widths:[420,120],aligns:['left','right'],rows:[
      {cells:['Projected total quilts made by year end',stats.projectedYearEndMade],style:'total'},['Quilts made so far',stats.made],['Quilts still to be made',stats.stillToMake],['Remaining calendar need',stats.remainingCalendarNeed],['Matching inventory applied',stats.inventoryApplied],['Other quilts currently in storage',stats.unmatchedInventory||0],['Quilts distributed',stats.distributed]
    ],note:`Projected year-end made = ${stats.made} made so far + ${stats.stillToMake} still to be made.`},
    {title:`Quilts Distributed by Charity - ${stats.year} YTD`,headers:['Charity','Distributed'],widths:[420,120],aligns:['left','right'],rows:[...ytd.rows.map(row=>[row.charity,row.amount]),{cells:['Overall YTD',ytd.total],style:'total'}],note:`Through ${fmtDate(ytd.cutoff)}. Uses the actual distribution activity date.`}
  ];
}
function lqm7865DistributedSections(){
  const needs=distributedNeedsForReport();
  const distributedRows=needs.map(n=>[n.fulfilledDate?fmtDate(n.fulfilledDate):'Not entered',n.charity,n.size,fulfilledQty(n),distributionReportStatus(n)]);
  holdDistributionsForReport().forEach(t=>distributedRows.push([t.date?fmtDate(t.date):'Not entered',t.charity,t.size,Math.max(0,Number(t.qty)||0),'From On Hold / Storage']));
  distributedRows.sort((a,b)=>String(b[0]).localeCompare(String(a[0])));
  const adjustments=data.transactions.filter(t=>t.type==='ADJUST').sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(t=>[fmtDate(t.date),t.charity,t.size,`${value(t)>0?'+':''}${value(t)}`,t.note||'']);
  return[
    {title:'Distributed Quilts',headers:['Date','Charity','Size','Sent','Status'],widths:[85,128,112,55,160],aligns:['left','left','left','right','left'],rows:distributedRows,empty:'No distributed quilts are recorded.'},
    {title:'Inventory Adjustments',headers:['Date','Charity','Size','Change','Note'],widths:[85,128,112,60,155],aligns:['left','left','left','right','left'],rows:adjustments,empty:'No inventory adjustments are recorded.'}
  ];
}
function lqm7865Metrics(){return[{label:data.homeStorageLabel,value:totalOnHand()},{label:data.homeNeededLabel,value:totalNeeded()},{label:data.homeDifferenceLabel,value:quiltsToCompleteTotal()}]}
function lqm7865MakeFullPDF(){return lqm7865PdfDocument({title:effectiveReportTitle(),subtitle:'Complete inventory, requests, yearly totals, distributions, and adjustments',metrics:lqm7865Metrics(),sections:[...lqm7865YearlySections(),...lqm7865InventoryNeedsSections(),...lqm7865DistributedSections()]})}
function lqm7865MakeInventoryNeedsPDF(){return lqm7865PdfDocument({title:'Inventory & Quilts Requested',subtitle:effectiveReportTitle(),metrics:lqm7865Metrics(),sections:lqm7865InventoryNeedsSections()})}
function lqm7865MakeYearlyPDF(){const stats=yearlyStatistics(selectedStatisticsYear());return lqm7865PdfDocument({title:`${stats.year} Yearly Quilt Summary`,subtitle:effectiveReportTitle(),metrics:[{label:'Projected Made by Year End',value:stats.projectedYearEndMade},{label:'Made So Far',value:stats.made},{label:'Still to Be Made',value:stats.stillToMake}],sections:lqm7865YearlySections()})}
function lqm7865MakeDistributedPDF(){const stats=yearlyStatistics(selectedStatisticsYear()),adjustments=data.transactions.filter(t=>t.type==='ADJUST').length;return lqm7865PdfDocument({title:'Distributed Quilts & Adjustments',subtitle:effectiveReportTitle(),metrics:[{label:`${stats.year} Distributed`,value:stats.distributed},{label:'Lifetime Distributed',value:stats.lifetimeDistributed},{label:'Adjustments on Record',value:adjustments}],sections:lqm7865DistributedSections()})}

function lqm7865ReportSpec(kind){
  renderReports();if(kind==='quilt-size')return quiltSizeReportSpec();const base=filePart(data.itemName),date=today();
  if(kind==='inventory-needs')return{kind,title:'Inventory & Quilts Requested',filename:`${base}_Inventory_and_Quilts_Requested_${date}.pdf`,bytes:lqm7865MakeInventoryNeedsPDF()};
  if(kind==='yearly'){const year=selectedStatisticsYear();return{kind,title:`${year} Yearly Quilt Summary`,filename:`${base}_${year}_Yearly_Quilt_Summary_${date}.pdf`,bytes:lqm7865MakeYearlyPDF()}}
  if(kind==='distributed')return{kind,title:'Distributed Quilts & Adjustments',filename:`${base}_Distributed_and_Adjustments_${date}.pdf`,bytes:lqm7865MakeDistributedPDF()};
  if(kind==='compact')return{kind,title:'One-Page Meeting Report',filename:`${base}_One_Page_Report_${date}.pdf`,bytes:makeOnePagePDF()};
  return{kind:'full',title:'Full Love Quilts Report',filename:`${base}_Full_Report_${date}.pdf`,bytes:lqm7865MakeFullPDF()};
}
function lqm7865BytesToBase64(bytes){let binary='';for(let start=0;start<bytes.length;start+=8192)binary+=String.fromCharCode(...bytes.subarray(start,start+8192));return btoa(binary)}
function lqm7865Base64ToBytes(value){const binary=atob(value),bytes=new Uint8Array(binary.length);for(let index=0;index<binary.length;index++)bytes[index]=binary.charCodeAt(index);return bytes}
function lqm7865RememberReport(spec){
  const saved={kind:spec.kind,title:spec.title,filename:spec.filename,createdAt:new Date().toISOString(),base64:lqm7865BytesToBase64(spec.bytes)};lqm7865LastReport=saved;
  try{localStorage.setItem(LQM_7865_RECENT_REPORT_KEY,JSON.stringify(saved))}catch(error){console.warn('The recent report could not be retained after the app closes.',error)}
  lqm7865RenderRecentReport();return saved;
}
function lqm7865LoadRecentReport(){
  if(lqm7865LastReport)return lqm7865LastReport;
  try{const saved=parse(localStorage.getItem(LQM_7865_RECENT_REPORT_KEY));if(saved?.filename&&saved?.kind){lqm7865LastReport=saved;return saved}}catch(error){console.warn('The recent report shortcut could not be loaded.',error)}return null;
}
function lqm7865RecentBytes(saved){if(saved?.base64)return lqm7865Base64ToBytes(saved.base64);const spec=lqm7865ReportSpec(saved?.kind||'full');lqm7865RememberReport(spec);return spec.bytes}
function lqm7865RenderRecentReport(){
  const saved=lqm7865LoadRecentReport(),card=el('recentReportCard'),title=el('recentReportTitle'),meta=el('recentReportMeta');if(!card)return;
  card.classList.toggle('show',!!saved);if(!saved)return;if(title)title.textContent=saved.title;if(meta){const created=saved.createdAt?new Date(saved.createdAt):null;meta.textContent=`Created ${created&&!Number.isNaN(created.getTime())?created.toLocaleString():'recently'} · Kept here for quick access`;}
}
function lqm7865OpenSavedReport(saved){const bytes=lqm7865RecentBytes(saved),blob=new Blob([bytes],{type:'application/pdf'});downloadBlob(saved.filename,blob);notice('reportNotice',`${saved.title} opened. It remains at the top of Reports for quick access.`,true)}
async function lqm7865ShareSavedReport(saved){
  const bytes=lqm7865RecentBytes(saved),blob=new Blob([bytes],{type:'application/pdf'});
  if(navigator.share&&typeof File==='function'){
    const file=new File([blob],saved.filename,{type:'application/pdf'});
    let canShareFile=!navigator.canShare;try{if(navigator.canShare)canShareFile=navigator.canShare({files:[file]})}catch(error){console.warn('File sharing capability check failed.',error)}
    if(canShareFile){try{await navigator.share({title:saved.title,text:`${data.orgName} - ${saved.title}`,files:[file]});notice('reportNotice',`${saved.title} shared.`,true);return}catch(error){if(error?.name==='AbortError')return;console.warn('Direct report sharing was unavailable.',error)}}
  }
  downloadBlob(saved.filename,blob);notice('reportNotice','The PDF opened instead. Use the Share button in the PDF viewer to send it.');
}
function lqm7865OpenReport(kind){try{const saved=lqm7865RememberReport(lqm7865ReportSpec(kind));lqm7865OpenSavedReport(saved)}catch(error){console.error('Report creation failed',error);notice('reportNotice','The report could not be created. Refresh the app and try again.')}}
async function lqm7865ShareReport(kind){try{const saved=lqm7865RememberReport(lqm7865ReportSpec(kind));await lqm7865ShareSavedReport(saved)}catch(error){console.error('Report sharing failed',error);notice('reportNotice','The report could not be shared. Refresh the app and try again.')}}
function lqm7865OpenRecentReport(){const saved=lqm7865LoadRecentReport();if(saved)lqm7865OpenSavedReport(saved)}
async function lqm7865ShareRecentReport(){const saved=lqm7865LoadRecentReport();if(saved)await lqm7865ShareSavedReport(saved)}

makeFullPDF=lqm7865MakeFullPDF;
exportFullPDF=function(){lqm7865OpenReport('full')};exportCompactPDF=function(){lqm7865OpenReport('compact')};shareFullReport=function(){lqm7865ShareReport('full')};shareCompactReport=function(){lqm7865ShareReport('compact')};printFullReport=function(){lqm7865OpenReport('full')};printMeetingReport=function(){lqm7865OpenReport('compact')};
const lqm7865BaseRenderReports=renderReports;renderReports=function(){const result=lqm7865BaseRenderReports();lqm7865RenderRecentReport();renderQuiltSizeSummary();return result};
document.addEventListener('DOMContentLoaded',lqm7865RenderRecentReport,{once:true});
// ===== End Update 7.8.65 =====

function quiltSizeSummary(mode) {
  const inventory = mode === 'inventory';
  const totals = new Map(data.sizes.map(size => [size, 0]));
  function add(size, qty) {
    if (!qty) return;
    const label = size || 'Size not recorded';
    totals.set(label, (totals.get(label) || 0) + qty);
  }
  if (inventory) {
    for (const [key, qty] of Object.entries(invMap())) {
      add(key.slice(key.lastIndexOf('|') + 1), qty);
    }
  } else {
    for (const transaction of data.transactions) {
      if (lqmOfficialTransaction(transaction)) add(transaction.size, lqm7862MadeValue(transaction));
    }
  }
  const rows = Array.from(totals).sort(([a], [b]) => a.localeCompare(b, undefined, {numeric:true}));
  return {
    title: inventory ? 'In inventory by size' : 'Total made by size',
    label: inventory ? 'In inventory' : 'Total made',
    period: inventory ? 'Currently in storage across all charities.' : 'All recorded dates across all charities.',
    rows,
    total: rows.reduce((sum, row) => sum + row[1], 0)
  };
}

function selectedQuiltSizeSummary() {
  return quiltSizeSummary(el('quiltSizeMeasure').value);
}

function renderQuiltSizeSummary() {
  const report = selectedQuiltSizeSummary();
  el('quiltSizeResult').innerHTML = `<p class="small">${report.period}</p>
    <table><thead><tr><th scope="col">Quilt size</th><th scope="col">${report.label}</th></tr></thead>
    <tbody>${report.rows.map(([size, qty]) => `<tr><td>${esc(size)}</td><td>${qty}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row">All sizes</th><td><b>${report.total}</b></td></tr></tfoot></table>`;
}

function quiltSizeReportSpec() {
  const report = selectedQuiltSizeSummary();
  const bytes = lqm7865PdfDocument({
    title: report.title, subtitle: report.period,
    metrics: [{label: 'All sizes', value: report.total}],
    sections: [{title: report.title, headers: ['Quilt size', report.label], widths: [340, 200],
      aligns: ['left', 'right'], rows: [...report.rows, ['All sizes', report.total]]}]
  });
  return {kind: 'quilt-size', title: report.title, filename: filePart(report.title) + '_' + today() + '.pdf', bytes};
}


/* ===== Update 7.8.69: transfer existing inventory between charities ===== */
const LQM7869_TRANSFER_OUT='INVENTORY_TRANSFER_OUT';
const LQM7869_TRANSFER_IN='INVENTORY_TRANSFER_IN';
const LQM7869_TRANSFER_FIELDS=['transferFrom','transferTo','transferSize','transferQty','transferNote'];
function lqm7869IsTransfer(record){return [LQM7869_TRANSFER_OUT,LQM7869_TRANSFER_IN].includes(record?.sourceType)}
function lqm7869BuildTransferPlan(input, inventory, charities, sizes, eligible){
  const from=String(input.from||''),to=String(input.to||''),size=String(input.size||''),raw=String(input.qty??'').trim(),qty=Number(raw);
  if(!charities.includes(from)||!charities.includes(to)||from===to)throw Error('Select two different charities.');
  if(!sizes.includes(size)||!eligible(to,size))throw Error('Select a quilt size accepted by the destination charity.');
  if(!/^\d+$/.test(raw)||!Number.isSafeInteger(qty)||qty<1)throw Error('Enter a whole quantity of 1 or more.');
  const source=Number(inventory[from+'|'+size]||0),destination=Number(inventory[to+'|'+size]||0);
  if(qty>source)throw Error('Only '+source+' quilts are currently available for transfer from '+from+' in this size.');
  if(!Number.isSafeInteger(destination+qty)||destination+qty<0)throw Error('The destination inventory needs to be corrected first.');
  const total=Object.values(inventory).reduce((sum,n)=>sum+Number(n||0),0);
  return {from,to,size,qty,note:String(input.note||'').trim(),source,destination,total};
}
function lqm7869TransferRecords(plan, id, date, stamp, email){
  const note='Transfer '+plan.qty+' '+plan.size+' quilts from '+plan.from+' to '+plan.to+(plan.note?' — '+plan.note:'');
  const common={date,type:'ADJUST',size:plan.size,qty:plan.qty,note,sourceNeedId:'',sourceHoldId:'',createdBy:email,createdAt:stamp,updatedBy:email,updatedAt:stamp};
  return [
    {...common,id:id+'-out',charity:plan.from,adjustment:-plan.qty,sourceType:LQM7869_TRANSFER_OUT},
    {...common,id:id+'-in',charity:plan.to,adjustment:plan.qty,sourceType:LQM7869_TRANSFER_IN}
  ];
}
function lqm7869Charities(){return lqm7860ManagedCharities()}
function lqm7869TransferInput(){return {from:el('transferFrom').value,to:el('transferTo').value,size:el('transferSize').value,qty:el('transferQty').value,note:el('transferNote').value}}
function lqm7869Select(node,choices,placeholder){
  const current=node.value;
  node.innerHTML='<option value="">'+esc(placeholder)+'</option>'+choices.map(value=>'<option value="'+esc(value)+'">'+esc(value)+'</option>').join('');
  node.value=choices.includes(current)?current:'';
  return node;
}
function lqm7869RefreshTransfer(){
  if(!el('transferFrom'))return;
  const charities=lqm7869Charities();
  const from=lqm7869Select(el('transferFrom'),charities,'Select source charity').value;
  const to=lqm7869Select(el('transferTo'),charities.filter(c=>c!==from),'Select destination charity').value;
  const choices=from&&to?data.sizes.filter(size=>onHand(from,size)>0&&lqm7860SizeIsEligible(to,size)):[];
  const select=lqm7869Select(el('transferSize'),choices,'Select available size');select.disabled=!from||!to||!choices.length;
  if(!select.value&&choices.length===1)select.value=choices[0];
  const size=select.value, available=from&&size?onHand(from,size):0;
  el('transferAvailable').textContent=from&&to&&!choices.length?'No available quilt sizes accepted by the destination.':size?available+' available in '+from+' — '+size:'Select both charities and a quilt size.';
  el('transferQty').max=String(Math.max(0,available));
}
function lqm7869ResetTransfer(){
  LQM7869_TRANSFER_FIELDS.forEach(id=>{if(el(id))el(id).value=''});
  lqm7869RefreshTransfer();
}
function lqm7869TransferDirty(){return LQM7869_TRANSFER_FIELDS.some(id=>String(el(id)?.value||'').trim()!=='')}
function lqm7869Synced(){return navigator.onLine&&window.lqFirebaseState?.verified===true&&!!window.lqFirebaseState.email}
function lqm7869Plan(){return lqm7869BuildTransferPlan(lqm7869TransferInput(),invMap(),lqm7869Charities(),data.sizes,lqm7860SizeIsEligible)}
function lqm7869ReviewTransfer(){
  if(!lqm7869Synced())return notice('transferNotice','Wait until shared data is verified and all changes are synced before transferring quilts.');
  let plan;try{plan=lqm7869Plan()}catch(error){return notice('transferNotice',error.message)}
  const summary=[
    reviewLine('From charity',plan.from),reviewLine('To charity',plan.to),reviewLine('Quilt size',plan.size),reviewLine('Quantity',plan.qty),
    reviewTotals(plan.from+' — '+plan.size,plan.source,plan.source-plan.qty),
    reviewTotals(plan.to+' — '+plan.size,plan.destination,plan.destination+plan.qty),
    reviewTotals('Total inventory in storage',plan.total,plan.total),
    plan.note?reviewLine('Note',plan.note):'',
    '<div class="entry-review-note">This reassigns existing quilts in storage. It does not change quilts made, distributed or requested.</div>'
  ].join('');
  openEntryReview('Review Transfer Quilts',summary,'Confirm Transfer',()=>lqm7869CommitTransfer(plan));
}
function lqm7869CommitTransfer(reviewed){
  if(!lqm7869Synced())return notice('transferNotice','Shared data is no longer verified. Wait for sync, then review again.');
  let plan;try{plan=lqm7869Plan()}catch(error){return notice('transferNotice',error.message)}
  if(JSON.stringify(plan)!==JSON.stringify(reviewed))return notice('transferNotice','Inventory or transfer details changed. Please review the updated transfer.');
  const before=clone(data),stamp=nowIso(),email=currentUserEmail(),id='transfer-'+uid();
  const records=lqm7869TransferRecords(plan,id,today(),stamp,email);
  createRecoverySnapshot('Before transferring quilts');
  data.transactions.push(...records);
  if(!save('Inventory transfer: '+plan.qty+' '+plan.size+' from '+plan.from+' to '+plan.to)){
    data=before;lqm7847AuditBaseline=lqmAuditSnapshot();lqm7847AuditHistoryBaseline=clone(data.auditLog||[]);renderAll();
    return notice('transferNotice','The transfer could not be confirmed. Check the inventory and browser storage before retrying.');
  }
  lqm7869ResetTransfer();renderAll();
  notice('transferNotice',plan.qty+' quilts transferred from '+plan.from+' to '+plan.to+'. Check for shared-data verification.',true);
}
const lqm7869BaseRenderAll=renderAll;
renderAll=function(){const result=lqm7869BaseRenderAll();lqm7869RefreshTransfer();return result};
const lqm7869BaseAuditSummary=lqmAuditSummary;
lqmAuditSummary=function(record,type){return type==='Inventory'&&lqm7869IsTransfer(record)?transactionLabel(record)+' · '+record.note:lqm7869BaseAuditSummary(record,type)};
const lqm7869BaseTransactionLabel=transactionLabel;
transactionLabel=function(record){return record?.sourceType===LQM7869_TRANSFER_OUT?'TRANSFER OUT':record?.sourceType===LQM7869_TRANSFER_IN?'TRANSFER IN':lqm7869BaseTransactionLabel(record)};
const lqm7869BaseAuditLabel=lqm7862EntryLabel;
lqm7862EntryLabel=function(entry){const record=lqm7862Record(entry);return lqm7869IsTransfer(record)?transactionLabel(record):lqm7869BaseAuditLabel(entry)};
const lqm7869BaseEditTx=editTx;
editTx=function(id){if(lqm7869IsTransfer(data.transactions.find(record=>record.id===id)))return alert('Transfer records are paired. To correct a transfer, use Transfer Quilts to move the appropriate quantity back.');return lqm7869BaseEditTx(id)};
const lqm7869BaseDeleteTx=deleteTx;
deleteTx=function(id){if(lqm7869IsTransfer(data.transactions.find(record=>record.id===id)))return alert('Transfer records cannot be deleted individually. Reverse the transfer using Transfer Quilts.');return lqm7869BaseDeleteTx(id)};
const lqm7869BaseViewUnsaved=lqm7861ViewUnsaved;
lqm7861ViewUnsaved=function(view){const pending=lqm7869BaseViewUnsaved(view);if(view==='inventory'&&lqm7869TransferDirty())return {label:pending?pending.label+' and Transfer Quilts':'Transfer Quilts',discard:()=>{pending?.discard();lqm7869ResetTransfer()}};return pending};
window.addEventListener('beforeunload',event=>{if(lqm7869TransferDirty()){event.preventDefault();event.returnValue=''}});
document.addEventListener('DOMContentLoaded',lqm7869RefreshTransfer,{once:true});
/* ===== End Update 7.8.69 ===== */
