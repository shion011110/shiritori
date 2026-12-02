const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
test('application syntax',()=>new vm.Script(source));
const nameCode=source.match(/^function validName\(name\)\{[^\n]+\}/m)?.[0];
test('player name rules',()=>{
 assert.ok(nameCode);
 const valid=vm.runInNewContext(nameCode+';validName');
 for(const name of ['ねこ','シオン','Player123','a'.repeat(12)]) assert.equal(valid(name),true,name);
 for(const name of ['', 'a'.repeat(13),'漢字','a b','<script>','🐱']) assert.equal(valid(name),false,name);
});
test('temporary auth failure preserves identity',async()=>{
 const start=source.indexOf('async function ensureAnonymousSession(');
 const end=source.indexOf('async function functionError(',start);
 assert.ok(start>=0&&end>start);
 const ensure=vm.runInNewContext(source.slice(start,end)+';ensureAnonymousSession');
 let signOut=0,signIn=0;
 const client={auth:{getSession:async()=>({data:{session:{}}}),getUser:async()=>({error:new Error('offline')}),signOut:async()=>{signOut++},signInAnonymously:async()=>{signIn++;return {}}}};
 await assert.rejects(ensure(client));
 assert.equal(signOut,0);assert.equal(signIn,0);
 client.auth.getUser=async()=>({data:{user:{id:'test'}}});
 await ensure(client);assert.equal(signIn,0);
 client.auth.getSession=async()=>({data:{session:null}});
 await ensure(client);assert.equal(signIn,1);
});

test('S-shaped board numbering and bomb visibility',()=>{
 const start=source.indexOf('function buildMatchBoard(');
 const end=source.indexOf('let matchPanel=',start);
 assert.ok(start>=0&&end>start);
 function element(){
  return {children:[],style:{},attrs:{},textContent:'',className:'',
   append(child){this.children.push(child);child.remove=()=>{this.children.splice(this.children.indexOf(child),1)}},
   setAttribute(k,v){this.attrs[k]=v},
   get lastElementChild(){return this.children.at(-1)}};
 }
 const build=vm.runInNewContext(source.slice(start,end)+';buildMatchBoard',{document:{createElement:element}});
 for(let length=18;length<=90;length+=9){
  const board=build(length,[2,length],'',[3]);
  assert.equal(board.children.length,length);
  const numbers=board.children.map(c=>Number(c.children[0].textContent));
  for(let row=0;row<length/9;row++){
   const expected=Array.from({length:9},(_,i)=>row*9+(row%2?9-i:i+1));
   assert.deepEqual(numbers.slice(row*9,row*9+9),expected);
  }
  const cell=n=>board.children.find(c=>Number(c.children[0].textContent)===n);
  assert.equal(cell(2).children[1].textContent,'💣');
  assert.equal(cell(3).children[1].textContent,'💥');
  assert.equal(cell(length).children[1].textContent,'🏁');
  assert.equal(cell(4).children.length,1);
 }
});
