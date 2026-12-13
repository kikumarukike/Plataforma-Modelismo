import mongoose from 'mongoose';
await mongoose.connect('mongodb://quique:xYfwmEtMWzKh1xgg@ac-1gru9bj-shard-00-00.ggzuvcb.mongodb.net:27017,ac-1gru9bj-shard-00-01.ggzuvcb.mongodb.net:27017,ac-1gru9bj-shard-00-02.ggzuvcb.mongodb.net:27017/hobby_events?tls=true&replicaSet=atlas-cu5zzq-shard-0&authSource=admin&retryWrites=true&w=majority&serverSelectionTimeoutMS=15000');
const db = mongoose.connection.db;
const ev = await db.collection('events').findOne({name:/Model Toys/i});
const activeJudges = new Set(ev.judges.map(j=>String(j.modelist)));

const asg = await db.collection('judgeassignments').find({event:ev._id}).toArray();
const pres = await db.collection('preselections').find({event:ev._id}).toArray();
const scores = await db.collection('scores').find({event:ev._id}).toArray();

const catName = new Map(ev.categories.map(c=>[String(c._id), c.name]));
const staleA = asg.filter(a=>!activeJudges.has(String(a.judge)));
const staleP = pres.filter(p=>!activeJudges.has(String(p.judge)));
const staleS = scores.filter(s=>!activeJudges.has(String(s.judge)));
console.log('assignments huérfanos:', staleA.map(a=>`${catName.get(String(a.category))} (juez ${a.judge})`));
console.log('preselections huérfanas:', staleP.map(p=>`${catName.get(String(p.category))} (juez ${p.judge})`));
console.log('scores huérfanos:', staleS.length);
// estado por categoría: asignados vs sometidos
const byCat = {};
for (const a of asg) (byCat[String(a.category)] ??= {a:0,s:0}).a++;
for (const p of pres) if (activeJudges.has(String(p.judge))) (byCat[String(p.category)] ??= {a:0,s:0}).s++;
for (const [cid,v] of Object.entries(byCat)) if (v.a!==v.s) console.log('pendiente:', catName.get(cid), v);
await mongoose.disconnect();
