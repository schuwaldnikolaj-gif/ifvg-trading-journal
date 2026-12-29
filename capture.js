document.addEventListener('DOMContentLoaded',()=>{
  const by=id=>document.getElementById(id);
  const input=by('image'), zone=input.parentElement;
  zone.addEventListener('dragover',e=>e.preventDefault());
  zone.addEventListener('drop',e=>{
    e.preventDefault();
    if(e.dataTransfer.files.length===1){
      input.files=e.dataTransfer.files;
      input.dispatchEvent(new Event('change'));
    }
  });
  by('scanChart').onclick=async()=>{
    const file=input.files[0], note=by('note'), owner=data.ownerId, edit=editingTrade;
    if(!file||file.size>12000000)return toast('Bild bis 12 MB auswählen.','error');
    by('scanChart').disabled=true;
    let worker;
    try{
      if(!window.Tesseract)await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.onload=resolve;script.onerror=reject;
        script.src='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
        document.head.append(script);
      });
      worker=await Tesseract.createWorker('eng');
      const {data:result}=await worker.recognize(file);
      if(owner!==data.ownerId||edit!==editingTrade||file!==input.files[0])return;
      if(!result.text.trim())return toast('Kein lesbarer Text.','error');
      const accepted=prompt('OCR prüfen und korrigieren. OK übernimmt den Text in die Notiz.',result.text.trim());
      if(accepted?.trim())note.value += String.fromCharCode(10)+accepted.trim();
    }catch{toast('OCR nicht verfügbar. Internet für Sprachmodell prüfen.','error')}
    finally{by('scanChart').disabled=false;if(worker)await worker.terminate()}
  };
});

async function chartImage(file){
  if(file.size>12000000)throw Error('Screenshot zu groß');
  const bitmap=await createImageBitmap(file);
  const canvas=document.createElement('canvas');
  try{
    for(let n=2200;n>=700;n-=300){
      const scale=Math.min(1,n/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      const url=canvas.toDataURL('image/jpeg',.86);
      if(url.startsWith('data:image/')&&url.length<=1500000)return url;
    }
    throw Error('Screenshot zu groß');
  }finally{bitmap.close()}
}
