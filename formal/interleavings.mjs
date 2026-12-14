import assert from 'node:assert/strict';
const N=3, bit=i=>1<<i, count=m=>[0,1,2].filter(i=>m&bit(i)).length;
const initial={term:[0,0,0],vote:[-1,-1,-1],candidate:0,ack:[0,0,0],replies:0,leaders:[0,0],offline:-1,crashed:false};
const key=s=>JSON.stringify(s), copy=s=>structuredClone(s);
const replyBit=(term,c,v)=>1<<((term-1)*9+c*3+v);
function explore(mutant=false){
  const states=[initial], depth=[0], parent=[-1], action=['initial'], seen=new Set([key(initial)]);
  let edges=0, delivered=0, crashed=0, leaders=0;
  function witness(i){const path=[];while(i>=0){path.push(action[i]);i=parent[i];}return path.reverse();}
  for(let i=0;i<states.length;i++){
    const s=states[i];
    if(s.leaders.some(x=>count(x)>1))return {violation:'double leader in one term',states:states.length,edges,witness:witness(i)};
    if(s.leaders.some(Boolean))leaders++;
    if(depth[i]===10)continue;
    const add=(label,f)=>{
      const n=copy(s);f(n);const k=key(n);
      if(k===key(s))return;
      edges++;
      if(label.startsWith('deliver'))delivered++;
      if(label.startsWith('crash'))crashed++;
      if(!seen.has(k)){seen.add(k);states.push(n);depth.push(depth[i]+1);parent.push(i);action.push(label);}
    };
    for(let c=0;c<N;c++){
      if(s.offline===c){
        add('restart '+c,n=>{n.offline=-1;});
        continue;
      }
      if(!s.crashed)add('crash '+c,n=>{n.crashed=true;n.offline=c;n.candidate&=~bit(c);n.ack[c]=0;});
      if(s.term[c]<2)add('start '+c,n=>{n.term[c]++;n.vote[c]=c;n.candidate|=bit(c);n.ack[c]=bit(c);});
      if(!(s.candidate&bit(c)))continue;
      for(let v=0;v<N;v++){
        if(v===c)continue;
        const t=s.term[c];
        if(s.offline!==v&&t>=s.term[v]&&(t>s.term[v]||s.vote[v]===-1||s.vote[v]===c)){
          add('grant '+t+':'+v+'->'+c,n=>{
            if(n.term[v]<t){n.term[v]=t;n.candidate&=~bit(v);n.ack[v]=0;}
            n.vote[v]=c;n.replies|=replyBit(t,c,v);
          });
        }
        for(let rt=1;rt<=2;rt++){
          if(!(s.replies&replyBit(rt,c,v))||(!mutant&&rt!==t))continue;
          add('deliver '+rt+':'+v+'->'+c,n=>{
            n.ack[c]|=bit(v);
            if(count(n.ack[c])>=2){n.leaders[t-1]|=bit(c);n.candidate&=~bit(c);}
          });
        }
      }
    }
    assert.ok(states.length<600000,'state budget exceeded');
  }
  return {states:states.length,edges,delivered,crashed,leaders,depthBound:10};
}
const baseline=explore();
assert.ok(!baseline.violation&&baseline.delivered&&baseline.crashed&&baseline.leaders);
const mutant=explore(true);
assert.equal(mutant.violation,'double leader in one term');
assert.ok(mutant.witness.some(x=>x.startsWith('deliver 1:')));
console.log(JSON.stringify({baseline,mutant}));
