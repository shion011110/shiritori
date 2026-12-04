'use strict';
const $=id=>document.getElementById(id);
const goalSelect=$('goal');for(let n=18;n<=90;n+=9){const o=document.createElement('option');o.value=n;o.textContent=`${n}文字`;goalSelect.append(o)}
const NAME_STORAGE_KEY='shiritori-last-player-name';
function savedName(){try{return localStorage.getItem(NAME_STORAGE_KEY)||''}catch{return ''}}
function saveName(name){try{localStorage.setItem(NAME_STORAGE_KEY,name)}catch{}}
function validName(name){return [...name].length>=1&&[...name].length<=12&&/^[ぁ-ゖァ-ヺA-Za-z0-9]+$/u.test(name)}
let mascotFlashTimer;
const MASCOTS={cat:'ネコ',dog:'イヌ',rabbit:'ウサギ'};
function updateNameFields(){
 const holder=$('playerNames');
 const existing=holder.querySelector('input')?.value;
 holder.replaceChildren();
 const label=document.createElement('label');
 label.textContent='プレイヤー名（1〜12文字）';
 const input=document.createElement('input');
 input.type='text';input.maxLength=12;input.autocomplete='off';
 input.dataset.playerName='0';input.placeholder='プレイヤー名';
 input.value=existing??savedName();
 label.append(input);holder.append(label);
 const mascotLabel=document.createElement('label');
 mascotLabel.textContent='キャラ';
 const select=document.createElement('select');
 select.id='playerMascot';
 for(const [value,name] of Object.entries(MASCOTS))select.add(new Option(name,value));
 if(new URLSearchParams(location.search).get('watch')==='1')mascotLabel.hidden=true;
 const mascotStatus=document.createElement('small');
 mascotStatus.id='mascotChangeStatus';
 mascotStatus.setAttribute('role','status');
 mascotStatus.style.cssText='color:#176044;font-weight:600;position:absolute;top:100%;left:0;width:min(230px,100%);';
 mascotLabel.style.position='relative';
 if(document.body.dataset.page==='join'||new URLSearchParams(location.search).get('page')==='join')holder.style.paddingBottom='3rem';
 mascotStatus.hidden=true;
 select.addEventListener('change',()=>{mascotStatus.textContent='';mascotStatus.hidden=true;});
 mascotLabel.append(select,mascotStatus);holder.append(mascotLabel);
}
updateNameFields();
// Online room management only. Local gameplay removed.

let currentRoomCode='';
let currentRoomId='';
let selectedRoom=null;
let latestParticipants=[];
let startBusy=false;
const startButton=$('startMatch');
const startHint=$('startMatchHint');
function updateStartButton(){
 const isCreator=selectedRoom?.participant_role==='player'&&selectedRoom?.player_number===1&&selectedRoom?.room_status==='waiting';
 const area=$('startMatchArea');
 const oldDelete=$('waitingRoomDelete');if(oldDelete)oldDelete.remove();
 if(currentRoomId&&ownsRoom(selectedRoom)&&selectedRoom.room_status==='waiting'){const b=roomDeleteButton(selectedRoom);b.id='waitingRoomDelete';document.querySelector('#setup .page-nav').append(b)}
 area.hidden=!currentRoomId||!isCreator;
 if(area.hidden)return;
 const maxPlayers=Number(selectedRoom?.max_players);
 const active=latestParticipants.filter(p=>p.player_number!=null&&p.participant_status==='active');
 const ready=(maxPlayers===2||maxPlayers===3)&&active.length===maxPlayers&&new Set(active.map(p=>Number(p.player_number))).size===maxPlayers;
 const started=selectedRoom?.room_status==='playing';
 startButton.disabled=!ready||startBusy||started;
 startButton.classList.toggle('is-ready',ready&&!started&&!startBusy);
 startHint.textContent=started?'対戦を開始しました。':startBusy?'開始処理中…':ready?'参加人数が揃いました。':(maxPlayers===2||maxPlayers===3?`参加者を待っています（${active.length}/${maxPlayers}人）`:'対戦人数を確認できないため、開始できません。');
}

startButton.addEventListener('click',async()=>{
 if(startButton.disabled||startBusy||!currentRoomId)return;
 const roomId=currentRoomId;
 startBusy=true;updateStartButton();
 try{
  const client=await onlineClient();
  const {data,error}=await client.functions.invoke('shiritori-start-room',{body:{room_id:roomId}});
  if(error)throw new Error(await functionError(error));
  const room=Array.isArray(data?.room)?data.room[0]:data?.room;
  if(!data?.success||room?.room_id!==roomId||room?.room_status!=='playing')throw new Error('開始結果を確認できませんでした。');
  if(currentRoomId===roomId){
   selectedRoom.room_status='playing';
   showMatch(selectedRoom);
   onlineMessage('対戦を開始しました。');
   void refreshParticipants();
  }
 }catch(e){if(currentRoomId===roomId)onlineMessage('開始エラー: '+(e instanceof Error?e.message:String(e)))}
 finally{startBusy=false;updateStartButton()}
});
function buildMatchBoard(length, bombPositions=[],letters='',revealed=[],wordEnds=[]){
 const board=document.createElement('div');
 board.className='board';
 board.setAttribute('aria-label','S字型盤面');
 board.style.cssText='display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:clamp(2px,0.6vw,6px);width:100%;margin:16px 0;';
 for(let row=0;row<length/9;row++){
  for(let col=0;col<9;col++){
   const n=row*9+(row%2===0?col+1:9-col);
   const cell=document.createElement('div');
   cell.className='cell'+(n===length?' goal':'');
   cell.style.cssText='position:relative;aspect-ratio:1;min-width:0;background:'+(wordEnds.includes(n)&&letters[n-1]?'#dff3d9':n===length?'#ffdf75':'#fff')+';border:2px solid '+(n===length?'#d99b24':'#9ec8e8')+';border-radius:8px;color:#70451d;display:flex;align-items:center;justify-content:center;';
   cell.setAttribute('aria-label',n===length?'ゴール '+n+'マス目':n+'マス目');
   const number=document.createElement('span');number.textContent=String(n);number.style.cssText='position:absolute;top:2px;left:4px;font-size:clamp(8px,1.4vw,12px);';
   cell.append(number);
   if(n===length){const flag=document.createElement('span');flag.textContent='🏁';flag.style.fontSize='clamp(12px,3vw,28px)';cell.append(flag);}
   if(n!==length&&(bombPositions.includes(n)||revealed.includes(n))){const bomb=document.createElement('span');bomb.textContent=revealed.includes(n)?'💥':'💣';bomb.style.fontSize='clamp(12px,3vw,28px)';cell.append(bomb);cell.setAttribute('aria-label',n+'マス目 '+(revealed.includes(n)?'爆発済み':'爆弾'));}if(letters[n-1]){const letter=document.createElement('span');letter.textContent=letters[n-1];letter.style.cssText='font-weight:bold;font-size:clamp(12px,3vw,28px);';if(n===length)cell.lastElementChild.remove();cell.append(letter);}board.append(cell);
  }
 }
 return board;
}
let matchPanel=null;
const matchPortraits=new Map();
function matchPortrait(participant,active){
 const key=participant.participant_id;
 let portrait=matchPortraits.get(key);
 if(!portrait){
  const frame=document.createElement('span');
  frame.style.cssText='display:inline-grid;place-items:center;width:clamp(48px,9vw,90px);aspect-ratio:1;vertical-align:middle;margin-inline-end:8px;';
  portrait={frame,source:''};
  matchPortraits.set(key,portrait);
 }
 const animate=active;
 const source='mascots/'+participant.mascot+(animate?'.gif':'.webp');
 if(portrait.source!==source){
  portrait.source=source;
  const image=new Image();
  image.alt=MASCOTS[participant.mascot];
  if(animate&&!portrait.frame.firstChild){
   const fallback=new Image();
   fallback.alt=image.alt;
   fallback.style.cssText='display:block;width:100%;height:100%;object-fit:contain;';
   fallback.src='mascots/'+participant.mascot+'.webp';
   fallback.decode().then(()=>{if(portrait.source===source&&!portrait.frame.firstChild)portrait.frame.append(fallback);}).catch(()=>{});
  }
  image.style.cssText='display:block;width:100%;height:100%;object-fit:contain;';
  image.addEventListener('load',()=>{
   if(portrait.source===source)portrait.frame.replaceChildren(image);
  },{once:true});
  image.addEventListener('error',()=>{
   if(portrait.source===source)portrait.source='';
  },{once:true});
  image.src=source;
 }
 return portrait.frame;
}
let clockSnapshot=null;
function renderClock(){const el=matchPanel?.querySelector('[data-match-clock]');if(!el||!clockSnapshot)return;const {room,received}=clockSnapshot;if(room.room_status==='finished'){el.textContent='対戦終了';return;}if(!room.turn_started_at||!room.server_now){el.textContent='時間情報を取得中';return;}const end=room.paused_at?Date.parse(room.paused_at):Date.parse(room.server_now)+performance.now()-received;const elapsed=Math.max(0,(end-Date.parse(room.turn_started_at))/1000);const main=Number(room.remaining_main_seconds??0);const remaining=Math.max(0,Math.ceil(Math.min(Number(room.turn_limit_seconds),main+Number(room.byoyomi_seconds))-elapsed));el.textContent=(room.paused_at?'接続待ち・時計停止 ｜ ':'')+'残り '+remaining+'秒 ｜ 持ち時間 '+Math.max(0,Math.ceil(main-elapsed))+'秒'+(elapsed>=main?' ｜ 秒読み':'');}
setInterval(renderClock,250);
let wordDraft='',wordDraftKey='',submitBusy=false,wordMessage='';
function showMatch(room){
 if(!['playing','finished'].includes(room?.room_status)||!['active','eliminated'].includes(room.participant_status)||!['player','spectator'].includes(room.participant_role))return;
 const enteringMatch=!matchPanel;
 if(enteringMatch){
  matchPanel=document.createElement('section');matchPanel.className='panel match-panel';
  matchPanel.setAttribute('aria-label','対戦画面');
  document.getElementById('app').append(matchPanel);
 }
 document.body.classList.add('in-game');
 document.querySelector('.title-screen').style.display='none';
 $('setup').style.display='none';
 clockSnapshot={room,received:performance.now()};renderClock();
 const focused=matchPanel.querySelector('input[data-word-draft]');
 // Do not interrupt typing or Japanese IME composition during polling.
 if(focused&&document.activeElement===focused&&wordDraftKey===room.room_id+':'+room.current_player_number+':'+room.turn_number&&!room.paused_at&&room.room_status==='playing'&&room.participant_status==='active'&&Number(room.current_player_number)===Number(room.player_number))return;
 let content=matchPanel.querySelector(':scope > .match-content');
 if(!content){
  content=document.createElement('div');
  content.className='match-content';
  content.style.display='contents';
  matchPanel.prepend(content);
 }
 content.replaceChildren();
 const requestForm=matchPanel.querySelector(':scope > form[data-request-room]');
 const heading=document.createElement('h2');heading.textContent='しりとり対戦';
 const info=document.createElement('p');info.textContent='ルーム '+room.room_code+' ｜ '+(room.participant_role==='spectator'?'観戦者':'プレイヤー'+room.player_number)+'：'+room.display_name;
 const note=document.createElement('p');note.textContent='対戦開始！';
 const list=document.createElement('ul');list.className='match-players';
 for(const p of latestParticipants){
  const li=document.createElement('li');
  li.style.cssText='min-width:0;overflow-wrap:anywhere;';
  li.textContent=(p.player_number==null?'観戦者':'プレイヤー'+p.player_number)+'：'+p.display_name+(p.participant_status==='disconnected'?'（切断中）':'');
  if(p.participant_status==='eliminated'){
   const status=document.createElement('span');
   status.style.display='block';
   status.textContent='（敗退）';
   li.append(status);
  }
  if(Object.hasOwn(MASCOTS,p.mascot))li.prepend(matchPortrait(p,room.room_status==='playing'&&!room.paused_at&&p.participant_status==='active'&&Number(p.player_number)===Number(room.current_player_number)));
  list.append(li);
 }
 const length=Number(room.goal_length);
 const hasLength=Number.isInteger(length)&&length>=18&&length<=90&&length%9===0;
 const boardLength=hasLength?length:18;
 const resultReasons={
  BOMB:'爆弾に到達しました。',
  TIMEOUT:'時間切れです。',
  DISCONNECT:'切断後、制限時間内に復帰できませんでした。',
  FORBIDDEN_END:'禁止されている文字で単語を終えました。',
  DUPLICATE:'使用済みの単語を入力しました。',
  GOAL:'ゴールに到達しました。'
 };
 const resultReason=resultReasons[room.last_turn_reason];
 if(room.room_status==='finished')note.textContent='終了理由：'+(resultReason||'不明');
 else if(room.last_turn_reason==='BOMB')note.textContent='爆弾が爆発しました！';
 else note.textContent=hasLength?'確定した文字は全プレイヤーに共有されます。':'盤面プレビュー（18マス固定・ゲーム設定の共有は準備中）。';
 const settings=document.createElement('p');settings.className='match-settings';
 if(hasLength)settings.textContent='ゴール：'+length+'文字 ｜ 爆弾：'+room.bomb_count+'個 ｜ 爆弾の位置：'+(room.bomb_visibility==='hidden'?'非表示':'表示')+' ｜ 先攻：'+(room.first_player==='random'?'ランダム':'プレイヤー'+(Number(room.first_player)+1))+' ｜ 重複：'+(room.duplicate_penalty==='eliminate'?'即敗退':'再入力');
 const turn=document.createElement('p');
 turn.setAttribute('role','status');
 const current=Number(room.current_player_number);
 const validTurn=Number.isInteger(current)&&current>=1&&current<=Number(room.max_players);
 const mine=!room.paused_at&&room.participant_role==='player'&&room.room_status==='playing'&&room.participant_status==='active'&&validTurn&&current===Number(room.player_number);
 const person=latestParticipants.find(p=>Number(p.player_number)===current);
 turn.textContent=room.paused_at?'接続待ち・対戦一時停止':validTurn?(mine?'あなたのターンです':(person?.display_name||'プレイヤー'+current)+'さんのターンです'):'ターン情報を取得中です';
 if(room.room_status==='finished'){const winner=latestParticipants.find(p=>Number(p.player_number)===Number(room.winner_player_number));turn.textContent=room.winner_player_number?(Number(room.winner_player_number)===Number(room.player_number)?'🏆 あなたの勝利！':'対戦終了：'+(winner?.display_name||'プレイヤー'+room.winner_player_number)+'さんの勝利'):'対戦終了';}else if(room.participant_status==='eliminated'){turn.textContent='敗退しました。残りの対戦を観戦できます。';}
 turn.style.cssText='padding:12px;border-radius:8px;font-weight:bold;text-align:center;background:'+(mine?'#d9f5d5':'#e7f1ff')+';color:#25435b;';
 const back=document.createElement('button');
 back.type='button';back.className='home-link';back.textContent='← TOPへ戻る';
 back.addEventListener('click',()=>{
  if(room.room_status==='playing'&&room.participant_role==='player'&&room.participant_status==='active'&&!window.confirm('TOPへ戻ると切断扱いになる場合があります。戻りますか？'))return;
  try{sessionStorage.setItem('shiritori-skip-auto-restore','1')}catch{}
  const url=new URL(location.href);url.search='';url.hash='';location.assign(url.href);
 });
 const clock=document.createElement('p');clock.dataset.matchClock='1';clock.style.cssText='font-weight:bold;text-align:center;font-variant-numeric:tabular-nums;';
 const turnStatus=document.createElement('div');
 if(room.room_status==='playing'){
  turnStatus.style.cssText='position:sticky;top:env(safe-area-inset-top, 0px);z-index:5;display:grid;gap:6px;padding:6px 0;background:#fffbea;';
  turn.style.margin='0';
  clock.style.margin='0';
 }
 if(room.room_status==='playing')turnStatus.append(list);
 turnStatus.append(turn,clock);
 const kana=document.createElement('p');kana.className='match-kana';
 kana.textContent=room.initial_kana?'開始文字：'+(room.required_kana||room.initial_kana):'最初の文字を取得中です';
 kana.style.cssText='text-align:center;font-weight:bold;font-size:1.3rem;';
 const draftKey=room.room_id+':'+room.current_player_number+':'+room.turn_number;
 if(wordDraftKey!==draftKey){wordDraft='';wordDraftKey=draftKey;}
 const entry=document.createElement('div');entry.className='match-entry';
 const label=document.createElement('label');label.textContent='単語を入力（ひらがな）';label.htmlFor='matchWord';
 const input=document.createElement('input');input.id='matchWord';input.dataset.wordDraft='1';input.type='text';input.autocomplete='off';input.maxLength=90;input.value=wordDraft;input.disabled=!mine||!room.initial_kana||submitBusy;
 input.style.cssText='display:block;width:100%;box-sizing:border-box;margin:8px 0;padding:10px;';
 const feedback=document.createElement('p');feedback.setAttribute('role','status');
 const confirm=document.createElement('button');confirm.className='match-confirm';confirm.type='button';confirm.textContent='確定';confirm.disabled=true;
 function preview(){wordDraft=input.value;confirm.disabled=submitBusy||!mine||!room.initial_kana||!Number.isInteger(room.turn_number)||!/^[ぁ-ゖ][ぁ-ゖー]{1,89}$/.test(wordDraft);const chars=Array.from(wordDraft);feedback.textContent=chars.length+'文字'+(chars.length<2?' ｜ 2文字以上入力してください':'')+(wordDraft&&!/^[ぁ-ゖー]+$/.test(wordDraft)?' ｜ ひらがなで入力してください':'');}
 input.addEventListener('input',preview);preview();
 input.addEventListener('keydown',event=>{
  if(event.key!=='Enter'||event.isComposing||event.keyCode===229)return;
  event.preventDefault();
  if(!event.repeat&&!confirm.disabled)confirm.click();
 });
 const message=document.createElement('p');message.setAttribute('role','status');message.textContent=wordMessage;
 confirm.addEventListener('click',async()=>{
 if(submitBusy||confirm.disabled||currentRoomId!==room.room_id)return;
 submitBusy=true;confirm.disabled=true;input.disabled=true;wordMessage='送信中…';message.textContent=wordMessage;
 try{
 const client=await onlineClient();
 const {data,error}=await client.functions.invoke('shiritori-submit-turn',{body:{room_id:room.room_id,turn_number:room.turn_number,word:input.value}});
 if(error)throw new Error(await functionError(error));
 if(!data?.success||!data.result)throw new Error('応答が正しくありません');
 const result=data.result;
 const labels={DICTIONARY_UNKNOWN:'辞書に登録されていない単語です',DICTIONARY_NOT_ALLOWED:'この単語は使用できません',TIMEOUT:'時間切れです',PAUSED:'接続待ちのため停止中です',WRONG_FIRST_KANA:'開始文字が違います',DUPLICATE:'使用済みの単語です',INVALID_KANA:'入力文字が正しくありません',INVALID_LONG_VOWEL:'長音を確認してください',ACCEPTED:'確定しました',OVERSHOOT:'ゴールを超過しました',BOMB:'爆弾に到達しました',FORBIDDEN_END:'禁止終了文字です',GOAL:'ゴールに到達しました'};
 wordMessage=labels[result.reason]||result.reason||'処理完了';
 if(result.valid){wordDraft='';input.value='';}
 }catch(e){wordMessage='送信エラー：'+e.message;}
 finally{submitBusy=false;message.textContent=wordMessage;await refreshParticipants();if(selectedRoom?.room_id===room.room_id)showMatch(selectedRoom);}
 });
 entry.append(label,input,feedback,confirm,message);const canEnter=room.participant_role==='player'&&room.room_status==='playing'&&room.participant_status==='active';
 content.append(back);if(ownsRoom(room))content.append(roomDeleteButton(room));content.append(heading,info,...(room.room_status==='playing'?[]:[list]),settings,turnStatus,kana,note,buildMatchBoard(boardLength,room.bomb_visibility==='visible'&&Array.isArray(room.bomb_positions)?room.bomb_positions:[],room.board_letters||'',Array.isArray(room.revealed_bombs)?room.revealed_bombs:[],Array.isArray(room.word_end_positions)?room.word_end_positions:[]));if(canEnter)content.append(entry);
 if(requestForm&&(room.participant_role!=='player'||requestForm.dataset.requestRoom!==room.room_id))requestForm.remove();
 if(room.participant_role==='player'&&!requestForm?.isConnected)matchPanel.append(wordRequestForm(room.room_id));
 renderClock();
 if(enteringMatch&&room.room_status==='playing')window.scrollTo({top:0,behavior:'instant'});
}
function wordRequestForm(roomId){
 const form=document.createElement('form');
 form.style.cssText='display:grid;gap:8px;margin-top:24px;';
 const label=document.createElement('label');
 label.textContent='単語の登録申請（1行に1語、最大10語）';
 const words=document.createElement('textarea');
 words.rows=4;words.maxLength=910;
 label.append(words);
 const note=document.createElement('p');
 note.textContent='申請した単語はすぐには反映されません。管理者が確認・承認した後、対戦で使えるようになります。';
 const button=document.createElement('button');
 button.textContent='管理者に送信';
 const status=document.createElement('p');
 status.setAttribute('role','status');
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(button.disabled)return;
  const list=words.value.split(/\r?\n/).map(word=>word.trim()).filter(Boolean);
  button.disabled=true;
  try{
   const client=await onlineClient();
   const {data,error}=await client.rpc('shiritori_request_words',{p_room:roomId,p_words:list});
   if(error)throw error;
   words.value='';
   status.textContent=data?data+'語を受け付けました。':'新しく受け付けた単語はありません。';
  }catch(error){status.textContent=error.message||'送信できませんでした。';}
  finally{button.disabled=false;}
 });
 form.dataset.requestRoom=roomId;
 form.append(label,note,button,status);
 return form;
}
function hideMatch(){
 matchPortraits.clear();
 if(matchPanel){document.body.classList.remove('in-game');matchPanel.remove();matchPanel=null;$('setup').style.removeProperty('display');document.querySelector('.title-screen').style.removeProperty('display')}
}
let participantRequestBusy=false;
let participantRequestSerial=0;
const PARTICIPANT_REFRESH_MS=5000;
function clearParticipants(){
 hideMatch();participantRequestSerial++;currentRoomId='';selectedRoom=null;latestParticipants=[];updateStartButton();
 $('onlineParticipants').hidden=true;
 $('onlineParticipantsList').replaceChildren();
 $('onlineParticipantsStatus').textContent='';
}
function selectOnlineRoom(room){
 clearParticipants();
 currentRoomId=room.room_id||'';
 selectedRoom={...room,max_players:room.max_players??getSavedMaxPlayers(room.room_id)};
 latestParticipants=[];
 updateStartButton();
 showRoom(room.room_code);
 if(['playing','finished'].includes(room.room_status))showMatch(selectedRoom);
 if(currentRoomId){$('onlineParticipants').hidden=false;void refreshParticipants()}
}
function renderParticipants(people){
 const list=$('onlineParticipantsList');list.replaceChildren();
 for(const p of people){
  const li=document.createElement('li');
  li.textContent=`${p.player_number==null?'観戦者':`プレイヤー${p.player_number}`}：${p.display_name}（${p.participant_status==='active'?'参加中':p.participant_status}）`;
  list.append(li);
 }
 if(!people.length){const li=document.createElement('li');li.textContent='参加者がいません。';list.append(li)}
}
async function refreshParticipants(){
 const roomId=currentRoomId;
 if(!roomId||participantRequestBusy)return;
 participantRequestBusy=true;const serial=participantRequestSerial;
 try{
  const client=await onlineClient();
  const membership=await client.functions.invoke('shiritori-get-my-rooms',{body:{room_id:roomId}});
  if(serial!==participantRequestSerial||roomId!==currentRoomId)return;
  if(membership.error)throw new Error(await functionError(membership.error));
  if(!membership.data?.success||!Array.isArray(membership.data.rooms))throw new Error('ルーム情報を確認できませんでした。');
  const verified=membership.data.rooms.find(r=>r.room_id===roomId&&r.participant_id===selectedRoom?.participant_id);
  if(!verified){returnFromRemovedRoom('ルームが終了・削除されたか、参加期限が切れました。TOPへ戻ります。');return;}
  const {data,error}=await client.functions.invoke('shiritori-get-room-participants',{body:{room_id:roomId}});
  if(serial!==participantRequestSerial||roomId!==currentRoomId)return;
  if(error)throw new Error(await functionError(error));
  if(!data?.success||!Array.isArray(data.participants))throw new Error('参加者一覧の形式が正しくありません。');
  renderParticipants(data.participants);
  latestParticipants=data.participants;
  selectedRoom={...selectedRoom,...verified};
  if(['playing','finished'].includes(verified.room_status))showMatch(verified);
  else if(selectedRoom.room_status!=='playing'&&!startBusy)hideMatch();
  if(data.max_players===2||data.max_players===3)selectedRoom.max_players=data.max_players;
  updateStartButton();
  $('onlineParticipantsStatus').textContent=`参加者 ${data.participants.length}名・約5秒ごとに更新`;
 }catch(e){
  if(serial===participantRequestSerial&&roomId===currentRoomId){latestParticipants=[];updateStartButton();}
  if(serial===participantRequestSerial&&roomId===currentRoomId)
   $('onlineParticipantsStatus').textContent='参加者一覧の取得に失敗しました: '+(e instanceof Error?e.message:String(e));
 }finally{participantRequestBusy=false}
}
setInterval(()=>{void refreshParticipants()},PARTICIPANT_REFRESH_MS);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshParticipants()});
$('refreshParticipants').addEventListener('click',()=>{void refreshParticipants()});
let onlineBusy=false;
let onlineClientPromise;
const PROJECT_URL='https://rubgsteqxfrnlrmdwlvr.supabase.co';
const ROOM_STORAGE_PREFIX='shiritori-online-room-v1:';
function getSavedMaxPlayers(roomId){
 try{return Number(localStorage.getItem('shiritori-room-capacity:'+roomId))||null}catch{return null}
}
function storeRoom(userId,room,role){
 try{sessionStorage.removeItem('shiritori-skip-auto-restore')}catch{}
 try{localStorage.setItem(ROOM_STORAGE_PREFIX+userId,JSON.stringify({room_code:room.room_code,participant_id:room.participant_id,role,player_number:room.player_number??null}));}catch{}
}
function clearRoomDisplay(){
 clearParticipants();currentRoomCode='';$('inviteUrl').value='';
 $('copyInvite').disabled=true;
 $('copyInviteCode').disabled=true;
}
function renderMyRooms(rooms){
 const holder=$('myRoomsList');holder.replaceChildren();
 $('myRoomsPanel').hidden=false;
 if(!rooms.length){
  const p=document.createElement('p');p.className='note';p.textContent='現在参加中のルームはありません。';holder.append(p);return;
 }
 for(const room of rooms){
  if(!/^[0-9]{6}$/.test(room.room_code)||typeof room.participant_id!=='string')continue;
  const item=document.createElement('div');item.className='saved-room-item';item.dataset.roomCode=room.room_code;
  const info=document.createElement('span');
  const status=room.room_status==='finished'?'終了':room.room_status==='playing'?'対戦中':'待機中';
  info.textContent=`ルーム ${room.room_code}｜${room.display_name}｜${room.participant_role==='spectator'?'観戦者':'プレイヤー'+room.player_number}｜${status}`;
  const button=document.createElement('button');button.type='button';button.textContent='このルームに復帰';
  button.addEventListener('click',async()=>{
   try{
    const client=await onlineClient();
    const {data:{user},error}=await client.auth.getUser();
    if(error||!user)throw new Error('認証情報を確認できませんでした。');
    // Verify the selected membership still exists before restoring it.
    const {data,error:rpcError}=await client.functions.invoke('shiritori-get-my-rooms',{body:{room_id:room.room_id}});
    if(rpcError)throw new Error(await functionError(rpcError));
    const active=(data?.rooms||[]).find(r=>r.room_id===room.room_id&&r.participant_id===room.participant_id);
    if(!active)throw new Error('このルームは復帰対象ではありません。一覧を更新してください。');
    storeRoom(user.id,active,active.participant_role==='spectator'?'spectator':active.player_number===1?'creator':'participant');
    selectOnlineRoom(active);
    onlineMessage(`ルーム ${active.room_code} を選択しました。${active.participant_role==='spectator'?'観戦者':'プレイヤー'+active.player_number}です。`);
   }catch(e){onlineMessage('復帰エラー: '+(e instanceof Error?e.message:String(e)))}
  });
  item.append(info,button);holder.append(item);
 }
}
const RESTORE_HIDE_KEY='shiritori-restore-hidden-until';
let restoreHiddenUntil=0;
function restoreIsHidden(){
 try{restoreHiddenUntil=Number(localStorage.getItem(RESTORE_HIDE_KEY))||0}catch{}
 return restoreHiddenUntil>Date.now();
}
let roomDeleteBusy=false;
function returnFromRemovedRoom(message){
 clearRoomDisplay();
 window.alert(message);
 const url=new URL(location.href);url.search='';url.hash='';location.assign(url.href);
}
function roomDeleteButton(room){
 const b=document.createElement('button');b.type='button';b.textContent='ルームを削除';b.className='home-link';b.style.cssText='color:#b42318;border:1px solid #b42318;background:transparent;margin-left:8px';b.disabled=roomDeleteBusy;
 b.addEventListener('click',async()=>{if(roomDeleteBusy||currentRoomId!==room.room_id)return;roomDeleteBusy=true;b.disabled=true;try{if(await deleteOwnedRooms([room]))returnFromRemovedRoom('ルームを削除しました。')}catch(e){window.alert('削除エラー: '+e.message)}finally{roomDeleteBusy=false;b.disabled=false}});
 return b;
}
function ownsRoom(room){return room?.player_number===1&&room.participant_role!=='spectator'}
async function deleteOwnedRooms(rooms){
 if(!rooms.length||rooms.some(r=>!ownsRoom(r)))return false;
 if(!window.confirm(rooms.length+'件のルームを削除しますか？\n'+rooms.map(r=>'ルーム '+r.room_code).join('\n')+'\n参加者・観戦者を含む対戦データが削除されます。取り消せません。'))return false;
 const client=await onlineClient();
 const {data,error}=await client.functions.invoke('shiritori-delete-rooms',{body:{room_ids:rooms.map(r=>r.room_id)}});
 if(error)throw new Error(await functionError(error));
 if(!data?.success||data.deleted_count!==rooms.length)throw new Error('削除結果を確認できませんでした。');
 return true;
}
function showRestoreDialog(rooms,manual=false,message=''){
 const choices=rooms.filter(r=>r.room_status==='playing'&&/^[0-9]{6}$/.test(r.room_code)&&typeof r.participant_id==='string');
 if((!manual&&(!choices.length||restoreIsHidden()))||document.getElementById('restoreRoomDialog'))return;
 const dialog=document.createElement('dialog');dialog.id='restoreRoomDialog';dialog.className='restore-room-dialog';dialog.setAttribute('aria-labelledby','restoreRoomTitle');
 const heading=document.createElement('h2');heading.id='restoreRoomTitle';heading.textContent=choices.length?'対戦中のルームがあります':'対戦中のルーム一覧';
 const preference=document.createElement('label');preference.className='restore-hide-preference';const check=document.createElement('input');check.type='checkbox';check.checked=restoreIsHidden();check.addEventListener('change',()=>{restoreHiddenUntil=check.checked?Date.now()+86400000:0;try{if(check.checked)localStorage.setItem(RESTORE_HIDE_KEY,String(restoreHiddenUntil));else localStorage.removeItem(RESTORE_HIDE_KEY)}catch{}});preference.append(check,document.createTextNode('1日非表示にします'));
 const note=document.createElement('p');note.textContent=message||(choices.length?'復帰するルームを選んでください。':'現在対戦中のルームはありません。');
 const list=document.createElement('div');list.className='restore-room-choices';
 const status=document.createElement('p');status.setAttribute('role','status');
 const close=document.createElement('button');close.type='button';close.textContent='閉じる';close.addEventListener('click',()=>dialog.close());
 const owners=choices.filter(ownsRoom),selected=new Set(),checks=[];
 let busy=false;
 const bulk=document.createElement('button');bulk.type='button';bulk.textContent='一括削除';
 const all=document.createElement('label');all.hidden=true;all.style.display='none';
 const allCheck=document.createElement('input');allCheck.type='checkbox';all.append(allCheck,document.createTextNode('すべて選択'));
 const remove=document.createElement('button');remove.type='button';remove.hidden=true;remove.disabled=true;
 const sync=()=>{remove.textContent='選択したルームを削除（'+selected.size+'件）';remove.disabled=busy||!selected.size;allCheck.checked=owners.length>0&&selected.size===owners.length;allCheck.indeterminate=selected.size>0&&selected.size<owners.length};
 const perform=async targets=>{if(busy)return;busy=true;const controls=[...dialog.querySelectorAll('button,input')];const prior=controls.map(b=>b.disabled);controls.forEach(b=>b.disabled=true);try{if(await deleteOwnedRooms(targets)){dialog.close();dialog.remove();await restoreRoom(true,true)}}catch(e){status.textContent='削除エラー: '+e.message}finally{busy=false;controls.forEach((b,i)=>b.disabled=prior[i]);sync()}};
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 bulk.addEventListener('click',()=>{const opening=all.hidden;all.hidden=!opening;all.style.display=opening?'inline-flex':'none';remove.hidden=!opening;bulk.textContent=opening?'選択を解除':'一括削除';selected.clear();checks.forEach(c=>{c.hidden=!opening;c.checked=false});sync()});
 allCheck.addEventListener('change',()=>{selected.clear();checks.forEach(c=>{c.checked=allCheck.checked;if(c.checked)selected.add(c.value)});sync()});
 remove.addEventListener('click',()=>void perform(owners.filter(r=>selected.has(r.room_id))));
 for(const room of choices){
  const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:8px';
  if(ownsRoom(room)){const c=document.createElement('input');c.type='checkbox';c.hidden=true;c.value=room.room_id;c.setAttribute('aria-label','ルーム '+room.room_code+' を選択');checks.push(c);c.addEventListener('change',()=>{if(c.checked)selected.add(c.value);else selected.delete(c.value);sync()});row.append(c)}
  const button=document.createElement('button');button.type='button';button.textContent='ルーム '+room.room_code+' ｜ '+room.display_name+' ｜ '+(room.player_number==null?'観戦者':'プレイヤー'+room.player_number);
  button.addEventListener('click',async()=>{
   if(currentRoomId){dialog.close();return}
   for(const b of list.querySelectorAll('button'))b.disabled=true;
   status.textContent='ルームに復帰しています…';
   try{
    const client=await onlineClient();
    const {data:{session},error:authError}=await client.auth.getSession();
    const user=session?.user;
    if(authError||!user)throw new Error('認証情報を確認できませんでした。');
    const {data,error}=await client.functions.invoke('shiritori-get-my-rooms',{body:{room_id:room.room_id}});
    if(error)throw new Error(await functionError(error));
    const active=data?.rooms?.find(r=>r.room_id===room.room_id&&r.participant_id===room.participant_id&&r.room_status==='playing');
    if(!active)throw new Error('この対戦は終了したか、復帰できません。');
    if(!dialog.open||currentRoomId)return;
    storeRoom(user.id,active,active.player_number==null?'spectator':active.player_number===1?'creator':'participant');
    dialog.close();selectOnlineRoom(active);
   }catch(e){status.textContent='復帰エラー: '+(e instanceof Error?e.message:String(e));}
   finally{for(const b of list.querySelectorAll('button'))b.disabled=false}
  });button.style.flex='1';row.append(button);
  if(ownsRoom(room)){const del=document.createElement('button');del.type='button';del.textContent='🗑';del.setAttribute('aria-label','ルーム '+room.room_code+' を削除');del.style.cssText='flex:0 0 auto;width:auto;color:#b42318';del.addEventListener('click',()=>void perform([room]));row.append(del)}list.append(row);
 }
 dialog.append(heading,preference,note,all,list,status);if(owners.length)dialog.append(bulk,remove);dialog.append(close);document.body.append(dialog);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
async function restoreRoom(offerChoice=false,manual=false){
 let loadingDialog;
 if(manual){
  if(document.getElementById('restoreRoomDialog'))return;
  loadingDialog=document.createElement('dialog');
  loadingDialog.id='restoreRoomDialog';
  loadingDialog.className='restore-room-dialog';
  loadingDialog.setAttribute('aria-label','対戦中のルーム一覧');
  const message=document.createElement('p');
  message.setAttribute('role','status');
  message.textContent='対戦中のルームを取得しています…';
  const close=document.createElement('button');
  close.type='button';
  close.textContent='閉じる';
  close.addEventListener('click',()=>loadingDialog.close());
  loadingDialog.addEventListener('close',()=>loadingDialog.remove(),{once:true});
  loadingDialog.append(message,close);
  document.body.append(loadingDialog);
  loadingDialog.showModal();
 }
 const showRooms=(rooms,message)=>{
  if(loadingDialog){
   if(!loadingDialog.open)return;
   loadingDialog.close();
   loadingDialog.remove();
  }
  showRestoreDialog(rooms,manual,message);
 };
 const button=$('refreshMyRooms');button.disabled=true;
 try{
  const client=await onlineClient();
  const {data:{session},error:sessionError}=await client.auth.getSession();
  if(sessionError)throw new Error('認証情報を取得できませんでした。');
  if(!session){$('myRoomsPanel').hidden=true;if(manual)showRooms([]);return;}
  const {data,error}=await client.functions.invoke('shiritori-get-my-rooms',{body:{}});
  if(error)throw new Error(await functionError(error));
  if(!data?.success||!Array.isArray(data.rooms))throw new Error('ルーム一覧の形式が正しくありません。');
  renderMyRooms(data.rooms);
  if(!currentRoomId && offerChoice && document.body.dataset.page==='home') showRooms(data.rooms);
  if(data.rooms.length>1)onlineMessage(`参加中のルームが${data.rooms.length}件あります。一覧から復帰先を選んでください。`);
  else if(data.rooms.length===1)onlineMessage('参加中のルームが1件あります。一覧から復帰できます。');
  else onlineMessage('現在参加中のルームはありません。');
 }catch(e){const message='ルーム一覧取得エラー: '+(e instanceof Error?e.message:String(e));onlineMessage(message);if(manual)showRooms([],message)}
 finally{button.disabled=false}
}
function onlineMessage(message){$('roomMessage').textContent=message}
function onlineKey(){return window.SHIRITORI_CONFIG?.publishableKey?.trim()||''}
async function onlineClient(){
 if(!onlineKey()||onlineKey()==='ここにPublishable key')throw new Error('config.js にPublishable keyを設定してください。');
 if(!onlineClientPromise)onlineClientPromise=import('https://esm.sh/@supabase/supabase-js@2').then(({createClient})=>createClient(PROJECT_URL,onlineKey(),{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}})).catch(error=>{onlineClientPromise=undefined;throw error;});
 return onlineClientPromise;
}
async function ensureAnonymousSession(client){
 const {data,error}=await client.auth.getSession();
 if(error)throw new Error('認証セッションの取得に失敗しました。');
 if(data.session){
  const {data:userData,error:userError}=await client.auth.getUser();
  if(!userError&&userData.user)return;
  // Preserve the anonymous identity during temporary authentication failures.
  throw new Error('認証情報を確認できませんでした。通信状態を確認して再試行してください。');
 }
 const {error:signInError}=await client.auth.signInAnonymously();
 if(signInError)throw new Error('匿名サインインに失敗しました: '+signInError.message);
}
async function functionError(error){
 if(error?.context instanceof Response){
  try{const data=await error.context.clone().json();if(typeof data?.error==='string')return data.error}catch{}
 }
 return error?.message||'通信エラーが発生しました。';
}
function showRoom(code){
 currentRoomCode=code;
 
 const url=new URL(window.location.href);url.searchParams.set('page','join');url.searchParams.delete('watch');url.searchParams.set('room',code);
 $('inviteUrl').value=url.toString();
 $('copyInvite').disabled=false;
 $('copyInviteCode').disabled=false;
 $('joinCode').value=code;
}
async function runOnline(action){
 if(onlineBusy)return;
 onlineBusy=true;$('createRoom').disabled=true;$('joinRoom').disabled=true;watchButton.disabled=true;
 onlineMessage('認証・通信中です…');
 try{
  const client=await onlineClient();await ensureAnonymousSession(client);
  if(action==='join'&&await showJoinedRoom(client,$('joinCode').value.trim()))return;
  const name=$('playerNames').querySelector('input')?.value.trim()||'';
  if(!validName(name))throw new Error((action==='watch'?'観戦者':action==='create'?'プレイヤー1':'参加者')+'の名前を1〜12文字のひらがな・カタカナ・英数字で入力してください。');
  let functionName,body;
  if(action==='create'){
   functionName='shiritori-create-room';body={max_players:Number($('players').value),display_name:name,goal_length:Number($('goal').value),bomb_count:Number($('bombs').value),first_player:$('first').value,duplicate_penalty:$('duplicate').value,bomb_visibility:$('bombVisibility')?.value??'visible',turn_limit_seconds:Number($('turnLimit')?.value??60),main_time_seconds:Number($('mainTime')?.value??300),byoyomi_seconds:Number($('byoyomi')?.value??30),allow_proper_nouns:$('properNouns')?.value==='true'};
   if(!Number.isInteger(body.bomb_count)||body.bomb_count<1||body.bomb_count>=body.goal_length)throw new Error('爆弾数は1〜'+(body.goal_length-1)+'個にしてください。');
   if(body.first_player==='2'&&body.max_players===2)throw new Error('2人対戦ではプレイヤー3を先攻に指定できません。');
  }else{
   const code=$('joinCode').value.trim();
   if(!/^[0-9]{6}$/.test(code))throw new Error('参加するルームコードは6桁の数字で入力してください。');
   functionName=action==='watch'?'shiritori-join-spectator':'shiritori-join-room';body={room_code:code,display_name:name};
  }
  if(action!=='watch'){
   const mascot=$('playerMascot').value;
   if(!Object.hasOwn(MASCOTS,mascot))throw new Error('キャラを選択してください。');
   body.mascot=mascot;
  }
  const {data,error}=await client.functions.invoke(functionName,{body});
  if(error){
   const message=await functionError(error);
   if(action==='join'&&message.includes('すでに')&&await showJoinedRoom(client,body.room_code))return;
   throw new Error(message);
  }
  const result=action==='create'?data?.room:data?.participant;
  if(!data?.success||!result||!/^[0-9]{6}$/.test(result.room_code))throw new Error('サーバーから正しいルーム情報が返りませんでした。');
  const {data:{user}}=await client.auth.getUser();
  if(user){
   if(action==='create'&&result.room_id){
    try{localStorage.setItem('shiritori-room-capacity:'+result.room_id,String(Number($('players').value)))}catch{}
   }
   storeRoom(user.id,result,action==='create'?'creator':action==='watch'?'spectator':'participant');
  }
  showRoom(result.room_code);saveName(name);
  const membership=await client.functions.invoke('shiritori-get-my-rooms',{body:{room_id:result.room_id}});
  if(membership.error)throw new Error(await functionError(membership.error));
  const joined=membership.data?.rooms?.find(r=>r.room_id===result.room_id&&r.participant_id===result.participant_id);
  if(!joined)throw new Error('参加済みのルーム情報を取得できませんでした。一覧から復帰してください。');
  selectOnlineRoom(joined);
  renderMyRooms(membership.data.rooms);
  onlineMessage(action==='create'?`ルーム ${result.room_code} を作成しました。あなたはプレイヤー1です。招待URLを共有できます。`:`ルーム ${result.room_code} に${action==='watch'?'観戦者として':'プレイヤー'+result.player_number+'として'}参加しました。`);
 }catch(e){onlineMessage('エラー: '+(e instanceof Error?e.message:String(e)))}
 finally{onlineBusy=false;$('createRoom').disabled=false;$('joinRoom').disabled=false;watchButton.disabled=false;if(action==='join'&&!currentRoomId&&!$('playerMascot').disabled)void updateTakenMascots();}
}
$('createRoom').addEventListener('click',()=>runOnline('create'));
$('joinRoom').addEventListener('click',()=>runOnline('join'));
const watchButton=document.createElement('button');watchButton.type='button';watchButton.textContent='観戦する';$('joinRoomArea').append(watchButton);watchButton.addEventListener('click',()=>runOnline('watch'));const topWatch=document.querySelector('.title-watch');if(topWatch){topWatch.disabled=false;topWatch.removeAttribute('title');topWatch.replaceChildren(Object.assign(document.createElement('span'),{className:'menu-icon'}),document.createTextNode('観戦する'));topWatch.firstElementChild.setAttribute('aria-hidden','true');topWatch.addEventListener('click',()=>{location.href='?page=join&watch=1';});}
$('refreshMyRooms').addEventListener('click',()=>restoreRoom(false));
async function copyRoomText(value){
 try{await navigator.clipboard.writeText(value);onlineMessage('コピーしました。')}
 catch{onlineMessage('コピーできませんでした。文字列を選択して手動でコピーしてください。');$('inviteUrl').focus();$('inviteUrl').select()}
}

$('copyInviteCode').addEventListener('click',()=>{if(currentRoomCode)copyRoomText(String(currentRoomCode))});
$('copyInvite').addEventListener('click',()=>{if(currentRoomCode)copyRoomText($('inviteUrl').value)});
if(new URLSearchParams(location.search).get('watch')==='1'){$('joinRoom').hidden=true;watchButton.textContent='観戦ルームに参加';$('pageTitle').textContent='ルームを観戦する';}
const incomingRoom=new URLSearchParams(window.location.search).get('room');
if(incomingRoom){
 if(/^[0-9]{6}$/.test(incomingRoom)){$('joinCode').value=incomingRoom;onlineMessage(`招待コード ${incomingRoom} を読み込みました。名前を入力し「オンラインルームに参加」を押してください。`)}
 else onlineMessage('招待コードの形式が正しくありません。');
}

async function showJoinedRoom(client,code,serial){
 if(!/^[0-9]{6}$/.test(code))return false;
 const {data,error}=await client.functions.invoke('shiritori-get-my-rooms',{body:{}});
 if(error||!Array.isArray(data?.rooms)||$('joinCode').value.trim()!==code||(serial!==undefined&&serial!==mascotRequest))return false;
 const room=data.rooms.find(item=>item.room_code===code);
 if(!room)return false;
 const select=$('playerMascot');
 const status=$('mascotChangeStatus');
 status.textContent='';status.hidden=true;
 select.style.backgroundColor='';
 if(Object.hasOwn(MASCOTS,room.mascot))select.replaceChildren(new Option(MASCOTS[room.mascot],room.mascot));
 select.disabled=true;
 renderMyRooms(data.rooms);
 const row=$('myRoomsList').querySelector('[data-room-code="'+code+'"]');
 if(row){
  row.style.cssText='outline:2px solid #2c83cb;background:#e7f3ff;scroll-margin-block:20px;';
  const button=row.querySelector('button');
  button.style.cssText='background:#176ebb;color:#fff;border-color:#176ebb;';
  row.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});
 }
 onlineMessage('既に参加中のルームです。');
 return true;
}
let mascotRequest=0;
async function updateTakenMascots(){
 const serial=++mascotRequest;
 const code=$('joinCode').value.trim();
 const select=$('playerMascot');
 const status=$('mascotChangeStatus');
 select.disabled=false;
 const renderOptions=(taken=[])=>{
  const previous=select.value;
  const available=Object.entries(MASCOTS).filter(([value])=>!taken.includes(value));
  select.replaceChildren(...available.map(([value,name])=>new Option(name,value)));
  if(available.some(([value])=>value===previous))select.value=previous;
  if(taken.includes(previous)&&select.value){
   status.textContent=MASCOTS[previous]+'は使用中のため、'+MASCOTS[select.value]+'に変更しました。';
   status.hidden=false;
   clearTimeout(mascotFlashTimer);
   select.style.backgroundColor='#dcf5df';
   mascotFlashTimer=setTimeout(()=>{select.style.backgroundColor='';},3000);
  }
 };
 if(!/^[0-9]{6}$/.test(code)){status.textContent='';status.hidden=true;renderOptions();return;}
 try{
  const client=await onlineClient();
  await ensureAnonymousSession(client);
  if(await showJoinedRoom(client,code,serial)||serial!==mascotRequest)return;
  const {data,error}=await client.functions.invoke('shiritori-join-room',{body:{room_code:code,action:'taken-mascots'}});
  if(serial!==mascotRequest||error||!Array.isArray(data?.mascots))return;
  renderOptions(data.mascots);
 }catch{}
}
$('joinCode').addEventListener('input',()=>void updateTakenMascots());
$('playerMascot').addEventListener('focus',()=>{if(document.body.dataset.page==='join'&&!currentRoomId)void updateTakenMascots();});
if(incomingRoom&&new URLSearchParams(location.search).get('watch')!=='1')void updateTakenMascots();

// Restore only a room previously created/joined by the same signed-in user.
// No API calls create or join a room during page loading.
$('openPlayingRooms')?.addEventListener('click',e=>{e.preventDefault();void restoreRoom(true,true)});
restoreRoom(true);
