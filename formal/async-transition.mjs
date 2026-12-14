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
// An executable two-term delayed-reply schedule complements the single-term
// exhaustive graph. This is a targeted schedule, not a two-term exhaustive graph.
function replayTrace(order,mutation=false,crashBeforeDelivery=false){
  const nodes=Array.from({length:3},()=>({term:0,vote:-1,role:'follower',online:true,acks:new Set()}));
  const elected=new Map(),issued=new Set();
  function start(c){
    const n=nodes[c];assert.ok(n.online);n.term++;n.vote=c;n.role='candidate';n.acks=new Set([c]);
  }
  function request(c,v){
    const candidate=nodes[c],n=nodes[v];assert.ok(candidate.online&&candidate.role==='candidate'&&n.online);
    const term=candidate.term;
    if(term<n.term)return null;
    if(term>n.term){n.term=term;n.vote=-1;n.role='follower';n.acks.clear();}
    if(n.vote!==-1&&n.vote!==c)return null;
    n.vote=c;
    const reply={candidate:c,voter:v,term};issued.add(JSON.stringify(reply));return reply;
  }
  function deliver(reply){
    assert.ok(issued.has(JSON.stringify(reply)));
    const n=nodes[reply.candidate];
    if(!n.online||n.role!=='candidate'||!mutation&&reply.term!==n.term)return false;
    n.acks.add(reply.voter);
    if(n.acks.size>=2){
      n.role='leader';
      if(!elected.has(n.term))elected.set(n.term,new Set());
      elected.get(n.term).add(reply.candidate);
    }
    return true;
  }
  start(0);
  const old=request(0,1);assert.ok(old&&old.term===1);
  // Old response is withheld. Candidate 0 retries in term 2, while
  // candidate 2 also reaches term 2 and gets voter 1's new durable vote.
  start(0);start(2);start(2);
  const fresh=request(2,1);assert.ok(fresh&&fresh.term===2);
  assert.equal(request(0,1),null);
  if(crashBeforeDelivery){
    const n=nodes[0];n.online=false;n.role='follower';n.acks.clear();
    n.online=true;assert.equal(n.term,2);assert.equal(n.vote,0);
  }
  const accepted=[];
  for(const action of order)accepted.push(deliver(action==='fresh'?fresh:old));
  return {accepted,leaders:[...(elected.get(2)??[])].sort(),node0Votes:[...nodes[0].acks]};
}
const orders=[['old','old','fresh'],['old','fresh','old'],['fresh','old','old']];
let termTraces=0;
for(const order of orders)for(const crashed of [false,true]){
  const safe=replayTrace(order,false,crashed);
  assert.deepEqual(safe.leaders,[2]);
  assert.equal(safe.accepted.filter(Boolean).length,1);
  assert.ok(!safe.node0Votes.includes(1));
  termTraces++;
}
for(const order of orders){
  const bad=replayTrace(order,true);
  assert.deepEqual(bad.leaders,[0,2],'stale reply mutation must violate election safety');
}
console.log(JSON.stringify({baseline,mutant,termTraces,staleReplyMutantTraces:orders.length,scope:'single-term exhaustive plus targeted two-term traces'}));
