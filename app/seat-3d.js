/* Small WebGL seat and row viewer. The matching parametric Sculta model lives in assets/seat.sculta. */
(() => {
  const $ = id => document.getElementById(id);
  const panel = $('seat3d'), canvas = $('seat3dCanvas');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, powerPreference: 'high-performance' });
  const state = { rows: [], row: 'A', seat: 0, mode: 'row', onPick: () => {}, onContinue: () => {}, yaw: -.12, pitch: .08, distance: 16, drag: false, x: 0, y: 0, startX: 0, startY: 0, frame: 0 };
  let program = null, buffer = null, locations = null, vertexCount = 0;

  const vs = `attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor; uniform mat4 uVP; uniform vec3 uLight; varying vec3 vColor; varying float vLight; void main(){gl_Position=uVP*vec4(aPos,1.0);vColor=aColor;vLight=max(dot(normalize(aNormal),normalize(uLight)),0.0);}`;
  const fs = `precision mediump float; varying vec3 vColor; varying float vLight; void main(){float light=0.42+vLight*0.72;gl_FragColor=vec4(vColor*light,1.0);}`;
  const shader = (type, source) => { const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh; };
  if (gl) {
    try {
      program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
      buffer=gl.createBuffer();gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      const stride=9*4; locations={vp:gl.getUniformLocation(program,'uVP'),light:gl.getUniformLocation(program,'uLight')};
      [['aPos',0,3],['aNormal',3,3],['aColor',6,3]].forEach(([name,offset,size])=>{const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,stride,offset*4);});
      gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    } catch (e) { console.warn('3D seat viewer unavailable', e); }
  }

  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n);};
  function perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),nf=1/(near-far);return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0];}
  function lookAt(eye,center,up){const z=norm(sub(eye,center)),x=norm(cross(up,z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];}
  function multiply(a,b){const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
  const faces=[[[0,0,1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],[[0,0,-1],[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]],[[1,0,0],[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1]],[[-1,0,0],[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]],[[0,1,0],[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]],[[0,-1,0],[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]]];
  const parseColor=c=>c.map(v=>v/255);
  function rotate(v,rx,ry,rz){let [x,y,z]=v;let c=Math.cos(rx),s=Math.sin(rx);[y,z]=[y*c-z*s,y*s+z*c];c=Math.cos(ry);s=Math.sin(ry);[x,z]=[x*c+z*s,-x*s+z*c];c=Math.cos(rz);s=Math.sin(rz);[x,y]=[x*c-y*s,x*s+y*c];return [x,y,z];}
  function box(out,center,size,color,rotation=[0,0,0],yaw=0){const tris=[0,1,2,0,2,3], col=parseColor(color);for(const [normal,...corners] of faces){const pts=corners.map(p=>{const v=rotate([p[0]*size[0]/2,p[1]*size[1]/2,p[2]*size[2]/2],...rotation);const q=rotate(v,0,yaw,0);return [q[0]+center[0],q[1]+center[1],q[2]+center[2]];});const nr=norm(rotate(rotate(normal,...rotation),0,yaw,0));for(const ix of tris){const p=pts[ix];out.push(...p,...nr,...col);}}}
  function chair(out,x,y,z,yaw=0,color=[239,112,25],dark=[39,47,57],selected=false){const frame=selected?[54,62,73]:dark,plastic=selected?[255,143,55]:color;
    box(out,[x,y+.51,z+.02],[.91,.12,.76],plastic,[-.015,0,0],yaw);box(out,[x,y+.435,z+.03],[.83,.055,.68],[196,77,19],[-.015,0,0],yaw);
    box(out,[x,y+1.02,z-.29],[.91,.82,.13],plastic,[-.12,0,0],yaw);box(out,[x,y+1.03,z-.365],[.79,.65,.045],[255,151,63],[-.12,0,0],yaw);
    for(const sx of [-.37,.37]){box(out,[x+sx,y+.25,z-.2],[.075,.48,.075],frame,[],yaw);box(out,[x+sx,y+.25,z+.23],[.075,.48,.075],frame,[],yaw);box(out,[x+sx,y+.76,z-.28],[.06,.88,.07],frame,[-.12,0,0],yaw);box(out,[x+sx*1.42,y+.85,z+.03],[.12,.12,.73],frame,[],yaw);box(out,[x+sx,y+.05,z+.02],[.11,.08,.9],frame,[],yaw);}
    box(out,[x,y+.06,z-.25],[.84,.08,.08],frame,[],yaw);box(out,[x,y+.32,z-.19],[.77,.055,.055],frame,[],yaw);
  }
  function makeScene(){const out=[];const row=state.rows.find(r=>r.label===state.row)||state.rows[0];if(!row)return out;
    const free=row.seats.filter(s=>s.free);const rowSeat=row.seats.find(s=>s.number===state.seat);
    if(state.mode==='seat'&&rowSeat){chair(out,0,0,0,0,rowSeat.free?[242,116,27]:[115,121,128],[40,49,59],true);}
    else {const seats=row.seats,spacing=.97,center=(seats.length-1)/2;seats.forEach((s,i)=>{const x=(i-center)*spacing,y=-Math.abs(i-center)*.012;const yaw=(i-center)*.008;chair(out,x,y,0,yaw,s.free?[237,105,19]:[93,101,111],[37,44,53],s.number===state.seat);});
      // Row platform and front fascia anchor the chairs in a shared 3D scene.
      const width=Math.max(1,seats.length*spacing+.25);box(out,[0,-.13,.1],[width,.18,1.28],[69,77,86]);box(out,[0,-.27,.73],[width,.3,.12],[42,49,58]);
    }
    return out;
  }
  function upload(){if(!gl||!program)return;const data=makeScene();vertexCount=data.length/9;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);}
  function resize(){if(!gl)return;const r=canvas.getBoundingClientRect(),dpr=Math.min(1.6,devicePixelRatio||1);canvas.width=Math.max(1,Math.round(r.width*dpr));canvas.height=Math.max(1,Math.round(r.height*dpr));gl.viewport(0,0,canvas.width,canvas.height);draw();}
  function draw(){if(!gl||!program||!panel.classList.contains('on'))return;const w=canvas.width,h=canvas.height;if(!w||!h)return;gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);
    const aspect=w/h, rowMode=state.mode==='row';const targetY=rowMode?.48:.72;let distance=rowMode?Math.max(15,11.9/aspect):3.65;distance*=state.distance/(rowMode?16:3.65);
    const yaw=state.yaw,pitch=state.pitch;const eye=[Math.sin(yaw)*Math.cos(pitch)*distance,targetY+Math.sin(pitch)*distance,Math.cos(yaw)*Math.cos(pitch)*distance];
    const vp=multiply(perspective(0.9,aspect,.1,100),lookAt(eye,[0,targetY,0],[0,1,0]));gl.uniformMatrix4fv(locations.vp,false,new Float32Array(vp));gl.uniform3f(locations.light,-.45,.9,.55);gl.drawArrays(gl.TRIANGLES,0,vertexCount);
  }
  function loop(){if(!panel.classList.contains('on'))return;state.yaw+=state.drag?0:.0013;draw();state.frame=requestAnimationFrame(loop);}
  function seatAt(x){const row=state.rows.find(r=>r.label===state.row);if(!row)return;const i=Math.max(0,Math.min(row.seats.length-1,Math.round(x/canvas.clientWidth*(row.seats.length-1))));const seat=row.seats[i];if(seat?.free)pick(seat.number);}
  function fill(){const row=state.rows.find(r=>r.label===state.row)||state.rows[0];if(!row)return;const rows=$('seat3dRows'),seats=$('seat3dSeats');rows.replaceChildren();state.rows.forEach(r=>{const b=document.createElement('button');b.type='button';b.textContent=r.label;b.classList.toggle('on',r.label===state.row);b.setAttribute('aria-label',`Row ${r.label}`);b.onclick=()=>setRow(r.label);rows.append(b);});seats.replaceChildren();row.seats.forEach(s=>{const b=document.createElement('button');b.type='button';b.textContent=s.number;b.disabled=!s.free;b.classList.toggle('on',s.number===state.seat);b.setAttribute('aria-label',`Row ${row.label}, seat ${s.number}${s.free?' available':' unavailable'}`);b.onclick=()=>pick(s.number);seats.append(b);});
    $('seat3dTitle').textContent=state.seat?`Row ${row.label} · Seat ${state.seat}`:`Row ${row.label} · ${row.seats.filter(s=>s.free).length} available seats`;
    $('seat3dRowMode').classList.toggle('on',state.mode==='row');$('seat3dSeatMode').classList.toggle('on',state.mode==='seat');
    $('seat3dContinue').disabled=!state.seat;$('seat3dContinue').textContent=state.seat?'Continue to ticket':'Choose a seat to continue';upload();draw();
  }
  function pick(number){const row=state.rows.find(r=>r.label===state.row),seat=row?.seats.find(s=>s.number===number);if(!seat?.free)return;state.seat=number;state.mode='seat';state.onPick({row:state.row,seat:number});fill();}
  function setRow(label){state.row=label;state.seat=0;state.mode='row';state.distance=16;state.onPick({row:label,seat:0});fill();}
  function open(options={}){state.rows=options.rows||[];state.row=options.row||state.rows[0]?.label||'A';state.seat=options.seat||0;state.mode=options.mode||'row';state.onPick=options.onPick||(()=>{});state.onContinue=options.onContinue||(()=>{});state.yaw=-.12;state.pitch=.08;state.distance=state.mode==='row'?16:3.65;fill();panel.classList.add('on');panel.setAttribute('aria-hidden','false');cancelAnimationFrame(state.frame);requestAnimationFrame(()=>{resize();state.frame=requestAnimationFrame(loop);});}
  function close(){panel.classList.remove('on');panel.setAttribute('aria-hidden','true');cancelAnimationFrame(state.frame);}
  $('seat3dRowMode').addEventListener('click',()=>{state.mode='row';state.distance=16;fill();});$('seat3dSeatMode').addEventListener('click',()=>{if(!state.seat){const row=state.rows.find(r=>r.label===state.row),first=row?.seats.find(s=>s.free);if(first)pick(first.number);return;}state.mode='seat';state.distance=3.65;fill();});
  $('seat3dContinue').addEventListener('click',()=>{if(state.seat){const done=state.onContinue;close();done();}});$('seat3dClose').addEventListener('click',close);$('rowsOpen').addEventListener('click',()=>window.openSeat3D?.('row'));
  canvas.addEventListener('pointerdown',e=>{state.drag=true;state.x=state.startX=e.clientX;state.y=state.startY=e.clientY;canvas.setPointerCapture(e.pointerId);});canvas.addEventListener('pointermove',e=>{if(!state.drag)return;const dx=e.clientX-state.x,dy=e.clientY-state.y;state.x=e.clientX;state.y=e.clientY;state.yaw-=dx*.006;state.pitch=Math.max(-.28,Math.min(.75,state.pitch+dy*.004));draw();});canvas.addEventListener('pointerup',e=>{if(!state.drag)return;state.drag=false;if(Math.hypot(e.clientX-state.startX,e.clientY-state.startY)<7&&state.mode==='row')seatAt(e.clientX-canvas.getBoundingClientRect().left);});canvas.addEventListener('pointercancel',()=>{state.drag=false;});canvas.addEventListener('wheel',e=>{e.preventDefault();state.distance=Math.max(state.mode==='seat'?2.4:12,state.distance*(1+e.deltaY*.001));draw();},{passive:false});addEventListener('resize',resize);
  window.Seat3D={open,close};
})();
