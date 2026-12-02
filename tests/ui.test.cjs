const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs');
const path=require('path');
const vm=require('vm');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');

// index.html 里的按钮 → 面板 / 图标，是 1.2.6 那类「两个按钮指向同一页」回归的守卫：
// 图标名写错会静默退回太阳图标，面板名写错会静默换成另一页，二者在浏览器里都不报错。
const buttons=[...html.matchAll(/<button\b[^>]*>/g)].map(m=>m[0]);
const attr=(tag,name)=>{const m=new RegExp(`${name}="([^"]*)"`).exec(tag);return m?m[1]:null;};
const iconKeys=[...app.matchAll(/^\s{2}'?([a-z][a-z-]*)'?:'/gm)].map(m=>m[1]);
const panelTypes=[...app.matchAll(/\{fish:renderFish,weather:renderWeather,settings:renderSettings\}/g)].length
  ? ['fish','weather','settings'] : [];

test('index.html 用到的每个图标都在 ICONS 里有定义',()=>{
  const used=[...new Set(buttons.map(b=>attr(b,'data-icon')).filter(Boolean))];
  assert.ok(used.length>0,'没找到 data-icon');
  const missing=used.filter(name=>!iconKeys.includes(name));
  assert.deepEqual(missing,[],`图标未定义，会被静默替换成太阳：${missing.join(', ')}`);
});

test('index.html 的每个 data-panel 都能打开对应面板',()=>{
  const used=[...new Set(buttons.map(b=>attr(b,'data-panel')).filter(Boolean))];
  assert.ok(panelTypes.length>0,'app.js 里没找到 openPanel 的分发表');
  const unknown=used.filter(name=>!panelTypes.includes(name));
  assert.deepEqual(unknown,[],`未知面板名：${unknown.join(', ')}`);
});

test('右上角信息卡的按钮打开四时/此刻此地，而与池塘设置区分',()=>{
  const gear=buttons.find(b=>attr(b,'id')==='wf-gear');
  assert.ok(gear,'index.html 里没有 #wf-gear');
  assert.equal(attr(gear,'data-panel'),'weather','右上角按钮应打开四时（含此刻此地），不是池塘设置');
  assert.notEqual(attr(gear,'data-icon'),'sliders','不应与底栏池塘设置撞图标');
  const dockSettings=buttons.filter(b=>attr(b,'data-panel')==='settings');
  assert.ok(dockSettings.length>=1,'底栏仍应保留池塘设置入口');
});

// Windows 托盘的「设置」要能直接跳到面板：宿主通过 pondControl.open 调用，名字写错就只会静默失败。
const win=fs.readFileSync(path.join(root,'native','windows','PondWindows.cs'),'utf8');
const pond=fs.readFileSync(path.join(root,'native','windows','PondApp.cs'),'utf8');

test('页面暴露 pondControl.open，且只接受存在的面板',()=>{
  assert.ok(/open\(panel\)\{if\(\[[^\]]*'fish'[^\]]*'weather'[^\]]*'settings'[^\]]*\]\.includes\(panel\)\)openPanel\(panel\)/.test(app),
    'app.js 应暴露 pondControl.open(panel) 并校验面板名');
  assert.ok(app.includes('window.pondControl={'),'宿主接口缺失');
});

test('托盘菜单有设置入口，能直达四时与池塘设置',()=>{
  assert.ok(pond.includes('new ToolStripMenuItem("设置")'),'托盘缺少「设置」子菜单');
  assert.ok(pond.includes('OpenWindow("weather")'),'缺少直达四时的入口');
  assert.ok(pond.includes('OpenWindow("settings")'),'缺少直达池塘设置的入口');
  assert.ok(/season\s*=\s*value;/.test(pond),'托盘应能直接切季节');
});

test('窗口加载完成后才下发面板命令',()=>{
  assert.ok(win.includes('NavigationCompleted')&&win.includes('onReady'),'应在页面加载完成后执行面板命令');
  assert.ok(win.includes('pondControl&&pondControl.open('),'宿主下发的脚本应调用 pondControl.open');
});

test('城市卡显示城市与省份，存档同步不丢省份',()=>{
  assert.ok(app.includes("cityPlace?cityLabel(cityPlace):'未选城市'"),
    '城市卡应复用 cityLabel，不能把第 0 项城市名过滤掉');
  assert.ok(/settings\.location=\{name:l\.name\.slice\(0,80\),province:typeof l\.province==='string'\?l\.province\.slice\(0,80\):'',latitude:/.test(app),
    'readSettings 应保留 province，否则重开或窗口同步后省份丢失');
});

test('连续查询时，旧请求的取消/失败不能覆盖新查询的本地结果',async()=>{
  const source=app.match(/async function searchCity\(e\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(source,'找不到 searchCity');
  const results={isConnected:true,textContent:''};
  const button={isConnected:true,disabled:false,textContent:'查询'};
  const input={value:'Paris'};
  require('../cities.js');
  const context=vm.createContext({
    AbortController,setTimeout,clearTimeout,PondCities:globalThis.PondCities,
    $:s=>s==='#city-results'?results:s==='#city-form button'?button:input,
    renderCityResults:(box,list)=>{box.textContent=list.map(p=>p.short+' · '+p.province).join(' | ');},
    // 模拟上一请求正在联网，第二次查询触发 abort 后以 null 返回。
    geocodeCity:(name,signal)=>new Promise(resolve=>{
      if(signal.aborted)return resolve(null);
      signal.addEventListener('abort',()=>resolve(null),{once:true});
    })
  });
  vm.runInContext('let citySearchController=null;'+source,context);
  const previous=context.searchCity({preventDefault(){}});
  input.value='洛阳';
  await context.searchCity({preventDefault(){}});
  await previous;
  assert.equal(results.textContent,'洛阳 · 河南');
  assert.equal(button.disabled,false);
});
