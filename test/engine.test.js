import test from 'node:test';
import assert from 'node:assert/strict';
import {interpret,plan} from '../src/engine.js';
import {createServer} from '../src/server.js';
import {database} from '../src/db.js';
test('intent parsing and clarification',()=>{
 assert.equal(interpret('compare Atlas').question.includes('Which products'),true);
 assert.deepEqual(interpret('compare Atlas and Nova').intent.products,['Atlas','Nova']);
 const p=interpret('export last month failed payments',new Date('2026-12-08')).intent;
 assert.equal(p.from,'2026-11-01');assert.equal(p.to,'2026-12-01');assert.equal(p.status,'failed');
});
test('BFS chooses shortest authorized path and alternate route',()=>{
 const p=interpret('export last month failed payments').intent;
 assert.equal(plan(p,'viewer'),null);
 assert.deepEqual(plan(p,'analyst').map(a=>a.id),['query_payments','generate_report']);
 assert.deepEqual(plan(p,'analyst',['query_payments']).map(a=>a.id),['open_payments','filter_payments','generate_report']);
});
test('API integration: permission, recovery, report, ticket mutation, audit',async t=>{
 const db=database(':memory:'), server=createServer(db);await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.close();db.close()});
 const base='http://127.0.0.1:'+server.address().port;
 const call=async(path,data,token)=>{const r=await fetch(base+'/api/'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},...(data?{body:JSON.stringify(data)}:{})});return [r.status,await r.json()]};
 assert.equal((await call('state'))[0],401);
 const [,viewer]=await call('login',{role:'viewer'});
 assert.equal((await call('plan',{input:'export last month failed payments'},viewer.token))[0],403);
 const [,analyst]=await call('login',{role:'analyst'});
 const [,p]=await call('plan',{input:'export last month failed payments'},analyst.token);
 assert.equal((await call('execute',{id:p.id},viewer.token))[0],404);
 const [status,result]=await call('execute',{id:p.id,simulateFailure:true},analyst.token);
 assert.equal(status,200);assert.equal(result.recovered,true);assert.equal(result.rows.length,8);
 assert.equal(result.rows.every(r=>r.status==='failed'),true);
 const csv=await fetch(base+'/api/reports/'+result.reportId,{headers:{Authorization:'Bearer '+analyst.token}});assert.equal(csv.status,200);assert.match(await csv.text(),/failed/);
 assert.equal((await call('execute',{id:p.id},analyst.token))[0],404);
 const [,a]=await call('login',{role:'admin'});
 const [,ticket]=await call('plan',{input:'Resolve ticket T-101'},a.token);
 const [,done]=await call('execute',{id:ticket.id},a.token);assert.equal(done.rows[0].status,'resolved');
 const [,state]=await call('state',undefined,a.token);assert.equal(state.tickets.find(t=>t.id==='T-101').status,'resolved');assert.ok(state.audit.some(e=>e.status==='completed'));
});
