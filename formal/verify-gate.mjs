import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

// Deliberately narrow, fail-closed translator for the scalar projection.
// This is not an Atto parser/compiler or a proof of machine-code lowering.
const path=process.argv[2]??'parity/distributed-gate.atto';
const specPath=process.argv[3]??'formal/gate-reference.json';
const source=readFileSync(path,'utf8');
const spec=JSON.parse(readFileSync(specPath,'utf8'));
const start='pub fnc main(): int {\n';
const halves=source.split(start);
assert.equal(halves.length,2);
const gate=halves[0].replace(/^\/\/[^\n]*\n/gm,'');
const tokens=[];
const re=/\s+|[A-Za-z_][A-Za-z_0-9]*|[0-9]+|==|!=|>=|<=|&&|\|\||[(){};,+:<>-]/y;
for(let at=0;at<gate.length;){
  re.lastIndex=at;
  const m=re.exec(gate);
  assert.ok(m,'unsupported token at '+at);
  if(!/^\s+$/.test(m[0])) tokens.push(m[0]);
  at=re.lastIndex;
}
let i=0;
const take=()=>{assert.ok(i<tokens.length,'unexpected EOF');return tokens[i++];};
const eat=t=>assert.equal(take(),t);
const peek=()=>tokens[i];
eat('pub');eat('fnc');eat('gate');eat('(');
const params=[];
do {
  eat('int'); const id=take();
  assert.match(id,/^[A-Za-z_][A-Za-z_0-9]*$/);
  assert.ok(!params.includes(id));
  params.push(id);
  if(peek()!==',')break;
  eat(',');
}while(true);
eat(')');eat(':');eat('int');eat('{');
assert.deepEqual(params,spec.params);
const levels=[['||'],['&&'],['==','!=','<','>','<=','>='],['+','-']];
const ops={'||':'or','&&':'and','==':'=','!=':'distinct','<':'<','>':'>','<=':'<=','>=':'>=','+':'+','-':'-'};
function atom(){
  const t=take();
  if(t==='('){const v=expr();eat(')');return v;}
  if(t==='-')return '(- '+atom()+')';
  if(/^\d+$/.test(t))return t;
  assert.ok(params.includes(t),'unknown name '+t);
  return t;
}
function expr(level=0){
  if(level===levels.length)return atom();
  let left=expr(level+1);
  while(levels[level].includes(peek())){
    const op=take();left='('+ops[op]+' '+left+' '+expr(level+1)+')';
  }
  return left;
}
function statements(end){
  const list=[];
  while(peek()!==end){
    const t=take();
    if(t==='return'){const val=expr();eat(';');list.push({val});}
    else if(t==='if'){const cond=expr();eat('then');const yes=statements('fi');eat('fi');list.push({cond,yes});}
    else assert.fail('unsupported statement '+t);
  }
  return list;
}
const ast=statements('}');eat('}');assert.equal(i,tokens.length);
function lower(list,tail=null){
  if(!list.length)return tail;
  const [first,...rest]=list;
  if('val' in first){assert.equal(rest.length,0,'unreachable statement');return first.val;}
  const no=lower(rest,tail),yes=lower(first.yes,no);
  assert.notEqual(no,null,'missing fallback');assert.notEqual(yes,null,'missing branch return');
  return '(ite '+first.cond+' '+yes+' '+no+')';
}
const actual=lower(ast);
assert.notEqual(actual,null);
const mutant=JSON.parse(JSON.stringify(ast));
function change(list){
  for(const s of list){
    if('val' in s){s.val='(+ '+s.val+' 7)';return true;}
    if(change(s.yes))return true;
  }
  return false;
}
assert.ok(change(mutant));
const bad=lower(mutant);
const signature=params.map(p=>'('+p+' Int)').join(' ');
const call=name=>'('+name+' '+params.join(' ')+')';
const bounds=params.map(p=>'(<= (- 9223372036854775808) '+p+' 9223372036854775807)').join(' ');
const body=halves[1];
const tail='  return 42;\n}\n';
assert.ok(body.endsWith(tail));
const rows=body.slice(0,-tail.length).trimEnd().split('\n');
assert.equal(rows.length,spec.assertions);
function num(x){return x.startsWith('-')?'(- '+x.slice(1)+')':x;}
const ground=rows.map(line=>{
  const m=/^  if gate\(([-0-9,]+)\) != (-?[0-9]+) then return 1; fi$/.exec(line);
  assert.ok(m,'unrecognized assertion: '+line);
  const xs=m[1].split(',');
  assert.equal(xs.length,params.length);
  assert.ok(xs.every(x=>/^-?[0-9]+$/.test(x)));
  assert.ok(spec.operations.includes(Number(xs[0])));
  const args=xs.map(num).join(' ');
  return '(distinct (gate_actual '+args+') '+num(m[2])+')';
});
const query=[
  '(set-logic QF_LIA)',
  ...params.map(p=>'(declare-const '+p+' Int)'),
  '(define-fun gate_actual ('+signature+') Int '+actual+')',
  '(define-fun gate_reference ('+signature+') Int '+spec.reference+')',
  '(define-fun gate_mutated ('+signature+') Int '+bad+')',
  '(assert (and '+bounds+' (or '+spec.operations.map(op=>'(= op '+op+')').join(' ')+')))',
  '(push)(assert (distinct '+call('gate_actual')+' '+call('gate_reference')+'))(check-sat)(pop)',
  '(push)(assert (distinct '+call('gate_mutated')+' '+call('gate_reference')+'))(check-sat)(pop)',
  '(push)(assert (or '+ground.join(' ')+'))(check-sat)(pop)',
  // Non-vacuity: admitted and rejected results both occur in domain.
  '(push)(assert (= '+call('gate_actual')+' 0))(check-sat)(pop)',
  '(push)(assert (> '+call('gate_actual')+' 0))(check-sat)(pop)'
].join('\n')+'\n';
const r=spawnSync('z3',['-in'],{input:query,encoding:'utf8',timeout:30000,maxBuffer:1048576});
assert.equal(r.error,undefined);assert.equal(r.status,0,r.stderr+'\n'+r.stdout);
assert.equal(r.stderr,'');
assert.equal(r.stdout.trim(),'unsat\nsat\nunsat\nsat\nsat');
console.log(r.stdout.trim());
console.log(JSON.stringify({assertions:rows.length,checks:5,scope:'scalar source projection, not backend refinement'}));
