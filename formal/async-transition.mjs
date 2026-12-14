import assert from 'node:assert/strict';
const N=3, bits=[1,2,4], count=x=>bits.filter(b=>x&b).length;
const initial={online:7,vote:[-1,-1,-1],candidate:0,acks:[0,0,0],messages:[0,0,0],elected:0};
const key=s=>JSON.stringify(s);
function explore(mutant='none'){
  const q=[initial],seen=new Set([key(initial)]);
  let edges=0,crashes=0,deliveries=0,leaders=0;
  for(let i=0;i<q.length;i++){
    const s=q[i];
    if(count(s.elected)>1)return {violation:'two leaders in one term',states:q.length,edges};
    if(s.elected)leaders++;
    const add=(f,kind)=>{
      const n=structuredClone(s);f(n);
      if(key(n)===key(s))return;
      edges++;if(kind==='crash')crashes++;if(kind==='deliver')deliveries++;
      const k=key(n);if(!seen.has(k)){seen.add(k);q.push(n);}
    };
    for(let c=0;c<N;c++){
      const cb=bits[c];
      if(s.online&cb){
        add(n=>{n.online&=~cb;n.candidate&=~cb;n.acks[c]=0;if(mutant==='forget-vote')n.vote[c]=-1;},'crash');
        if(s.vote[c]===-1)add(n=>{n.vote[c]=c;n.candidate|=cb;n.acks[c]=cb;},'start');
      }else add(n=>{n.online|=cb;},'restart');
      if(!(s.online&cb)||!(s.candidate&cb))continue;
      for(let v=0;v<N;v++){
        const vb=bits[v];
        if(v!==c&&(s.online&vb)&&(s.vote[v]===-1||s.vote[v]===c)){
          add(n=>{n.vote[v]=c;n.messages[c]|=vb;},'grant');
        }
        if(s.messages[c]&vb)add(n=>{n.acks[c]|=vb;},'deliver');
      }
      if(count(s.acks[c])>=2)add(n=>{n.elected|=cb;},'elect');
    }
    assert.ok(q.length<500000,'exploration bound exceeded');
  }
  return {states:q.length,edges,crashes,deliveries,leaders};
}
const baseline=explore();
assert.ok(!baseline.violation&&baseline.crashes>0&&baseline.deliveries>0&&baseline.leaders>0);
const mutant=explore('forget-vote');
assert.equal(mutant.violation,'two leaders in one term');
// Response acceptance at a new term is a separate bounded rule, not part of
// the above single-term state graph.
const accept=(current,candidate,responseTerm,responseCandidate)=>current===responseTerm&&candidate===responseCandidate;
let termChecks=0;
for(const current of [1,2])for(const candidate of [0,1,2])for(const term of [1,2])for(const sender of [0,1,2]){
  assert.equal(accept(current,candidate,term,sender),current===term&&candidate===sender);termChecks++;
}
assert.ok(!accept(2,0,1,0));
console.log(JSON.stringify({baseline,mutant,termChecks,scope:'bounded asynchronous election only'}));
