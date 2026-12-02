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
