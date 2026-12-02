const test=require('node:test');
const assert=require('node:assert/strict');
require('../cities.js');
const {search,searchLocal,rankRemote,regionOf,shortOf}=globalThis.PondCities;

// Open-Meteo 的真实返回（2026-12 实测）：中文索引里只有同名村庄，真洛阳不出现。
const LUOYANG_RAW=[
  {name:'洛阳',admin1:'福建省',admin2:'泉州市',country:'中国',country_code:'CN',population:66188,feature_code:'PPL',latitude:24.95938,longitude:118.683},
  {name:'洛阳',admin1:'江苏',admin2:'常州市',country:'中国',country_code:'CN',feature_code:'PPLA4',latitude:31.647,longitude:120.07651},
  {name:'洛阳',admin1:'广东',admin2:'韶关市',country:'中国',country_code:'CN',feature_code:'PPLA4',latitude:24.67827,longitude:113.04364},
  {name:'洛阳',admin1:'贵州',admin2:'贵阳市',country:'中国',country_code:'CN',feature_code:'PPL',latitude:26.7672,longitude:106.267}
];
const TAIWAN_RAW=[
  {name:'台湾',admin1:'台湾',country:'台湾',country_code:'TW',population:23451837,feature_code:'PCLI',latitude:24,longitude:121}
];
const HANZHONG_RAW=[
  {name:'Hanzhong',admin1:'陕西',country:'中国',country_code:'CN',population:1006557,feature_code:'PPLA2',latitude:33.07507,longitude:107.02214},
  {name:'Hanzhong',admin1:'河南',country:'中国',country_code:'CN',feature_code:'PPL',latitude:32.87667,longitude:112.65083}
];

test('汉字地名：洛阳落在河南，不被同名村庄顶掉',()=>{
  const hit=search('洛阳',LUOYANG_RAW,6);
  assert.equal(hit[0].short,'洛阳');
  assert.equal(hit[0].province,'河南');
  assert.ok(hit.every(r=>r.province!=='福建'),'不应出现福建的洛阳村');
});

test('汉字地名：汉中能查到（Open-Meteo 中文索引查不到）',()=>{
  const hit=search('汉中',[],6);
  assert.equal(hit.length,1);
  assert.equal(hit[0].short,'汉中');
  assert.equal(hit[0].province,'陕西');
  assert.ok(Math.abs(hit[0].latitude-33.08)<0.2&&Math.abs(hit[0].longitude-107.03)<0.2);
});

test('境外城市：台湾属于中国，行政区记台湾省',()=>{
  const region=regionOf(TAIWAN_RAW[0]);
  assert.equal(region.country,'中国');
  assert.equal(region.province,'台湾省');
  const hit=search('台湾',TAIWAN_RAW,6);
  assert.ok(hit.length>0);
  assert.ok(hit.every(r=>r.country==='中国'));
  assert.equal(hit[0].short,'台湾');
});

test('境外城市：香港澳门同样归中国',()=>{
  assert.equal(regionOf({country:'中国香港',country_code:'HK'}).province,'香港特别行政区');
  assert.equal(regionOf({country:'中国澳门',country_code:'MO'}).province,'澳门特别行政区');
  assert.equal(regionOf({country:'China',country_code:'CN',admin1:'新疆维吾尔自治区'}).province,'新疆');
});

test('拼音查询：外网结果按首府与人口排序，村庄被剔除',()=>{
  const hit=search('Hanzhong',HANZHONG_RAW,6);
  assert.equal(hit[0].short,'Hanzhong');
  assert.equal(hit[0].province,'陕西');
  assert.ok(hit.every(r=>r.feature!=='PPL'),'有行政中心结果时不该再列村庄');
});

test('省份查询：输入省名列出该省城市，省会优先且不被 6 条上限截断',()=>{
  const hit=search('陕西',[],6);
  assert.equal(hit.length,10);
  assert.equal(hit[0].short,'西安');
  assert.ok(hit.every(r=>r.province==='陕西'));
  assert.ok(hit.some(r=>r.short==='汉中'));
  assert.ok(hit.some(r=>r.short==='榆林'));
});

test('简称规则：自治州与特别行政区都能截短',()=>{
  assert.equal(shortOf('恩施土家族苗族自治州'),'恩施');
  assert.equal(shortOf('黔东南苗族侗族自治州'),'黔东南');
  assert.equal(shortOf('巴音郭楞蒙古自治州'),'巴音郭楞');
  assert.equal(shortOf('香港特别行政区'),'香港');
  assert.equal(shortOf('神农架林区'),'神农架');
});

test('城市表覆盖：388 条，含直辖市与港澳台',()=>{
  const names=globalThis.PondCities.TABLE.map(c=>c.name);
  for(const n of ['北京市','上海市','洛阳市','汉中市','商洛市','许昌市','连云港市','台北市','香港特别行政区','澳门特别行政区']) {
    assert.ok(names.includes(n),`缺 ${n}`);
  }
  assert.equal(names.length,388);
  assert.ok(searchLocal('',6).length===0,'空查询应返回空');
});

test('结果去重与上限',()=>{
  const hit=search('市',[],6);
  assert.ok(hit.length<=6);
  const dup=rankRemote([...LUOYANG_RAW,LUOYANG_RAW[0]],'洛阳');
  const keys=dup.map(r=>r.latitude.toFixed(1)+','+r.longitude.toFixed(1));
  assert.equal(new Set(keys).size,keys.length);
});

// 实测 Open-Meteo：查 new york 时纽约市标的是 PPL，内布拉斯加一个小县城标 PPLA2。
const NEWYORK_RAW=[
  {name:'紐約市',admin1:'纽约州',country:'美国',country_code:'US',population:8804190,feature_code:'PPL',latitude:40.71427,longitude:-74.00597},
  {name:'约克',admin1:'內布拉斯加州',country:'美国',country_code:'US',population:7864,feature_code:'PPLA2',latitude:40.86807,longitude:-97.592},
  {name:'New York',admin1:'英格兰',country:'英国',country_code:'GB',feature_code:'PPL',latitude:53.08333,longitude:-0.15}
];

test('人口权重高于首府标签：纽约排在约克前面',()=>{
  const hit=rankRemote(NEWYORK_RAW,'new york');
  assert.equal(hit[0].short,'紐約');
  assert.ok(hit[0].population>hit[1].population);
});

test('展示文案：同名省市不重复，境外才补国家',()=>{
  const {label}=globalThis.PondCities;
  assert.equal(label({short:'上海',province:'上海',country:'中国'}),'上海');
  assert.equal(label({short:'洛阳',province:'河南',country:'中国'}),'洛阳 · 河南');
  assert.equal(label({short:'巴黎',province:'法兰西岛',country:'法国'}),'巴黎 · 法兰西岛 · 法国');
});
