// Bounded abstract host model, not a native Atto refinement proof.
function verify(){
 const N=3, cap=2, maxTerm=4;
 const initial={term:0,leader:-1,logs:[[],[],[]],committed:[]};
 const key=s=>JSON.stringify(s), clone=s=>JSON.parse(key(s)), eq=(a,b)=>key(a)===key(b);
 const assert=(v,m)=>{if(!v)throw Error(m)};
 const fresh=(a,b)=> (a.at(-1)||0)>(b.at(-1)||0)||((a.at(-1)||0)===(b.at(-1)||0)&&a.length>=b.length);
 const prefix=(a,b)=>a.length<=b.length&&a.every((x,i)=>x===b[i]);
 const quorum=[3,5,6,7], has=(m,i)=>(m&(1<<i))!==0;
 function next(s,mut=0){
  const out=[];
  if(s.term<maxTerm)for(let i=0;i<N;i++)for(const m of quorum){
   if(!has(m,i))continue;
   if(!s.logs.every((l,j)=>!has(m,j)||mut===1||fresh(s.logs[i],l)))continue;
   const n=clone(s);n.term++;n.leader=i;out.push(n);
  }
  if(s.leader<0)return out;
  const l=s.logs[s.leader];
  if(l.length<cap&&!l.includes(s.term)){
   const n=clone(s);n.logs[s.leader].push(s.term);out.push(n);
  }
  for(let j=0;j<N;j++)if(j!==s.leader){
   // Deliver a single AppendEntries prefix; omitted deliveries model partitions.
   const f=s.logs[j];
   for(let i=0;i<l.length;i++){
    if(!prefix(l.slice(0,i),f))continue;
    if(f[i]===l[i])continue;
    const n=clone(s);n.logs[j]=[...f.slice(0,i),l[i]];out.push(n);
   }
  }
  for(let i=s.committed.length;i<l.length;i++){
   if((mut===2||l[i]===s.term)&&s.logs.filter(f=>prefix(l.slice(0,i+1),f)).length>=2){
    const n=clone(s);n.committed=l.slice(0,i+1);out.push(n);
   }
  }
  return out;
 }
 function explore(mut=0){
  const seen=new Set([key(initial)]),q=[initial];let edges=0;
  for(let k=0;k<q.length;k++){
   const s=q[k];
   if(s.leader>=0&&!prefix(s.committed,s.logs[s.leader]))return {violation:"leader completeness",states:q.length,edges};
   for(const a of s.logs)for(const b of s.logs)for(let i=0;i<Math.min(a.length,b.length);i++)if(a[i]===b[i]&&!eq(a.slice(0,i+1),b.slice(0,i+1)))return {violation:"log matching",states:q.length,edges};
   for(const n of next(s,mut)){
    edges++;
    if(!prefix(s.committed,n.committed))return {violation:"commit prefix",states:q.length,edges};
    if(!seen.has(key(n))){seen.add(key(n));q.push(n);}
   }
  }
  return {states:q.length,edges,violation:null};
 }
 const result=explore();assert(!result.violation,"baseline violation");
 assert(explore(1).violation,"missing stale-election counterexample");
 assert(explore(2).violation,"missing old-term majority-commit counterexample");
 // A current-term commitment with a majority survives election and catch-up.
 let s=next(initial).find(n=>n.leader===0);
 s=next(s).find(n=>n.logs[0].length===1);
 s=next(s).find(n=>n.logs[1].length===1);
 s=next(s).find(n=>n.committed.length===1);
 s=next(s).find(n=>n.term===2&&n.leader===1);
 s=next(s).find(n=>n.logs[2].length===1);
 assert(s.logs.every(l=>eq(l,[1])),"partition recovery");
 return {...result,staleElection:explore(1).violation,oldTermCommit:explore(2).violation,partitionRecovery:true};
}
console.log(JSON.stringify(verify()));
