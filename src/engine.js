const months=['january','february','march','april','may','june','july','august','september','october','november','december'];
export function interpret(input, now=new Date()){
 const q=input.trim().toLowerCase();
 const goal=/compar/.test(q)?'compare':/report|export|csv/.test(q)?'report':/payment|transaction|declin|fail/.test(q)?'investigate':/resolve|close ticket/.test(q)?'resolve':null;
 if(!goal)return {question:'Choose a goal: compare products, investigate payments, export a report, or resolve a ticket.'};
 const p={goal};
 if(goal==='compare'){
  p.products=['Atlas','Nova','Pulse','Orbit'].filter(x=>new RegExp('\\b'+x.toLowerCase()+'\\b').test(q));
  if(p.products.length<2)return {question:'Which products should I compare? Choose at least two: Atlas, Nova, Pulse, Orbit.'};
 }else if(goal==='resolve'){
  p.ticket=q.match(/\bt-\d+\b/i)?.[0].toUpperCase();
  if(!p.ticket)return {question:'Which ticket should I resolve? Enter its ID, such as T-101.'};
 }else{
  p.status=/fail|declin/.test(q)?'failed':/success|paid/.test(q)?'paid':/pending/.test(q)?'pending':'all';
  const prev=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-1,1));
  const cur=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
  const key=d=>d.toISOString().slice(0,10);
  if(/last month|previous month/.test(q)){p.from=key(prev);p.to=key(cur);}
  else if(/this month/.test(q)){p.from=key(cur);p.to=key(new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1)));}
  else if(/all time|all payments|all transactions/.test(q)){p.from='2000-01-01';p.to='2100-01-01';}
  else {const m=months.findIndex(m=>q.includes(m));if(m>=0){const y=Number(q.match(/\b20\d{2}\b/)?.[0]||now.getUTCFullYear());p.from=key(new Date(Date.UTC(y,m,1)));p.to=key(new Date(Date.UTC(y,m+1,1)));}else return {question:'Which period? Try last month, this month, a named month, or all time.'};}
 }
 return {intent:p};
}
export const actions=[
 {id:'select_products',label:'Select requested products',from:'start',to:'products',goals:['compare'],cap:'read'},
 {id:'compare_products',label:'Build comparison view',from:'products',to:'done',goals:['compare'],cap:'read'},
 {id:'open_payments',label:'Open payments workspace',from:'start',to:'payment_page',goals:['investigate','report'],cap:'read'},
 {id:'filter_payments',label:'Filter payment records',from:'payment_page',to:'filtered',goals:['investigate','report'],cap:'read'},
 {id:'query_payments',label:'Query matching payments directly',from:'start',to:'filtered',goals:['investigate','report'],cap:'read'},
 {id:'explain_payments',label:'Display payment reasons',from:'filtered',to:'done',goals:['investigate'],cap:'read'},
 {id:'generate_report',label:'Persist a downloadable CSV report',from:'filtered',to:'done',goals:['report'],cap:'export'},
 {id:'find_ticket',label:'Find requested ticket',from:'start',to:'ticket',goals:['resolve'],cap:'read'},
 {id:'resolve_ticket',label:'Update ticket status to resolved',from:'ticket',to:'done',goals:['resolve'],cap:'write'}
];
export const roles={viewer:['read'],analyst:['read','export'],admin:['read','export','write']};
export function plan(intent,role,excluded=[]){
 const queue=[['start',[]]],seen=new Set(['start']);
 while(queue.length){const [state,path]=queue.shift();if(state==='done')return path;for(const a of actions){if(a.from!==state||!a.goals.includes(intent.goal)||excluded.includes(a.id)||!roles[role]?.includes(a.cap)||seen.has(a.to))continue;seen.add(a.to);queue.push([a.to,[...path,a]]);}}
 return null;
}
