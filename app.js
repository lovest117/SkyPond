'use strict';
const {PALETTES,weatherFromCode,clamp,createFish,createSilverCarpShoal,PondSimulation,sanitizeSave,randomSeed,POND_CAP,QUEUE_CAP,GROW_DAYS,createFry,frySize,growthStage,queueDrain}=PondCore;
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ICONS={
  fish:'M3 12c4-7 11-8 16-3l3-4v14l-3-4C14 20 7 19 3 12Z M8 11h.01 M13 6l-2-3 M13 18l-2 3',
  feed:'M5 13c0 5 3 8 7 8s7-3 7-8H5Z M3 13h18 M9 3v2 M15 5v2 M12 8v1',
  petal:'M12 3c3.6 3.2 4.8 8.2 0 15-4.8-6.8-3.6-11.8 0-15Z M12 18c0-3 0-5 0-8',
  ripple:'M12 8.6a3.4 3.4 0 1 1 0 6.8a3.4 3.4 0 1 1 0-6.8 M12 3.8a8.2 8.2 0 1 1 0 16.4a8.2 8.2 0 1 1 0-16.4',
  trophy:'M8 3h8v7a4 4 0 0 1-8 0V3Z M8 5H4v3a4 4 0 0 0 4 4 M16 5h4v3a4 4 0 0 1-4 4 M12 14v6 M8 21h8',
  sun:'M12 3V1 M12 23v-2 M3 12H1 M23 12h-2 M4 4l2 2 M18 18l2 2 M4 20l2-2 M18 6l2-2 M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  cloudy:'M7 18a5 5 0 1 1 1-10 6 6 0 0 1 11 3 3.5 3.5 0 0 1 0 7H7Z',
  rain:'M5 15a4 4 0 0 1 1-8 6 6 0 0 1 11 1 4 4 0 0 1 2 7 M7 18l-1 3 M12 17l-1 3 M17 18l-1 3',
  snow:'M12 2v20 M3 7l18 10 M3 17 21 7 M9 4l3 3 3-3 M9 20l3-3 3 3 M3 10l4-1 1-4 M16 19l1-4 4-1 M3 14l4 1 1 4 M16 5l1 4 4 1',
  moon:'M20 14a8.5 8.5 0 1 1-10-11 7 7 0 0 0 10 11Z',
  sliders:'M5 3v4 M5 11v10 M12 3v10 M12 17v4 M19 3v3 M19 10v11 M2 7h6v4H2V7Z M9 13h6v4H9v-4Z M16 6h6v4h-6V6Z',
  season:'M12 21V11 M12 11C12 6.5 8.5 3 4 3c0 5 3.5 8 8 8Z M12 13c0-4 3.5-7.5 8-7.5 0 4.5-3.5 7.5-8 7.5Z',
  'sound-off':'M11 4 5 9H2v6h3l6 5V4Z M16 9l6 6 M22 9l-6 6',
  sound:'M11 4 5 9H2v6h3l6 5V4Z M15 8a6 6 0 0 1 0 8 M18 5a10 10 0 0 1 0 14',
  expand:'M8 3H3v5 M16 3h5v5 M21 16v5h-5 M8 21H3v-5',
  close:'M6 6l12 12 M18 6 6 18'
};
const icon=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]||ICONS.sun}"/></svg>`;
function icons(root=document){root.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));}
icons();
// ===== 安卓时间卡布局：纯函数区（不访问 DOM；tests/clock-position.test.cjs 用 VM 抽取本区核对）=====
// 1.3.1 定稿存储：{ position:{x,y}|null, defaultPos:{x,y}|null }，x/y 为卡片中心相对视口的归一化比例。
// 旧版五档字符串（bottom-center/bottom-left/...）、未知值或任何非法结构一律静默退化为内置默认（Dock 正上方底部居中），不做坐标迁移。
// 底部预留与 style.css 安卓块顶部的 --dock-reserve / --dock-top / --dock-gap / --app-dock-clear 同源同值（无头实测校准）：
// 手机(≤600)网页 dock 胶囊上沿距视口底 94（底边距20+胶囊高74），宽屏/平板(>600，含800×1280) 81（22+59）；
// 加 6px 间隙 → App 预留手机 100 / 平板 87。壁纸无网页 dock，dockReserve=60 让给 Launcher 胶囊+手势条（真机待复核）。
// 卡片顶部下限固定 topMin=2（仅防裁切的极小余量）：时间卡是可自由摆放的卡片，不叠加原生 --safe-top
// （--safe-top 只给 dock/标题/Toast 等页面控件避让刘海用）；真实挖孔由 avoidCutouts 按 --cutout-* 独立避让。
// 历史顶部值（壁纸 40 / App 10 / 上一轮 topReserve=8 即 safe-top+8）均已移除，不再保留第二套顶部常量。
const ANDROID_CLOCK_SAFE={dockReserve:60,dockTopPhone:94,dockTopWide:81,dockGap:6,topMin:2,sideReserve:20,snapPx:24};
// App 底部预留随视口宽度取对应 dock 胶囊上沿 + 间隙；与 CSS 媒体查询里的 --dock-top 切换保持一致（tests 有漂移守卫）。
function appDockClearFor(vw){return (vw<=600?ANDROID_CLOCK_SAFE.dockTopPhone:ANDROID_CLOCK_SAFE.dockTopWide)+ANDROID_CLOCK_SAFE.dockGap;}
function defaultClockLayout(){return {position:null,defaultPos:null};}
function isFinitePoint(p){return !!p&&typeof p==='object'&&Number.isFinite(p.x)&&Number.isFinite(p.y);}
function clamp01(v){return Math.min(1,Math.max(0,v));}
function normalizePoint(p){return isFinitePoint(p)?{x:clamp01(p.x),y:clamp01(p.y)}:null;}
function normalizeClockLayout(raw){
  const out=defaultClockLayout();
  if(!raw||typeof raw!=='object')return out;
  out.position=normalizePoint(raw.position);
  out.defaultPos=normalizePoint(raw.defaultPos);
  return out;
}
// 安卓「时间卡安全矩形」：App 与壁纸共用同一套基准（单位 CSS px）。底部壁纸让给 Launcher Dock+手势条、App 让给网页 dock 胶囊
// （appDockClearFor(vw)=dock 上沿+6px，默认位与拖动钳制共用此下界，不写两套数字）。
// 顶部刻意不叠加 safe-top：时间卡可自由摆放，safe-top 只服务 dock/标题等页面控件；卡片顶部下限固定 topMin=2px（仅防裁切），
// 真实挖孔由 avoidCutouts 依据 --cutout-* 命中后独立横移/下推。App 与壁纸同一规则，不按模式分叉。
function androidSafeRect(vw,vh,wallpaper,insets){
  const it=insets||{};
  const sb=it.safeBottom||0,sl=it.safeLeft||0,sr=it.safeRight||0;
  const top=ANDROID_CLOCK_SAFE.topMin; // 卡片顶部下限=视口顶+2px；刻意不读 safeTop（safe-top 不约束可自由摆放的卡片）
  const bottom=vh-sb-(wallpaper?ANDROID_CLOCK_SAFE.dockReserve:appDockClearFor(vw));
  const left=sl+ANDROID_CLOCK_SAFE.sideReserve;
  const right=vw-sr-ANDROID_CLOCK_SAFE.sideReserve;
  return {left,top,right,bottom};
}
// 内置默认锚点：Dock 正上方、底部居中（卡片中心的归一化坐标）。
function builtinClockCenter(vw,vh,cardW,cardH,wallpaper,insets){
  const r=androidSafeRect(vw,vh,wallpaper,insets);
  return {x:.5,y:(r.bottom-cardH/2)/vh};
}
// 把归一化中心钳制进安全矩形（计入卡片半宽/半高，保证整张卡不被裁掉）。
function clampClockCenter(nx,ny,vw,vh,cardW,cardH,rect){
  const minX=(rect.left+cardW/2)/vw,maxX=(rect.right-cardW/2)/vw;
  const minY=(rect.top+cardH/2)/vh,maxY=(rect.bottom-cardH/2)/vh;
  return {x:Math.min(maxX,Math.max(minX,nx)),y:Math.min(maxY,Math.max(minY,ny))};
}
// 渲染优先级：position 非空→position；否则 defaultPos；都空→内置默认。返回钳制后的中心与来源。
function effectiveClockCenter(layout,geom){
  const g=geom||{};
  const vw=g.vw||1,vh=g.vh||1,cardW=g.cardW||0,cardH=g.cardH||0;
  const rect=g.rect||androidSafeRect(vw,vh,!!g.wallpaper,g.insets);
  let raw,source;
  if(layout&&isFinitePoint(layout.position)){raw=layout.position;source='position';}
  else if(layout&&isFinitePoint(layout.defaultPos)){raw=layout.defaultPos;source='defaultPos';}
  else{raw=builtinClockCenter(vw,vh,cardW,cardH,!!g.wallpaper,g.insets);source='builtin';}
  // 顺序：吸附（在拖动释放处完成）→ 挖孔避让（仅实际交叠才动）→ 安全区钳制（保证不越界）。
  const av=avoidCutouts(raw.x,raw.y,{vw,vh,cardW,cardH,rect},g.cutouts||[]);
  const c=clampClockCenter(av.x,av.y,vw,vh,cardW,cardH,rect);
  return {x:c.x,y:c.y,source,avoided:!!av.avoided,avoidReason:av.reason};
}
// 候选吸附点（卡片中心）：底边中线（Dock 正上方）、左下、右下、左上、右上、左右边中点。
function clockSnapCandidates(vw,vh,cardW,cardH,rect){
  const cxL=(rect.left+cardW/2)/vw,cxR=(rect.right-cardW/2)/vw;
  const cyT=(rect.top+cardH/2)/vh,cyB=(rect.bottom-cardH/2)/vh;
  const cyM=((rect.top+rect.bottom)/2)/vh;
  return [
    {id:'bottom-center',x:.5,y:cyB},
    {id:'bottom-left',x:cxL,y:cyB},
    {id:'bottom-right',x:cxR,y:cyB},
    {id:'top-left',x:cxL,y:cyT},
    {id:'top-right',x:cxR,y:cyT},
    {id:'left-mid',x:cxL,y:cyM},
    {id:'right-mid',x:cxR,y:cyM}
  ];
}
// 距任一候选的像素欧氏距离 ≤ thresholdPx（默认 24 CSS px）即吸附到最近者，否则停在松手位置。
function snapClockCenter(nx,ny,vw,vh,candidates,thresholdPx){
  const threshold=thresholdPx==null?ANDROID_CLOCK_SAFE.snapPx:thresholdPx;
  let best=null,bestD=threshold;
  for(const c of candidates){
    const dx=(nx-c.x)*vw,dy=(ny-c.y)*vh,d=Math.sqrt(dx*dx+dy*dy);
    if(d<=bestD){bestD=d;best=c;}
  }
  return best?{x:best.x,y:best.y,id:best.id}:{x:nx,y:ny,id:null};
}
// 状态流转（纯函数，便于测试闭环）：设为默认 / 恢复默认 / 长按清除默认。
function setDefaultPos(layout,center){const next=normalizeClockLayout(layout);next.defaultPos=normalizePoint(center);return next;}
function restorePosition(layout){const next=normalizeClockLayout(layout);next.position=next.defaultPos?{x:next.defaultPos.x,y:next.defaultPos.y}:null;return next;}
function clearDefaultPos(){return defaultClockLayout();}
// ===== 挖孔屏精确避让（1.3.1 第二轮）：原生注入 --cutout-count/--cutout-i-x/y/w/h（CSS px，视口坐标）=====
// 矩形相交判定（严格面积相交；仅边相切不算重叠，避让位移另留 8px 间隙）。
function rectsOverlap(a,b){
  return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
}
// 候选中心（归一化）若与任一挖孔实际相交则避让，否则原样返回（用户拖哪停哪，不做多余移动）。
// 调用方处理顺序：吸附 snapClockCenter → 本函数 avoidCutouts → 安全区钳制 clampClockCenter。
// g={vw,vh,cardW,cardH,rect}；cutouts=[{x,y,w,h}]（视口 CSS px）；gap=8 为卡片与挖孔边缘的最小间隙。
// 优先横向平移到最近的不重叠一侧（与挖孔边缘留 8px）；左右都放不下（卡片比两侧空位宽）则向下推到该挖孔底部+gap。
function avoidCutouts(nx,ny,g,cutouts,gap){
  gap=gap==null?8:gap;
  if(!Array.isArray(cutouts)||!cutouts.length)return {x:nx,y:ny,avoided:false,reason:'no-cutout'};
  const vw=g.vw,vh=g.vh,cardW=g.cardW,cardH=g.cardH,rect=g.rect||{left:0,right:vw,top:0,bottom:vh};
  const cx=nx*vw,cy=ny*vh;
  const card={x:cx-cardW/2,y:cy-cardH/2,w:cardW,h:cardH};
  let hit=null;
  for(const c of cutouts){if(c&&c.w>0&&c.h>0&&rectsOverlap(card,c)){hit=c;break;}}
  if(!hit)return {x:nx,y:ny,avoided:false,reason:'no-overlap'};
  // 横向候选：卡右缘贴挖孔左缘-gap（左移），或卡左缘贴挖孔右缘+gap（右移）；要求整张卡落在安全矩形内。
  const leftCX=hit.x-gap-cardW/2;
  const rightCX=hit.x+hit.w+gap+cardW/2;
  const cands=[];
  if(leftCX-cardW/2>=rect.left-1e-6)cands.push({cx:leftCX,side:'left',d:Math.abs(leftCX-cx)});
  if(rightCX+cardW/2<=rect.right+1e-6)cands.push({cx:rightCX,side:'right',d:Math.abs(rightCX-cx)});
  if(cands.length){
    cands.sort((a,b)=>a.d-b.d); // 最近的不重叠一侧优先
    const best=cands[0];
    return {x:best.cx/vw,y:ny,avoided:true,reason:'shift-'+best.side};
  }
  // 左右都放不下：向下推到挖孔底部+gap（x 保持，随后 clampClockCenter 兜底保证不越界）。
  const newTop=hit.y+hit.h+gap;
  return {x:nx,y:(newTop+cardH/2)/vh,avoided:true,reason:'push-down'};
}
// ===== 锁屏静态壁纸 + 10 秒循环视频导出（1.3.1 第四轮，仅安卓壳；纯函数可单测）=====
const LOOP_SECONDS=10; // 循环视频固定录制 10 秒（首尾不保证无缝，文案禁止写“完美循环”）
function evenInt(n){n=Math.round(Number(n)||0);return n%2?n+1:n;}
// 锁屏图居中裁剪：源裁剪矩形宽高比对齐目标（cover）、居中，结果宽高偶数化（H264 要求偶数尺寸）。
// 返回源裁剪框 sx/sy/sw/sh 与目标输出 outW/outH（均偶数），aspect/targetAspect 供单测断言。
function lockCrop(srcW,srcH,dstW,dstH){
  srcW=Math.max(1,Math.round(srcW));srcH=Math.max(1,Math.round(srcH));
  dstW=Math.max(2,Math.round(dstW));dstH=Math.max(2,Math.round(dstH));
  const target=dstW/dstH;
  let sw,sh;
  if(srcW/srcH>target){sh=srcH;sw=sh*target;}else{sw=srcW;sh=sw/target;}
  sw=evenInt(sw);sh=evenInt(sh);
  if(sw>srcW){sw=evenInt(srcW);sh=evenInt(sw/target);}
  if(sh>srcH){sh=evenInt(srcH);sw=evenInt(sh*target);}
  sw=Math.min(sw,srcW);sh=Math.min(sh,srcH);
  const sx=Math.floor((srcW-sw)/2),sy=Math.floor((srcH-sh)/2);
  return {sx,sy,sw,sh,outW:evenInt(dstW),outH:evenInt(dstH),aspect:sw/sh,targetAspect:target};
}
// 预设映射：day/night → assets/lockscreen 文件名；屏幕物理长边 >2400 用 1264 档，否则 1080 档。
function lockPresetAsset(preset,longEdgePx){
  const base=preset==='night'?'night':'day';
  return (Number(longEdgePx)>2400)?base+'@1264.webp':base+'.webp';
}
// 视频文件名：skypond-loop-yyyyMMdd-HHmmss.mp4（本地时间，秒位两位）。
function loopFileName(d){
  d=d||new Date();
  const p=n=>String(n).padStart(2,'0');
  return 'skypond-loop-'+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds())+'.mp4';
}
// 录制帧率跟随画面品质：high=60，eco=30（其余值按 eco 处理）。
function loopFps(quality){return quality==='high'?60:30;}
// BUG-1：判定「首次设锁屏是否连带改动桌面壁纸」（与 Java LockLogic.systemWallpaperAffected 同构，改动需两边同步）。
// 信号①系统壁纸 id 变化；信号②原本动态（liveBefore）设后变静态（liveAfter）。任一命中即连带。
function systemWallpaperAffected(sysIdBefore,sysIdAfter,liveBefore,liveAfter){
  if(sysIdBefore!==sysIdAfter)return true;
  return !!(liveBefore&&!liveAfter);
}
// 连带后的还原动作：0 无需；1 原静态可自动快照还原；2 原动态无法程序化还原，需手动点「恢复桌面动态壁纸」。
function restoreAction(affected,liveBefore){
  if(!affected)return 0;
  return liveBefore?2:1;
}
// vivo 假成功判定（与 Java LockLogic.lockNeedsManualFallback 同构，改动需两边同步）：
// 桌面被动态壁纸占用（主题接管锁屏）→ 直接走「存相册→系统壁纸页」兜底；设完锁屏 id 未变 → 假成功，同样兜底。
function lockNeedsManualFallback(liveBefore,lockIdBefore,lockIdAfter){
  if(liveBefore)return true;
  return lockIdAfter===lockIdBefore;
}
// 兜底相册文件名：skypond-lockscreen-<kind>-<毫秒时间戳>.png（kind：day/night/pick，其它回落 day）。
function lockImageFileName(kind,epochMs){
  const k=kind==='night'?'night':(kind==='pick'?'pick':'day');
  return 'skypond-lockscreen-'+k+'-'+epochMs+'.png';
}
// BUG-2/3：录前顶部胶囊展示 3 秒可切换「隐藏/显示时间卡」，淡出 350ms 后才真正开始录，保证胶囊不进视频。
const LOOP_CAPSULE_MS=3000;
const LOOP_CAPSULE_FADE_MS=350;
// 录制会话状态机（纯函数，可单测）：
// phase: idle→arming(已发起授权)→capsule(胶囊展示/可切换)→recording(录制中，胶囊可唤回)→idle(结束/取消/失败)。
// hideClock 是会话内临时态（胶囊切换），clockHidden 是实际是否隐藏时间卡；二者在本状态机内同步，绝不写回 settings。
function loopSessionStart(pref){return {active:true,phase:'arming',hideClock:!!pref,clockHidden:!!pref,capsule:false};}
function loopSessionArmed(s){return s&&s.active?Object.assign({},s,{phase:'capsule',capsule:true}):s;}
function loopSessionCapsuleFade(s){return s&&s.active&&s.phase==='capsule'?Object.assign({},s,{phase:'recording',capsule:false}):s;}
function loopSessionSummon(s){return s&&s.active&&s.phase==='recording'?Object.assign({},s,{capsule:true}):s;}
function loopSessionToggleClock(s){if(!s||!s.active)return s;const hide=!s.hideClock;return Object.assign({},s,{hideClock:hide,clockHidden:hide});}
function loopSessionEnd(){return {active:false,phase:'idle',hideClock:false,clockHidden:false,capsule:false};}
// ===== 互动方式（投喂 / 撩拨 / 落花 三态，仅安卓使用；纯函数可单测）=====
// 互动方式：「feed」投喂（默认）/「disturb」撩拨 /「petal」落花。仅存进安卓存档顶层 interact；
// 旧存档 'watch'（观鱼）迁移为撩拨；缺省或任何非法值一律回落 feed。
const INTERACT_MODES=['feed','disturb','petal'];
function normalizeInteract(v){return v==='disturb'||v==='petal'?v:(v==='watch'?'disturb':'feed');}
// 三态单按钮循环顺序：投喂 → 撩拨 → 落花 → 投喂。
function nextInteractMode(mode){const i=Math.max(0,INTERACT_MODES.indexOf(normalizeInteract(mode)));return INTERACT_MODES[(i+1)%INTERACT_MODES.length];}
// 安卓三态视图：两字文案、线性图标、提示语、aria（与桌面技能文案同源但独立成表，不照搬桌面切换态）。
function androidInteractView(mode){
  const m=normalizeInteract(mode);
  const table={
    feed:{name:'投喂',iconId:'feed',desc:'点水面投下鱼食',hint:'轻点水面，投下一点欢喜',aria:'投喂，点击切换为撩拨'},
    disturb:{name:'撩拨',iconId:'ripple',desc:'点水惊起鱼儿与生灵',hint:'轻点水面，惊起一池生灵',aria:'撩拨，点击切换为落花'},
    petal:{name:'落花',iconId:'petal',desc:'点水落下一捧花瓣',hint:'轻点水面，落下一捧花瓣',aria:'落花，点击切换为投喂'}
  };
  return {mode:m,...table[m]};
}
// 底栏按钮提示语：按当前三态取提示。
function interactHintText(interact){return androidInteractView(interact).hint;}
// 壁纸页点水动作：安卓按当前三态分流（disturb 撩拨生态 / petal 原位落花 / feed 投喂，鱼食过密只起涟漪 ripple）；
// 非安卓忽略 interact（Windows/网页投喂按钮行为保持原样，不读这个新字段）。
function pondTapAction(interact,foodCount,android){if(!android)return foodCount<=160?'feed':'ripple';const m=normalizeInteract(interact);if(m==='disturb')return 'disturb';if(m==='petal')return 'petal';return foodCount<=160?'feed':'ripple';}
// 诗词位置（仅 Windows/网页）：right / left / hidden，旧存档缺省或非法值一律 right（靠右）。
function normalizeVersePos(v){return v==='left'||v==='hidden'?v:'right';}
// 天象雨量/雪量滑杆显示规则（仅 Windows/网页）：仅雨显示雨量、仅雪显示雪量；Android 保持原样始终两行都显示。
function weatherAmountRowsVisible(weather,android){if(android)return {rain:true,snow:true};return {rain:weather==='rain',snow:weather==='snow'};}
// 设置面板「互动壁纸」卡的状态行文案：已启用动态壁纸 / 其他壁纸（未启用）。
function wallpaperStatusText(active){return active?'桌面壁纸：半亩方塘（动态）':'桌面壁纸：其他壁纸（当前未启用互动壁纸）';}
// 主按钮文案：已启用 → 关闭互动壁纸（去系统壁纸页）；未启用 → 设为互动壁纸（锁屏连带待恢复时仍显示「恢复桌面动态壁纸」）。
function wallpaperButtonText(active,needsRestore){return active?'关闭互动壁纸':(needsRestore?'恢复桌面动态壁纸':'设为互动壁纸');}
// 壁纸引擎状态行：只在已启用时展示，未启用一律隐藏（避免残留过时的 running 文案）。
function wallpaperEngineText(active,status){return active&&status?'壁纸引擎：'+String(status).replace(/[<>&]/g,''):'';}
// 锁屏状态行（1.3.1 第十一轮）：锁屏当前也被设成本应用动态壁纸（vivo 预览页选过「锁屏与桌面」）时提示；否则空串不显示。
function lockWallpaperStatusText(lockLive){return lockLive?'锁屏壁纸：半亩方塘（动态）':'';}
// 「关闭互动壁纸」下方小字：锁屏仍是静态图 / 锁屏也成了动态壁纸两种说法，避免关桌面时误以为锁屏仍原样。
function wallpaperCloseNoteText(lockLive){return lockLive?'关闭将打开系统壁纸页，选择系统自带壁纸即可；锁屏当前也是动态壁纸，要换回静态图请在系统壁纸页给锁屏另选一张。':'关闭将打开系统壁纸页，选择系统自带壁纸即可；不会动锁屏的静态图。';}
// 1.3.2 夜间节能档（修复：夜间下拉显示与实际帧率不一致、夜里选 60 帧退不出节能）。
// effectiveQuality = 夜间且未被用户手动覆盖（nightEco）→ eco；否则用 settings.quality。
function effectiveQualityOf(night,nightEco,quality){return night&&nightEco!==false?'eco':(quality==='eco'?'eco':'high');}
// 入夜（day→night）自动把 nightEco 置 true；天亮不动（回到白天用 settings.quality）；其余保持当前覆盖状态。
function nextNightEco(prevNight,nextNight,prevEco){return nextNight&&!prevNight?true:prevEco!==false;}
// 1.3.4 桌面声音入口：总音量零值恢复、音源关→开保留、旧存档 off 迁移与行显隐纯函数（仅 Windows/网页使用，安卓原逻辑不变）。
function restoreMasterVolume(volume,lastVolume){const v=Number(volume);if(Number.isFinite(v)&&v>0)return Math.min(1,v);const l=Number(lastVolume);return Number.isFinite(l)&&l>0?Math.min(1,l):.7;}
function restoreSoundSource(current,last,fallback){const ok=x=>typeof x==='string'&&x!==''&&x!=='off';if(ok(current))return current;return ok(last)?last:fallback;}
function readAudioPrefs(src,dst,musicSources,focusSources){
  const m=musicSources||[],f=focusSources||[];
  if(m.includes(src.music)){dst.music=src.music;dst.musicLast=src.music;}
  else if(src.music==='off'){dst.music='off';if(m.includes(src.musicLast))dst.musicLast=src.musicLast;}
  else if(m.includes(src.musicLast))dst.musicLast=src.musicLast;
  if(f.includes(src.noiseType)){dst.noiseType=src.noiseType;dst.noiseLast=src.noiseType;}
  else if(src.noiseType==='off'){dst.noiseType='off';if(f.includes(src.noiseLast))dst.noiseLast=src.noiseLast;}
  else if(f.includes(src.noiseLast))dst.noiseLast=src.noiseLast;
  const lv=Number(src.lastVolume);
  const curVol=Number.isFinite(Number(src.volume))?Number(src.volume):Number(dst.volume);
  if(Number.isFinite(lv)&&lv>0)dst.lastVolume=Math.min(1,lv);
  else if(Number.isFinite(curVol)&&curVol>0)dst.lastVolume=Math.min(1,curVol);
  return dst;
}
function soundUiState(s){
  const musicOn=s.music!=='off',noiseOn=s.noiseType!=='off',master=Number(s.volume);
  return {
    master:Number.isFinite(master)?Math.max(0,Math.min(1,master)):.7,
    lastVolume:Number.isFinite(Number(s.lastVolume))&&Number(s.lastVolume)>0?Number(s.lastVolume):.7,
    water:{on:!!s.water,extra:!!s.water,source:s.waterType,vol:s.waterVol},
    weatherSound:{on:!!s.weatherSound,extra:!!s.weatherSound,vol:s.weatherVol},
    music:{on:musicOn,extra:musicOn,source:musicOn?s.music:(s.musicLast||'guqin'),vol:s.musicVol},
    noise:{on:noiseOn,extra:noiseOn,source:noiseOn?s.noiseType:(s.noiseLast||'white'),vol:s.noiseVol},
    sfx:{on:!!s.sfx,extra:false}
  };
}
function soundMiniShouldShow(hover,focus,panelOpen){return !panelOpen&&!!(hover||focus);}
// ===== 纯函数区结束 =====
const STORAGE_KEYS=['skypond-v1','bichi-pond-v1','xitan-pond-v1','bitan-pond-v1'];
let saved=null;try{saved=sanitizeSave(JSON.parse(STORAGE_KEYS.map(k=>localStorage.getItem(k)).find(v=>v)));}catch{}
// 互动方式（仅安卓生效；Windows/网页不读新字段，feedMode 行为保持原样）。
let interact=saved?normalizeInteract(saved.interact):'feed';
// 手动可选的池塘底图；file:// 直开时默认图用内嵌 base64（外部图会污染画布/纹理），其余场景用外部文件；四季图均为外部文件，所有图同为 1672x941。
const BACKGROUNDS=[
  {id:'default',label:'默认',src:window.POND_IMAGE||'assets/pond.webp'},
  {id:'spring',label:'春 · 新荷',src:'assets/pond-spring.webp'},
  {id:'summer',label:'夏 · 蝉鸣',src:'assets/pond-summer.webp'},
  {id:'autumn',label:'秋 · 残荷',src:'assets/pond-autumn.webp'},
  {id:'winter',label:'冬 · 静雪',src:'assets/pond-winter.webp'}
];
// 四时面板的三组：四季 / 白昼四时段 / 夜晚四相（「星夜」无月）
const SEASONS=[['spring','春 · 新荷'],['summer','夏 · 蝉鸣'],['autumn','秋 · 残荷'],['winter','冬 · 静雪']];
const DAY_LABELS=[['dawn','晨曦'],['noon','晌午'],['slant','斜阳'],['dusk','暮色']];
const MOON_OPTIONS=[['new','新月'],['quarter','弦月'],['full','满月'],['none','星夜']];
// 竖排诗句库：tags 为应景情境（天气/季节），空数组表示通用；切换天气或季节时在应景+通用句中随机。
const VERSES=[
  {a:'水清鱼读月',b:'山静鸟谈天',tags:['night']},
  {a:'池清鱼读月',b:'林静鸟谈天',tags:['night']},
  {a:'鱼跃波心月',b:'鸟啼雨后山',tags:['rain','night']},
  {a:'鱼戏莲叶间',b:'鸟鸣池畔树',tags:['summer','sunny']},
  {a:'闲看鱼戏水',b:'静听鸟谈天',tags:[]},
  {a:'半塘天影动',b:'一鉴云光浮',tags:['cloudy']},
  {a:'云影塘中过',b:'天光水底回',tags:['cloudy','sunny']},
  {a:'半塘藏日月',b:'一鉴纳云光',tags:['night','cloudy']},
  {a:'天光浮水面',b:'云影落波心',tags:['sunny','cloudy']},
  {a:'一塘开晓镜',b:'半亩纳云光',tags:['sunny','cloudy']},
  {a:'观鱼临半塘',b:'望云忘四时',tags:[]},
  {a:'塘小堪观景',b:'水清可读月',tags:['night']},
  {a:'一池分四季',b:'半亩纳天光',tags:[]},
  {a:'临塘观万物',b:'对影识四时',tags:[]},
  {a:'半亩方塘一鉴开',b:'天光云影共徘徊',tags:[]},
  {a:'云影半塘开晓镜',b:'天光一鉴纳清辉',tags:['cloudy','sunny']},
  {a:'鱼戏方塘波弄影',b:'鸟啼深树雨如烟',tags:['rain']},
  {a:'一池月色清如洗',b:'半亩云光淡欲秋',tags:['autumn','night']},
  {a:'听雨观鱼心自静',b:'看云悟道意偏闲',tags:['rain']}
];
let verseIndex=-1;
// 每日寄语：日期 seed 固定，点一下只换当天这一句；跨天自动回到新日期的原句。
let dailyQuoteDay='',dailyQuoteOffset=0;
const defaults={background:'spring',weather:'sunny',speed:1,versePos:'right',turtles:true,crabs:true,silverCarp:true,butterflies:true,names:false,weatherFloat:true,quality:'high',autoWeather:false,location:null,followNow:false,nowOffset:null,nowAt:'',nowSun:null,night:false,nightEco:true,moonPhase:'full',dayPhase:'noon',water:true,waterType:'stream',waterVol:.6,weatherSound:true,weatherVol:.6,music:'guqin',musicLast:'guqin',musicVol:.5,noiseType:'off',noiseLast:'white',noiseVol:.5,sfx:true,volume:.7,lastVolume:.7,rainAmount:.5,snowAmount:.5,soundOn:false,clockLayout:defaultClockLayout(),loopHideClock:true};
const settings={...defaults};
// Copy valid values from a stored settings object (this page's save, or one written by another window).
function readSettings(src){const hadFollow=typeof src.followNow==='boolean';for(const key of ['turtles','crabs','silverCarp','butterflies','names','weatherFloat','autoWeather','followNow','night','nightEco','sfx','water','weatherSound','soundOn','loopHideClock'])if(typeof src[key]==='boolean')settings[key]=src[key];
  if(PondAudio.WATERS.includes(src.waterType))settings.waterType=src.waterType;
  for(const key of ['volume','waterVol','weatherVol','musicVol','noiseVol','rainAmount','snowAmount'])if(Number.isFinite(src[key]))settings[key]=clamp(src[key],0,1);
  readAudioPrefs(src,settings,PondAudio.MUSIC.filter(x=>x!=='off'),[...PondAudio.NOISE_TYPES.filter(x=>x!=='off'),...PondAudio.CUSTOM_SOUNDS.map(s=>s.id)]);
  if(['sunny','cloudy','rain','snow'].includes(src.weather))settings.weather=src.weather;
  if(SEASONS.some(([id])=>id===src.background))settings.background=src.background;else if(src.background==='default')settings.background='spring';
  settings.speed=clamp(Number(src.speed)||1,.3,2);
  if(['high','eco'].includes(src.quality))settings.quality=src.quality;
  settings.versePos=normalizeVersePos(src.versePos);
  // 1.3.1：只认新结构 {position,defaultPos}；旧五档字符串/非法值静默退化为内置默认（不迁移、不报错）。
  settings.clockLayout=normalizeClockLayout(src.clockLayout);
  if(['new','quarter','full','none'].includes(src.moonPhase))settings.moonPhase=src.moonPhase;
  if(['dawn','noon','slant','dusk'].includes(src.dayPhase))settings.dayPhase=src.dayPhase;
  const l=src.location;if(l&&typeof l.name==='string'&&Number.isFinite(l.latitude)&&Number.isFinite(l.longitude))settings.location={name:l.name.slice(0,80),province:typeof l.province==='string'?l.province.slice(0,80):'',latitude:clamp(l.latitude,-90,90),longitude:clamp(l.longitude,-180,180)};
  if(Number.isFinite(src.nowOffset))settings.nowOffset=clamp(src.nowOffset,-18*3600,18*3600);
  if(typeof src.nowAt==='string')settings.nowAt=src.nowAt.slice(0,40);
  const ns=src.nowSun;if(ns&&Number.isFinite(ns.sunrise)&&Number.isFinite(ns.sunset))settings.nowSun={sunrise:clamp(ns.sunrise,0,1440),sunset:clamp(ns.sunset,0,1440)};
  // 老存档只有「跟随城市天气」：有城市就一并升格成「此刻此地」，否则保持手动。
  if(!hadFollow&&settings.autoWeather&&settings.location)settings.followNow=true;
}
if(saved)readSettings(saved.settings);
function dayKey(){return new Date().toLocaleDateString('en-CA');}
let daily=saved?.daily?.date===dayKey()?{date:dayKey(),count:clamp(Number(saved.daily.count)||0,0,999999)}:{date:dayKey(),count:0};
// A first visit gets the same 24 koi in every window that opens at once (each desktop screen, say), so they agree from the start.
const fish=saved?.fish||Array.from({length:24},(_,i)=>({...createFish(i,randomSeed(i*7+3)),id:`koi-${i+1}`}));
// 池塘满了以后新鱼先在岸边排队；队列跟着存档走，重开还在。
let queue=Array.isArray(saved?.queue)?saved.queue.slice(0,QUEUE_CAP):[];
const sound=new PondAudio.PondAudio();sound.configure(settings);
let canvas=$('#world');const labels=$('#labels'),labelCtx=labels.getContext('2d');
const simulation=new PondSimulation(fish,innerWidth,innerHeight,Math.random,createSilverCarpShoal(),settings.silverCarp);
let width=innerWidth,height=innerHeight,dpr=1,feedMode=true,desktopSkill=saved?.desktopSkill||'feed',toggleSkill=saved?.toggleSkill||'feed',zen=false,paused=false,activePanel='',last=0,time=0,lastFrame=0,hostFps=60;
let previewFish=null,previewCanvas=null,previewSprite=null,previewKey='',weatherData=null,toastTimer=0,persistTimer=0,weatherRequest=0,citySearchController=null;
let renderer=null,scene=null,bedImage=null;const sprites=PondArt.miscSprites(),spriteCache=new Map(),PREVIEW_K=4.6;
const prefersReduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
// ?mode=wallpaper: the pond as a desktop or phone live wallpaper. No controls (the home screen has its own);
// taps on empty desktop space arrive through pondTap. The host stops drawing it whenever it is hidden.
const wallpaperMode=new URLSearchParams(location.search).get('mode')==='wallpaper';
if(wallpaperMode)document.body.classList.add('wallpaper');
// 安卓壳显式信号：PondWeb 给 App 与壁纸两个入口 URL 都加了 android=1；window.PondHost 作兜底（仅安卓 WebView 注入）。
// 不得只靠 UA 猜测；Windows WebView2 / 普通浏览器 / PWA 两者都没有，保持 1.3.0 原样。
const androidHost=new URLSearchParams(location.search).get('android')==='1'||!!window.PondHost;
if(androidHost)document.body.classList.add('android');
// 1.3.3 安卓命名统一：底栏与面板两字「锦鲤」（旧四字旧称不再保留）。
function applyVersePos(){if(androidHost)return;const pos=normalizeVersePos(settings.versePos);document.body.dataset.versePos=pos;const sel=$('#verse-pos');if(sel&&sel.value!==pos)sel.value=pos;}
applyVersePos();
// 编辑器状态必须在下方挂载块首次调用 applyClockLayout() 之前初始化：applyClockLayout→updateClockEditorState
// 会读 clockEditor；若用 let 声明在文件后部，顶层首次执行时会撞 TDZ（Cannot access before initialization），
// 导致整个 app.js 顶层中断（时钟不跳、设置按钮无响应）。
let clockEditor=null;
// 调整模式进行中标记：为 true 时屏蔽池塘投喂（feedAt/pondTap 提前返回），CSS 同时隐藏 dock。
let clockAdjusting=false;
// 安卓端（1.3.1）：右上角原信息卡（日期/农历/天气图标/寄语/脚注）由 CSS 整体隐藏；另建一张同款毛玻璃紧凑卡
// #android-time-card 承载「日期+时间」，把 #clock/#calendar/#lunar 移入其中。默认在 Dock 正上方底部居中，
// 可在 App 池塘画面的「调整位置」模式里直接拖动（归一化坐标），并可把当前位置设为自定义默认。
// 非安卓不创建节点、不移动任何 DOM，保持 1.3.0 原样。新卡恒显，不沿用 weatherFloat 开关（该开关在安卓设置里已移除，
// 避免旧存档 weatherFloat=false 把新卡一并隐藏）。
if(androidHost){
  const pondEl=$('#pond'),clockEl=$('#clock'),calEl=$('#calendar'),lunarEl=$('#lunar');
  if(pondEl&&clockEl){
    const card=document.createElement('div');
    card.id='android-time-card';card.className='android-time-card';
    const dateWrap=document.createElement('div');
    dateWrap.className='android-time-date';
    if(calEl)dateWrap.appendChild(calEl);
    if(lunarEl)dateWrap.appendChild(lunarEl);
    card.appendChild(clockEl);
    card.appendChild(dateWrap);
    pondEl.appendChild(card);
  }
  applyClockLayout();
}
if(prefersReduced&&!saved){settings.speed=.4;settings.quality='eco';document.body.classList.add('reduced-motion');}
// Several pages can share one pond (the desktop wallpaper on each screen plus its interactive window, the Android
// wallpaper and its app, or browser tabs); each host passes a page's saves to the others (see __pondSync).
// rev stamps the last change a person made (settings, names, fish added or let go); eating only bumps counts, which merge.
const editSignature=()=>JSON.stringify([settings,androidHost?interact:[desktopSkill,toggleSkill],simulation.fish.map(f=>[f.id,f.name,f.palette,f.size,f.seed,marksHash(f.marks)]),queue.map(q=>[q.name,q.palette,q.adultSize])]);
let rev=Number(saved?.rev)||0,editSig=editSignature();
function persist(){const sig=editSignature();if(sig!==editSig)rev=Math.max(Date.now(),rev+1);editSig=sig;const data=JSON.stringify({rev,fish:simulation.fish.map(({id,name,palette,size,seed,eaten,marks,adultSize,fry,fedDates})=>({id,name,palette,size,seed,eaten,marks,adultSize,fry,fedDates})),queue,settings,daily,...(androidHost?{interact}:{desktopSkill,toggleSkill})});
  try{localStorage.setItem('skypond-v1',data);}catch{toast('浏览器暂时无法保存，下次打开可能无法恢复记录');}
  try{window.webkit?.messageHandlers?.pond?.postMessage(data);}catch{}try{window.PondHost?.postMessage(data);}catch{}try{window.chrome?.webview?.postMessage(data);}catch{}}
// Take in a save written by another page: its settings and collection if its edit is newer, and the larger meal counts either way.
function applyExternalSave(raw){let data;try{data=JSON.parse(raw);}catch{return;}const s=sanitizeSave(data);if(!s)return;
  const newer=(Number(data.rev)||0)>rev,byId=new Map(simulation.fish.map(f=>[f.id,f]));
  if(s.daily?.date===daily.date)daily.count=Math.max(daily.count,clamp(Number(s.daily.count)||0,0,999999));
  if(newer){rev=Number(data.rev);if(androidHost){interact=normalizeInteract(s.interact);feedMode=interact==='feed';syncInteractUI();}else{const nextSkill=s.desktopSkill||'feed',nextToggle=s.toggleSkill||'feed';if(nextSkill!==desktopSkill||nextToggle!==toggleSkill){desktopSkill=nextSkill;toggleSkill=nextToggle;syncInteractUI();}}const quality=effectiveQuality(),auto=settings.autoWeather,night=settings.night,nightEco=settings.nightEco;const background=settings.background,backgroundWeather=settings.weather;readSettings(s.settings);applyClockLayout();applyVersePos();
    // 跨窗口同步四季底图（仅 Windows/网页）：壁纸页无延迟直切换（后台定时器可能受限），普通窗口保留淡入；诗句随季节/天象刷新，不写回存档，避免互相覆盖。
    if(!androidHost&&settings.background!==background){console.info(`[pond] 跨窗口切换季节底图：${background} → ${settings.background}${wallpaperMode?'（壁纸页直切）':''}`);applyBackground(!wallpaperMode);}
    if(!androidHost&&(settings.background!==background||settings.weather!==backgroundWeather))pickVerse(false);
    const qel=$('#quality');if(qel)qel.value=effectiveQuality();
    const next=s.fish.map(src=>{const f=byId.get(src.id);if(!f)return src;const look=f.palette!==src.palette||f.seed!==src.seed||f.size!==src.size||marksHash(f.marks)!==marksHash(src.marks);
      Object.assign(f,{name:src.name,palette:src.palette,size:src.size,seed:src.seed,marks:src.marks,eaten:Math.max(f.eaten,src.eaten),adultSize:src.adultSize,fry:src.fry,fedDates:src.fedDates});if(look)f.spriteReady=false;return f;});
    for(const f of simulation.fish)if(!next.includes(f)&&scene){scene.drop(f.x*width,f.y*height,12*scene.scale,.8);scene.wakes.delete(f);}
    simulation.fish.splice(0,simulation.fish.length,...next);queue=Array.isArray(s.queue)?s.queue.slice(0,QUEUE_CAP):[];drainQueue();simulation.residentsOn=settings.silverCarp;simulation.allFish.forEach((f,i)=>{if(f.spriteCell!==i)f.spriteReady=false;});uploadSprites();
    if(effectiveQuality()!==quality||settings.night!==night||settings.nightEco!==nightEco)resize();applyWeather();if(settings.autoWeather&&!auto)fetchWeather();syncSound();
  }else for(const src of s.fish){const f=byId.get(src.id);if(f)f.eaten=Math.max(f.eaten,src.eaten);}
  editSig=editSignature();updateMeta();if(activePanel==='fish')renderCollection();syncSoundUi();}
window.__pondSync=applyExternalSave;
addEventListener('storage',e=>{if(STORAGE_KEYS.includes(e.key)&&e.newValue)applyExternalSave(e.newValue);});
function scheduleSave(){clearTimeout(persistTimer);persistTimer=setTimeout(persist,500);}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3200);}
// Draw at the screen's full pixel density (phones are 2.5–3.5×; the canvas size cap in the renderer keeps big
// desktop screens in check). A device that cannot keep up steps down in two stages, never below 1×, for this session.
const perf={t:0,n:0,level:0,scales:[1,.72,.5]};
// 月下模式默认更安静：画面走节能档（缓冲更小、30 帧），鱼游得更慢、更常歇着。
const effectiveQuality=()=>effectiveQualityOf(settings.night,settings.nightEco,settings.quality);
// 昼↔夜、换时段、换月相都是天光的大跨度变化：先把插值调慢，让池塘像日落一样慢慢换过去。
let toneTimer=0;
function slowTone(){if(!scene)return;scene.toneRate=.55;clearTimeout(toneTimer);toneTimer=setTimeout(()=>{if(scene)scene.toneRate=1.1;},7000);}
const targetFps=()=>Math.min(hostFps,effectiveQuality()==='eco'?30:60);
function resize(){
  width=innerWidth;height=innerHeight;dpr=effectiveQuality()==='eco'?1:Math.max(1,Math.min(devicePixelRatio||1,3)*perf.scales[perf.level]);
  simulation.width=width;simulation.height=height;simulation.scale=clamp(Math.min(width,height)/720,.66,1.25);
  labels.width=Math.round(width*dpr);labels.height=Math.round(height*dpr);
  if(renderer){renderer.resize(width,height,dpr,effectiveQuality());scene.layout(width,height);}
  // 视口/断点变化（旋转、分屏、跨 600px 断点）后重测卡高与信息行避让；函数声明提升，安卓未挂载时内部早退。
  if(typeof syncAndroidBottomVars==='function'){syncAndroidBottomVars();syncAndroidInfoYield();}
}
addEventListener('resize',resize);resize();
// 字体/资源加载完成后卡高可能微变：重跑一次完整布局（重测卡高、按最终卡高重新钳制/挖孔避让、信息行让位），避免首帧测量偏差导致顶部差 1~2px。
addEventListener('load',()=>{try{applyClockLayout();}catch{}});
setTimeout(()=>{try{applyClockLayout();}catch{}},300);
// Sprites are keyed by what they depict; pond fish never change after creation, the preview does.
function marksHash(marks){let h=marks?marks.length:0;if(marks)for(const m of marks)h=(h*31+Math.round(m.x*10)*7+Math.round(m.y*10)*13+m.r*17+parseInt(m.color.slice(1),16))|0;return h;}
const spriteKey=f=>`${f.species||'koi'}:${f.palette}:${f.seed}:${marksHash(f.marks)}`;
function fishCanvas(f){const key=spriteKey(f);let c=spriteCache.get(key);if(!c){c=PondArt.fishSprite(f,PondGL.FISH_PPU);spriteCache.set(key,c);if(spriteCache.size>120)spriteCache.delete(spriteCache.keys().next().value);}return c;}
function uploadSprites(){if(!renderer)return;simulation.allFish.forEach((f,i)=>{if(!f.spriteReady||f.spriteCell!==i){renderer.setFish(i,fishCanvas(f));f.spriteReady=true;f.spriteCell=i;}});}
// 1.3.8 观感：互动窗口池塘光标随技能切换为克制线性小光标（与按钮图标笔触一致，昼夜均有浅色描边）；
// 壁纸宿主/安卓/禅意/指针离开池塘时恢复系统默认，避免干扰桌面使用。底部提示条保持原展示方式不变。
const POND_CURSOR_SHAPES={
  feed:'<circle cx="12" cy="12" r="2.2"/><path d="M12 4v4M12 16v4M4 12h4M16 12h4"/>',
  disturb:'<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="8"/>',
  petal:'<path d="M12 3c3.6 3.2 4.8 8.2 0 15-4.8-6.8-3.6-11.8 0-15Z M12 18v-6"/>'
};
function pondCursorFor(skill){
  const shape=POND_CURSOR_SHAPES[skill]||POND_CURSOR_SHAPES.feed;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#f8f6e8" stroke-width="3.6" opacity=".92">${shape}</g><g stroke="#24463a" stroke-width="1.5">${shape}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 12 12, crosshair`;
}
function syncPondCursor(){
  const off=androidHost||wallpaperMode||document.body.classList.contains('zen');
  document.body.dataset.pondSkill=off?'':desktopSkill;
  if(canvas)canvas.style.cursor=off?'default':pondCursorFor(desktopSkill);
}
function bindCanvas(){
  canvas.addEventListener('pointerdown',e=>feedAt(e.clientX,e.clientY));
  canvas.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();feedAt(width*.5,height*.5);}});
  canvas.addEventListener('pointerenter',syncPondCursor);
  canvas.addEventListener('pointerleave',()=>{if(canvas)canvas.style.cursor='default';});
  syncPondCursor();
}
bindCanvas();
function createPond(){
  renderer=PondGL.createRenderer(canvas,bedImage,sprites,()=>{renderer=null;createPond();},PondScene.floatMask(bedImage.naturalWidth,bedImage.naturalHeight));
  if(!renderer){toast('当前浏览器无法绘制池塘');return;}
  if(renderer.canvas!==canvas){canvas=renderer.canvas;bindCanvas();}
  document.body.classList.toggle('gl',renderer.kind==='webgl2');
  if(scene)scene.R=renderer;else scene=new PondScene.PondScene(renderer,simulation);
  scene.androidBudget=androidHost; // 安卓降载预算：落花片数/总数/水纹上限/生命周期低于桌面（桌面默认值不变）
  resize();scene.update(0,settings);scene.setLook(settings.weather,settings.night,undefined,settings);
  simulation.allFish.forEach(f=>f.spriteReady=false);uploadSprites();
}
let labelTick=0;
function drawLabels(){
  if(!settings.names){if(labels.dataset.on){labelCtx.clearRect(0,0,labels.width,labels.height);labels.dataset.on='';}return;}
  labels.dataset.on='1';labelCtx.setTransform(dpr,0,0,dpr,0,0);labelCtx.clearRect(0,0,width,height);
  labelCtx.font='11px "PingFang SC","Microsoft YaHei",sans-serif';labelCtx.textAlign='center';labelCtx.lineJoin='round';labelCtx.lineWidth=3;labelCtx.strokeStyle='rgba(34,52,45,.55)';labelCtx.fillStyle='#fbf9ec';
  for(const f of simulation.allFish){const x=f.x*width,y=f.y*height-16*f.size*simulation.scale;labelCtx.strokeText(f.name,x,y);labelCtx.fillText(f.name,x,y);}
}
function drawPreview(dt){
  if(!previewCanvas||!previewFish||!dialog.open)return;
  const c=previewCanvas.getContext('2d'),key=spriteKey(previewFish);c.clearRect(0,0,previewCanvas.width,previewCanvas.height);
  if(key!==previewKey){previewSprite=PondArt.fishSprite(previewFish,5,previewSprite);previewKey=key;}
  if(!previewFish.painting)previewFish.phase+=dt*4.2;
  PondScene.drawKoi2D(c,previewFish,previewSprite,sprites,previewCanvas.width*.53,previewCanvas.height*.5,0,previewFish.size*PREVIEW_K,previewFish.painting?0:.5);
}
function frame(now){requestAnimationFrame(frame);const frameInterval=1000/Math.min(hostFps,effectiveQuality()==='eco'?30:60);if(now-lastFrame<frameInterval*.8)return;lastFrame=now;const dt=last?Math.min((now-last)/1000,.05):.016;last=now;if(paused||document.hidden||!renderer)return;if(activePanel||desktopSoundPanelOpen()){drawPreview(dt);return;}time+=dt;
  // Judge smoothness against the frame rate this pond aims for, not a fixed number (a 30 fps host is not "slow").
  if(time>4&&perf.level<2&&dpr>1){perf.t+=dt;perf.n++;if(perf.t>5){const fps=perf.n/perf.t;if(fps<targetFps()*.75){perf.level++;resize();if(!wallpaperMode)toast('已自动调低画面精度，让池塘保持流畅');}perf.log=fps;perf.t=perf.n=0;}}
  // A status line in the host's log now and then (Android logcat, WebView2 dev tools) for checking a device.
  if(time>=(perf.next??8)){perf.next=time+60;console.info(`[pond] ${Math.round(perf.log||0)} fps · ${dpr.toFixed(2)}x · ${renderer.canvas.width}×${renderer.canvas.height} · level ${perf.level}`);}
  const eaten=simulation.totalEaten;simulation.step(dt,settings.speed,settings.night?1:0);if(eaten!==simulation.totalEaten)scheduleSave();
  for(const e of simulation.events.splice(0))if(e.type==='eat'){scene.drop(e.x,e.y,5*scene.scale,.3);if(sound.active)sound.gulp();}
  scene.setLook(settings.weather,settings.night,dt,settings);scene.update(dt,settings);
  for(const e of scene.events.splice(0))if(e.type==='thunder')sound.thunderAfter(e.delay,e.strength);
  scene.draw(settings);renderer.render(time,dt,scene.look);
  if(effectiveQuality()!=='eco'||(labelTick++%3)===0)drawLabels();
  drawPreview(dt);
}
async function start(){
  bedImage=new Image();bedImage.src=window.POND_IMAGE||'assets/pond.webp';
  await new Promise(resolve=>{bedImage.onload=resolve;bedImage.onerror=resolve;if(bedImage.complete)resolve();});
  if(!bedImage.naturalWidth){toast('池塘底图加载失败');return;}
  createPond();applyBackground();if(settings.followNow)applyNow();pickVerse(false);if(queue.length)drainQueue(true);requestAnimationFrame(frame);
}
start();
function updateMeta(){if(daily.date!==dayKey())daily={date:dayKey(),count:0};const fryCount=simulation.fish.filter(f=>f.fry).length;$('#fish-count').textContent=`${simulation.fish.length} 尾锦鲤${fryCount?` · ${fryCount} 尾苗期`:''}${queue.length?` · ${queue.length} 尾待入池`:''}${settings.silverCarp?` · ${simulation.residents.length} 尾青鲢`:''}`;$('#fed-count').textContent=`今日投喂 ${daily.count} 次`;}
// 桌面端技能切换纯函数：skill 为当前技能（feed/disturb/petal），toggle 为切换按钮记录的投喂↔撩拨状态。
// action='toggle'：点切换按钮（若在落花则恢复到 toggle 记录的模式，否则在投喂↔撩拨间翻转）；
// action='petal'：点落花按钮（选中/再点切回 record 的投喂或撩拨模式）。高亮只标当前技能。
function nextDesktopSkill(skill,toggle,action){
  if(action==='petal')return {skill:skill==='petal'?toggle:'petal',toggle};
  if(skill==='petal')return {skill:toggle,toggle};
  const next=toggle==='feed'?'disturb':'feed';
  return {skill:next,toggle:next};
}
// 桌面端技能 UI 视图：按钮文字/图标/aria、当前是否高亮、Dock 上方提示语与落花按钮态。
function desktopSkillView(skill,toggle){
  const name=toggle==='disturb'?'撩拨':'投喂',other=toggle==='disturb'?'投喂':'撩拨';
  const active=skill!=='petal'&&skill===toggle;
  const iconId=toggle==='disturb'?'ripple':'feed';
  const hint=skill==='petal'?'轻点水面，落下一捧花瓣':skill==='disturb'?'轻点水面，惊起一池生灵':'轻点水面，投下一点欢喜';
  const aria=active?`当前技能：${name}，点击切换为${other}`:`当前技能：落花，点击切回${name}`;
  const petal=skill==='petal';
  const petalAria=petal?'落花，已选中，点击切回':'落花，点选后在池塘点击位置落花';
  return {name,other,active,iconId,hint,aria,petal,petalAria};
}
function petalAt(x,y){if(!scene)return null;const r=scene.sprinklePetals(x,y);sound.tap();return r;}
function feedAt(x,y){if(clockAdjusting)return null;if(!scene)return null;
  if(!androidHost){
    // Windows/网页：当前选中的技能生效（投喂 / 撩拨 / 落花），桌面壁纸点击与交互窗口点击走同一入口。
    if(desktopSkill==='petal')return petalAt(x,y);
    if(desktopSkill==='disturb')return disturbAt(x,y);
  } else {
    // 安卓三态：撩拨 → 生态反应；落花 → 原位花瓣；投喂 → 落食（鱼食过密由调用方兜底涟漪）。
    const am=normalizeInteract(interact);
    if(am==='disturb')return disturbAt(x,y);
    if(am==='petal')return petalAt(x,y);
  }
  scene.startle(x,y);scene.drop(x,y,7*scene.scale,.5);const before=simulation.food.length;if(simulation.feed(x,y)){for(const p of simulation.food.slice(before))scene.drop(p.x,p.y,3*scene.scale,.22);if(daily.date!==dayKey())daily={date:dayKey(),count:0};daily.count++;updateMeta();scheduleSave();if(sound.active)sound.plop();}else toast('鱼食还没吃完，让小鱼慢慢享用吧');}
// 1.3.6 位置感应撩拨（桌面/网页；1.3.7 更名为「撩拨」并并入夜间有月时点月捞月）：scene.disturbAt 按触点命中、半径衰减；不弹提示、不加计数。
function disturbAt(x,y){if(!scene)return null;const r=scene.disturbAt(x,y);sound.tap();return r;}
// 互动方式的 UI 同步：桌面端为「投喂↔撩拨」单按钮切换 + 独立「落花」技能；安卓为三态单按钮循环（投喂/撩拨/落花）。
function syncInteractUI(){
  if(androidHost)feedMode=interact==='feed';else feedMode=desktopSkill==='feed';
  const v=desktopSkillView(desktopSkill,toggleSkill);
  const btn=$('#feed-button');
  if(btn){
    if(androidHost){
      const av=androidInteractView(interact);
      const label=$('#feed-label'),ic=$('#feed-icon');
      if(label)label.textContent=av.name;
      if(ic){ic.dataset.icon=av.iconId;ic.innerHTML=icon(av.iconId);}
      btn.classList.add('active');btn.setAttribute('aria-pressed','true');
      btn.setAttribute('aria-label',av.aria);btn.title=av.aria;
      btn.querySelectorAll('.interact-dots i').forEach((d,i)=>d.classList.toggle('on',INTERACT_MODES[i]===av.mode));
    }
    else{
      const label=$('#feed-label'),ic=$('#feed-icon');
      if(label)label.textContent=v.name;
      if(ic&&ic.dataset.icon!==v.iconId){ic.dataset.icon=v.iconId;ic.innerHTML=icon(v.iconId);}
      btn.classList.toggle('active',v.active);btn.setAttribute('aria-pressed',String(v.active));
      btn.setAttribute('aria-label',v.aria);btn.title=v.aria;
    }
  }
  const hint=$('#pond-hint');
  if(hint)hint.textContent=androidHost?interactHintText(interact):v.hint;
  const pb=$('#petal-button');
  if(pb&&!androidHost){pb.classList.toggle('active',v.petal);pb.setAttribute('aria-pressed',String(v.petal));pb.setAttribute('aria-label',v.petalAria);pb.title=v.petalAria;}
  document.querySelectorAll('[data-interact]').forEach(b=>{const on=androidHost&&b.dataset.interact===interact;b.classList.toggle('selected',on);b.setAttribute('aria-checked',String(on));b.setAttribute('aria-pressed',String(on));});
  syncPondCursor();
}
// 设置互动方式（仅安卓）：写存档顶层 interact，persist 后经 localStorage/__pondSync 同步到桌面壁纸页（rev 随 editSignature 变化而更新）。
function setInteract(mode){if(!androidHost)return;const next=normalizeInteract(mode);const changed=interact!==next;interact=next;syncInteractUI();if(changed)persist();}
// 轻触感反馈：Web 侧 navigator.vibrate 兜底；原生层经 PondHost.haptic 走系统触感（尊重系统触感开关，KEY_TAP 轻震，不滥用）。
function androidHaptic(){if(!androidHost)return;try{if(navigator.vibrate)navigator.vibrate(8);}catch{}try{if(window.PondHost&&PondHost.haptic)PondHost.haptic();}catch{}}
// 底栏按钮：安卓单按钮三态循环（投喂→撩拨→落花→投喂）并轻触感；桌面/网页单按钮切换投喂↔撩拨并同步文字/图标/提示。
$('#feed-button').addEventListener('click',()=>{
  if(androidHost){setInteract(nextInteractMode(interact));androidHaptic();const av=androidInteractView(interact);toast(`互动方式：${av.name} · ${av.desc}`);}
  else{const next=nextDesktopSkill(desktopSkill,toggleSkill,'toggle');desktopSkill=next.skill;toggleSkill=next.toggle;syncInteractUI();persist();}
});
// 1.3.8 落花：独立技能；选中后在池塘任意位置点击，在点击点周围俯视原位呈现 3–6 片花瓣并贴水面轻漂（再点按钮切回投喂/撩拨）。
// 与壁纸宿主窗口共享同一份存档/__pondSync 广播：互动窗口切换后壁纸页立即同步当前技能并在壁纸自己的画布上落花。
$('#petal-button')?.addEventListener('click',()=>{if(androidHost||clockAdjusting||!scene)return;const next=nextDesktopSkill(desktopSkill,toggleSkill,'petal');desktopSkill=next.skill;toggleSkill=next.toggle;syncInteractUI();persist();});
syncInteractUI();
// 应用手动选择的池塘底图：更新 CSS 背景（2D 降级路径）并在 WebGL 路径重新上传纹理。
function applyBackground(animate){
  const bg=BACKGROUNDS.find(b=>b.id===settings.background)||BACKGROUNDS[0];
  const bed=$('.pond-bed'), canvasEl=$('#world');
  const swap=()=>{if(bed)bed.style.backgroundImage=`url('${bg.src}')`;if(renderer&&renderer.kind==='webgl2'){const img=new Image();img.onload=()=>{if(renderer&&renderer.setBedImage)renderer.setBedImage(img);};img.src=bg.src;}};
  if(!animate||!bed){swap();return;}
  // 换季不硬切：先压暗再换图，回升时新图已经在了。
  const els=[bed,canvasEl].filter(Boolean);
  els.forEach(el=>{el.style.transition='filter .34s ease';el.style.filter='brightness(.28)';});
  setTimeout(()=>{swap();setTimeout(()=>{els.forEach(el=>{el.style.filter='';});setTimeout(()=>els.forEach(el=>{el.style.transition='';}),400);},70);},340);
}
// ---- 此刻此地 ----
function nowLocal(){const offset=Number.isFinite(settings.nowOffset)?settings.nowOffset:-new Date().getTimezoneOffset()*60;return new Date(Date.now()+offset*1000);}
function nowSummary(){const local=nowLocal(),place=settings.location?.name||'未选城市',temp=weatherData&&Number.isFinite(weatherData.temperature_2m)?`${Math.round(weatherData.temperature_2m)}°C`:'';return `${PondNow.dateOf(local)} · ${PondNow.clockOf(local)} · ${place}${temp?' · '+temp:''}`;}
function nowSettingText(){const season=PondNow.SEASON_NAMES[settings.background]||'春',weatherLabels={sunny:'晴空',cloudy:'多云',rain:'下雨',snow:'落雪'};const phase=settings.night?`夜 · ${PondScene.MOON_LABELS[settings.moonPhase]||'满月'}`:`昼 · ${(DAY_LABELS.find(([v])=>v===settings.dayPhase)||['noon','晌午'])[1]}`;return `${season} · ${phase} · ${weatherLabels[settings.weather]||'晴空'}`;}
// 只在真正变化时才动手，避免每分钟重排一次画面。
function applyNow(){if(!settings.followNow)return false;const local=nowLocal(),moon=PondNow.moonPhaseOf(Date.now()),sun=settings.nowSun||null,{night,phase}=PondNow.phaseOf(PondNow.minutesOf(local),sun?.sunrise,sun?.sunset);
  // 季节按城市气候带（热带全年盛夏、寒温带冬季拉长、南半球翻转）；实测气温 ≥18°C 时暖冬不出冬景。
  let season=PondNow.seasonFor(local,settings.location?.latitude);
  if(season==='winter'&&weatherData&&Number.isFinite(weatherData.temperature_2m)&&weatherData.temperature_2m>=18)season='autumn';
  let changed=false;if(settings.background!==season){settings.background=season;applyBackground(true);changed=true;}if(settings.night!==night){const wasNight=settings.night;settings.night=night;settings.nightEco=nextNightEco(wasNight,night,settings.nightEco);slowTone();resize();changed=true;}if(!night&&phase&&settings.dayPhase!==phase){settings.dayPhase=phase;slowTone();changed=true;}if(settings.moonPhase!==moon){settings.moonPhase=moon;changed=true;}
    if(changed){applyWeather();pickVerse(false);persist();renderDailyQuote();if(activePanel==='weather')renderWeather();}return changed;}
function stopFollowing(silent){if(!settings.followNow&&!settings.autoWeather)return;settings.followNow=false;settings.autoWeather=false;weatherRequest++;if(!silent)toast('已切换为手动四时');}
// 定位只当加分项：拿不到就留在手填城市，绝不挡住「此刻此地」。
async function locateNow(){if(!navigator.geolocation)return false;return await new Promise(resolve=>{let done=false;const finish=ok=>{if(done)return;done=true;resolve(ok);};const timer=setTimeout(()=>finish(false),9000);navigator.geolocation.getCurrentPosition(p=>{clearTimeout(timer);settings.location={name:'当前位置',latitude:clamp(p.coords.latitude,-90,90),longitude:clamp(p.coords.longitude,-180,180),geo:true};finish(true);},()=>{clearTimeout(timer);finish(false);},{enableHighAccuracy:false,timeout:8000,maximumAge:600000});});}
// 当前应景情境：夜间优先 night，否则取天气；另加当前季节背景。
function verseContext(){
  const tags=[];
  if(settings.night)tags.push('night');else tags.push(settings.weather);
  if(settings.background!=='default')tags.push(settings.background);
  return tags;
}
// manual=true 时点击诗句：从全库随机；否则在应景+通用句中随机，且避开当前句。
function pickVerse(manual){
  const context=verseContext();
  let pool=VERSES.map((_,i)=>i).filter(i=>manual||!VERSES[i].tags.length||VERSES[i].tags.some(t=>context.includes(t)));
  if(pool.length<=1)pool=VERSES.map((_,i)=>i);
  let choices=pool.filter(i=>i!==verseIndex);
  if(!choices.length)choices=pool;
  verseIndex=choices[Math.floor(Math.random()*choices.length)];
  renderVerse();
}
function renderVerse(){
  const v=VERSES[verseIndex],box=$('#verse');
  if(!v)return;
  const spans=box.querySelectorAll('span');
  spans[0].textContent=v.a;spans[1].textContent=v.b;
  box.classList.toggle('long',v.a.length>5);
  box.classList.remove('show');void box.offsetWidth;box.classList.add('show');
}
$('#verse').addEventListener('click',()=>pickVerse(true));
$('#verse').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pickVerse(true);}});
function renderDailyQuote(animate){
  const day=PondNow.dateKey(nowLocal());
  if(day!==dailyQuoteDay){dailyQuoteDay=day;dailyQuoteOffset=0;}
  const quote=PondNow.dailyQuoteAt(nowLocal(),dailyQuoteOffset);
  const text=$('#daily-quote-text');
  if(text)text.textContent=`今日 · ${quote.text}`;
  if(animate){const box=$('#daily-quote');if(box){box.classList.remove('flip');void box.offsetWidth;box.classList.add('flip');}}
}
function nextDailyQuote(){
  const day=PondNow.dateKey(nowLocal());
  if(day!==dailyQuoteDay){dailyQuoteDay=day;dailyQuoteOffset=0;}
  dailyQuoteOffset+=1;
  renderDailyQuote(true);
}
$('#daily-quote')?.addEventListener('click',nextDailyQuote);
$('#daily-quote')?.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();nextDailyQuote();}});
function applyWeather(){document.body.classList.remove('sunny','cloudy','rain','snow','night');document.body.classList.add(settings.weather);document.body.classList.toggle('night',settings.night);$('#weather-symbol').innerHTML=icon(settings.night?'moon':'sun');$('#temperature').textContent=settings.autoWeather&&weatherData?`${Math.round(weatherData.temperature_2m)}°C`:'';$('#weather-location').textContent=settings.autoWeather&&settings.location?settings.location.name:'池畔时光';renderSolarTerm();$('#weather-note').textContent=moodLine();sound.configure(settings);renderWeatherFloat();syncSoundUi();}
// 右上角卡片：原顶部天气卡的全部信息都在此；显隐只由开关控制，天气数据由 applyWeather 填充、时钟由 clockTick 驱动。
function renderWeatherFloat(){const el=$('#weather-float');if(!el)return;el.hidden=!settings.weatherFloat;}
// 读取 --safe-* 刘海/手势条 inset（安卓 WebView 通常为 0，保留兼容注入）。
function clockInsets(){
  try{
    const cs=getComputedStyle(document.documentElement);
    const num=n=>{const v=parseFloat(cs.getPropertyValue(n));return Number.isFinite(v)?v:0;};
    return {safeTop:num('--safe-top'),safeBottom:num('--safe-bottom'),safeLeft:num('--safe-left'),safeRight:num('--safe-right')};
  }catch{return {safeTop:0,safeBottom:0,safeLeft:0,safeRight:0};}
}
// 读取原生注入的真实挖孔矩形（--cutout-count 与 --cutout-i-x/y/w/h，CSS px、相对视口左上角）。
// 无头模拟也走同一组变量；非安卓/未注入时 count 缺失或为 0，返回空数组 → 避让 no-op，行为与旧版完全一致。
function clockCutouts(){
  try{
    const cs=getComputedStyle(document.documentElement);
    const n=parseInt(cs.getPropertyValue('--cutout-count'),10);
    if(!Number.isFinite(n)||n<=0)return [];
    const num=k=>{const v=parseFloat(cs.getPropertyValue(k));return Number.isFinite(v)?v:0;};
    const out=[];
    for(let i=0;i<n;i++){
      const x=num('--cutout-'+i+'-x'),y=num('--cutout-'+i+'-y'),w=num('--cutout-'+i+'-w'),h=num('--cutout-'+i+'-h');
      if(w>0&&h>0)out.push({x,y,w,h});
    }
    return out;
  }catch{return [];}
}
// 真实卡片的几何（卡片已挂载后才有 offsetWidth/Height）。
function clockGeom(wallpaper){
  const card=$('#android-time-card');
  const insets=clockInsets();
  const vw=innerWidth,vh=innerHeight;
  const rect=androidSafeRect(vw,vh,!!wallpaper,insets);
  return {vw,vh,cardW:card?card.offsetWidth:0,cardH:card?card.offsetHeight:0,wallpaper:!!wallpaper,insets,rect,cutouts:clockCutouts()};
}
// 把真实卡片/投喂提示语的实测高度回写为 CSS 变量，供底部信息行（提示语 margin、统计行 bottom）上移 calc 使用。
// 调整模式提示语 display:none 时高度为 0，保留上一次有效值（h>0 才覆盖），避免 calc 塌缩。
function syncAndroidBottomVars(){
  if(!androidHost)return;
  const root=document.body;
  const card=$('#android-time-card'),hint=$('#pond-hint');
  if(card){const ch=card.getBoundingClientRect().height;if(ch>0)root.style.setProperty('--card-h',ch.toFixed(2)+'px');}
  if(hint){const hh=hint.getBoundingClientRect().height;if(hh>0)root.style.setProperty('--hint-h',hh.toFixed(2)+'px');}
}
// 自定义卡片若与投喂提示语/统计行在视口内相交（退出调整后信息行重新显示），加 .android-info-yield 让信息行让位，
// 保证任何已保存位置都不出现卡片压字；内置默认位由 CSS 推导保证不重叠，不会触发。
function syncAndroidInfoYield(){
  if(!androidHost||wallpaperMode)return;
  const card=$('#android-time-card');if(!card)return;
  const cr=card.getBoundingClientRect();if(cr.width===0||cr.height===0)return;
  let overlap=false;
  for(const sel of ['.bottom-ui>.pond-hint','.pond-meta']){
    const el=document.querySelector(sel);if(!el)continue;
    const r=el.getBoundingClientRect();if(r.width===0||r.height===0)continue; // display:none（调整模式/壁纸）跳过
    const ox=Math.min(cr.right,r.right)-Math.max(cr.left,r.left);
    const oy=Math.min(cr.bottom,r.bottom)-Math.max(cr.top,r.top);
    if(ox>0.5&&oy>0.5){overlap=true;break;}
  }
  document.body.classList.toggle('android-info-yield',overlap);
}
// 按 settings.clockLayout 定位真实卡片：内置默认走 CSS 底中规则（清空内联），自定义走归一化内联坐标。
// 初始化、拖动保存、设/恢复默认、App↔壁纸同步后都走这里。
function applyClockLayout(){
  if(!androidHost)return;
  const card=$('#android-time-card');if(!card)return;
  const g=clockGeom(wallpaperMode);
  const eff=effectiveClockCenter(settings.clockLayout,g);
  if(eff.source==='builtin'){
    card.style.left='';card.style.top='';card.style.bottom='';card.style.transform='';
  }else{
    card.style.bottom='auto';
    card.style.left=(eff.x*100)+'%';
    card.style.top=(eff.y*100)+'%';
    card.style.transform='translate(-50%,-50%)';
  }
  // 先回写 --card-h/--hint-h（触发信息行按新 calc 重排），再做重叠检测，顺序不可颠倒。
  syncAndroidBottomVars();
  syncAndroidInfoYield();
  updateClockEditorState();
}
// ===== 安卓「池塘画面内」时间位置调整模式（仅 App；Windows/网页/PWA/壁纸均不进入）=====
// clockEditor 已在文件前部（安卓挂载块之前）声明，避免顶层首次 applyClockLayout 撞 TDZ。
// 进入调整模式：关闭设置面板 -> 真实时间卡可直接拖动 -> 底部 dock 换成「恢复默认/设为默认/完成」操作条；
// 期间 clockAdjusting=true 屏蔽池塘投喂（feedAt/pondTap 提前返回），CSS 隐藏 dock 与投喂提示。
// 吸附/钳制/归一化/默认兜底等纯函数复用上方区块，不在此重写。
function clockAdjustGeom(){
  const card=$('#android-time-card');
  const insets=clockInsets();
  const vw=innerWidth,vh=innerHeight;
  // App 内调整：底部让给操作条（与网页 dock 同高，appDockClear），顶部安全矩形让给刘海/状态栏；真实挖孔由 avoidCutouts 额外精确避让。
  const rect=androidSafeRect(vw,vh,false,insets);
  return {vw,vh,cardW:card?card.offsetWidth:0,cardH:card?card.offsetHeight:0,wallpaper:false,insets,rect,cutouts:clockCutouts()};
}
function positionClockCardAt(nx,ny){
  const card=$('#android-time-card');if(!card)return;
  card.style.bottom='auto';
  card.style.left=(nx*100)+'%';
  card.style.top=(ny*100)+'%';
  card.style.transform='translate(-50%,-50%)';
}
function enterClockAdjust(){
  if(!androidHost||wallpaperMode)return;
  const card=$('#android-time-card'),bar=$('#clock-adjust-bar');
  if(!card||!bar||clockAdjusting)return;
  if(dialog.open)dialog.close();
  clockAdjusting=true;
  document.body.classList.add('clock-adjusting');
  const ed={active:true,dragging:false,pointerId:null,grabDX:0,grabDY:0,draft:null,
    lpTimer:0,lpFired:false,hintTimer:0,card,bar,
    stateLabel:$('#clock-layout-state'),setBtn:$('#clock-set-default'),
    restoreBtn:$('#clock-restore-default'),doneBtn:$('#clock-done')};
  clockEditor=ed;
  applyClockLayout();
  updateClockEditorState();
  flashClockHint('拖动时间卡片调整位置');
}
function exitClockAdjust(){
  if(!clockAdjusting)return;
  if(clockEditor){clearTimeout(clockEditor.lpTimer);clearTimeout(clockEditor.hintTimer);}
  clockAdjusting=false;
  document.body.classList.remove('clock-adjusting');
  if(clockEditor){clockEditor.active=false;clockEditor.dragging=false;}
  clockEditor=null;
  applyClockLayout();
  persist();
}
function onClockCardDown(e){
  const ed=clockEditor;if(!ed||!ed.active)return;
  e.preventDefault();e.stopPropagation();
  const card=ed.card;
  try{card.setPointerCapture(e.pointerId);}catch{}
  ed.dragging=true;ed.pointerId=e.pointerId;
  const r=card.getBoundingClientRect();
  ed.grabDX=e.clientX-(r.left+r.width/2);
  ed.grabDY=e.clientY-(r.top+r.height/2);
  const g=clockAdjustGeom();
  const cx=(r.left+r.width/2)/innerWidth,cy=(r.top+r.height/2)/innerHeight;
  ed.draft=clampClockCenter(cx,cy,g.vw,g.vh,g.cardW,g.cardH,g.rect);
  positionClockCardAt(ed.draft.x,ed.draft.y);
}
function onClockCardMove(e){
  const ed=clockEditor;if(!ed||!ed.active||!ed.dragging)return;
  e.preventDefault();
  const g=clockAdjustGeom();
  const nx=(e.clientX-ed.grabDX)/innerWidth;
  const ny=(e.clientY-ed.grabDY)/innerHeight;
  ed.draft=clampClockCenter(nx,ny,g.vw,g.vh,g.cardW,g.cardH,g.rect);
  positionClockCardAt(ed.draft.x,ed.draft.y);
}
function onClockCardUp(e){
  const ed=clockEditor;if(!ed||!ed.active||!ed.dragging)return;
  e.preventDefault();
  ed.dragging=false;
  try{ed.card.releasePointerCapture(e.pointerId);}catch{}
  const g=clockAdjustGeom();
  const n=ed.draft||{x:.5,y:.5};
  const cands=clockSnapCandidates(g.vw,g.vh,g.cardW,g.cardH,g.rect);
  const snapped=snapClockCenter(n.x,n.y,g.vw,g.vh,cands,ANDROID_CLOCK_SAFE.snapPx);
  settings.clockLayout=normalizeClockLayout(settings.clockLayout);
  settings.clockLayout.position={x:snapped.x,y:snapped.y};
  ed.draft=null;
  applyClockLayout();persist();updateClockEditorState();
}
function onClockRestore(){
  const ed=clockEditor;if(!ed||!ed.active)return;
  settings.clockLayout=restorePosition(settings.clockLayout);
  applyClockLayout();persist();updateClockEditorState();
  flashClockHint(settings.clockLayout.defaultPos?'已恢复到你的默认位置':'已恢复内置默认（Dock 正上方）');
}
function setClockDefault(){
  const ed=clockEditor;if(!ed||!ed.active)return;
  const g=clockAdjustGeom();
  const cur=ed.draft||effectiveClockCenter(settings.clockLayout,g);
  settings.clockLayout=setDefaultPos(settings.clockLayout,{x:cur.x,y:cur.y});
  applyClockLayout();persist();updateClockEditorState();
  flashClockHint('已设为默认');
}
function clearClockDefault(){
  const ed=clockEditor;if(!ed||!ed.active)return;
  settings.clockLayout=clearDefaultPos();
  applyClockLayout();persist();updateClockEditorState();
  flashClockHint('已恢复内置默认（Dock 正上方）');
}
function flashClockHint(msg){
  const ed=clockEditor;if(!ed||!ed.stateLabel)return;
  const el=ed.stateLabel;
  el.textContent=msg;el.classList.add('flash');
  clearTimeout(ed.hintTimer);
  ed.hintTimer=setTimeout(()=>{el.classList.remove('flash');el.textContent='';},1500);
}
function updateClockEditorState(){
  const ed=clockEditor;if(!ed)return;
  const L=settings.clockLayout||defaultClockLayout();
  const hasDefault=isFinitePoint(L.defaultPos);
  if(ed.setBtn){
    ed.setBtn.setAttribute('aria-pressed',hasDefault?'true':'false');
    ed.setBtn.classList.toggle('is-default',hasDefault);
  }
}
function initClockAdjust(){
  if(!androidHost)return;
  const card=$('#android-time-card');
  const bar=$('#clock-adjust-bar');
  if(!card||!bar)return;
  // 卡片仅在调整模式下由 CSS 放开 pointer-events，平时不拦截池塘点击；这里绑定拖动。
  card.addEventListener('pointerdown',onClockCardDown);
  card.addEventListener('pointermove',onClockCardMove);
  card.addEventListener('pointerup',onClockCardUp);
  card.addEventListener('pointercancel',onClockCardUp);
  $('#clock-restore-default')?.addEventListener('click',onClockRestore);
  const setBtn=$('#clock-set-default');
  setBtn?.addEventListener('pointerdown',()=>{
    const ed=clockEditor;if(!ed||!ed.active)return;
    ed.lpFired=false;
    ed.lpTimer=setTimeout(()=>{ed.lpFired=true;clearClockDefault();},550);
  });
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>setBtn?.addEventListener(ev,()=>{if(clockEditor)clearTimeout(clockEditor.lpTimer);}));
  setBtn?.addEventListener('click',e=>{
    const ed=clockEditor;if(!ed||!ed.active)return;
    if(ed.lpFired){e.preventDefault();e.stopPropagation();ed.lpFired=false;return;}
    setClockDefault();
  });
  $('#clock-done')?.addEventListener('click',exitClockAdjust);
  // 设置面板里的「调整位置」按钮每次渲染重建，用事件委托。
  document.addEventListener('click',e=>{
    const b=e.target&&e.target.closest&&e.target.closest('#clock-adjust-open');
    if(b)enterClockAdjust();
  });
}
initClockAdjust();

function rainLabel(){return settings.rainAmount<.34?'小雨':settings.rainAmount<.67?'中雨':'大雨';}
function snowLabel(){return settings.snowAmount<.34?'小雪':settings.snowAmount<.67?'中雪':'大雪';}
function lunarDay(n){const names=['初一','初二','初三','初四','初五','初六','初七','初八','初九','初十','十一','十二','十三','十四','十五','十六','十七','十八','十九','二十','廿一','廿二','廿三','廿四','廿五','廿六','廿七','廿八','廿九','三十'];return names[n-1]||'';}
function lunarText(date){try{const parts=new Intl.DateTimeFormat('zh-CN-u-ca-chinese',{month:'long',day:'numeric'}).formatToParts(date);const month=(parts.find(p=>p.type==='month')||{}).value||'';const day=Number((parts.find(p=>p.type==='day')||{}).value);return month?`农历${month}${lunarDay(day)}`:'';}catch{return '';}}
function moodLine(){
  // 注脚只留一句：五言或七言单句，连标点不超过 10 字。
  if(settings.night){
    if(settings.weather==='rain')return '夜雨敲荷，一池清响';
    if(settings.weather==='snow')return '雪落无声';
    if(settings.weather==='cloudy')return settings.moonPhase==='none'?'云影过池，星子落水':'云破月来花弄影';
    return settings.moonPhase==='none'?'满船清梦压星河':'明月松间照';
  }
  const lines={sunny:'水光潋滟晴方好',cloudy:'闲云潭影日悠悠',rain:'细雨鱼儿出',snow:'晚来天欲雪'};
  return lines[settings.weather]||lines.sunny;
}
// 时钟：只在「分钟」或「跨天」变化时才动 DOM；日期与农历按天缓存，不再每秒重算。
const clockDigits=[...document.querySelectorAll('#clock .fc-d')];
let clockMinute='',clockDay='';
function setClockDigits(hh,mm,animate){
  const next=[hh[0],hh[1],mm[0],mm[1]];
  next.forEach((ch,i)=>{
    const el=clockDigits[i];if(!el)return;
    if(!animate||el.textContent===ch||document.body.classList.contains('reduced-motion')){el.textContent=ch;return;}
    el.classList.remove('fc-flip');void el.offsetWidth;el.classList.add('fc-flip');
    setTimeout(()=>{el.textContent=ch;},145);          // 翻到 90°（字形侧立）时才换字，看不出接缝
    setTimeout(()=>el.classList.remove('fc-flip'),360); // 按固定时长收尾，不依赖 animationend
  });
}
function clockTick(){
  const now=new Date();
  const hh=String(now.getHours()).padStart(2,'0'),mm=String(now.getMinutes()).padStart(2,'0');
  const day=`${now.getFullYear()}-${now.getMonth()+1}-${now.getDate()}`,minute=`${hh}:${mm}`;
  if(minute===clockMinute)return;                      // 同一分钟内什么都不做
  setClockDigits(hh,mm,Boolean(clockMinute));           // 首帧直接落字，之后才翻
  clockMinute=minute;
  $('#clock').dateTime=now.toISOString();
  if(day!==clockDay){
    clockDay=day;
    $('#calendar').textContent=now.toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});
    $('#lunar').textContent=lunarText(now);
    updateMeta();                                       // 跨天顺带清「今日投喂」
    renderDailyQuote();                                 // 每日寄语跨天重置
    renderSolarTerm();                                  // 节气跨天（含节气当天）同步
  }
}
// 池面此刻的「模拟四时」：季节、昼夜/月相、天象，不含真实日期时间。
// 节气只在当天亮相（完整卡）、前一天给预告，其余日子隐藏；四个季节与昼夜仍由气候带和时段决定。
function renderSolarTerm(){
  const local=nowLocal(),{mode,term,next}=PondNow.termDisplay(local);
  document.body.classList.toggle('term-day',mode==='term');
  const top=$('#solar-term');
  if(top){
    top.hidden=mode==='none';
    if(mode==='term'){top.textContent=`${term.name} · ${term.copy}`;top.title=`今日${term.name}`;}
    if(mode==='eve'){top.textContent=`明日 · ${next.name}`;top.title=`明日进入${next.name}`;}
  }
  const box=$('#solar-panel');if(!box)return;
  const head=$('#solar-head');
  box.hidden=mode==='none';if(head)head.hidden=mode==='none';
  if(mode==='none'){box.innerHTML='';return;}
  box.innerHTML=mode==='term'
    ?`<div class="solar-card"><div class="solar-head"><strong>${term.name}</strong><span>今日</span></div><p>${term.copy}</p><small>${term.m}月${term.d}日 · 下一节气 ${next.name} · ${next.m}月${next.d}日 · ${next.daysAway} 天后</small></div>`
    :`<div class="solar-card"><div class="solar-head"><strong>${next.name}</strong><span>明日</span></div><p>${next.copy}</p><small>${next.m}月${next.d}日 · 明天进入${next.name}</small></div>`;
}
function tickClockAligned(){clockTick();setTimeout(tickClockAligned,1012-(Date.now()%1000));}   // 每次重新对齐到整秒，长时间挂机不漂
tickClockAligned();
// 首次 clockTick 才把 #calendar/#lunar 文本填进卡片（挂载块建卡时它们还是空的），卡高此刻才稳定；
// 立即按最终卡高重算一次位置，避免首帧用偏小卡高钳制导致贴顶位差 1~2px（load/300ms 还会再校准字体/资源）。
if(androidHost)applyClockLayout();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)clockTick();});applyWeather();renderDailyQuote();
const dialog=$('#panel');
document.querySelectorAll('[data-panel]').forEach(b=>b.addEventListener('click',()=>openPanel(b.dataset.panel)));
$('.close-panel').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
dialog.addEventListener('close',()=>{activePanel='';previewCanvas=null;previewFish=null;citySearchController?.abort();});
dialog.addEventListener('close',()=>{dialog.scrollTop=0;const c=$('#panel-content');if(c)c.scrollTop=0;});
// 关闭后重开必须回到顶部：closed dialog 为 display:none，scrollTop 赋值会被丢弃，需在 showModal 之后的帧与短延时各兜底一次，避免 WebView 恢复上次滚动位置。
function openPanel(type){activePanel=type;previewCanvas=null;previewFish=null;const names={fish:['锦鲤','MEET YOUR LITTLE FRIENDS'],weather:['四时','FOUR SEASONS, ONE POND'],settings:['池塘设置','MAKE YOURSELF AT HOME']};$('#panel-title').textContent=names[type][0];$('#panel-eyebrow').textContent=names[type][1];({fish:renderFish,weather:renderWeather,settings:renderSettings})[type]();dialog.scrollTop=0;if(!dialog.open)dialog.showModal();dialog.scrollTop=0;const pc=$('#panel-content');if(pc)pc.scrollTop=0;requestAnimationFrame(()=>{dialog.scrollTop=0;if(pc)pc.scrollTop=0;});setTimeout(()=>{dialog.scrollTop=0;if(pc)pc.scrollTop=0;},80);}
function thumbnail(f,width=120,height=60){const c=document.createElement('canvas');c.width=width*2;c.height=height*2;c.style.width=`${width}px`;c.style.height=`${height}px`;const context=c.getContext('2d');context.scale(2,2);const s=Math.min(f.size*.95,width*.86/96);PondScene.drawKoi2D(context,{...f,phase:1},fishCanvas(f),sprites,width*.5+12*s,height*.5-1.4*s,-.12,s,.35);return c;}
function renderFish(){const content=$('#panel-content');content.innerHTML=`<p class="description">为你的池塘添一尾锦鲤。新鱼以苗期入水，连着喂它 ${GROW_DAYS} 天就会长大；池塘满了会先在岸边排队。</p><div class="fish-preview"><canvas id="preview" width="880" height="290" aria-label="锦鲤外观预览"></canvas><span class="preview-label">一鱼一色 · 各有欢喜</span></div><div class="form-row"><label>锦鲤花色</label><div class="palette">${PALETTES.map((p,i)=>`<button type="button" class="swatch ${i===0?'selected':''}" style="background:${p.spot}" data-palette="${i}" aria-label="${p.name}" aria-pressed="${i===0}"></button>`).join('')}</div><span id="palette-name" class="small-note">红白</span></div><div class="form-row"><label for="fish-size">锦鲤大小</label><input id="fish-size" type="range" min="0.45" max="1.5" step="0.05" value="0.9"/><button id="new-pattern" class="edit-fish">换个花纹 ↻</button></div><div class="form-row paint-tools"><label>手绘花纹</label><span class="small-note">在鱼身上按住拖动就能画</span><span id="paint-count" class="small-note">0 笔</span><input id="paint-color" type="color" value="#bc5036" aria-label="画笔颜色"/><button id="clear-paint" type="button" class="edit-fish">清除</button></div><form id="add-fish-form"><div class="form-row"><label for="fish-name">给它起名</label><input id="fish-name" type="text" maxlength="12" placeholder="例如：小满、如意、听雨" autocomplete="off"/></div><div class="form-actions"><span class="small-note">画好、起名，一按就下水 · 苗期 ${GROW_DAYS} 天成年</span><button class="primary" type="submit">画好了，放入池塘 ＋</button></div></form><h3>我的小伙伴 <span id="collection-count" class="small-note"></span></h3><div class="fish-grid" id="fish-grid"></div><div id="fish-queue"></div><h3>食量榜 <span id="ranking-total" class="small-note"></span></h3><div class="ranking-list compact" id="ranking-list"></div>`;
  previewFish={...createFish(0),palette:0,angle:0,size:.9,marks:[],painting:true};previewCanvas=$('#preview');previewCanvas.style.cursor='crosshair';
  content.querySelectorAll('[data-palette]').forEach(b=>b.addEventListener('click',()=>{previewFish.palette=Number(b.dataset.palette);content.querySelectorAll('[data-palette]').forEach(s=>{s.classList.toggle('selected',s===b);s.setAttribute('aria-pressed',s===b);});$('#palette-name').textContent=PALETTES[previewFish.palette].name;}));
  let painting=false,painted=-1;
  $('#clear-paint').addEventListener('click',()=>{previewFish.marks=[];painted=-1;});
  function brush(e){if(!previewFish?.painting||!painting)return;const box=previewCanvas.getBoundingClientRect(),scale=previewFish.size*PREVIEW_K;const x=((e.clientX-box.left)*previewCanvas.width/box.width-previewCanvas.width*.53)/scale,y=((e.clientY-box.top)*previewCanvas.height/box.height-previewCanvas.height*.5)/scale;if(x < -32 || x > 32 || Math.abs(y)>12)return;const mark={x,y,r:3,color:$('#paint-color').value};if(previewFish.marks.length<400)previewFish.marks.push(mark);if(previewFish.marks.length!==painted){painted=previewFish.marks.length;const c=$('#paint-count');if(c)c.textContent=`${painted} 笔`;}}
  previewCanvas.addEventListener('pointerdown',e=>{painting=true;previewCanvas.setPointerCapture(e.pointerId);brush(e);});previewCanvas.addEventListener('pointermove',brush);previewCanvas.addEventListener('pointerup',()=>painting=false);previewCanvas.addEventListener('pointercancel',()=>painting=false);
  $('#fish-size').addEventListener('input',e=>previewFish.size=Number(e.target.value));$('#new-pattern').addEventListener('click',()=>previewFish.seed=Math.floor(Math.random()*100000));
  $('#add-fish-form').addEventListener('submit',e=>{e.preventDefault();const spec={palette:previewFish.palette,adultSize:previewFish.size,seed:previewFish.seed,marks:previewFish.marks.map(m=>({...m})),name:$('#fish-name').value.trim().slice(0,12)};const fry=makeFry(spec);let queued=false,stored=false;if(simulation.fish.length<POND_CAP){enterPond(fry);stored=true;}else if(queue.length<QUEUE_CAP){queue.push({name:fry.name,palette:fry.palette,adultSize:fry.adultSize,seed:fry.seed,marks:fry.marks.map(m=>({...m}))});queued=true;stored=true;}if(!stored)return toast('池塘和岸边都满了，先放生一尾再来接新朋友');$('#fish-name').value='';updateMeta();persist();dialog.close();toast(queued?`池塘已满，「${fry.name}」在岸边排队，放生一尾就游进来`:`「${fry.name}」以苗期入水，连着喂它 ${GROW_DAYS} 天就长大了`);});renderCollection();$('#fish-name')?.focus();}
function renderCollection(){$('#collection-count').textContent=`· ${simulation.fish.length} / ${POND_CAP} 尾`;const grid=$('#fish-grid');grid.replaceChildren();for(const f of simulation.fish){const tile=document.createElement('div');tile.className='fish-tile';const thumb=document.createElement('div');thumb.className='fish-thumb';thumb.append(thumbnail(f));const foot=document.createElement('div');foot.className='fish-tile-foot';const name=document.createElement('span');name.textContent=f.name;const edit=document.createElement('button');edit.className='edit-fish';edit.textContent='改名';edit.setAttribute('aria-label',`给${f.name}改名`);edit.addEventListener('click',()=>{const input=document.createElement('input');input.type='text';input.value=f.name;input.maxLength=12;input.setAttribute('aria-label','锦鲤新名字');input.style.cssText='padding:5px;min-width:0;font-size:10px';name.replaceWith(input);edit.textContent='保存';edit.setAttribute('aria-label',`保存${f.name}的新名字`);let done=false;const commit=()=>{if(done)return;done=true;f.name=input.value.trim().slice(0,12)||f.name;persist();renderCollection();toast('名字已保存');};edit.onclick=commit;input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();commit();}if(e.key==='Escape'){e.stopPropagation();renderCollection();}});input.focus();input.select();},{once:true});const release=document.createElement('button');release.className='edit-fish release-fish';release.textContent='放生';release.setAttribute('aria-label',`放生${f.name}`);let armed=0;release.addEventListener('click',()=>{if(simulation.fish.length<=1)return toast('池塘里至少留一尾锦鲤');if(!armed){release.textContent='确认放生';release.classList.add('armed');armed=setTimeout(()=>{armed=0;release.textContent='放生';release.classList.remove('armed');},3000);return;}clearTimeout(armed);releaseFish(f);});const actions=document.createElement('span');actions.className='fish-actions';actions.append(edit,release);foot.append(name,actions);const st=growthStage(f);const stage=document.createElement('span');stage.className='fish-stage'+(st.adult?'':' fry');stage.textContent=st.adult?`成年 · 吃了 ${f.eaten} 粒`:`苗期 · 已喂 ${st.days}/${GROW_DAYS} 天`;tile.append(thumb,foot,stage);grid.append(tile);}
  const qbox=$('#fish-queue');if(qbox){qbox.replaceChildren();if(queue.length){const head=document.createElement('h3');head.textContent='岸边排队';const note=document.createElement('span');note.className='small-note';note.textContent=`${queue.length} 尾 · 放生一尾就游进来`;head.append(note);qbox.append(head);const list=document.createElement('div');list.className='queue-list';for(const q of queue){const chip=document.createElement('span');chip.className='queue-chip';chip.textContent=q.name;list.append(chip);}qbox.append(list);}}fillRanking();}
// 新放入的鱼都以苗期入场：成年体长按面板里选的大小，实际体长从 FRY_SCALE 起随喂食天数长到 1。
function makeFry(spec){const base=createFry(simulation.fish.length+queue.length,Math.random,clamp(Number(spec.adultSize)||.9,.45,1.5));const f={...base,palette:Number.isInteger(spec.palette)?spec.palette:0,seed:Number.isFinite(spec.seed)?spec.seed:base.seed,marks:Array.isArray(spec.marks)?spec.marks.map(m=>({...m})):[],size:frySize(Number(spec.adultSize)||.9,0)};if(spec.name)f.name=String(spec.name).slice(0,12);return f;}
function enterPond(f){simulation.fish.push(f);uploadSprites();if(scene)scene.drop(f.x*width,f.y*height,8*scene.scale,.35);updateMeta();}
// 池塘腾出位置后，队首依次游进来；quiet 用在“放生”之后（那时已经有放生的提示了）。
function drainQueue(quiet=false){let moved=0;while(queue.length&&simulation.fish.length<POND_CAP){const q=queue.shift();const f=makeFry(q);simulation.fish.push(f);if(scene)scene.drop(f.x*width,f.y*height,8*scene.scale,.35);moved++;}if(moved){uploadSprites();updateMeta();persist();if(!quiet){const last=simulation.fish[simulation.fish.length-1];toast(moved===1?`「${last.name}」从岸边游进池塘了，它会记住你投下的每一粒鱼食`:`岸边排队的 ${moved} 尾锦鲤已经游进池塘`);}if(activePanel==='fish')renderCollection();}return moved;}

function releaseFish(f){const i=simulation.fish.indexOf(f);if(i<0||simulation.fish.length<=1)return;if(scene){scene.drop(f.x*width,f.y*height,12*scene.scale,.8);scene.wakes.delete(f);}simulation.fish.splice(i,1);simulation.fish.forEach((g,j)=>{if(j>=i)g.spriteReady=false;});uploadSprites();updateMeta();persist();renderCollection();drainQueue(true);toast(`「${f.name}」已放生，愿它自在悠游`);}
function fillRanking(){const box=$('#ranking-list');if(!box)return;const total=simulation.fish.reduce((n,f)=>n+f.eaten,0);const head=$('#ranking-total');if(head)head.textContent=`共 ${total} 粒 · 按累计进食排序`;box.replaceChildren();[...simulation.fish].sort((a,b)=>b.eaten-a.eaten).forEach((f,i)=>{const row=document.createElement('div');row.className='rank-row';row.innerHTML=`<span class="rank-number">${String(i+1).padStart(2,'0')}</span><div class="rank-thumbnail"></div><div class="rank-info"><span></span><small>${PALETTES[f.palette].name}</small></div><div class="rank-score">${f.eaten}<small>粒</small></div>`;row.querySelector('.rank-info span').textContent=f.name;row.querySelector('.rank-thumbnail').append(thumbnail(f,72,43));box.append(row);});}
function renderWeather(){
  const seasonTabs=SEASONS.map(([v,n])=>`<button class="tab ${settings.background===v?'selected':''}" data-season="${v}" aria-pressed="${settings.background===v}">${n}</button>`).join('');
  const dayTabs=DAY_LABELS.map(([v,n])=>`<button class="tab ${!settings.night&&settings.dayPhase===v?'selected':''}" data-dayphase="${v}" aria-pressed="${!settings.night&&settings.dayPhase===v}">${n}</button>`).join('');
  const moonTabs=MOON_OPTIONS.map(([v,n])=>`<button class="tab ${settings.night&&settings.moonPhase===v?'selected':''}" data-moonphase="${v}" aria-pressed="${settings.night&&settings.moonPhase===v}">${n}</button>`).join('');
  const weatherTabs=[['sunny','晴','sun'],['cloudy','云','cloudy'],['rain','雨','rain'],['snow','雪','snow']].map(([v,n,i])=>`<button class="weather-option ${settings.weather===v?'selected':''}" data-weather="${v}" aria-pressed="${settings.weather===v}">${icon(i)}<span>${n}</span></button>`).join('');
  const cityPlace=settings.location,cityName=cityPlace?cityLabel(cityPlace):'未选城市';
  const card=`<section class="now-card" id="now-card"><div class="now-head"><div class="now-title">此刻此地<span>HERE AND NOW</span></div><label class="now-switch"><input id="follow-now" type="checkbox" aria-label="跟随实时天气" ${settings.followNow?'checked':''}/><span>跟随实时天气</span></label></div><p class="now-line" id="now-line">${esc(nowSummary())}</p><p class="now-set" id="now-set">${settings.followNow?nowSettingText():'手动调节，四时随心'}</p>${settings.followNow?'<button id="take-over" class="secondary now-take" type="button">手动设定</button>':''}<div class="now-city"><div class="now-city-line"><span>城市</span><strong id="now-city-name">${esc(cityName)}</strong>${settings.location?'<button id="city-change" class="secondary now-city-btn" type="button">换城市</button>':''}</div><form id="city-form" class="form-row now-city-form" ${settings.location?'hidden':''}><input id="city-input" aria-label="城市名称" type="text" maxlength="80" placeholder="输入城市，如北京、杭州、Shanghai"/><button class="secondary" type="submit">查询</button></form><div id="city-results" class="city-results" aria-live="polite"></div><p class="small-note">${settings.location?'换个城市看别处的池塘；时间按那座城市的时区算。':'定位不可用时，直接填城市即可。'}</p></div></section>`;
  const amountRows=weatherAmountRowsVisible(settings.weather,androidHost);
  const rainRow=amountRows.rain?`<div class="setting-row"><div>雨量<small id="rain-note">${androidHost?`${rainLabel()} · 下雨时生效`:rainLabel()}</small></div><input id="rain-amount" type="range" aria-label="雨量" min="0" max="1" step="0.05" value="${settings.rainAmount}"/></div>`:'';
  const snowRow=amountRows.snow?`<div class="setting-row"><div>雪量<small id="snow-note">${androidHost?`${snowLabel()} · 落雪时生效，荷叶上会渐渐积雪`:`${snowLabel()} · 荷叶渐积雪`}</small></div><input id="snow-amount" type="range" aria-label="雪量" min="0" max="1" step="0.05" value="${settings.snowAmount}"/></div>`:'';
  const groups=`<div id="manual-groups" ${settings.followNow?'hidden':''}><h3>四季</h3><div class="tabs">${seasonTabs}</div><h3>昼夜</h3><div class="seg" role="group" aria-label="昼与夜"><button class="seg-btn ${settings.night?'':'selected'}" data-daynight="day" aria-pressed="${!settings.night}">昼 · 四时</button><button class="seg-btn ${settings.night?'selected':''}" data-daynight="night" aria-pressed="${settings.night}">夜 · 四相</button></div><div class="tabs" id="day-tabs" ${settings.night?'hidden':''}>${dayTabs}</div><div class="tabs" id="night-tabs" ${settings.night?'':'hidden'}>${moonTabs}</div><p class="small-note" style="margin:9px 0 0">选夜晚会自动放慢鱼、走节能画质。</p><h3>天象</h3><div class="weather-options">${weatherTabs}</div>${rainRow}${snowRow}</div>`;
  const solar=`<h3 id="solar-head">节气 <span class="small-note">节气当天在此亮相，前一日有预告</span></h3><div id="solar-panel"></div>`;
  $('#panel-content').innerHTML=`<p class="description">四时流转：换个季节，换段日光，或者让夜色落下。</p>${card}${groups}${solar}<div class="weather-info" id="weather-info"></div><p class="dialog-footer">城市查询仅发送城市名称：中国城市用内置坐标表离线匹配，境外城市才联网。<br>天气与日出日落使用所选城市坐标，数据由 <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> 提供，无需 API 密钥。</p>`;
  updateWeatherInfo();
  renderSolarTerm();
  const redraw=()=>{slowTone();resize();applyWeather();pickVerse(false);persist();renderWeather();};
  const followOff=()=>{if(settings.followNow||settings.autoWeather)stopFollowing(true);};
  document.querySelectorAll('[data-season]').forEach(b=>b.addEventListener('click',()=>{followOff();settings.background=b.dataset.season;applyBackground(true);pickVerse(false);persist();renderWeather();}));
  document.querySelectorAll('[data-daynight]').forEach(b=>b.addEventListener('click',()=>{followOff();const was=settings.night;settings.night=b.dataset.daynight==='night';settings.nightEco=nextNightEco(was,settings.night,settings.nightEco);redraw();}));
  document.querySelectorAll('[data-dayphase]').forEach(b=>b.addEventListener('click',()=>{followOff();const was=settings.night;settings.dayPhase=b.dataset.dayphase;settings.night=false;settings.nightEco=nextNightEco(was,false,settings.nightEco);redraw();}));
  document.querySelectorAll('[data-moonphase]').forEach(b=>b.addEventListener('click',()=>{followOff();const was=settings.night;settings.moonPhase=b.dataset.moonphase;settings.night=true;settings.nightEco=nextNightEco(was,true,settings.nightEco);redraw();}));
  document.querySelectorAll('[data-weather]').forEach(b=>b.addEventListener('click',()=>{followOff();settings.weather=b.dataset.weather;weatherRequest++;persist();applyWeather();pickVerse(false);renderWeather();}));
  $('#rain-amount')?.addEventListener('input',e=>{settings.rainAmount=Number(e.target.value);const note=$('#rain-note');if(note)note.textContent=androidHost?`${rainLabel()} · 下雨时生效`:rainLabel();applyWeather();scheduleSave();});
  $('#snow-amount')?.addEventListener('input',e=>{settings.snowAmount=Number(e.target.value);const note=$('#snow-note');if(note)note.textContent=androidHost?`${snowLabel()} · 落雪时生效，荷叶上会渐渐积雪`:`${snowLabel()} · 荷叶渐积雪`;applyWeather();scheduleSave();});
  $('#city-change')?.addEventListener('click',()=>{const form=$('#city-form');if(!form)return;form.hidden=false;$('#city-input')?.focus();});
  $('#city-form').addEventListener('submit',searchCity);
  const toggle=async on=>{
    if(!on){stopFollowing();persist();renderWeather();return;}
    if(!settings.location){const ok=await locateNow();if(!ok){toast('定位不可用，先填一个城市再打开');$('#city-input')?.focus();if($('#follow-now'))$('#follow-now').checked=false;return;}}
    settings.followNow=true;settings.autoWeather=true;persist();fetchWeather();applyNow();renderWeather();
  };
  $('#follow-now').addEventListener('change',e=>{toggle(e.target.checked);});
  $('#take-over')?.addEventListener('click',()=>{stopFollowing();persist();renderWeather();});
}
function updateWeatherInfo(){const box=$('#weather-info');if(!box)return;if(!settings.location){box.textContent='手动四时。选一个城市，或打开「此刻此地」，池塘就会按当地的季节与时间自己走。';return;}
  const parts=[settings.location.name];
  if(weatherData&&Number.isFinite(weatherData.temperature_2m))parts.push(`${Math.round(weatherData.temperature_2m)}°C`);
  if(weatherData&&Number.isFinite(weatherData.wind_speed_10m))parts.push(`风速 ${weatherData.wind_speed_10m} km/h`);
  if(Number.isFinite(settings.nowOffset)){const mins=Math.round(settings.nowOffset/60),sign=mins<0?'-':'+',abs=Math.abs(mins);parts.push(`当地 UTC${sign}${String(Math.floor(abs/60)).padStart(2,'0')}:${String(abs%60).padStart(2,'0')}`);}
  parts.push(settings.followNow?'正在跟随实时天气':'未开启跟随');
  if(settings.followNow&&settings.nowAt){const at=new Date(settings.nowAt);if(Date.now()-at.getTime()>20*60*1000)parts.push(`沿用 ${String(at.getHours()).padStart(2,'0')}:${String(at.getMinutes()).padStart(2,'0')} 的快照`);}
  box.textContent=parts.join(' · ');}
async function searchCity(e){
  e.preventDefault();
  const results=$('#city-results'),button=$('#city-form button'),query=$('#city-input').value.trim();
  if(!query)return;
  citySearchController?.abort();
  const controller=new AbortController();citySearchController=controller;
  const timeout=setTimeout(()=>controller.abort(),12000);
  button.disabled=true;button.textContent='查询中';results.textContent='正在寻找城市…';
  try{
    // 境内地名先查内置表：命中就不联网，也避免同名村庄顶掉真城市。
    const engine=typeof PondCities!=='undefined'?PondCities:null;
    const local=engine?engine.search(query,[],6):[];
    if(local.some(place=>place.score>=80)){if(citySearchController===controller&&results.isConnected)renderCityResults(results,local);return;}
    const names=/市$/.test(query)?[query]:[query,query+'市'];
    const lists=await Promise.all(names.map(name=>geocodeCity(name,controller.signal)));
    if(citySearchController!==controller)return;
    if(lists.every(list=>list===null))throw Error('network');
    if(!results.isConnected)return;
    const remote=lists.filter(Boolean).flat();
    renderCityResults(results,engine?engine.search(query,remote,6):remote.map(place=>({name:place.name,short:place.name,province:place.admin1||'',country:place.country||'',latitude:place.latitude,longitude:place.longitude})));
  }catch{
    if(citySearchController===controller&&results.isConnected)results.textContent='城市查询失败，请检查网络后重试。仍可使用上方的手动天气。';
  }finally{
    clearTimeout(timeout);
    if(citySearchController===controller){citySearchController=null;if(button.isConnected){button.disabled=false;button.textContent='查询';}}
  }
}
async function geocodeCity(name,signal){
  try{
    const response=await fetch('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(name)+'&count=8&language=zh&format=json',{signal});
    if(!response.ok)throw Error('network');
    const data=await response.json();
    return Array.isArray(data.results)?data.results:[];
  }catch{return null;}
}
function cityLabel(place){
  if(typeof PondCities!=='undefined')return PondCities.label(place);
  const name=place.short||place.name||'';
  return [name,place.province,place.country==='中国'?'':place.country].filter(Boolean).join(' · ');
}
function renderCityResults(box,list){
  box.replaceChildren();
  if(!list.length){box.textContent='没有找到这个城市：中国城市直接输中文（如汉中）；境外城市试试英文名（如 Tokyo）。';return;}
  for(const place of list){
    const b=document.createElement('button');
    b.type='button';b.className='city-result';b.textContent=cityLabel(place);
    b.addEventListener('click',()=>chooseCity(place));
    box.append(b);
  }
}
function chooseCity(place){
  settings.location={name:place.short||place.name,province:place.province||'',latitude:place.latitude,longitude:place.longitude};
  settings.autoWeather=true;settings.followNow=true;weatherData=null;persist();fetchWeather();applyNow();applyWeather();renderWeather();
}
async function fetchWeather(){if(!settings.autoWeather||!settings.location)return;const request=++weatherRequest,location={...settings.location};try{const response=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}&current=temperature_2m,weather_code,wind_speed_10m,precipitation,snowfall&daily=sunrise,sunset&timezone=auto`,{signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('network');const data=await response.json();if(request!==weatherRequest||!settings.autoWeather)return;if(!Number.isFinite(data.current?.temperature_2m)||!Number.isFinite(data.current?.weather_code))throw Error('data');weatherData=data.current;settings.weather=weatherFromCode(weatherData.weather_code);
    // 气温不够低时雪落地成雨：海南等地若上游数据异常报雪，按温度纠偏。
    if(settings.weather==='snow'&&Number.isFinite(weatherData.temperature_2m)&&weatherData.temperature_2m>=2)settings.weather='rain';
    if(Number.isFinite(data.utc_offset_seconds))settings.nowOffset=data.utc_offset_seconds;const sun=PondNow.sunMinutes(data.daily);if(sun)settings.nowSun=sun;settings.nowAt=new Date().toISOString();if(settings.weather==='rain'&&Number.isFinite(weatherData.precipitation))settings.rainAmount=clamp(.15+weatherData.precipitation/8,.15,1);if(settings.weather==='snow'&&Number.isFinite(weatherData.snowfall))settings.snowAmount=clamp(.2+weatherData.snowfall/1.5,.2,1);applyNow();applyWeather();persist();if(activePanel==='weather')renderWeather();}catch{if(request!==weatherRequest)return;if(activePanel==='weather'&&$('#weather-info'))$('#weather-info').textContent='天气服务暂时无法连接，已保留当前池塘四时，可稍后重试。';toast('实时天气暂不可用，已保留当前天气');}}
setInterval(fetchWeather,15*60*1000);if(settings.autoWeather)fetchWeather();
// 每一分钟校一次「此刻」：只有时段、月相或季节真的变了才动画面。
setInterval(()=>{if(settings.followNow)applyNow();},60*1000);
// 别的窗口/宿主放生了一条鱼，这里也能把岸边排队的补进来。
setInterval(()=>{if(queue.length&&simulation.fish.length<POND_CAP)drainQueue();},2500);
// ===== 安卓锁屏静态壁纸 + 10 秒循环视频导出（仅 androidHost && window.PondHost 渲染；Windows/网页不出现）=====
let lockPreset='day';
function lockscreenBlockHtml(){
  const lockLive=!!(window.PondHost&&PondHost.isLockWallpaperActive&&PondHost.isLockWallpaperActive());
  const thumb=(p,label)=>`<button type="button" class="lock-thumb${lockPreset===p?' selected':''}" data-lock="${p}" aria-pressed="${lockPreset===p?'true':'false'}"><img src="assets/lockscreen/${p}.webp" alt="${label}锁屏预览" loading="lazy"><span>${label}</span></button>`;
  return `<div class="setting-row lockscreen-block"><div class="lock-head">锁屏壁纸<small>桌面是动态池塘，锁屏可选一张静态图；顶部已为锁屏时间留出空白。</small></div><p class="wp-status lock-status" id="lock-status"${lockLive?'':' hidden'}>${esc(lockWallpaperStatusText(lockLive))}</p><div class="lock-thumbs">${thumb('day','白天')}${thumb('night','夜晚')}</div><div class="lock-actions"><button type="button" id="set-lock-wallpaper" class="secondary">设为锁屏</button><button type="button" id="pick-lock-wallpaper" class="ghost">从相册选择</button></div><p class="lock-note">部分系统会弹确认框；只改锁屏、不动桌面壁纸。动态锁屏不支持直接设置，可在下方导出 10 秒循环视频后自行设为动态锁屏。部分机型（如 vivo）首次设置会连带改动桌面壁纸：若原桌面是静态图，App 会自动还原；若原桌面是动态壁纸，会提示并把上方「互动壁纸」的主按钮变为「恢复桌面动态壁纸」，点一次即可恢复。若桌面正被动态壁纸（如 vivo 主题）占用、系统不接受直接设锁屏，App 会把锁屏图存到相册 Pictures/SkyPond 并打开系统壁纸页，由你在那里选「锁屏」。若设置后桌面被系统一并改成静态（vivo 相册流程会这样），请在「互动壁纸」里点「设为互动壁纸」，在 vivo 预览页点「应用」并把选择应用范围选为「桌面」，即可恢复池塘动态壁纸，锁屏仍是这张静态图。</p></div>`;
}
function loopBlockHtml(){
  return `<div class="setting-row loop-block"><div class="lock-head">导出 10 秒循环视频<small>导出后可自行在系统壁纸里设为动态锁屏；系统不开放 App 直接设置。视频无声，时长 10 秒，首尾不保证无缝。</small></div><div class="lock-actions"><button type="button" id="export-loop" class="secondary">导出 10 秒循环视频</button></div></div>`;
}
function ensureLoopOverlays(){
  if(document.getElementById('loop-confirm'))return;
  const mk=(id,html)=>{const d=document.createElement('dialog');d.id=id;d.className='loop-overlay';d.innerHTML=html;document.body.appendChild(d);return d;};
  mk('loop-confirm',`<div class="loop-card" role="dialog" aria-modal="true" aria-label="导出循环视频确认"><h3>导出 10 秒循环视频</h3><p class="loop-text">将录制当前池塘画面 <b>10 秒</b>（无声），需要系统授予一次屏幕录制权限。录制期间请停留在池塘画面，结束后视频存入相册 <b>Movies/SkyPond</b>。</p><label class="loop-hide-row"><input type="checkbox" id="loop-hide-clock" checked><span>录制时隐藏时间卡片<small>默认开启；录制开始前顶部会出现 3 秒小胶囊，可临时切换，临时切换不改变此默认设置。</small></span></label><p class="loop-warn">视频为 10 秒片段，首尾不保证无缝；系统不开放 App 直接设置动态锁屏，需导出后自行在系统壁纸中选择。</p><div class="loop-actions"><button type="button" id="loop-confirm-cancel" class="secondary">取消</button><button type="button" id="loop-confirm-ok" class="primary">开始录制</button></div></div>`);
  mk('loop-guide',`<div class="loop-card" role="dialog" aria-modal="true" aria-label="视频已导出"><h3>视频已存入相册</h3><p class="loop-text" id="loop-guide-path">Movies/SkyPond</p><p class="loop-warn">可在系统「壁纸 → 动态壁纸」中选择该视频设为锁屏。vivo 等机型若点「去系统壁纸设置」落到相册选图，请改选「动态壁纸」入口（系统壁纸页含动态壁纸列表）；也可在 系统设置 → 桌面、锁屏与壁纸 → 壁纸 中选择。</p><div class="loop-actions"><button type="button" id="loop-open-album" class="secondary">打开相册</button><button type="button" id="loop-open-wallpaper" class="secondary">去系统壁纸设置</button><button type="button" id="loop-guide-ok" class="primary">知道了</button></div></div>`);
  // BUG-2：录制期不再创建任何自绘「正在录制」角标（旧角标节点已删除），避免角标被录进 mp4。
  // BUG-3：录前顶部胶囊（3 秒可切换隐藏/显示时间卡）+ 录制中可点顶部热区唤回胶囊。
  const cap=document.createElement('button');cap.id='loop-capsule';cap.type='button';cap.hidden=true;cap.setAttribute('aria-live','polite');document.body.appendChild(cap);
  const hit=document.createElement('div');hit.id='loop-capsule-hit';hit.hidden=true;document.body.appendChild(hit);
  cap.addEventListener('click',()=>{loopSession=loopSessionToggleClock(loopSession);renderLoopCapsule();applyLoopClockClass();});
  hit.addEventListener('click',()=>{if(loopSession.active&&loopSession.phase==='recording'){loopSession=loopSessionSummon(loopSession);renderLoopCapsule();scheduleCapsuleFade();}});
  document.getElementById('loop-confirm-cancel').addEventListener('click',closeLoopConfirm);
  document.getElementById('loop-confirm-ok').addEventListener('click',startLoopRecording);
  document.getElementById('loop-guide-ok').addEventListener('click',hideLoopGuide);
  document.getElementById('loop-open-album').addEventListener('click',()=>{if(window.PondHost&&PondHost.openLoopVideo)PondHost.openLoopVideo(window.__loopUri||'');});
  document.getElementById('loop-open-wallpaper').addEventListener('click',()=>{if(window.PondHost&&PondHost.openLockWallpaperSettings)PondHost.openLockWallpaperSettings();});
}
let loopSession=loopSessionEnd();
let loopCapsuleTimer=null,loopFadeTimer=null;
function openLoopConfirm(){ensureLoopOverlays();const g=document.getElementById('loop-guide');if(g&&g.open)g.close();const cb=document.getElementById('loop-hide-clock');if(cb)cb.checked=!!settings.loopHideClock;const c=document.getElementById('loop-confirm');if(c&&!c.open)c.showModal();}
function closeLoopConfirm(){const c=document.getElementById('loop-confirm');if(c&&c.open)c.close();}
function hideLoopGuide(){const g=document.getElementById('loop-guide');if(g&&g.open)g.close();restoreLoopSession();}
function applyLoopClockClass(){document.body.classList.toggle('loop-hide-clock',!!(loopSession.active&&loopSession.clockHidden));}
function renderLoopCapsule(){
  const cap=document.getElementById('loop-capsule');
  if(cap){
    // arming（已发起授权、原生尚未 armed）阶段胶囊不出现；armed 后才展示。
    if(!loopSession.active||loopSession.phase==='arming'){
      cap.hidden=true;cap.classList.remove('show','fade');
    }else{
      cap.hidden=false;
      cap.textContent=loopSession.hideClock?'显示时间卡':'隐藏时间卡';
      cap.classList.toggle('show',!!loopSession.capsule);
      cap.classList.toggle('fade',!loopSession.capsule);
    }
  }
  const hit=document.getElementById('loop-capsule-hit');
  if(hit)hit.hidden=!(loopSession.active&&loopSession.phase==='recording');
}
function scheduleCapsuleFade(){
  clearTimeout(loopCapsuleTimer);clearTimeout(loopFadeTimer);
  loopCapsuleTimer=setTimeout(()=>{
    if(loopSession.phase==='capsule'){
      // 录前胶囊：3s 到点先淡出，淡出完成（350ms）后才通知原生开始录制，保证首帧不含胶囊。
      loopSession=loopSessionCapsuleFade(loopSession);
      renderLoopCapsule();
      loopFadeTimer=setTimeout(()=>{if(window.PondHost&&PondHost.beginLoopRecording)PondHost.beginLoopRecording();},LOOP_CAPSULE_FADE_MS);
    }else if(loopSession.phase==='recording'){
      loopSession=Object.assign({},loopSession,{capsule:false});
      renderLoopCapsule();
    }
  },LOOP_CAPSULE_MS);
}
function startLoopRecording(){
  const cb=document.getElementById('loop-hide-clock');
  if(cb){settings.loopHideClock=!!cb.checked;persist();} // 仅确认层勾选态写回持久化；胶囊临时切换不写回。
  closeLoopConfirm();
  loopSession=loopSessionStart(settings.loopHideClock);
  document.body.classList.add('loop-recording');
  applyLoopClockClass();
  renderLoopCapsule();
  try{dialog.close();}catch{}
  try{setZen(true);}catch{}
  try{const rf=document.documentElement.requestFullscreen;if(rf){const p=rf.call(document.documentElement);if(p&&typeof p.catch==='function')p.catch(()=>{});}}catch{}
  window.__loopUri='';
  const fps=loopFps(effectiveQuality());
  if(window.PondHost&&PondHost.exportLoopVideo){
    PondHost.exportLoopVideo(fps); // 系统授权 + 服务就绪后原生回调 __pondLoopArmed，再走胶囊 3s→淡出→begin。
  }else{
    restoreLoopSession();toast('当前环境不支持录制，可改用系统自带录屏');
  }
}
// 原生第一阶段就绪（投影授权完成、前台服务已起）：展示胶囊并开始 3s 倒计时。
window.__pondLoopArmed=()=>{
  if(!loopSession.active)return;
  loopSession=loopSessionArmed(loopSession);
  renderLoopCapsule();
  scheduleCapsuleFade();
};
// 统一恢复：结束/取消/失败都走这里，移除录制态与时间卡隐藏态、清定时器、退出沉浸/全屏；会话隐藏态不写回 settings。
function restoreLoopSession(){
  clearTimeout(loopCapsuleTimer);clearTimeout(loopFadeTimer);
  loopSession=loopSessionEnd();
  document.body.classList.remove('loop-recording','loop-hide-clock');
  renderLoopCapsule();
  try{setZen(false);}catch{}
  try{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}catch{}
}
// BUG-1：锁屏设置结果带 meta（桌面连带/自动还原/需手动恢复动态壁纸）。
let lockDesktopNeedsRestore=false;
window.__pondLockResult=(ok,msg,meta)=>{
  meta=meta||{};
  const prev=lockDesktopNeedsRestore;
  if(meta.needLiveRestore)lockDesktopNeedsRestore=true;
  else if(meta.restoredSystem)lockDesktopNeedsRestore=false;
  if(lockDesktopNeedsRestore!==prev)renderSettings(); // 按钮文案/小字随还原状态即时刷新
  else if(typeof applyWallpaperCard==='function')applyWallpaperCard(); // 换了静态锁屏后锁屏状态行同步消失
  toast(msg||(ok?'锁屏壁纸已设置':'设置失败'));
};
window.__pondLoopResult=(r)=>{
  r=r||{};
  restoreLoopSession();
  if(r.ok){
    window.__loopUri=r.uri||'';
    ensureLoopOverlays();
    const p=document.getElementById('loop-guide-path');if(p)p.textContent='Movies/SkyPond · '+(r.fileName||'');
    const c=document.getElementById('loop-confirm');if(c&&c.open)c.close();
    const g=document.getElementById('loop-guide');if(g&&!g.open)g.showModal();
  }else{
    toast(r.error||'当前系统不支持录制，可改用系统自带录屏');
  }
};
// ===== 1.3.1 第十轮（仅安卓）：状态感知的「互动壁纸」卡 + 「互动方式」设置 =====
// 「互动壁纸」卡：状态行（半亩方塘（动态）/ 其他壁纸）+ 主按钮按状态切换（设为互动壁纸 → 系统预览；关闭互动壁纸 → 系统壁纸页）。
function wallpaperBlockHtml(){
  const active=!!PondHost.isWallpaperActive();
  const lockLive=!!(PondHost.isLockWallpaperActive&&PondHost.isLockWallpaperActive());
  const engine=wallpaperEngineText(active,PondHost.wallpaperStatus?PondHost.wallpaperStatus():'');
  const btn=wallpaperButtonText(active,lockDesktopNeedsRestore);
  return `<div class="setting-row wallpaper-block"><div class="wp-head">互动壁纸<small>把池塘设为手机桌面的动态背景，轻点桌面空白处就能和鱼互动。</small></div>`
    +`<p class="wp-status" id="wp-status">${wallpaperStatusText(active)}</p>`
    +`<p class="wp-engine" id="wp-engine"${engine?'':' hidden'}>${esc(engine)}</p>`
    +`<div class="lock-actions wp-actions"><button type="button" id="set-wallpaper" class="${active?'ghost':'secondary'}">${btn}</button></div>`
    +`<p class="lock-note wp-close-note" id="wp-close-note"${active?'':' hidden'}>${wallpaperCloseNoteText(lockLive)}</p>`
    +(lockDesktopNeedsRestore&&!active?`<p class="lock-note" id="wp-restore-hint">检测到首次设置锁屏连带改动了桌面，点上方按钮重新设为池塘动态壁纸。</p>`:'')
    +`<p class="lock-note wp-scope-tip" id="wp-scope-tip">在 vivo 预览页选择应用范围时请选「桌面」；选「锁屏与桌面」会把锁屏也换成动态壁纸，已设的静态锁屏图会被覆盖。</p>`
    +`</div>`;
}
// 「互动方式」一行：投喂 / 撩拨 / 落花三态胶囊，选中态随 interact 变化（syncInteractUI 同步）。
function interactBlockHtml(){
  const pill=mode=>{const t=androidInteractView(mode);const on=interact===t.mode;return `<button type="button" class="interact-pill${on?' selected':''}" data-interact="${t.mode}" role="radio" aria-checked="${on?'true':'false'}" aria-pressed="${on?'true':'false'}"><b>${t.name}</b><small>${t.desc}</small></button>`;};
  return `<div class="setting-row interact-block"><div class="wp-head">互动方式<small>点水面时池塘怎么回应；App 与桌面互动壁纸同步</small></div><div class="interact-pills" role="radiogroup" aria-label="互动方式">${INTERACT_MODES.map(pill).join('')}</div></div>`;
}
// 从系统壁纸页/预览页回来（App onResume → __pondWallpaperRefresh；页面 visibilitychange）就地刷新卡片，不重绘整个面板（保留滚动位置）。
function applyWallpaperCard(){
  if(!(androidHost&&window.PondHost))return;
  const active=!!PondHost.isWallpaperActive();
  const status=$('#wp-status');if(status)status.textContent=wallpaperStatusText(active);
  const engine=wallpaperEngineText(active,PondHost.wallpaperStatus?PondHost.wallpaperStatus():'');
  const e=$('#wp-engine');if(e){if(engine){e.textContent=engine;e.hidden=false;}else{e.hidden=true;}}
  const b=$('#set-wallpaper');if(b){b.textContent=wallpaperButtonText(active,lockDesktopNeedsRestore);b.classList.toggle('ghost',active);b.classList.toggle('secondary',!active);}
  const lockLive=!!(PondHost.isLockWallpaperActive&&PondHost.isLockWallpaperActive());
  const ls=$('#lock-status');if(ls){const t=lockWallpaperStatusText(lockLive);if(t){ls.textContent=t;ls.hidden=false;}else{ls.hidden=true;}}
  const note=$('#wp-close-note');if(note){note.hidden=!active;note.textContent=wallpaperCloseNoteText(lockLive);}
  const rh=$('#wp-restore-hint');if(rh)rh.hidden=!(lockDesktopNeedsRestore&&!active);
}
// 系统切换壁纸是异步的：从 vivo 预览页点「应用 → 桌面」回来的第一次 onResume，getWallpaperInfo() 可能仍是旧值（真机 r11 实测 stale「未启用」）。
// 所以立即刷一次后还要延迟复核几次，直到状态落定；重复调用会先清掉旧定时器，不叠加。
let wpCardTimers=[];
function refreshWallpaperCard(){
  if(!(androidHost&&window.PondHost))return;
  applyWallpaperCard();
  wpCardTimers.forEach(clearTimeout);
  wpCardTimers=[500,1200,2500,4500,7000].map(ms=>setTimeout(applyWallpaperCard,ms));
}
window.__pondWallpaperRefresh=refreshWallpaperCard;
function desktopSettingsHtml(){return `<p class="description settings-lead">将这半亩方塘，变成你独有的天光云影。</p><div class="setting-row"><div>诗句<small title="切换天气或季节时随机，点击诗句或此按钮换一句">点击换一句</small></div><button id="next-verse" class="secondary" type="button">换一句</button></div><div class="setting-row"><div>诗词位置<small title="靠左会在画面左侧给桌面图标留出安全边距">避开图标与鱼群</small></div><select id="verse-pos" aria-label="诗词位置"><option value="right" ${settings.versePos==='right'?'selected':''}>靠右</option><option value="left" ${settings.versePos==='left'?'selected':''}>靠左</option><option value="hidden" ${settings.versePos==='hidden'?'selected':''}>隐藏</option></select></div><div class="setting-row"><div>游动速度<small title="慢一点，也是一种生活">拖动调速</small></div><input id="swim-speed" type="range" aria-label="游动速度" min="0.3" max="2" step="0.1" value="${settings.speed}"/></div>${[['turtles','小乌龟','池边慢行','两位慢悠悠的池塘住客'],['crabs','小螃蟹','受惊即躲','在池边石头上横着走，一有动静就钻进水里'],['silverCarp','青鲢鱼','成群伴游','银鳞结伴，穿梭于锦鲤之间'],['butterflies','蝴蝶与蜻蜓','晴舞夜萤','晴日蝶舞，蜻蜓点水，夜里萤火点点'],['names','显示锦鲤名字','水面显示名字','在水面认出你的每一位朋友'],['weatherFloat','右上角信息卡片','显示右上角卡片','时间、农历、节气、天气、寄语与诗词都在右上角显示']].map(([k,n,d,t])=>`<div class="setting-row"><div>${n}<small title="${t}">${d}</small></div><input data-setting="${k}" type="checkbox" aria-label="${n}" ${settings[k]?'checked':''}/></div>`).join('')}<div class="setting-row"><div>画面品质<small title="节能模式限制至 30 帧；入夜自动切到节能档，可手动改回 60 帧">入夜自动 30 帧</small></div><select id="quality" aria-label="画面品质"><option value="high" ${effectiveQuality()==='high'?'selected':''}>细腻 · 60 帧</option><option value="eco" ${effectiveQuality()==='eco'?'selected':''}>节能 · 30 帧</option></select></div><div class="form-actions form-actions-note"><span class="small-note">自动保存在本机</span></div><details class="settings-help"><summary>快捷键与小提示</summary><div>空格：在池塘中央投喂（先点水面）<br>H：隐藏 / 显示界面 · Esc：退出面板或沉浸模式<br>底栏喇叭：左键开关声音，悬停调总音量，右键更多设置</div></details>`;}
function renderSettings(){$('#panel-content').innerHTML=androidHost?`<p class="description">将这半亩方塘，变成你独有的天光云影。</p><div class="setting-row"><div>诗句<small>切换天气或季节时随机，也可点击左侧诗句或此按钮换一句</small></div><button id="next-verse" class="secondary" type="button">换一句</button></div><div class="setting-row"><div>游动速度<small>慢一点，也是一种生活</small></div><input id="swim-speed" type="range" aria-label="游动速度" min="0.3" max="2" step="0.1" value="${settings.speed}"/></div>${[['turtles','小乌龟','两位慢悠悠的池塘住客'],['crabs','小螃蟹','在池边石头上横着走，一有动静就钻进水里'],['silverCarp','青鲢鱼','银鳞结伴，穿梭于锦鲤之间'],['butterflies','蝴蝶与蜻蜓','晴日蝶舞，蜻蜓点水，夜里萤火点点'],['names','显示锦鲤名字','在水面认出你的每一位朋友'],['weatherFloat','右上角信息卡片','时间、农历、节气、天气、寄语与诗词都在右上角显示']].filter(([k])=>!androidHost||k!=='weatherFloat').map(([k,n,d])=>`<div class="setting-row"><div>${n}<small>${d}</small></div><input data-setting="${k}" type="checkbox" aria-label="${n}" ${settings[k]?'checked':''}/></div>`).join('')}${androidHost?`<div class="setting-row android-clock-head"><div>时间位置<small>在池塘画面里直接拖动时间卡片；默认停在 Dock 正上方。拖动后点底部「设为默认」可记住，长按「设为默认」可清除。</small></div><button type="button" id="clock-adjust-open" class="secondary">调整位置</button></div>`:''}<div class="setting-row"><div>画面品质<small>节能模式限制至 30 帧；入夜自动切到节能档，可手动改回 60 帧</small></div><select id="quality" aria-label="画面品质"><option value="high" ${effectiveQuality()==='high'?'selected':''}>细腻 · 60 帧</option><option value="eco" ${effectiveQuality()==='eco'?'selected':''}>节能 · 30 帧</option></select></div><h3>声音</h3><div class="setting-row"><div>总音量<small>底栏喇叭可随时开关全部声音</small></div><input id="volume" type="range" aria-label="总音量" min="0" max="1" step="0.05" value="${settings.volume}"/></div><div class="setting-row"><div>水声<small>池畔流水，独立于天气</small></div><div class="sound-ctl"><input data-vol="waterVol" type="range" aria-label="水声音量" min="0" max="1" step="0.05" value="${settings.waterVol}"/><select id="water-type" aria-label="水声">${[['stream','溪流潺潺'],['spring','山泉叮咚'],['cascade','叠水瀑声'],['lapping','池水轻漾'],['bamboo','竹筒惊鹿'],['off','关闭']].map(([v,n])=>`<option value="${v}" ${(settings.water?settings.waterType:'off')===v?'selected':''}>${n}</option>`).join('')}</select></div></div>${[['weatherSound','weatherVol','天气环境音','晴有鸟鸣、阴闻布谷、雨落池塘、雪有寒鸦、夏夜虫蛙']].map(([k,v,n,d])=>`<div class="setting-row"><div>${n}<small>${d}</small></div><div class="sound-ctl"><input data-vol="${v}" type="range" aria-label="${n}音量" min="0" max="1" step="0.05" value="${settings[v]}"/><input data-sound="${k}" type="checkbox" aria-label="${n}" ${settings[k]?'checked':''}/></div></div>`).join('')}<div class="setting-row"><div>禅意音乐<small>稀疏几声，不扰清静</small></div><div class="sound-ctl"><input data-vol="musicVol" type="range" aria-label="禅意音乐音量" min="0" max="1" step="0.05" value="${settings.musicVol}"/><select id="music" aria-label="禅意音乐">${[['guqin','古琴'],['bowl','颂钵'],['chimes','风铃'],['off','关闭']].map(([v,n])=>`<option value="${v}" ${settings.music===v?'selected':''}>${n}</option>`).join('')}</select></div></div><div class="setting-row"><div>白噪声<small>学习工作时的专注背景音，连续稳定不打扰</small></div><div class="sound-ctl"><input data-vol="noiseVol" type="range" aria-label="白噪声音量" min="0" max="1" step="0.05" value="${settings.noiseVol}"/><select id="noise-type" aria-label="专注背景音"><option value="off" ${settings.noiseType==='off'?'selected':''}>关闭</option><optgroup label="基础噪声">${[['white','白噪声'],['pink','粉噪声'],['brown','棕噪声']].map(([v,n])=>`<option value="${v}" ${settings.noiseType===v?'selected':''}>${n}</option>`).join('')}</optgroup>${PondAudio.CUSTOM_SOUNDS.length?`<optgroup label="我的音频">${PondAudio.CUSTOM_SOUNDS.map(s=>`<option value="${s.id}" ${settings.noiseType===s.id?'selected':''}>${s.name}</option>`).join('')}</optgroup>`:''}</select></div></div><div class="setting-row"><div>互动水声<small>投喂、吞食与轻点水面的声音</small></div><input data-sound="sfx" type="checkbox" aria-label="互动水声" ${settings.sfx?'checked':''}/></div>${window.PondHost?wallpaperBlockHtml():''}${androidHost&&window.PondHost?interactBlockHtml():''}${androidHost&&window.PondHost?lockscreenBlockHtml():''}${androidHost&&window.PondHost?loopBlockHtml():''}<div class="form-actions android-form-actions"><span class="small-note">锦鲤和投喂记录会自动保存在此设备</span></div>`:desktopSettingsHtml();$('#set-wallpaper')?.addEventListener('click',()=>{if(!window.PondHost)return;if(PondHost.isWallpaperActive()){if(PondHost.openWallpaperSettings)PondHost.openWallpaperSettings();else if(PondHost.openLockWallpaperSettings)PondHost.openLockWallpaperSettings();}else PondHost.setWallpaper();});
  document.querySelectorAll('[data-interact]').forEach(b=>b.addEventListener('click',()=>{if(!androidHost)return;setInteract(b.dataset.interact);androidHaptic();const av=androidInteractView(interact);toast(`互动方式：${av.name} · ${av.desc}`);}));
document.querySelectorAll('.lock-thumb').forEach(b=>b.addEventListener('click',()=>{lockPreset=b.dataset.lock;document.querySelectorAll('.lock-thumb').forEach(x=>{const on=x===b;x.classList.toggle('selected',on);x.setAttribute('aria-pressed',on?'true':'false');});}));
$('#set-lock-wallpaper')?.addEventListener('click',()=>{if(window.PondHost&&PondHost.setLockWallpaper)PondHost.setLockWallpaper(lockPreset);});
$('#pick-lock-wallpaper')?.addEventListener('click',()=>{if(window.PondHost&&PondHost.pickLockWallpaper)PondHost.pickLockWallpaper();});
$('#export-loop')?.addEventListener('click',()=>openLoopConfirm());$('#next-verse').addEventListener('click',()=>pickVerse(true));$('#verse-pos')?.addEventListener('change',e=>{settings.versePos=normalizeVersePos(e.target.value);applyVersePos();persist();});$('#swim-speed').addEventListener('input',e=>{settings.speed=Number(e.target.value);scheduleSave();});document.querySelectorAll('[data-setting]').forEach(input=>input.addEventListener('change',()=>{settings[input.dataset.setting]=input.checked;if(input.dataset.setting==='silverCarp'){simulation.residentsOn=settings.silverCarp;simulation.residents.forEach(f=>f.spriteReady=false);uploadSprites();updateMeta();}renderWeatherFloat();persist();}));
$('#quality').addEventListener('change',e=>{const v=e.target.value;if(settings.night){settings.quality=v;settings.nightEco=v!=='high';}else{settings.quality=v;settings.nightEco=true;}resize();persist();});
 // 安卓保留原设置页声音区与事件；Windows/网页端声音已移至底栏喇叭和独立浮层（initDesktopSoundUi 接线），此处不再挂接。
 if(androidHost){const hint=()=>{if(!sound.active)toast('点击底栏喇叭即可试听');};$('#water-type').addEventListener('change',e=>{settings.water=e.target.value!=='off';if(settings.water)settings.waterType=e.target.value;sound.configure(settings);persist();hint();});$('#music').addEventListener('change',e=>{settings.music=e.target.value;sound.configure(settings);persist();hint();});$('#noise-type').addEventListener('change',e=>{settings.noiseType=e.target.value;sound.configure(settings);persist();hint();});document.querySelectorAll('[data-sound]').forEach(input=>input.addEventListener('change',()=>{settings[input.dataset.sound]=input.checked;sound.configure(settings);persist();hint();}));document.querySelectorAll('[data-vol]').forEach(input=>input.addEventListener('input',()=>{settings[input.dataset.vol]=Number(input.value);sound.configure(settings);scheduleSave();}));$('#volume').addEventListener('input',e=>{settings.volume=Number(e.target.value);sound.configure(settings);scheduleSave();});}
 $('#fullscreen')?.addEventListener('click',async()=>{if(androidHost)return;dialog.close();setZen(true);try{await document.documentElement.requestFullscreen();}catch{toast('已进入沉浸模式，此浏览器暂不支持全屏');}});}
function setZen(value){zen=value;document.body.classList.toggle('zen',zen);const floatEl=$('#weather-float');document.querySelectorAll('.ui').forEach(el=>{if(el!==floatEl)el.inert=zen;});$('#exit-zen').hidden=!zen;syncPondCursor();$('#zen-button').setAttribute('aria-label',zen?'退出沉浸模式':'进入沉浸模式');if(zen){closeSoundPanel(false);hideSoundMini();}}
$('#zen-button').addEventListener('click',()=>setZen(true));$('#exit-zen').addEventListener('click',()=>{setZen(false);if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});});
document.addEventListener('keydown',e=>{if(androidHost)return;if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;if(e.key==='Escape'&&!dialog.open&&!desktopSoundPanelOpen())setZen(false);if(e.key.toLowerCase()==='h'&&!dialog.open&&!desktopSoundPanelOpen())setZen(!zen);});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)setZen(false);});
function updateSoundButton(on){
  const btn=$('#sound-button');if(!btn)return;
  const pct=Math.round((Number(settings.volume)||0)*100),audible=!!on&&(androidHost||settings.volume>0);
  btn.innerHTML=icon(audible?'sound':'sound-off');
  btn.setAttribute('aria-pressed',on?'true':'false');
  btn.setAttribute('aria-label',on?`关闭声音（总音量 ${pct}%）`:`开启声音（总音量 ${pct}%）`);
  btn.title=androidHost?(on?'点击关闭声音':'点击开启声音'):(on?`声音已开启 · 总音量 ${pct}% · 左键静音，右键更多设置`:`声音已关闭 · 左键开启，右键更多设置`);
  btn.classList.toggle('sound-on',!!on);btn.classList.toggle('sound-muted',!audible);
}
let soundSyncing=false;
// Follow the saved sound setting. The desktop wallpaper's pages carry no controls of their own (the bottom bar is
// hidden in wallpaper mode and taps on the desktop become food), so this is the only way they can ever play sound.
async function syncSound(){if(soundSyncing)return sound.active;soundSyncing=true;try{if(settings.soundOn&&!(Number(settings.volume)>0)){const restored=restoreMasterVolume(settings.volume,settings.lastVolume);settings.volume=restored;settings.lastVolume=restored;}sound.configure(settings);const on=await sound.setActive(settings.soundOn);updateSoundButton(on);syncSoundUi();return on;}catch{return false;}finally{soundSyncing=false;}}
function soundHint(){if(!sound.active)toast('点击底栏喇叭即可试听');}
async function toggleSound(){
  const wantOn=!sound.active;
  try{
    if(wantOn){
      const restored=restoreMasterVolume(settings.volume,settings.lastVolume);
      if(restored!==settings.volume||!(Number(settings.volume)>0)){settings.volume=restored;settings.lastVolume=restored;}
    }
    settings.soundOn=wantOn;sound.configure(settings);
    const on=await sound.setActive(settings.soundOn);
    updateSoundButton(on);syncSoundUi();
    toast(on?'声音已开启':'声音已关闭');
    persist();
  }catch{settings.soundOn=!wantOn;updateSoundButton(sound.active);syncSoundUi();toast('当前浏览器无法播放声音');}
}
// ===== 1.3.4（仅 Windows/网页）：底栏喇叭迷你卡片 + 完整声音浮层 =====
var soundUiReady=false,soundHovering=false,soundFocusWithin=false,soundMiniTimer=0;
function desktopSoundPanelOpen(){const p=$('#sound-panel');return !!(p&&p.open);}
function showSoundMini(){if(androidHost||desktopSoundPanelOpen())return;const m=$('#sound-mini');if(!m)return;syncSoundUi();m.hidden=false;$('#sound-button')?.setAttribute('aria-expanded','true');}
function hideSoundMini(){const m=$('#sound-mini');if(m)m.hidden=true;const b=$('#sound-button');if(b)b.setAttribute('aria-expanded',desktopSoundPanelOpen()?'true':'false');}
function openSoundPanel(){
  if(androidHost)return;const p=$('#sound-panel');if(!p||p.open)return;
  hideSoundMini();syncSoundUi();p.showModal();
  const b=$('#sound-button');if(b)b.setAttribute('aria-expanded','true');
  try{(p.querySelector('#sound-panel-close')||p.querySelector('input,button,select'))?.focus({preventScroll:true});}catch{}
}
function closeSoundPanel(returnFocus){
  if(androidHost)return;const p=$('#sound-panel');if(!p||!p.open)return;
  p.close();const b=$('#sound-button');if(b)b.setAttribute('aria-expanded','false');
  if(returnFocus)try{b?.focus({preventScroll:true});}catch{}
}
function soundPanelHtml(){
  const waterOpts=[['stream','溪流潺潺'],['spring','山泉叮咚'],['cascade','叠水瀑声'],['lapping','池水轻漾'],['bamboo','竹筒惊鹿']];
  const musicOpts=[['guqin','古琴'],['bowl','颂钵'],['chimes','风铃']];
  const noiseOpts=[['white','白噪声'],['pink','粉噪声'],['brown','棕噪声']];
  return `<div class="sound-panel-head"><h2 id="sound-panel-title">声音</h2><button type="button" id="sound-panel-close" class="sound-close" aria-label="关闭声音设置">×</button></div>
  <div class="sound-master"><div class="sound-master-head"><span>总音量</span><span class="sound-val" data-master-val></span></div><input type="range" data-master-volume aria-label="总音量" min="0" max="1" step="0.05" value="${settings.volume}"/></div>
  <div class="sound-list">
    <div class="sound-item" data-sound-item="water"><div class="sound-head"><span class="sound-name">水声</span><input class="sound-switch" type="checkbox" role="switch" data-sound-toggle="water" aria-label="水声"/></div><div class="sound-extra" data-extra="water" hidden><label class="sound-field"><span>音源</span><select id="sound-water-type" data-sound-select="water" aria-label="水声音源">${waterOpts.map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}</select></label><label class="sound-field sound-field-grow"><span>音量</span><input type="range" data-vol="waterVol" aria-label="水声音量" min="0" max="1" step="0.05" value="${settings.waterVol}"/></label></div></div>
    <div class="sound-item" data-sound-item="weatherSound"><div class="sound-head"><span class="sound-name">天气环境音</span><input class="sound-switch" type="checkbox" role="switch" data-sound-toggle="weatherSound" aria-label="天气环境音"/></div><div class="sound-extra" data-extra="weatherSound" hidden><label class="sound-field sound-field-grow"><span>音量</span><input type="range" data-vol="weatherVol" aria-label="天气环境音音量" min="0" max="1" step="0.05" value="${settings.weatherVol}"/></label></div></div>
    <div class="sound-item" data-sound-item="music"><div class="sound-head"><span class="sound-name">禅意音乐</span><input class="sound-switch" type="checkbox" role="switch" data-sound-toggle="music" aria-label="禅意音乐"/></div><div class="sound-extra" data-extra="music" hidden><label class="sound-field"><span>音源</span><select id="sound-music" data-sound-select="music" aria-label="禅意音乐音源">${musicOpts.map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}</select></label><label class="sound-field sound-field-grow"><span>音量</span><input type="range" data-vol="musicVol" aria-label="禅意音乐音量" min="0" max="1" step="0.05" value="${settings.musicVol}"/></label></div></div>
    <div class="sound-item" data-sound-item="noise"><div class="sound-head"><span class="sound-name">专注背景音</span><input class="sound-switch" type="checkbox" role="switch" data-sound-toggle="noise" aria-label="专注背景音"/></div><div class="sound-extra" data-extra="noise" hidden><label class="sound-field"><span>音源</span><select id="sound-noise" data-sound-select="noise" aria-label="专注背景音音源"><optgroup label="基础噪声">${noiseOpts.map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}</optgroup>${PondAudio.CUSTOM_SOUNDS.length?`<optgroup label="我的音频">${PondAudio.CUSTOM_SOUNDS.map(s=>`<option value="${s.id}">${s.name}</option>`).join('')}</optgroup>`:''}</select></label><label class="sound-field sound-field-grow"><span>音量</span><input type="range" data-vol="noiseVol" aria-label="专注背景音音量" min="0" max="1" step="0.05" value="${settings.noiseVol}"/></label></div></div>
    <div class="sound-item" data-sound-item="sfx"><div class="sound-head"><span class="sound-name">互动水声</span><input class="sound-switch" type="checkbox" role="switch" data-sound-toggle="sfx" aria-label="互动水声"/></div><div class="sound-tip">投喂与点水声，受总音量控制</div></div>
  </div>`;
}
function syncSoundUi(){
  if(androidHost||!soundUiReady)return;
  const st=soundUiState(settings);
  document.querySelectorAll('[data-master-volume]').forEach(el=>{if(Number(el.value)!==st.master)el.value=st.master;});
  document.querySelectorAll('[data-master-val]').forEach(el=>{el.textContent=Math.round(st.master*100)+'%';});
  for(const key of ['water','weatherSound','music','noise','sfx']){
    const data=st[key],t=$(`#sound-panel [data-sound-toggle="${key}"]`);if(t)t.checked=!!data.on;
    const extra=$(`#sound-panel [data-extra="${key}"]`);if(extra)extra.hidden=!data.extra;
  }
  const ws=$('#sound-water-type');if(ws&&PondAudio.WATERS.includes(st.water.source))ws.value=st.water.source;
  const ms=$('#sound-music');if(ms)ms.value=st.music.source;
  const ns=$('#sound-noise');if(ns)ns.value=st.noise.source;
  document.querySelectorAll('#sound-panel [data-vol]').forEach(el=>{const k=el.dataset.vol;if(k&&Number.isFinite(Number(settings[k]))&&Number(el.value)!==Number(settings[k]))el.value=settings[k];});
  updateSoundButton(sound.active);
}
function onSoundToggle(key,checked){
  if(key==='water')settings.water=checked;
  else if(key==='weatherSound')settings.weatherSound=checked;
  else if(key==='music'){
    if(checked){settings.music=restoreSoundSource(settings.music,settings.musicLast,'guqin');settings.musicLast=settings.music;}
    else{if(settings.music!=='off')settings.musicLast=settings.music;settings.music='off';}
  }else if(key==='noise'){
    if(checked){settings.noiseType=restoreSoundSource(settings.noiseType,settings.noiseLast,'white');settings.noiseLast=settings.noiseType;}
    else{if(settings.noiseType!=='off')settings.noiseLast=settings.noiseType;settings.noiseType='off';}
  }else if(key==='sfx')settings.sfx=checked;
  sound.configure(settings);syncSoundUi();persist();soundHint();
}
function initDesktopSoundUi(){
  if(androidHost||soundUiReady)return;
  const btn=$('#sound-button');if(!btn)return;
  btn.setAttribute('aria-haspopup','dialog');btn.setAttribute('aria-controls','sound-panel');btn.setAttribute('aria-expanded','false');
  const wrap=document.createElement('span');wrap.className='sound-dock';
  btn.parentNode.insertBefore(wrap,btn);wrap.appendChild(btn);
  wrap.insertAdjacentHTML('beforeend',`<div id="sound-mini" class="sound-pop" role="group" aria-label="声音快捷调节" hidden><div class="sound-pop-head"><span>总音量</span><span class="sound-val" data-master-val></span></div><input type="range" data-master-volume aria-label="总音量" min="0" max="1" step="0.05" value="${settings.volume}"/><button type="button" id="sound-more" class="sound-more">更多设置</button></div>`);
  document.body.insertAdjacentHTML('beforeend',`<dialog id="sound-panel" class="sound-panel" aria-modal="true" aria-labelledby="sound-panel-title">${soundPanelHtml()}</dialog>`);
  soundUiReady=true;syncSoundUi();
  wrap.addEventListener('mouseenter',()=>{soundHovering=true;clearTimeout(soundMiniTimer);showSoundMini();});
  wrap.addEventListener('mouseleave',()=>{soundHovering=false;clearTimeout(soundMiniTimer);soundMiniTimer=setTimeout(()=>{if(soundMiniShouldShow(soundHovering,soundFocusWithin,desktopSoundPanelOpen()))showSoundMini();else hideSoundMini();},140);});
  wrap.addEventListener('focusin',()=>{soundFocusWithin=true;clearTimeout(soundMiniTimer);showSoundMini();});
  wrap.addEventListener('focusout',e=>{soundFocusWithin=!!(e.relatedTarget&&wrap.contains(e.relatedTarget));clearTimeout(soundMiniTimer);if(!soundFocusWithin&&!soundHovering)soundMiniTimer=setTimeout(()=>{if(soundMiniShouldShow(soundHovering,soundFocusWithin,desktopSoundPanelOpen()))showSoundMini();else hideSoundMini();},60);});
  btn.addEventListener('wheel',e=>{e.preventDefault();const dir=e.deltaY<0?1:-1;let v=Math.round(clamp((Number(settings.volume)||0)+dir*0.05,0,1)*100)/100;settings.volume=v;if(v>0)settings.lastVolume=v;sound.configure(settings);updateSoundButton(sound.active);syncSoundUi();scheduleSave();},{passive:false});
  btn.addEventListener('contextmenu',e=>{e.preventDefault();openSoundPanel();});
  $('#sound-more')?.addEventListener('click',e=>{e.stopPropagation();openSoundPanel();});
  $('#sound-panel-close')?.addEventListener('click',()=>closeSoundPanel(true));
  document.querySelectorAll('[data-master-volume]').forEach(el=>el.addEventListener('input',e=>{let v=clamp(Number(e.target.value),0,1);settings.volume=v;if(v>0)settings.lastVolume=v;sound.configure(settings);updateSoundButton(sound.active);syncSoundUi();scheduleSave();}));
  document.querySelectorAll('#sound-panel [data-sound-toggle]').forEach(el=>el.addEventListener('change',()=>onSoundToggle(el.dataset.soundToggle,el.checked)));
  $('#sound-water-type')?.addEventListener('change',e=>{if(!PondAudio.WATERS.includes(e.target.value))return;settings.water=true;settings.waterType=e.target.value;sound.configure(settings);syncSoundUi();persist();soundHint();});
  $('#sound-music')?.addEventListener('change',e=>{const v=e.target.value;if(!PondAudio.MUSIC.includes(v)||v==='off')return;settings.music=v;settings.musicLast=v;sound.configure(settings);syncSoundUi();persist();soundHint();});
  $('#sound-noise')?.addEventListener('change',e=>{const v=e.target.value;const sources=[...PondAudio.NOISE_TYPES.filter(x=>x!=='off'),...PondAudio.CUSTOM_SOUNDS.map(s=>s.id)];if(!sources.includes(v))return;settings.noiseType=v;settings.noiseLast=v;sound.configure(settings);syncSoundUi();persist();soundHint();});
  document.querySelectorAll('#sound-panel [data-vol]').forEach(el=>el.addEventListener('input',()=>{const k=el.dataset.vol;if(!k)return;settings[k]=clamp(Number(el.value),0,1);sound.configure(settings);scheduleSave();}));
  const sp=$('#sound-panel');
  // 与 #panel 相同的开合行为：点遮罩外部 / 原生 Esc / 关闭按钮都关闭；关闭后用 close 事件同步 aria-expanded。
  sp?.addEventListener('click',e=>{if(e.target===sp){const r=sp.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSoundPanel(false);}});
  sp?.addEventListener('close',()=>{const b=$('#sound-button');if(b)b.setAttribute('aria-expanded','false');});
  document.addEventListener('keydown',e=>{if(e.key!=='Escape'||desktopSoundPanelOpen())return;const m=$('#sound-mini');if(m&&!m.hidden){hideSoundMini();if(wrap.contains(document.activeElement))btn.focus({preventScroll:true});}},true);
}
$('#sound-button').addEventListener('click',toggleSound);
initDesktopSoundUi();
if(settings.soundOn)syncSound();
document.addEventListener('visibilitychange',()=>{last=0;if(sound.context&&sound.active){if(document.hidden)sound.context.suspend();else sound.context.resume();}if(document.hidden)persist();else if(typeof refreshWallpaperCard==='function')refreshWallpaperCard();});
addEventListener('pagehide',persist);
function setPausedState(value){paused=!!value;last=0;if(sound.context&&sound.active){if(paused)sound.context.suspend();else sound.context.resume();}}
// For a host app (the Windows tray icon): switch weather, night or sound, pause the pond, read the current state.
window.pondControl={
  set(o={}){const nightWas=settings.night;if(typeof o.night==='boolean'||o.dayPhase!==undefined||o.moonPhase!==undefined)slowTone();if(['sunny','cloudy','rain','snow'].includes(o.weather)){stopFollowing(true);settings.weather=o.weather;weatherRequest++;}if(typeof o.night==='boolean'){stopFollowing(true);settings.night=o.night;settings.nightEco=nextNightEco(nightWas,settings.night,settings.nightEco);}if(['new','quarter','full','none'].includes(o.moonPhase)){stopFollowing(true);settings.moonPhase=o.moonPhase;}if(['dawn','noon','slant','dusk'].includes(o.dayPhase)){stopFollowing(true);settings.dayPhase=o.dayPhase;}if(SEASONS.some(([id])=>id===o.season)){stopFollowing(true);settings.background=o.season;applyBackground(true);}if(typeof o.soundOn==='boolean'){settings.soundOn=o.soundOn;syncSound();}if(settings.night!==nightWas)resize();applyWeather();pickVerse(false);persist();if(activePanel==='weather')renderWeather();return this.state();},
  pause(value){setPausedState(value);return this.state();},
  // 宿主（Windows 托盘）直接打开某个面板：fish / weather / settings
  open(panel){if(['fish','weather','settings'].includes(panel))openPanel(panel);return activePanel;},
  close(){if(dialog.open)dialog.close();return '';},
  state(){return{weather:settings.weather,night:settings.night,moonPhase:settings.moonPhase,dayPhase:settings.dayPhase,season:settings.background,autoWeather:settings.autoWeather,autoNow:settings.followNow,nowAt:settings.nowAt,nowOffset:settings.nowOffset,soundOn:sound.active,paused,fish:simulation.fish.length,queue:queue.length,fry:simulation.fish.filter(f=>f.fry).length};}
};
// A tap on the live wallpaper (CSS px): desktop follows the active skill (feed / 撩拨 / petals); Android follows the saved three-mode.
// 点壁纸：安卓按存档互动方式走（投喂落食 / 撩拨生态 / 原位落花，鱼食过密只起涟漪）；夜间有月且点到月/月影热区才捞月，白天与星夜无月不触发。
window.pondTap=(x,y)=>{
  if(clockAdjusting)return;
  if(!scene)return;
  if(!androidHost)return feedAt(x,y);
  if(typeof scene.moonHit==='function'&&scene.moonHit(x,y)){const ms=scene.scoopMoon();if(ms)sound.tap();return;}
  const action=pondTapAction(interact,simulation.food.length,androidHost);
  if(action==='feed'){feedMode=true;feedAt(x,y);}
  else if(action==='disturb'){disturbAt(x,y);}
  else if(action==='petal'){petalAt(x,y);}
  else{scene.startle(x,y);scene.drop(x,y,9*scene.scale,.9);simulation.scare(x,y,170*scene.scale);sound.tap();}
};
// Wallpaper Engine web wallpaper lifecycle and editable properties.
window.wallpaperPropertyListener={applyGeneralProperties(properties){if(properties.fps)hostFps=clamp(Number(properties.fps)||60,1,144);},applyUserProperties(properties){if(properties.weather&&['sunny','cloudy','rain','snow'].includes(properties.weather.value)){settings.followNow=false;settings.autoWeather=false;settings.weather=properties.weather.value;weatherRequest++;}if(properties.speed)settings.speed=clamp(Number(properties.speed.value)||1,.3,2);if(properties.showui)setZen(!properties.showui.value);for(const [p,k] of [['water','water'],['weathersound','weatherSound']])if(properties[p])settings[k]=!!properties[p].value;if(properties.rainamount)settings.rainAmount=clamp(Number(properties.rainamount.value)||0,0,1);if(properties.snowamount)settings.snowAmount=clamp(Number(properties.snowamount.value)||0,0,1);if(properties.watertype&&PondAudio.WATERS.includes(properties.watertype.value))settings.waterType=properties.watertype.value;if(properties.music&&PondAudio.MUSIC.includes(properties.music.value))settings.music=properties.music.value;if(properties.noise&&PondAudio.NOISE_TYPES.includes(properties.noise.value))settings.noiseType=properties.noise.value;if(properties.volume)settings.volume=clamp(Number(properties.volume.value)||0,0,1);applyWeather();if(properties.sound&&!!properties.sound.value!==sound.active)toggleSound();},setPaused:setPausedState};
