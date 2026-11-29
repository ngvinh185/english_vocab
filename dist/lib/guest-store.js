// Vocabulary, examples and reviews can exceed localStorage's small string quota.
// IndexedDB commits a complete guest snapshot before the workspace reports success.
const LEGACY_KEY='lexilane-guest-v1';
let connection,writes=Promise.resolve();
const available=()=>typeof indexedDB!=='undefined';

function database(){
  return connection||=new Promise((resolve,reject)=>{
    const request=indexedDB.open('lexilane-guest',1);
    let stopped=false;
    request.onupgradeneeded=()=>request.result.createObjectStore('workspace');
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>{stopped=true;reject(new Error('Hãy đóng tab LexiLane cũ rồi tải lại để mở dữ liệu dùng thử.'));};
    request.onsuccess=()=>{
      const db=request.result;
      if(stopped){db.close();return;}
      db.onversionchange=()=>{db.close();connection=null;};
      resolve(db);
    };
  });
}
function readLegacy(){
  const raw=localStorage.getItem(LEGACY_KEY);
  if(!raw)return {};
  const state=JSON.parse(raw);
  if(!state||typeof state!=='object'||Array.isArray(state))throw new Error('Dữ liệu dùng thử cũ không hợp lệ; dữ liệu chưa bị xóa.');
  return state;
}
async function commit(state){
  if(!available()){localStorage.setItem(LEGACY_KEY,JSON.stringify(state));return;}
  const db=await database();
  await new Promise((resolve,reject)=>{
    const transaction=db.transaction('workspace','readwrite');
    transaction.objectStore('workspace').put(state,'guest');
    transaction.oncomplete=resolve;
    transaction.onabort=()=>reject(transaction.error||new Error('Không lưu được dữ liệu dùng thử.'));
    transaction.onerror=()=>{}; // Abort supplies the final transaction error.
  });
}
export async function loadGuest(){
  if(!available())return readLegacy();
  const db=await database();
  const saved=await new Promise((resolve,reject)=>{
    const transaction=db.transaction('workspace','readonly');
    const request=transaction.objectStore('workspace').get('guest');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    transaction.onabort=()=>reject(transaction.error);
  });
  if(saved!==undefined){
    if(!saved||typeof saved!=='object'||Array.isArray(saved))throw new Error('Không mở được dữ liệu dùng thử; dữ liệu chưa bị xóa.');
    return saved;
  }
  const legacy=readLegacy();
  await commit(legacy);
  // Never discard the old copy until the new transaction has committed.
  try{localStorage.removeItem(LEGACY_KEY);}catch{}
  return legacy;
}
export function saveGuest(state){
  const saving=writes.then(()=>commit(state));
  writes=saving.catch(()=>{});
  return saving.catch(error=>{throw new Error('Chưa lưu được dữ liệu dùng thử. Hãy thử lại hoặc xuất bộ từ trước khi đóng trang.',{cause:error});});
}
