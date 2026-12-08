import fs from 'node:fs';
import path from 'node:path';

import {launchChrome,connect,killChrome,sleep,expect,REPORT_DIR} from './lib.mjs';
const dir=path.join(REPORT_DIR,'category-scroll');
fs.mkdirSync(dir,{recursive:true});
const stamp='2026-12-09 12:00:00';
let id=0;
const categories=['餐饮','交通','购物','娱乐','居住','医疗','其他'].map(name=>({id:++id,name,type:'expense',icon:'📌',icon_key:'其他',is_preset:1,sort_order:id,created_at:stamp}));
for(const type of ['expense','income'])for(let i=1;i<=30;i++)categories.push({id:++id,name:`${type==='expense'?'支出':'收入'}分类${i}`,type,icon:'📌',icon_key:'其他',is_preset:0,sort_order:id,created_at:stamp});
const fixture=path.join(dir,'category-scroll-fixture.json');
fs.writeFileSync(fixture,JSON.stringify({app:'PureCash',version:3,exportedAt:stamp,categories,transactions:[],budgets:[],settings:[{key:'theme_mode',value:'light'}],quickTemplates:[],recurringBills:[]}));
const browser=await launchChrome();let ctx;let checks=0;
try {
 ctx=await connect({port:browser.port});
 const check=(v,label)=>{expect(v,label);checks++;console.log('PASS '+label);};
 const run=s=>ctx.evalJs(s);
 const geometry=()=>run(`(()=>{const e=document.querySelector('[data-testid="record-category-scroll"]');const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height,scroll:e.scrollTop,content:e.scrollHeight};})()`);
 const visible=label=>run(`(()=>{const e=document.querySelector('[aria-label='+JSON.stringify(${JSON.stringify(label)})+']');const b=document.querySelector('[data-testid="record-category-scroll"]').getBoundingClientRect();if(!e)return false;const r=e.getBoundingClientRect();return r.top>=b.top-1&&r.bottom<=b.bottom+1&&r.height>0;})()`);
 const shot=async name=>{const {data}=await ctx.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(dir,name+'.png'),Buffer.from(data,'base64'));};
 await ctx.setViewport(390,844);await ctx.navigate('http://localhost:8082');await ctx.waitText('还没有账单记录',120000);
 await ctx.clickText('我的');await ctx.waitText('从备份恢复');ctx.nextFile=fixture;ctx.acceptConfirm=/恢复会覆盖/;await ctx.clickText('从备份恢复');await sleep(700);
 await ctx.clickText('首页');await ctx.clickLabel('记一笔');await ctx.waitText('选择分类');
 for(const [width,height,type,label] of [[390,844,'expense','新增测试'],[320,568,'expense','小屏新增'],[390,844,'income','收入新增']]){
  await ctx.setViewport(width,height);await sleep(300);
  if(type==='income')await ctx.clickText('收入');
  await run(`document.querySelector('[data-testid="record-category-scroll"]').scrollTop=0`);await sleep(200);
  const g=await geometry();console.log('Scroll viewport '+JSON.stringify(g));check(g.height>50&&g.content>g.height,`${width}px category viewport bounded`);
  await ctx.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:width/2,y:(g.top+g.bottom)/2,deltaX:0,deltaY:600});await sleep(350);
  check((await geometry()).scroll>0,`${width}px can scroll by gesture`);
  const lastRowDelta=await run(`(()=>{const body=document.querySelector('[data-testid="record-category-scroll"]');return document.querySelector('[aria-label="新增分类"]').getBoundingClientRect().top-body.getBoundingClientRect().top-8;})()`);
  await ctx.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:width/2,y:(g.top+g.bottom)/2,deltaX:0,deltaY:lastRowDelta});await sleep(350);
  check(await visible('新增分类'),`${width}px last row reachable`);
  await ctx.clickLabel('新增分类');await ctx.waitText('选一个图标');await ctx.typeIntoInput('input[placeholder^="如：咖啡"]',label);await ctx.clickText('保存');await sleep(650);
  check(await visible('分类 '+label),`${width}px newly created category automatically visible`);
  check(await run(`getComputedStyle(document.querySelector('[aria-label="分类 ${label}"]')).backgroundColor!=='rgba(0, 0, 0, 0)'`),`${width}px newly created category highlighted`);
  await shot(`category-scroll-${width}-${type}`);
 }
 await ctx.clickLabel('1');await ctx.clickLabel('2');await ctx.clickText('保存');await ctx.waitText('收入新增');check((await ctx.bodyText()).includes('+12.00'),'new category can be used to save a record');
 console.log(`Category scroll: ${checks} checks passed`);
}catch(e){try{await ctx?.evalJs('document.body.innerText').then(t=>console.log(t.slice(-1600)));const {data}=await ctx.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(dir,'category-scroll-failed.png'),Buffer.from(data,'base64'));}catch{}throw e;}
finally{ctx?.close();killChrome(browser);}
