import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
export function database(file='data/intentflow.sqlite'){
 if(file!==':memory:')mkdirSync('data',{recursive:true});
 const db=new DatabaseSync(file);
 db.exec(`CREATE TABLE IF NOT EXISTS products(name TEXT PRIMARY KEY, price INTEGER, rating REAL, stock INTEGER);
 CREATE TABLE IF NOT EXISTS payments(id TEXT PRIMARY KEY,date TEXT,customer TEXT,amount INTEGER,status TEXT,reason TEXT);
 CREATE TABLE IF NOT EXISTS tickets(id TEXT PRIMARY KEY,subject TEXT,status TEXT);
 CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,owner TEXT,created TEXT,csv TEXT,rows INTEGER);
 CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,actor TEXT,run TEXT,at TEXT,action TEXT,status TEXT,detail TEXT);`);
 if(!db.prepare('SELECT count(*) n FROM products').get().n){
 for(const a of [['Atlas',49999,4.6,12],['Nova',39999,4.4,25],['Pulse',59999,4.8,8],['Orbit',29999,4.1,30]])db.prepare('INSERT INTO products VALUES (?,?,?,?)').run(...a);
 const now=new Date();
 for(let m=-1;m<=0;m++)for(let i=1;i<=24;i++){const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+m,Math.min(i,25))).toISOString().slice(0,10);const status=i%3===0?'failed':i%5===0?'pending':'paid';db.prepare('INSERT INTO payments VALUES (?,?,?,?,?,?)').run('P-'+d.slice(0,7)+'-'+i,d,['Aarav','Meera','Kabir','Anaya'][i%4],900+i*375,status,status==='failed'?['Insufficient funds','Gateway timeout','Card declined'][Math.floor(i/3)%3]:'');}
 db.prepare('INSERT INTO tickets VALUES (?,?,?)').run('T-101','Payment status mismatch','open');db.prepare('INSERT INTO tickets VALUES (?,?,?)').run('T-102','Invoice delivery issue','open');
 }
 return db;
}
