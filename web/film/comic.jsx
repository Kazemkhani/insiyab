import React,{useEffect,useState} from 'react';
import {registerRoot,Composition,AbsoluteFill,Sequence,Loop,OffthreadVideo,Img,Audio,staticFile,useCurrentFrame,interpolate,delayRender,continueRender,cancelRender} from 'remotion';
const C={paper:'#F6F5F1',ink:'#12263A',over:'#B23A2E',flow:'#0B5D5E',spare:'#2E6F8E',sim:'#8A5A00'},fps=30;
const n=x=>new Intl.NumberFormat('en-GB',{maximumFractionDigits:1}).format(x);
const clamp=(f,a,b)=>interpolate(f,[a,b],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
function Shot({name,m,style={},zoom=1,dusk=false}){return <div style={{position:'relative',overflow:'hidden',background:C.paper,...style}}><Loop durationInFrames={210} layout="none"><OffthreadVideo src={staticFile(name+'.webm')} startFrom={m.clips[name].start} endAt={m.clips[name].start+210} muted style={{width:'100%',height:'100%',objectFit:'cover',transform:`scale(${zoom})`}}/></Loop>{dusk&&<div style={{position:'absolute',inset:0,background:'rgba(18,38,58,0.42)',mixBlendMode:'multiply'}}/>}</div>}
function Caption({children,style={}}){return <div style={{fontSize:40,lineHeight:1.25,...style}}>{children}</div>}
// A drawing of one bus's trips against the timetable: shapes only, no figure, and labelled on screen as a drawing, not a measurement.
const X0=150,W=1620,ux=u=>X0+u*W,grey='#C3C9CF';
const ramp=(t,a,d=.6)=>Math.min(1,Math.max(0,(t-a)/d));
function Block({a,b,y,fill,stroke=C.ink,ink=C.paper,label='',o=1,h=72}){if(b-a<.002||o<=0)return null;return <div style={{position:'absolute',left:ux(a),top:y,width:(b-a)*W,height:h,boxSizing:'border-box',background:fill,border:`3px solid ${stroke}`,opacity:o,color:ink,fontSize:28,display:'flex',alignItems:'center',paddingLeft:14,overflow:'hidden',whiteSpace:'nowrap'}}>{label}</div>}
function Note({x,y,o=1,colour=C.ink,size=30,children}){return o>0?<div style={{position:'absolute',left:x,top:y,opacity:o,color:colour,fontSize:size,whiteSpace:'nowrap'}}>{children}</div>:null}
function Mark({a,b,y,o=1,colour=C.over}){return o>0?<div style={{position:'absolute',left:ux(a),top:y,width:(b-a)*W,height:18,opacity:o,borderLeft:`3px dashed ${colour}`,borderRight:`3px solid ${colour}`,borderBottom:`3px solid ${colour}`,boxSizing:'border-box'}}/>:null}
const PLAN=[[0,.24,'trip'],[.24,.32,'break'],[.32,.56,'trip'],[.56,.64,'break'],[.64,.88,'trip']];
// The problem: the timetable, the morning that keeps to it, and the evening, where the trip runs past the short break into the next trip.
function Evening({t,at}){
 const p=at(5)-.2,e1=.24+.16*ramp(t,at(5)+.4,3),e2=.40+.40*ramp(t,at(7)+.2,1.8),rule=at(7)+2.2,e3=.80+.2*ramp(t,rule,.7);
 return <>{[['The timetable',318,p,C.paper,C.ink],['The morning',488,p+.3,C.flow,C.paper]].map(([name,y,from,fill,ink])=><React.Fragment key={name}><Note x={X0} y={y-48} o={ramp(t,from)}>{name}</Note>{PLAN.map(([a,b,l])=><Block key={a} a={a} b={b} y={y} o={ramp(t,from)} label={l} fill={l==='break'?grey:fill} ink={l==='break'?C.ink:ink} stroke={l==='break'&&name==='The timetable'&&t>=at(6)?C.over:C.ink}/>)}</React.Fragment>)}
  <Note x={ux(.24)} y={270} o={ramp(t,at(6)+.2)} colour={C.over}>a short break</Note>
  <Note x={X0} y={610} o={ramp(t,at(5))}>The evening</Note>
  <Block a={0} b={.24} y={658} fill={C.ink} label="trip" o={ramp(t,at(5))}/>
  <Block a={.24} b={e1} y={658} fill={C.over} stroke={C.over}/>
  <Note x={ux(.24)} y={752} o={ramp(t,at(5)+1.6)*(t<at(7)?1:0)} colour={C.over}>longer than planned</Note>
  <div style={{position:'absolute',left:ux(.32)-1,top:318,height:452,borderLeft:`3px dashed ${C.ink}`,opacity:ramp(t,at(7))}}/>
  <Block a={.40} b={Math.min(e2,.64)} y={658} fill={C.ink} label="next trip" o={ramp(t,at(7)+.2,.3)}/>
  <Block a={.64} b={e2} y={658} fill={C.over} stroke={C.over} o={ramp(t,at(7)+.2,.3)}/>
  <Mark a={.32} b={.40} y={742} o={ramp(t,at(7)+.2)}/>
  <Note x={ux(.32)} y={770} o={ramp(t,at(7)+.4)} colour={C.over}>next trip starts late</Note>
  <Block a={.80} b={e3} y={658} fill={C.ink} o={ramp(t,rule,.3)}/>
  <Mark a={.64} b={.80} y={742} o={ramp(t,rule,.3)}/></>;
}
// The answer: the forecast of the real trip time, said before the trip leaves; where the timetable needs more time; the planner's choice.
function Answer({t,at}){
 const f=.50+.24*ramp(t,at(10)+.4,2.6);
 return <><Note x={X0} y={352} o={ramp(t,at(10)-.2)}>Planned trip time</Note><Block a={0} b={.50} y={400} fill={C.paper} ink={C.ink} label="the timetable" o={ramp(t,at(10)-.2)}/>
  <Note x={X0} y={522} o={ramp(t,at(10)+.2)}>Forecast trip time</Note><Block a={0} b={f} y={570} fill={C.flow} stroke={C.flow} label="the forecast, said before the trip leaves" o={ramp(t,at(10)+.2)}/>
  <Mark a={.50} b={.74} y={660} o={ramp(t,at(11)+.3)} colour={C.ink}/><Note x={ux(.50)} y={688} o={ramp(t,at(11)+.5)}>more time needed here</Note>
  <div style={{position:'absolute',left:X0,top:790,display:'flex',gap:26,alignItems:'center',opacity:ramp(t,at(12))}}>{[['Accept',C.flow,C.paper],['Set aside',C.paper,C.ink]].map(([l,bg,ink])=><div key={l} style={{fontSize:32,padding:'14px 34px',background:bg,color:ink,border:`3px solid ${C.flow}`}}>{l}</div>)}<div style={{fontSize:30,marginLeft:24}}>Nothing changes by itself.</div></div></>;
}
function Comic(){
 const f=useCurrentFrame(),t=f/fps,[handle]=useState(()=>delayRender('Film evidence and local fonts')),[m,setM]=useState(null);
 useEffect(()=>{fetch(staticFile('comic.json')).then(r=>r.json()).then(setM).catch(cancelRender)},[]);
 useEffect(()=>{if(m)Promise.all([document.fonts.load('600 72px Overpass'),document.fonts.load('400 36px Plex'),document.fonts.load('400 36px Arabic')]).then(()=>continueRender(handle)).catch(cancelRender)},[m,handle]);
 if(!m)return null;
 // Each panel arrives just before its line, so the picture follows the recorded cues. The end card follows the offer line.
 const lines=m.cues.lines,at=i=>lines[i-1].start,last=Math.min(57,Math.max(53.4,lines[12].end+.8));
 const cuts=[0,at(2)-.2,at(3)-.2,at(4)-.2,at(5)-.2,m.cues.drop_at,at(9),at(10)-.2,at(13)-.2,last,60].map(x=>Math.round(x*fps)/fps),chapter=cuts.findIndex((x,i)=>t>=x&&t<cuts[i+1]);
 const active=lines.find(l=>t>=l.start&&t<Math.min(l.end+.3,60)),text=active?active.text:'';
 let content,source='Fictional passenger · a drawing, not a measurement · personas.json · '+m.date;
 const title=(text,style={})=><h1 style={{fontFamily:'Overpass, Arabic',background:C.paper,width:'fit-content',fontWeight:600,fontSize:86,lineHeight:1.04,letterSpacing:-2,margin:0,...style}}>{text}</h1>;
 const panel={position:'absolute',border:`3px solid ${C.ink}`,overflow:'hidden'},whole={...panel,inset:'80px 55px 175px'},from=Math.round(cuts[chapter]*fps);
 const head=(words,colour=C.ink)=><div style={{position:'absolute',left:95,top:110}}>{title(words,{color:colour})}</div>;
 if(chapter===0){content=<><Shot name="waiting" m={m} zoom={1.1+clamp(f,0,240)*.15} style={whole}/><div style={{position:'absolute',left:95,top:105,maxWidth:900}}>{title('The same bus, every day.')}<Caption style={{marginTop:24,background:C.paper,width:'fit-content'}}>{m.stop?.name}</Caption><Caption style={{fontSize:24,marginTop:14}}>Fictional passenger</Caption></div></>;}
 else if(chapter===1){content=<><Shot name="full" m={m} zoom={1.13} style={whole}/>{head('Morning: on time.',C.flow)}</>;}
 else if(chapter===2){content=<><Shot name="waiting" m={m} dusk zoom={1.12+clamp(f,from,from+150)*.2} style={whole}/>{head('Evening: late.',C.over)}</>;}
 else if(chapter===3){content=<><Shot name="full" m={m} dusk zoom={1.13+clamp(f,from,from+120)*.25} style={whole}/>{head('The same crowd.')}</>;}
 else if(chapter===4){const rule=t>=at(7)+2.2;content=<><div style={{position:'absolute',left:95,top:100}}>{title(rule?'A late trip makes the next trip late.':t>=at(6)?'A short break cannot make it up.':'The evening trip takes longer.',{color:rule?C.over:C.ink,fontSize:76})}</div><Evening t={t} at={at}/></>;source='A drawing, not a measurement.';}
 else if(chapter===5){content=<AbsoluteFill style={{justifyContent:'center',padding:'0 160px 90px'}}>{title('A timetable is a plan.',{fontSize:110})}<div style={{height:35}}/>{title('The day can be different.',{fontSize:110,color:C.flow})}</AbsoluteFill>;source='A planning prototype. No timetable or RTA system is changed.';}
 else if(chapter===6){content=<><Shot name="map" m={m} style={{position:'absolute',inset:'76px 55px 175px'}}/><div style={{position:'absolute',left:95,top:120,background:C.paper,padding:28}}>{title('Insiyab  انسياب',{fontSize:110})}<Caption>The day, replayed on a map.</Caption></div></>;source=m.source.credit+' · © OpenStreetMap contributors · '+(m.fixture===false?'Replayed, not live.':'Invented day, not live.');}
 else if(chapter===7){content=<><div style={{position:'absolute',left:95,top:100}}>{title(t>=at(12)?'The planner decides.':t>=at(11)?'Where the timetable needs more time.':'A forecast, before each trip.',{fontSize:76})}<Caption style={{marginTop:14,fontSize:32,opacity:t>=at(11)?1:0}}>For the planner, who writes the timetable.</Caption></div><Answer t={t} at={at}/></>;source='A drawing, not a measurement.';}
 else if(chapter===8){const v=m.office.steps[1].after;content=<><Shot name="office" m={m} style={{...panel,left:55,top:80,bottom:175,width:1100}}/><div style={{position:'absolute',left:1230,right:70,top:145}}>{title('A choice for the passenger.',{fontSize:72})}<Caption style={{marginTop:40}}>Another bus with room.</Caption><Caption style={{fontSize:25,color:C.sim,marginTop:24}}>SIMULATED OFFER</Caption><div style={{fontSize:115,fontWeight:600,color:C.flow,marginTop:28}}>{n(v.points)}</div><Caption>Khutwa points</Caption><Caption style={{fontSize:28,marginTop:35}}>Voluntary. Extra walking is optional.<br/>No seat is reserved.</Caption></div></>;source='Simulated passenger offer · personas.json · '+m.date;}
 else{content=<AbsoluteFill style={{alignItems:'center',justifyContent:'center',paddingBottom:70}}>{title('Insiyab  انسياب',{fontSize:105})}<Caption style={{margin:'20px 0 32px'}}>{m.fixture===false?'Built in Dataiku on RTA\'s own day. Scan to try it.':'Shown on stand-in data. Scan to try it.'}</Caption><Img src={staticFile('qr.svg')} style={{width:310,height:310}}/><Caption style={{marginTop:25}}>insiyab.amirkazemkhani.com</Caption></AbsoluteFill>;source='A student prototype for the RTA Future Move Hackathon. Not an RTA product.';}
 return <AbsoluteFill style={{background:C.paper,color:C.ink,fontFamily:'Plex'}}><style>{`@font-face{font-family:Overpass;font-weight:600;src:url('${staticFile('fonts/overpass-600.woff2')}')}@font-face{font-family:Arabic;font-weight:400;src:url('${staticFile('fonts/noto-kufi-arabic-400.woff2')}')}@font-face{font-family:Plex;font-weight:400;src:url('${staticFile('fonts/ibm-plex-sans-400.woff2')}')}`}</style><Audio src={staticFile('audio/soundtrack.wav')} volume={0.7}/><Sequence from={from} durationInFrames={Math.round((cuts[chapter+1]-cuts[chapter])*fps)} layout="none">{content}</Sequence>{m.fixture&&<div style={{position:'absolute',top:0,left:0,right:0,padding:'12px 55px',fontSize:22,fontWeight:600,letterSpacing:3,color:C.paper,background:C.sim}}>STAND-IN DATA, NOT A RESULT</div>}<div style={{position:'absolute',bottom:68,left:60,right:60,textAlign:'center',fontSize:32,lineHeight:1.25,minHeight:80,display:'flex',alignItems:'center',justifyContent:'center',background:C.paper}}>{text}</div><div style={{position:'absolute',bottom:20,left:60,right:60,fontSize:18,color:C.ink,textAlign:'center'}}>{source}</div></AbsoluteFill>
}
registerRoot(()=> <Composition id="InsiyabComic" component={Comic} durationInFrames={1800} fps={30} width={1920} height={1080}/>);
