(function(){
var rec,chunks=[],blob,v=$('#v'),streams=[];
function say(t){$('#st').textContent=t}
async function start(screen){
  try{
    var s=screen?await navigator.mediaDevices.getDisplayMedia({video:true,audio:true}):await navigator.mediaDevices.getUserMedia({video:true,audio:true});
    streams=[s];
    if(screen){try{var mic=await navigator.mediaDevices.getUserMedia({audio:true});streams.push(mic);s=new MediaStream(s.getVideoTracks().concat(mic.getAudioTracks()));}catch(e){say('No microphone: recording without your voice.')}}
    chunks=[];rec=new MediaRecorder(s);rec.ondataavailable=function(e){chunks.push(e.data)};
    rec.onstop=function(){streams.forEach(function(x){x.getTracks().forEach(function(t){t.stop()})});blob=new Blob(chunks,{type:'video/webm'});v.srcObject=null;v.muted=false;v.src=URL.createObjectURL(blob);$('#save').disabled=false;$('#stop').disabled=true;say('Recorded.')};
    streams[0].getVideoTracks()[0].onended=stop;
    rec.start();v.srcObject=s;v.muted=true;v.play();$('#stop').disabled=false;say('Recording...');
  }catch(e){say('Recording did not start: '+e.message)}
}
function stop(){if(rec&&rec.state!=='inactive')rec.stop()}
$('#scr').onclick=function(){start(true)};$('#cam').onclick=function(){start(false)};$('#stop').onclick=stop;
$('#save').onclick=function(){download(blob,'recording.webm')};
})();
