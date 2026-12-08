import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {database} from './db.js';
import {interpret,plan,roles} from './engine.js';
const safeCsv=x=>'"'+String(x??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
export function createServer(db=database()){
 const sessions=new Map(), workflows=new Map();
 function log(actor,run,action,status,detail){db.prepare('INSERT INTO audit(actor,run,at,action,status,detail) VALUES(?,?,?,?,?,?)').run(actor,run,new Date().toISOString(),action,status,detail);}
 const query=p=>db.prepare('SELECT * FROM payments WHERE date>=? AND date<? AND (?=\'all\' OR status=?) ORDER BY date,id').all(p.from,p.to,p.status,p.status);
 return http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'); const path=url.pathname;
 const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(obj));};
 const body=async()=>{let s='';for await(const c of req){s+=c;if(s.length>16000)throw Error('Request too large');}return JSON.parse(s||'{}');};
 try{
 if(req.method==='GET'&&['/','/app.js','/style.css'].includes(path)){const f=path==='/'?'index.html':path.slice(1);res.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html':f.endsWith('.js')?'text/javascript':'text/css','Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'});return res.end(await readFile(new URL('../public/'+f,import.meta.url)));}
 if(path==='/api/login'&&req.method==='POST'){const {role}=await body();if(!Object.hasOwn(roles,role))return send(400,{error:'Invalid demo role'});const token=randomUUID();sessions.set(token,{role,expires:Date.now()+3600000});return send(200,{token,role});}
 const token=req.headers.authorization?.replace(/^Bearer /,'');const session=sessions.get(token);if(!session||session.expires<Date.now())return send(401,{error:'Start a demo session.'});const role=session.role;
 if(path==='/api/state'&&req.method==='GET')return send(200,{products:db.prepare('SELECT * FROM products').all(),payments:db.prepare('SELECT * FROM payments ORDER BY date DESC').all(),tickets:db.prepare('SELECT * FROM tickets').all(),reports:db.prepare('SELECT id,created,rows FROM reports WHERE owner=? ORDER BY created DESC').all(role),audit:db.prepare('SELECT * FROM audit WHERE actor=? ORDER BY id DESC LIMIT 80').all(role)});
 if(path==='/api/plan'&&req.method==='POST'){
 const {input,context}=await body();if(typeof input!=='string'||input.length>500)return send(400,{error:'Enter a command of up to 500 characters.'});
 const result=interpret((typeof context==='string'?context+' ':'')+input); if(result.question)return send(200,result);
 const id=randomUUID();const steps=plan(result.intent,role);if(!steps){log(role,id,'plan','denied','Role cannot complete requested goal');return send(403,{error:'Your role cannot complete this goal. Try an authorized role.'});}
 workflows.set(id,{id,token,intent:result.intent,steps,created:Date.now()});log(role,id,'plan','ready',steps.map(s=>s.id).join(' / '));return send(200,{id,intent:result.intent,steps});
 }
 if(path==='/api/execute'&&req.method==='POST'){
 const {id,simulateFailure}=await body();const w=workflows.get(id);if(!w||w.token!==token||Date.now()-w.created>300000)return send(404,{error:'Plan expired or unavailable.'});workflows.delete(id);
 let steps=w.steps,rows=[],view='',reportId=null;const events=[];let pos=0,recovered=false;
 const record=(a,status,detail)=>{log(role,id,a,status,detail);events.push({action:a,status,detail});};
 while(pos<steps.length){const a=steps[pos++];if(!roles[role].includes(a.cap)){record(a.id,'denied','Permission check failed');return send(403,{error:'Permission denied',events});}
 try{
 if(simulateFailure&&!recovered&&a.id==='query_payments'){record(a.id,'failed','Simulated direct-query timeout');const alternate=plan(w.intent,role,['query_payments']);if(!alternate)throw Error('No recovery route');steps=alternate;pos=0;recovered=true;record('replan','recovered','Selected alternate page + filter route');continue;}
 switch(a.id){
 case 'select_products':rows=db.prepare('SELECT * FROM products WHERE name IN ('+w.intent.products.map(()=>'?').join(',')+')').all(...w.intent.products);if(rows.length!==w.intent.products.length)throw Error('Product selection incomplete');break;
 case 'compare_products':view='products';if(rows.length<2)throw Error('Comparison requires two products');break;
 case 'open_payments':view='payments';break;
 case 'query_payments':case 'filter_payments':rows=query(w.intent);if(rows.some(r=>r.date<w.intent.from||r.date>=w.intent.to||(w.intent.status!=='all'&&r.status!==w.intent.status)))throw Error('Filter verification failed');break;
 case 'explain_payments':view='payments';break;
 case 'generate_report':{const keys=['id','date','customer','amount','status','reason'];const csv=[keys.join(','),...rows.map(r=>keys.map(k=>safeCsv(r[k])).join(','))].join('\n');reportId=randomUUID();db.prepare('INSERT INTO reports VALUES (?,?,?,?,?)').run(reportId,role,new Date().toISOString(),csv,rows.length);if(db.prepare('SELECT rows FROM reports WHERE id=?').get(reportId)?.rows!==rows.length)throw Error('Report verification failed');view='reports';break;}
 case 'find_ticket':{const ticket=db.prepare('SELECT * FROM tickets WHERE id=?').get(w.intent.ticket);if(!ticket)throw Error('Ticket not found');rows=[ticket];break;}
 case 'resolve_ticket':db.prepare("UPDATE tickets SET status='resolved' WHERE id=?").run(w.intent.ticket);rows=[db.prepare('SELECT * FROM tickets WHERE id=?').get(w.intent.ticket)];if(rows[0]?.status!=='resolved')throw Error('Ticket state verification failed');view='tickets';break;
 }
 record(a.id,'verified','Postcondition satisfied');
 }catch(e){record(a.id,'failed',e.message);return send(422,{error:e.message,events});}
 }
 record('workflow','completed','Expected goal state verified');return send(200,{view,rows,reportId,events,recovered});
 }
 if(path.startsWith('/api/reports/')&&req.method==='GET'){const r=db.prepare('SELECT * FROM reports WHERE id=? AND owner=?').get(path.split('/').pop(),role);if(!r||!roles[role].includes('export'))return send(404,{error:'Report unavailable'});res.writeHead(200,{'Content-Type':'text/csv','Content-Disposition':'attachment; filename="intentflow-report.csv"'});return res.end(r.csv);}
 return send(404,{error:'Not found'});
 }catch(e){return send(400,{error:e.message});}
 });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const port=Number(process.env.PORT||3000);createServer().listen(port,()=>console.log('IntentFlow OS running on http://localhost:'+port));}
