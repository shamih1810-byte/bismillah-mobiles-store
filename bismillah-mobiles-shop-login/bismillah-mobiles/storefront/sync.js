const originalVersion=document.currentScript.dataset.version;
async function syncStore(){
  if(document.hidden)return;
  try {const r=await fetch('/catalog-version',{cache:'no-store'});if(r.ok&&(await r.json()).version!==originalVersion)location.reload();}catch{}
}
setInterval(syncStore,15000);
document.addEventListener('visibilitychange',syncStore);
