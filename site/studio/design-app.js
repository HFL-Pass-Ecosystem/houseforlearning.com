(function(){
var c=$('#c'),g=c.getContext('2d'),shapes=[],tool='pen',cur=null,three=false;
function n(id){return +$('#'+id).value||0}
function at(e){var r=c.getBoundingClientRect(),x=(e.clientX-r.left)*c.width/r.width,y=(e.clientY-r.top)*c.height/r.height,s=n('snap')/(n('scale')||1);
  if(tool!=='pen'&&s>0){x=Math.round(x/s)*s;y=Math.round(y/s)*s}return [x,y]}
function segs(s){var p=s.p,a=p[0],b=p[p.length-1];
  if(s.t==='rect')return [[a,[b[0],a[1]],b,[a[0],b[1]],a]];
  return s.t==='pen'?[p]:[[a,b]]}
function radius(s){var a=s.p[0],b=s.p[s.p.length-1];return Math.hypot(b[0]-a[0],b[1]-a[1])}
function iso(x,y,z){return [480+(x-y)*0.7,60+(x+y)*0.38-z]}
function draw(){
  g.clearRect(0,0,c.width,c.height);g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  var list=shapes.concat(cur?[cur]:[]);
  if(three){var h=n('wh')/(n('scale')||1);g.fillStyle='rgba(22,80,120,.25)';g.strokeStyle='#16324f';
    list.filter(function(s){return s.t==='wall'}).forEach(function(s){var a=s.p[0],b=s.p[1],q=[iso(a[0],a[1],0),iso(b[0],b[1],0),iso(b[0],b[1],h),iso(a[0],a[1],h)];
      g.beginPath();g.moveTo(q[0][0],q[0][1]);q.slice(1).forEach(function(p){g.lineTo(p[0],p[1])});g.closePath();g.fill();g.stroke()});return}
  list.forEach(function(s){g.beginPath();g.strokeStyle=s.t==='wall'?'#8a4b12':'#16324f';g.lineWidth=s.t==='wall'?8:2;g.lineCap='round';
    if(s.t==='circle')g.arc(s.p[0][0],s.p[0][1],radius(s),0,7);else segs(s).forEach(function(l){g.moveTo(l[0][0],l[0][1]);l.forEach(function(p){g.lineTo(p[0],p[1])})});g.stroke()});
  var w=walls();$('#info').textContent=shapes.length+' shapes'+(w.length?'. Walls: '+w.length+', length '+(w.reduce(function(t,x){return t+x.len},0)/1000).toFixed(2)+' m':'');
}
function walls(){return shapes.filter(function(s){return s.t==='wall'}).map(function(s){var len=Math.hypot(s.p[1][0]-s.p[0][0],s.p[1][1]-s.p[0][1])*n('scale');return {len:len,area:len*n('wh')/1e6}})}
c.onpointerdown=function(e){if(three)return;c.setPointerCapture(e.pointerId);var p=at(e);cur={t:tool,p:[p,p]}};
c.onpointermove=function(e){if(!cur)return;var p=at(e);if(cur.t==='pen')cur.p.push(p);else cur.p[1]=p;draw()};
c.onpointerup=function(){if(cur&&radius(cur)+cur.p.length>2.5)shapes.push(cur);cur=null;draw()};
document.querySelectorAll('[data-t]').forEach(function(b){b.onclick=function(){tool=b.dataset.t;document.querySelectorAll('[data-t]').forEach(function(x){x.setAttribute('aria-pressed',x===b)})}});
$('#undo').onclick=function(){shapes.pop();draw()};$('#clear').onclick=function(){shapes=[];draw()};
$('#v3d').onclick=function(){three=!three;this.textContent=three?'Plan view':'3D view';draw()};
['scale','wh'].forEach(function(i){$('#'+i).oninput=draw});
function mm(p){var k=n('scale');return [+(p[0]*k).toFixed(3),+((c.height-p[1])*k).toFixed(3)]}
function text(t,name,type){download(new Blob([t],{type:type||'text/plain'}),name)}
$('#png').onclick=function(){c.toBlob(function(b){download(b,'drawing.png')})};
$('#svg').onclick=function(){var k=n('scale'),o=shapes.map(function(s){if(s.t==='circle')return '<circle cx="'+s.p[0][0]+'" cy="'+s.p[0][1]+'" r="'+radius(s)+'"/>';
    return segs(s).map(function(l){return '<polyline points="'+l.map(function(p){return p.join(',')}).join(' ')+'"/>'}).join('')}).join('');
  text('<svg xmlns="http://www.w3.org/2000/svg" width="'+c.width*k+'mm" height="'+c.height*k+'mm" viewBox="0 0 '+c.width+' '+c.height+'" fill="none" stroke="#000">'+o+'</svg>','drawing.svg','image/svg+xml')};
$('#dxf').onclick=function(){var o=['0','SECTION','2','ENTITIES'];
  shapes.forEach(function(s){if(s.t==='circle'){var m=mm(s.p[0]);o.push('0','CIRCLE','8',s.t,'10',m[0],'20',m[1],'40',(radius(s)*n('scale')).toFixed(3));return}
    segs(s).forEach(function(l){for(var i=1;i<l.length;i++){var a=mm(l[i-1]),b=mm(l[i]);o.push('0','LINE','8',s.t,'10',a[0],'20',a[1],'11',b[0],'21',b[1])}})});
  o.push('0','ENDSEC','0','EOF');text(o.join('\n'),'drawing.dxf')};
$('#nc').onclick=function(){var depth=Math.abs(n('depth')),step=Math.abs(n('step'))||depth,feed=n('feed')||300,o=['(Check in a simulator before cutting)','G21','G90','G0 Z5'];
  shapes.filter(function(s){return s.t!=='wall'}).forEach(function(s){
    var paths=s.t==='circle'?null:segs(s);
    for(var z=Math.min(step,depth);;z=Math.min(z+step,depth)){
      if(s.t==='circle'){var m=mm(s.p[0]),r=+(radius(s)*n('scale')).toFixed(3);o.push('G0 X'+(m[0]+r)+' Y'+m[1],'G1 Z-'+z+' F'+Math.round(feed/3),'G2 X'+(m[0]+r)+' Y'+m[1]+' I'+(-r)+' J0 F'+feed,'G0 Z5')}
      else paths.forEach(function(l){var a=mm(l[0]);o.push('G0 X'+a[0]+' Y'+a[1],'G1 Z-'+z+' F'+Math.round(feed/3));l.slice(1).forEach(function(p){var q=mm(p);o.push('G1 X'+q[0]+' Y'+q[1]+' F'+feed)});o.push('G0 Z5')});
      if(z>=depth)break}});
  o.push('M30');text(o.join('\n'),'toolpath.nc')};
$('#qty').onclick=function(){var w=walls();text('wall,length_m,height_m,area_m2\n'+w.map(function(x,i){return [i+1,(x.len/1000).toFixed(2),(n('wh')/1000).toFixed(2),x.area.toFixed(2)].join(',')}).join('\n'),'wall-quantities.csv','text/csv')};
document.querySelector('[data-t="pen"]').click();draw();
})();
