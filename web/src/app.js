import {createGuide} from './guide.mjs';
import {horizonChart,subsetChart,forecastChart,gapChart,gainChart} from './charts.mjs';
import {seatDiagram} from './scene.mjs';
import {showTwin} from './twin-scene.mjs';
import {Deck, OrthographicView, COORDINATE_SYSTEM} from '@deck.gl/core';
import {initMap} from './map.mjs';
import {briefingHTML} from './briefing.mjs';
import {PathLayer,ScatterplotLayer,PolygonLayer,TextLayer} from '@deck.gl/layers';
import {createModel, busesAt, boardingsAt, fitPaths, pointAlong, clock, number, rollingError} from './model.mjs';
const B=window.INSIYAB_BUNDLE, M=createModel(B), $=id=>document.getElementById(id);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const css=getComputedStyle(document.documentElement);
const colour=name=>css.getPropertyValue('--'+name).trim().match(/\w\w/g).map(v=>parseInt(v,16));
const C=Object.fromEntries(['ink','paper','flow','over','spare','simulated','line','grey','muted','pale'].map(n=>[n,colour(n)]));
const routeTarget=B['metrics.json'].targets.find(t=>t.target==='boardings'&&t.level==='route');
const openingTime=routeTarget?.split.origins[0]??M.meta.origins[0]+3600;
let time=Math.min(M.max,Math.max(M.min,openingTime)),playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,speed=300,deck,fit,selected=M.network.stops[0].stop_id,lastBin=-1,stopData=[],view='replay',forecastOrigin=M.meta.origins[0],lastErrorBin=-1,focusRoute='',closedGaps=false,roomState=null,playbackCount=null;
// Map mode: geoMode=true uses MapLibre+MapboxOverlay; false uses OrthographicView fallback.
let geoMode=false,decklike,mapGL,publicStop='';
// Inverse of model.mjs equirectangular projection, so bus positions can be rendered in lon/lat.
const _rCoords=M.network.routes.flatMap(r=>r.directions.flatMap(d=>d.shape));
const _cLon=_rCoords.reduce((a,p)=>a+p[0],0)/_rCoords.length,_cLat=_rCoords.reduce((a,p)=>a+p[1],0)/_rCoords.length,_cosLat=Math.cos(_cLat*Math.PI/180)*10000;
const unproject=([cx,cy])=>[cx/_cosLat+_cLon,-cy/10000+_cLat];
function mapUnit(){if(!mapGL)return{lat:1e-5,lon:1e-5,cart:1};const z=mapGL.getZoom(),lat=mapGL.getCenter().lat,mpp=78271.52*Math.cos(lat*Math.PI/180)/Math.pow(2,z),ld=mpp/111320;return{lat:ld,lon:ld/Math.cos(lat*Math.PI/180),cart:mpp/11.132};}   // MapLibre's tiles are 512 pixels across
// Place names in screen space, so zooming reveals detail without overlapping type.
const labelContext=document.createElement('canvas').getContext('2d');
function mapLabels(candidates){
  labelContext.font='11px Plex';const width=$('map').clientWidth,height=$('map').clientHeight,placed=[];
  for(const item of candidates){
    const point=mapGL.project(item.labelPosition);let labelText=item.labelText;
    const maxWidth=Math.min(180,width*.48);while(labelContext.measureText(labelText).width>maxWidth&&labelText.length>4)labelText=labelText.slice(0,-2)+'…';
    const bounds={x:point.x+5,y:point.y-9,width:labelContext.measureText(labelText).width+8,height:18};
    if(bounds.x<8||bounds.y<8||bounds.x+bounds.width>width-12||bounds.y+bounds.height>height-38)continue;
    if(bounds.x+bounds.width>width-100&&(bounds.y<75||bounds.y+bounds.height>height-180))continue;
    if(placed.some(p=>{const b=p.labelBounds;return bounds.x<b.x+b.width&&bounds.x+bounds.width>b.x&&bounds.y<b.y+b.height&&bounds.y+bounds.height>b.y;}))continue;
    placed.push({...item,labelText,labelBounds:bounds});
  }
  return placed;
}
const busState=b=>b.load>b.seats?'More people than seats':b.load===b.seats?'Full':'Seats free';
const busColour=b=>b.load>b.seats?C.over:b.load===b.seats?C.ink:C.flow;
const busShape=b=>b.load>b.seats?[[0,9],[8,-7],[-8,-7]]:b.load===b.seats?[[-6,-6],[6,-6],[6,6],[-6,6]]:Array.from({length:16},(_,i)=>[5*Math.cos(i*Math.PI/8),5*Math.sin(i*Math.PI/8)]);
$('fixture').hidden=!M.meta.fixture;
$('service-date').textContent=M.meta.service_date+' · Dubai time';
const networkCredit=M.network.source?.credit??'Network from the supplied bundle';
const networkInvented=M.network.source?.invented??(M.meta.fixture?'The routes and the day’s records here are stand-ins.':'The day’s records come from the data we were given.');
$('map-scope').textContent=networkCredit+'. '+(M.meta.fixture?'An invented day. Not live.':'Recorded on '+M.meta.service_date+'. Not live.');
$('network-invented').textContent=networkInvented;
$('provenance').textContent=[M.meta.notes,networkCredit,networkInvented,M.network.source?.changed,`The day: ${M.meta.service_date}.`,M.meta.generated_at?'Data prepared '+M.meta.generated_at+'.':''].filter(Boolean).join(' ');
const headline=B['summary.json'].headline[0];
$('headline').innerHTML=`<span class="big-number" data-headline>${number(headline.value)}</span><span class="headline-label">${escape(headline.label)}</span><span class="source">${escape(headline.kind)} · ${escape(headline.unit)}<br>${escape(headline.source)} · ${M.meta.service_date}</span>`;
$('time').min=M.min;$('time').max=M.max;
$('play').textContent=playing?'Pause':'Play';
$('map').append($('map-credit'));
$('map-credit').innerHTML=`<span>${escape(networkCredit)}</span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>`;
function inspectPublicStop(id){
  publicStop=id;const stop=M.stops.get(id);if(!stop)return;if(focusRoute&&!M.paths.some(p=>p.route_id===focusRoute&&p.stops.includes(id)))focusRoute='';$('public-route').value=focusRoute;
  const routes=M.paths.filter(r=>r.stops.includes(id));
  $('public-selection').hidden=false;
  $('public-selection').innerHTML=`<strong>${escape(stop.name)}</strong><span>${[...new Set(routes.map(r=>r.label))].map(escape).join(' · ')}</span><p>${M.meta.fixture?'The stop is real. The passenger counts here are invented, not RTA observations.':'The passenger counts come from the day’s records.'}</p>`;
  const forecastButton=document.createElement('button');forecastButton.id='stop-forecast';forecastButton.className='text-action';forecastButton.textContent='Test the forecast here';
  forecastButton.onclick=async()=>{await setView('forecast');if(view!=='forecast'||!B['forecast/boardings-stop.json'])return;$('forecast-stop').value=id;forecastSeries();$('forecast-stop').focus({preventScroll:true});};
  $('public-selection').append(forecastButton);
  $('public-search-results').replaceChildren();pick('stop',id);
}
function inspectMapBus(bus){
  if(view!=='replay'){pick('bus',bus.trip_id);return;}
  playing=false;$('play').textContent='Play';publicStop='';pick('bus',bus.trip_id);
  $('public-selection').hidden=false;
  $('public-selection').innerHTML=`<strong>Route ${escape(M.routes.get(bus.route_id)?.short_name??bus.route_id)} · ${clock(time)}</strong><span>${bus.load} passengers · ${bus.seats} seats</span><p>${escape(busState(bus))}. ${M.meta.fixture?'Invented records.':'From the day’s records.'} Clock paused.</p>`;
}
function syncMapMode(){
  $('public-controls').hidden=view!=='replay';$('public-selection').hidden=view!=='replay'||!publicStop;
  $('map-note-context').textContent='Counts seats only';
}
$('public-route').insertAdjacentHTML('beforeend',M.network.routes.map(r=>`<option value="${escape(r.route_id)}">${escape(r.short_name)} · ${escape(r.long_name??r.name??'')}</option>`).join(''));
$('public-route').onchange=e=>{focusRoute=e.target.value;publicStop='';$('public-selection').hidden=true;fitMap();};
$('public-search').oninput=e=>{const query=e.target.value.trim().toLowerCase();const results=query.length>=2?M.network.stops.filter(s=>s.name.toLowerCase().includes(query)).slice(0,6):[];$('public-search-results').innerHTML=results.map(s=>`<button data-public-stop="${escape(s.stop_id)}">${escape(s.name)}</button>`).join('');if(query.length>=2&&!results.length)$('public-search-results').textContent='No stop matches that name.';document.querySelectorAll('[data-public-stop]').forEach(b=>b.onclick=()=>{inspectPublicStop(b.dataset.publicStop);$('public-search').focus({preventScroll:true});const stop=M.stops.get(b.dataset.publicStop);if(geoMode){mapGL.jumpTo({center:[stop.lon,stop.lat],zoom:14});}else{fit={target:[...stop.position,0],zoom:1,scale:2};deck?.setProps({viewState:{target:fit.target,zoom:fit.zoom}});}render();});};
for(const [id,change] of [['zoom-in',.6],['zoom-out',-.6]])$(id).onclick=()=>{if(geoMode){mapGL.jumpTo({zoom:mapGL.getZoom()+change});return;}if(!fit||!deck)return;fit.zoom=Math.max(-6,Math.min(7,fit.zoom+change));fit.scale=2**fit.zoom;deck.setProps({viewState:{target:fit.target,zoom:fit.zoom}});render();};
$('map-reset').onclick=fitMap;
$('open-reliability').onclick=()=>setView('model');
let compareSwap=false,swapIndex=0;
function renderExecutive(){
  const decision=B['decisions.json'].decisions.find(d=>d.lever==='right_bus'),swap=decision?.swaps?.[swapIndex];
  if(!swap){$('executive').innerHTML='<h2>Try the changes</h2><p>This data has no pair of buses to swap.</p><button id="executive-decisions">See every change</button>';$('executive-decisions').onclick=()=>setView('gap');return;}
  const row=(side,other)=>{const s=swap[side],seats=compareSwap?swap[other].seats:s.seats,load=s.largest_load,excess=Math.max(0,load-seats);return `<div class="swap-trip"><div><button class="trip-on-map" data-swap-side="${side}" aria-label="Show this route ${escape(M.routes.get(s.route_id)?.short_name??s.route_id)} trip on the map">${escape(M.routes.get(s.route_id)?.short_name??s.route_id)} · leaves ${clock(s.start)}</button><strong>${load}<small> most on board</small></strong></div><div class="swap-capacity"><span>${seats} seats</span><div class="capacity-track"><i style="width:${Math.min(100,load/seats*100)}%;background:var(--${excess?'over':'flow'})"></i></div><b class="${excess?'over':'room'}">${excess?`${excess} without a seat`:`${seats-load} seats free`}</b></div></div>`;};
  $('executive').innerHTML=`<p class="eyebrow">${M.meta.fixture?'An invented example':'A proposed bus swap'}</p><h2>${compareSwap?'The same people. More seats where needed.':'One bus is too small. Another has room.'}</h2><label class="swap-picker">Pair of trips<select id="swap-pair">${decision.swaps.map((p,i)=>`<option value="${i}" ${i===swapIndex?'selected':''}>${i+1} of ${decision.swaps.length} · ${escape(p.from.route_id)} / ${escape(p.to.route_id)} · ${clock(p.from.start)}</option>`).join('')}</select></label><p class="executive-state ${compareSwap?'simulated':''}">${compareSwap?'Proposed swap · simulated':'Before the change · '+(M.meta.fixture?'invented records':'measured records')}</p>${row('from','to')}${row('to','from')}<button id="compare-swap" class="primary" aria-pressed="${compareSwap}">${compareSwap?'Show the buses as they ran':'Swap the two buses'}</button><p class="small">${compareSwap?'The buses swap trips. The same people travel.':'Put the bigger bus on the busier trip.'}</p><details><summary>What the planner must check</summary><p>${escape(decision.cost_note)}</p><p>${escape(decision.effect[0]?.assumption??'')}</p><p class="source">decisions.json · pair ${swapIndex+1} of ${decision.swaps.length} · ${M.meta.service_date}</p></details>${swapIndex===0?'<button id="meet-worker" class="text-action">See it through the site worker’s eyes →</button>':''}<button id="executive-decisions" class="text-action">See every proposed change →</button><p class="source">The most people on board at any point of each trip, not only at its start. ${M.meta.fixture?'Invented passengers and buses.':'From the day’s records.'}</p>`;
  const constraint=document.createElement('p');constraint.className='swap-constraint';constraint.textContent=`${Number.isFinite(swap.empty_km)?'To swap places, these two buses drive an estimated '+number(swap.empty_km)+' km with nobody on board.':'The data does not say how far these buses drive empty to swap places.'} Still to check: does each bus fit the other route, and do the driver duties work?`;$('compare-swap').insertAdjacentElement('afterend',constraint);
  const fullScope=document.createElement('p');fullScope.className='small';fullScope.textContent=`The note below is for the whole proposal: ${decision.swaps.length} pairs of trips. The distance above is for this pair only.`;$('executive').querySelector('details summary').insertAdjacentElement('afterend',fullScope);
  $('compare-swap').onclick=()=>{compareSwap=!compareSwap;renderExecutive();$('compare-swap').focus({preventScroll:true});$('executive-status').textContent=compareSwap?`Simulated swap. ${swap.from.largest_load} passengers now have ${swap.to.seats} seats, and ${swap.to.largest_load} passengers have ${swap.from.seats} seats. This is a proposal. No bus was sent.`:'The buses are back as they ran. The day’s records are unchanged.';};
  $('swap-pair').onchange=e=>{swapIndex=Number(e.target.value);compareSwap=false;renderExecutive();$('swap-pair').focus({preventScroll:true});$('executive-status').textContent=`Pair ${swapIndex+1} chosen. The buses are shown as they ran.`;};
  document.querySelectorAll('[data-swap-side]').forEach(button=>button.onclick=()=>{
    const entry=swap[button.dataset.swapSide],trip=M.trips.find(t=>t.trip_id===entry.trip_id&&t.route_id===entry.route_id);
    if(!trip)return;
    const peak=trip.visits.reduce((best,v)=>v.load>best.load?v:best,trip.visits[0]);
    time=peak.act_dep;playing=false;$('play').textContent='Play';focusRoute=entry.route_id;$('public-route').value=focusRoute;fitMap();
    const bus=busesAt(M,time).find(b=>b.trip_id===trip.trip_id);if(bus)inspectMapBus(bus);
    $('public-selection').insertAdjacentHTML('beforeend','<p>This is the trip as it ran, at the moment it was fullest. The proposed swap is shown separately.</p>');
    $('map').scrollIntoView({block:'center',behavior:'auto'});$('play').focus({preventScroll:true});
  });
  $('executive-decisions').onclick=()=>{closedGaps=true;setView('gap');};
  if($('meet-worker'))$('meet-worker').onclick=()=>{personIndex=B['personas.json'].personas.findIndex(p=>p.id==='site_worker');if(personIndex<0)personIndex=0;stepIndex=compareSwap?Math.min(1,B['personas.json'].personas[personIndex].steps.length-1):0;setView('stories');};
}
syncMapMode();renderExecutive();
function records() {
  const kind=$('entity-type').value;
  const items=kind==='stop'?M.network.stops.map(s=>[s.stop_id,s.name]):kind==='bus'?M.trips.map(t=>[t.trip_id,`${M.routes.get(t.route_id).short_name} · ${t.trip_id}`]):M.network.communities.map(c=>[c.community_id,c.name_en]);
  $('entity').innerHTML=items.map(([id,label])=>`<option value="${escape(id)}">${escape(label)}</option>`).join('');
  if(items.some(i=>i[0]===selected)) $('entity').value=selected;
  else selected=items[0][0];
  detail();
}
function detail() {
  const kind=$('entity-type').value;
  let html='';
  if(kind==='stop') {
    const s=M.stops.get(selected),visits=M.visits.filter(v=>v.stop_id===selected),current=stopData.find(v=>v.stop_id===selected);
    html=`<strong>${escape(s.name)}</strong><p>${number(current?.on??0)} people got on in these 15 minutes. Measured.</p><span class="source">replay/ · ${M.meta.service_date}</span><details><summary>People getting on, bus by bus, all day</summary><div class="table-scroll"><table><thead><tr><th>Time</th><th>Trip</th><th>Got on</th></tr></thead><tbody>${visits.sort((a,b)=>a.act_dep-b.act_dep).map(v=>`<tr><td>${clock(v.act_dep)}</td><td>${escape(v.trip_id)}</td><td>${v.on}</td></tr>`).join('')}</tbody></table></div></details>`;
  } else if(kind==='bus') {
    const t=M.trips.find(t=>t.trip_id===selected),now=busesAt(M,time).find(t=>t.trip_id===selected);
    html=`<p class="eyebrow">${escape(M.routes.get(t.route_id).short_name)} · ${escape(t.trip_id)}</p><h3>${now?busState(now):'Not running now'}</h3>${now?`<div class="load-reading"><strong>${now.load}</strong><span>passengers<br>for ${t.seats} seats</span></div><div class="seat-rule"><span style="width:${Math.min(100,now.load/t.seats*100)}%;background:var(--${now.load>t.seats?'over':'flow'})"></span></div>`:''}<p>${escape(t.bus_type.toLowerCase())} · ${t.seats} seats${t.model_year?` · model year ${t.model_year}`:''}</p><p>${now?`Late by ${number(now.delay/60)} minutes (a minus means early)`:'Not running at this time.'}</p><span class="source">Measured · replay/ · ${M.meta.service_date}</span><details><summary>People on board at every stop</summary><table><thead><tr><th>Stop</th><th>On board</th><th>Time</th></tr></thead><tbody>${t.visits.map(v=>`<tr><td>${escape(M.stops.get(v.stop_id).name)}</td><td>${v.load}</td><td>${clock(v.act_dep)}</td></tr>`).join('')}</tbody></table></details>`;
  } else {
    const c=M.network.communities.find(c=>c.community_id===selected),ids=new Set(M.network.stops.filter(s=>s.community_id===selected).map(s=>s.stop_id)),visits=M.visits.filter(v=>ids.has(v.stop_id));
    html=`<strong>${escape(c.name_en)}</strong><p>${number(visits.reduce((s,v)=>s+v.on,0))} people got on during the day, at ${ids.size} stops. Measured.</p><span class="source">network.json + replay/ · ${M.meta.service_date}</span>`;
  }
  $('detail').innerHTML=html;
}
function pick(kind,id){$('entity-type').value=kind;selected=id;records();render();if(view==='forecast'&&B['forecast/boardings-stop.json']&&kind==='stop'){$('forecast-stop').value=id;forecastSeries();}}
function render() {
  if(Math.floor(time/M.meta.bin_seconds)!==lastErrorBin){renderError();lastErrorBin=Math.floor(time/M.meta.bin_seconds);}

  const errorTitle=$('error-counter').querySelector('.error-title');if(errorTitle)errorTitle.textContent='Average miss up to '+clock(time);
  $('clock').value=clock(time);$('time').value=time;
  const bin=Math.floor(time/M.meta.bin_seconds);
  if(bin!==lastBin){stopData=boardingsAt(M,time);lastBin=bin;detail();if(view==='gap')renderGap();if(view==='forecast'&&B['forecast/boardings-stop.json'])renderChallenge();}
  if(!decklike||!fit)return;
  const buses=busesAt(M,time).filter(b=>!focusRoute||b.route_id===focusRoute);
  const paths=M.paths.filter(p=>!focusRoute||p.route_id===focusRoute),stopIds=new Set(paths.flatMap(p=>p.stops)),shownStops=stopData.filter(s=>stopIds.has(s.stop_id));
  if(geoMode){
    const u=mapUnit();
    const stopLabels=shownStops.filter(s=>focusRoute||s.stop_id===publicStop).sort((a,b)=>Number(b.stop_id===publicStop)-Number(a.stop_id===publicStop)).map(s=>({...s,labelPosition:[s.lon,s.lat],labelText:s.name,labelKind:'stop'}));
    const routeLabels=focusRoute?[]:paths.filter(p=>p.direction===0).map(p=>({...p,labelPosition:p.shape[0],labelText:p.label,labelKind:'route'}));
    const labels=mapLabels([...stopLabels,...routeLabels]);
    decklike.setProps({layers:[
      ...forecastLayers({},u),
      ...gapLayers({},u),
      new PathLayer({id:'routes',data:paths,getPath:d=>d.shape,getColor:view==='gap'?[...C.muted,50]:C.muted,getWidth:2,widthUnits:'pixels'}),
      new PathLayer({id:'boardings',data:shownStops,getPath:s=>[[s.lon,s.lat],[s.lon,s.lat+Math.sqrt(s.on)*3.5*u.lat]],getColor:[...C.ink,110],getWidth:2,widthUnits:'pixels'}),
      new ScatterplotLayer({id:'stops',data:shownStops,getPosition:s=>[s.lon,s.lat],getRadius:focusRoute?4:2.5,radiusUnits:'pixels',getFillColor:C.paper,getLineColor:C.muted,lineWidthUnits:'pixels',getLineWidth:1,stroked:true,pickable:true,onClick:({object})=>object&&(view==='replay'?inspectPublicStop(object.stop_id):pick('stop',object.stop_id))}),
      new TextLayer({id:'stop-labels',data:labels.filter(s=>s.labelKind==='stop'),getPosition:s=>s.labelPosition,getText:s=>s.labelText,getPixelOffset:[7,0],getTextAnchor:'start',getSize:11,getColor:C.ink,fontFamily:'Plex',background:true,getBackgroundColor:[...C.paper,235],backgroundPadding:[2,1]}),
      new PathLayer({id:'delay',data:buses.filter(b=>b.delay>0),getPath:b=>[unproject(pointAlong(b.path,Math.max(0,b.distance-b.delay*.13*u.cart))),unproject(b.position)],getColor:C.over,getWidth:2,widthUnits:'pixels'}),
      new PolygonLayer({id:'buses',data:buses,getPolygon:b=>{const [x,y]=unproject(b.position),points=busShape(b);return points.map(([dx,dy])=>[x+dx*u.lon,y+dy*u.lat]);},getFillColor:busColour,getLineColor:C.paper,getLineWidth:1.5,lineWidthUnits:'pixels',stroked:true,pickable:true,onClick:({object})=>object&&inspectMapBus(object)}),
      new ScatterplotLayer({id:'selected-bus',data:$('entity-type').value==='bus'?buses.filter(b=>b.trip_id===selected):[],getPosition:b=>unproject(b.position),getRadius:16,radiusUnits:'pixels',filled:false,stroked:true,getLineColor:C.ink,getLineWidth:2,lineWidthUnits:'pixels'}),
      new TextLayer({id:'over-seat-labels',data:buses.filter(b=>b.load>b.seats),getPosition:b=>unproject(b.position),getText:b=>`${b.load}/${b.seats}`,getPixelOffset:[14,-10],getTextAnchor:'start',getSize:11,getColor:C.over,fontFamily:'Mono',background:true,getBackgroundColor:C.paper,backgroundPadding:[3,2]}),
      new TextLayer({id:'route-labels',data:labels.filter(s=>s.labelKind==='route'),getPosition:d=>d.labelPosition,getText:d=>d.labelText,getPixelOffset:[7,0],getTextAnchor:'start',getSize:11,getColor:C.ink,fontFamily:'Plex',fontWeight:500}),
      new TextLayer({id:'communities',data:view==='replay'&&$('entity-type').value==='community'?M.network.communities.filter(c=>c.community_id===selected):[],getPosition:c=>c.centroid,getText:c=>c.name_en,getPixelOffset:[0,-18],getSize:10,getColor:C.ink,fontFamily:'Plex',pickable:true,onClick:({object})=>object&&pick('community',object.community_id)})
    ]});
  }else{
    const unit=1/fit.scale;
    const shared={coordinateSystem:COORDINATE_SYSTEM.CARTESIAN};
    decklike.setProps({layers:[
      ...forecastLayers(shared,unit),
      ...gapLayers(shared,unit),
      new PathLayer({...shared,id:'routes',data:paths,getPath:d=>d.points,getColor:view==='gap'?[...C.muted,50]:C.muted,getWidth:2,widthUnits:'pixels'}),
      new PathLayer({...shared,id:'boardings',data:shownStops,getPath:s=>[s.position,[s.position[0],s.position[1]-Math.sqrt(s.on)*3.5*unit]],getColor:[...C.ink,110],getWidth:2,widthUnits:'pixels'}),
      new ScatterplotLayer({...shared,id:'stops',data:shownStops,getPosition:s=>s.position,getRadius:4,radiusUnits:'pixels',getFillColor:C.paper,getLineColor:C.ink,lineWidthUnits:'pixels',getLineWidth:1,stroked:true,pickable:true,onClick:({object})=>object&&(view==='replay'?inspectPublicStop(object.stop_id):pick('stop',object.stop_id))}),
      new PathLayer({...shared,id:'delay',data:buses.filter(b=>b.delay>0),getPath:b=>[pointAlong(b.path,Math.max(0,b.distance-b.delay*.13*unit)),b.position],getColor:C.over,getWidth:2,widthUnits:'pixels'}),
      new PolygonLayer({...shared,id:'buses',data:buses,getPolygon:b=>{const [x,y]=b.position;return busShape(b).map(([dx,dy])=>[x+dx*unit,y-dy*unit]);},getFillColor:busColour,getLineColor:C.paper,getLineWidth:1,lineWidthUnits:'pixels',stroked:true,pickable:true,onClick:({object})=>object&&inspectMapBus(object)}),
      new PathLayer({...shared,id:'load-bars',data:buses,getPath:b=>{const [x,y]=b.position;return [[x-7*unit,y+11*unit],[x+(-7+14*Math.min(1.5,b.load/b.seats))*unit,y+11*unit]];},getColor:busColour,getWidth:3,widthUnits:'pixels'}),
      new ScatterplotLayer({...shared,id:'selected-bus',data:$('entity-type').value==='bus'?buses.filter(b=>b.trip_id===selected):[],getPosition:b=>b.position,getRadius:16,radiusUnits:'pixels',filled:false,stroked:true,getLineColor:C.ink,getLineWidth:2,lineWidthUnits:'pixels'}),
      new TextLayer({...shared,id:'over-seat-labels',data:buses.filter(b=>b.load>b.seats),getPosition:b=>b.position,getText:b=>`${b.load}/${b.seats}`,getPixelOffset:[14,-10],getTextAnchor:'start',getSize:11,getColor:C.over,fontFamily:'Mono',background:true,getBackgroundColor:C.paper,backgroundPadding:[3,2]}),
      new TextLayer({...shared,id:'route-labels',data:paths.filter(p=>p.direction===0),getPosition:d=>d.points[0],getText:d=>d.label,getPixelOffset:[-15,15],getSize:14,getColor:C.ink,fontFamily:'Plex',fontWeight:500}),
      new TextLayer({...shared,id:'communities',data:view==='replay'&&$('entity-type').value==='community'?M.network.communities.filter(c=>c.community_id===selected):[],getPosition:c=>M.project(c.centroid),getText:c=>c.name_en,getPixelOffset:[0,-18],getSize:10,getColor:C.ink,fontFamily:'Plex',pickable:true,onClick:({object})=>object&&pick('community',object.community_id)})
    ]});
  }
  // The browser checks rendered layer data, not a separate animation model.
  window.insiyab={model:M,time,buses,fit,deck,map:mapGL,geoMode,setTime:t=>{time=+t;playing=false;$('play').textContent='Play';render();},get selected(){return selected;},get view(){return view;},get forecastOrigin(){return forecastOrigin;}};
}
$('entity-type').value='bus';
selected=(busesAt(M,time).find(b=>b.load>b.seats)??busesAt(M,time)[0])?.trip_id??M.trips[0].trip_id;
$('entity-type').onchange=()=>{records();render();};$('entity').onchange=()=>{selected=$('entity').value;detail();render();};
$('play').onclick=()=>{playing=!playing;$('play').textContent=playing?'Pause':'Play';};
$('time').oninput=e=>{time=+e.target.value;playing=false;$('play').textContent='Play';render();};
$('speed').onchange=e=>{speed=+e.target.value;};
records();render();
function fitMap(){if(!decklike)return;const rect=$('map').getBoundingClientRect();if(!rect.width||!rect.height)return;const paths=M.paths.filter(p=>!focusRoute||p.route_id===focusRoute);fit=fitPaths(paths,rect.width,rect.height);if(geoMode){mapGL.resize();const points=paths.flatMap(p=>p.shape),lons=points.map(p=>p[0]),lats=points.map(p=>p[1]);mapGL.fitBounds([[Math.min(...lons),Math.min(...lats)],[Math.max(...lons),Math.max(...lats)]],{padding:24,animate:false});}else{decklike.setProps({width:rect.width,height:rect.height,viewState:{target:fit.target,zoom:fit.zoom}});}render();}
async function start(){
  await document.fonts.ready;
  // Try MapLibre + MapboxOverlay first; fall back to pure deck.gl if WebGL unavailable.
  let mapAttempt,expired=false;
  try{
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{expired=true;reject(new Error('map timeout'));},5000);
      try{
        initMap($('map'),(m,o)=>{
          if(expired){m.remove();return;}clearTimeout(timer);
          mapGL=m; const ov=o;
          deck=ov._deck; decklike=ov; geoMode=true;
          $('map').classList.add('has-basemap');
          m.on('move',()=>{render();});
          resolve();
        },()=>{
          // Tiles failed (e.g. file://) — map works but show a small note.
          // We do NOT use #map-failure here (that's for total rendering failure).
          let tn=document.getElementById('map-tile-note');
          if(!tn){tn=document.createElement('div');tn.id='map-tile-note';
            tn.setAttribute('aria-hidden','true');$('map').appendChild(tn);}
          tn.textContent='The street map did not load. The bus routes are drawn on their own.';
        }).then(({map})=>{mapAttempt=map;if(expired)map.remove();}).catch(error=>{clearTimeout(timer);reject(error);});
      }catch(e){clearTimeout(timer);reject(e);}
    });
  }catch(e){
    // MapLibre unavailable (no WebGL) — use Cartesian fallback.
    mapAttempt?.remove();$('map').classList.remove('has-basemap');
    const note=document.createElement('p');note.id='map-tile-note';note.textContent='The street map cannot be shown. The bus routes are drawn on their own.';$('map').append(note);
    console.warn('MapLibre unavailable, falling back:',e);
    deck=new Deck({canvas:$('map-canvas'),views:new OrthographicView({id:'network',flipY:true}),controller:false,initialViewState:{target:[0,0,0],zoom:0},getCursor:({isHovering})=>isHovering?'pointer':'default',onError:e2=>{console.error(e2);$('map-failure').hidden=false;}});
    decklike=deck; geoMode=false;
  }
  new ResizeObserver(fitMap).observe($('map'));
  let previous=performance.now(),lastRender=0;
  function tick(now){if(playing){time+=Math.min((now-previous)/1000,.2)*speed;if(time>M.max)time=M.min;if(now-lastRender>80){render();lastRender=now;}}previous=now;requestAnimationFrame(tick);}
  requestAnimationFrame(tick);
}
let mapStarted=false;

const oneHour=3600;
const limit=B['metrics.json'].targets.find(t=>t.target==='boardings'&&t.level==='route')?.tested_on??`Tested on the later hours of one day, ${new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(M.meta.service_date+'T00:00:00Z'))}. Not tested on any other day.`;
document.querySelectorAll('.forecast-limit').forEach(e=>e.textContent=limit.startsWith('Tested')?limit:'Tested on '+limit);
document.querySelectorAll('.date').forEach(e=>e.textContent=M.meta.service_date);
const openingModel=routeTarget?.pooled?.find(r=>r.model===routeTarget.chosen),openingNaive=routeTarget?.pooled?.find(r=>r.model===routeTarget.best_naive);
if(openingModel&&openingNaive){
  $('evaluation').innerHTML=`<p class="eyebrow">Hours the model had not seen · by route</p><div class="evaluation-numbers"><div><strong>${number(openingModel.mae)}</strong><span>model</span></div><div><strong>${number(openingNaive.mae)}</strong><span>simple guess</span></div></div><p class="small">Average miss, in ${escape(routeTarget.unit)}. All distances ahead together. The model’s gain is between ${number(openingModel.skill_lo*100)}% and ${number(openingModel.skill_hi*100)}%. ${openingModel.skill_lo<=0&&openingModel.skill_hi>=0?'That range includes zero, so it is not shown that the model is better.':''}</p><p class="source">metrics.json · hours the model had not seen · ${M.meta.service_date}</p>`;
}
function renderError(){
  const score=rollingError(B['forecast/boardings-route.json'],time,3600);
  $('error-counter').innerHTML=score.n?`<span class="error-title">Average miss up to ${clock(time)}</span><strong>${number(score.model)} <small>forecast</small></strong><strong>${number(score.naive)} <small>simple guess</small></strong><span class="source">people getting on, per route, per ${M.meta.bin_seconds/60} minutes · ${score.n} forecasts checked so far<br>forecast/boardings-route.json · ${M.meta.service_date}</span>`:'<span>Waiting until the first forecast can be checked. No miss is known yet.</span>';
}
async function setView(next){
  const enteringGap=next==='gap'&&view!=='gap';
  $('guide').hidden=next!=='guide';document.body.classList.toggle('guide-open',next==='guide');$('guide-return').hidden=next==='guide';
  if(next!=='guide'&&!mapStarted){mapStarted=true;start().catch(e=>{console.error(e);$('map-failure').hidden=false;});}
  view=next;playing=false;$('play').textContent='Play';
  $('executive-intro').hidden=next!=='replay';$('map-modes').hidden=next!=='replay';$('executive').hidden=next!=='replay';
  syncMapMode();
  document.querySelectorAll('nav button').forEach(e=>e.setAttribute('aria-current',e.dataset.view===next?'page':'false'));
  $('replay').hidden=['guide','model','stories'].includes(next);$('model').hidden=next!=='model';$('stories').hidden=next!=='stories';
  // The gap screen opens on the hour with the most passengers above the seats: an hour with none shows a visitor nothing to close.
  if(enteringGap){const by=new Map();for(const r of B['gap.json'].rows)by.set(r.hour_start,(by.get(r.hour_start)??0)+r.over);const worst=[...by].sort((x,y)=>y[1]-x[1]||x[0]-y[0])[0];if(worst&&worst[1]>0){time=worst[0]+60;playing=false;$('play').textContent='Play';}}
  $('gap-controls').hidden=next!=='gap';$('gap-results').hidden=next!=='gap';$('replay').classList.toggle('gap-view',next==='gap');
  $('forecast-controls').hidden=next!=='forecast';$('pick-stop').hidden=next!=='forecast';
  $('replay').classList.toggle('forecast-view',next==='forecast');
  $('map-caption').textContent=next==='forecast'?'The forecast on the map, one hour ahead':next==='gap'?'Where seats and people do not match':'The day, replayed';
  if(next==='forecast'){try{await ensureStopForecast();if(view!==next)return;freezeForecast();}catch{$('challenge').textContent='The forecast file could not be opened. Open this tab again to retry.';stopForecastPromise=null;render();return;}}
  if(next==='model')renderModel();
  if(next==='gap'){renderGap();pollRoom();}
  if(next==='stories')renderStory();
  if(next==='guide')guide.show();
  fitMap();render();window.scrollTo(0,0);
  document.querySelector(`nav button[data-view="${next}"]`)?.focus({preventScroll:true});
}
document.querySelectorAll('nav button').forEach(e=>e.onclick=()=>setView(e.dataset.view));
// The first thing read: the day in plain words, from the bundle. Its three buttons lead on; a decision's line opens that decision.
$('briefing').innerHTML=briefingHTML(B);
$('briefing').addEventListener('click',e=>{const go=e.target.closest('[data-go]')?.dataset.go;if(go==='replay'){document.querySelector('.network-panel')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});}else if(go)setView(go);
  const link=e.target.closest('a[href^="#decision-"]');if(link){e.preventDefault();closedGaps=true;setView('gap').then(()=>{renderDecisions?.();document.getElementById(link.getAttribute('href').slice(1))?.scrollIntoView();});}});
function freezeForecast(){forecastOrigin=[...M.meta.origins].reverse().find(o=>o<=time)??M.meta.origins[0];forecastTimes();}
$('freeze').onclick=freezeForecast;
function forecastLayers(shared,u){
  if(view!=='forecast'||!B['forecast/boardings-stop.json'])return [];
  const row=challengeRows[+$('forecast-time').value],series=$('forecast-series').value===''?null:B['forecast/boardings-stop.json'].series[+$('forecast-series').value];
  const stop=series&&M.stops.get(series.id);
  const data=row&&stop?[{...row,id:series.id,route_id:series.route_id,direction:series.direction,position:geoMode?[stop.lon,stop.lat]:stop.position,actual:challengeRevealed?row.actual:null}]:[];
  return [new ScatterplotLayer({...shared,id:'forecast-halos',data,getPosition:d=>d.position,getRadius:d=>Math.sqrt(d.forecast)*4,radiusUnits:'pixels',radiusMinPixels:5,radiusMaxPixels:34,filled:false,stroked:true,getLineColor:[...C.spare,130],getLineWidth:2,lineWidthUnits:'pixels'}),new ScatterplotLayer({...shared,id:'actual-halos',data:data.filter(d=>d.actual!==null),getPosition:d=>d.position,getRadius:d=>Math.sqrt(d.actual)*4,radiusUnits:'pixels',radiusMaxPixels:34,getFillColor:[...C.flow,90]})];
}
$('forecast-stop').innerHTML=M.network.stops.map(s=>`<option value="${escape(s.stop_id)}">${escape(s.name)}</option>`).join('');
// Open on a stop with something to see: the stop of the rewarded-choice decision, where a bus left full.
{const busy=B['decisions.json'].decisions.find(d=>d.lever==='rewarded_choice')?.where?.stop_ids?.[0];if(busy&&M.network.stops.some(s=>s.stop_id===busy))$('forecast-stop').value=busy;}
let stopForecastPromise;
function ensureStopForecast(){
  if(!stopForecastPromise)stopForecastPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='stop-forecast.js';script.onload=()=>{if(B['forecast/boardings-stop.json'].fixture!==M.meta.fixture){delete B['forecast/boardings-stop.json'];reject(Error('Mixed forecast bundle'));return;}forecastSeries();resolve();};script.onerror=()=>{ $('challenge').textContent='The forecast file could not be opened.';reject(Error('Missing stop-forecast.js'));};document.head.append(script);});
  return stopForecastPromise;
}
let challengeRows=[],challengeRevealed=false;
function forecastSeries(){const candidates=B['forecast/boardings-stop.json']?.series.map((s,i)=>({...s,index:i})).filter(s=>s.id===$('forecast-stop').value)??[];$('forecast-series').disabled=!candidates.length;$('forecast-series').innerHTML=candidates.map((s,i)=>`<option value="${s.index}">${escape(M.routes.get(s.route_id).short_name)}${s.direction!==undefined?' · direction '+s.direction:''}${candidates.filter(c=>c.route_id===s.route_id&&c.direction===s.direction).length>1?' · series '+(i+1):''}</option>`).join('');forecastTimes();}
function forecastTimes(){
  const series=$('forecast-series').value===''?null:B['forecast/boardings-stop.json']?.series[+$('forecast-series').value];
  challengeRows=(series?.rows??[]).filter(r=>r.horizon===oneHour && r.bin_start>=12*3600).sort((a,b)=>a.bin_start-b.bin_start);
  $('forecast-time').innerHTML=challengeRows.map((r,i)=>`<option value="${i}">${clock(r.bin_start)} to ${clock(r.bin_start+B['forecast/boardings-stop.json'].bin_seconds)}</option>`).join('');
  // Preserve the forecast origin when changing stop or route. If unavailable,
  // use the nearest supplied origin and state its exact time beside the map.
  if(challengeRows.length)$('forecast-time').value=String(challengeRows.reduce((best,r,i)=>Math.abs(r.origin-forecastOrigin)<Math.abs(challengeRows[best].origin-forecastOrigin)?i:best,0));
  challengeRevealed=false;renderChallenge();focusRoute=series?.route_id??'';$('public-route').value=focusRoute;fitMap();render();
}
function renderChallenge(){
  const row=challengeRows[+$('forecast-time').value];
  $('reveal').hidden=!row;$('forecast-time').disabled=!row;
  if(!row){$('frozen-at').textContent='There is no forecast for this stop and route.';$('challenge').innerHTML='<p>No forecast was supplied for this stop in the hours the model had not seen. Pick another stop. We have not made up a number.</p>';return;}
  forecastOrigin=row.origin;
  const series=B['forecast/boardings-stop.json'].series[+$('forecast-series').value];
  $('frozen-at').textContent=`${M.stops.get(series.id).name} · route ${series.route_id}${series.direction===undefined?'':' · direction '+series.direction}. Made at ${clock(row.origin)} for ${clock(row.bin_start)} to ${clock(row.bin_start+B['forecast/boardings-stop.json'].bin_seconds)}. The same forecast as in the chart. ${challengeRevealed?'The real count is shown.':'The real count is hidden until you tap “Show what happened”.'}`;
  $('challenge').innerHTML=`<p>Forecast made at ${clock(row.origin)}, for the 15 minutes ending at ${clock(row.origin+row.horizon)}. The model had seen nothing after ${clock(row.origin)}.</p>${forecastChart(challengeRows,+$('forecast-time').value,challengeRevealed,time,B['forecast/boardings-stop.json'].bin_seconds)}<p class="chart-key">The shaded band is the range the forecast expected. The dark line is what really happened. Tap a point to see what happened then.</p><div class="challenge-numbers"><div><span class="eyebrow">Forecast</span><strong>${number(row.forecast)}</strong><span>people getting on</span><small>Between ${number(row.lo)} and ${number(row.hi)}</small></div><div><span class="eyebrow">What happened · measured</span><strong data-actual>${challengeRevealed?number(row.actual):'?'}</strong><span>${challengeRevealed?'people got on':'Hidden for now'}</span></div></div>${challengeRevealed?`<p data-miss>${row.actual===null?'No real count was supplied.':`The forecast missed by ${number(Math.abs(row.forecast-row.actual))} passengers. The real count was ${row.actual>=row.lo&&row.actual<=row.hi?'inside':'outside'} the forecast’s range. The simple guess said ${number(row.baseline)} and missed by ${number(Math.abs(row.baseline-row.actual))}.`}</p>`:''}`;
  document.querySelectorAll('[data-chart-bin]').forEach(e=>{const reveal=()=>{$('forecast-time').value=e.dataset.chartBin;challengeRevealed=true;renderChallenge();render();};e.onclick=reveal;e.onkeydown=event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();reveal();}};});
  $('reveal').textContent=challengeRevealed?'Hide what happened':'Show what happened';
}
$('pick-stop').querySelector('.forecast-limit').textContent='Tested on '+(B['metrics.json'].targets.find(t=>t.level==='stop'&&t.target==='boardings')?.tested_on??limit).replace(/^Tested on /,'');
$('forecast-stop').onchange=forecastSeries;$('forecast-series').onchange=forecastTimes;$('forecast-time').onchange=()=>{challengeRevealed=false;renderChallenge();render();};$('reveal').onclick=()=>{challengeRevealed=!challengeRevealed;renderChallenge();render();};
$('model-target').innerHTML=B['metrics.json'].targets.map((t,i)=>`<option value="${i}">${escape(({boardings:'People getting on',arrival_delay_seconds:'How late the bus arrives'})[t.target]??t.target.replaceAll('_',' '))} · ${escape(({route:'per route',stop:'per stop'})[t.level]??t.level)}</option>`).join('');
let metricsTarget;
function renderModel(){
  const t=B['metrics.json'].targets[+$('model-target').value],horizons=[...new Set(t.results.map(r=>r.horizon))].sort((a,b)=>a-b),all=t.subsets.find(s=>s.kind==='all')?.subset;
  const delay=t.target==='arrival_delay_seconds',hLabel=h=>delay?`${h} ${h===1?'stop':'stops'}`:`${h/60} minutes`,unit=delay?'seconds':'passengers';
  const result=(model,horizon,subset)=>t.results.find(r=>r.model===model&&r.horizon===horizon&&r.subset===subset);
  const selectedH=$('model-horizon').value;$('model-horizon').innerHTML=horizons.map(h=>`<option value="${h}">${hLabel(h)}</option>`).join('');$('model-horizon').value=horizons.includes(+selectedH)?selectedH:(horizons.includes(oneHour)?oneHour:horizons[0]);
  const h=+$('model-horizon').value,choices=t.models.filter(m=>!m.is_baseline),oldChoice=metricsTarget===$('model-target').value?$('model-choice').value:t.chosen;metricsTarget=$('model-target').value;
  $('model-choice').innerHTML=choices.map(m=>`<option value="${escape(m.model)}">${escape(({gbt:'Tree model',glm:'Count model'})[m.model]??m.label)}${m.model===t.chosen?' · chosen':''}</option>`).join('');if(choices.some(m=>m.model===oldChoice))$('model-choice').value=oldChoice;
  const chosen=t.models.find(m=>m.model===$('model-choice').value),best=result(chosen.model,h,all);
  const baselines=t.models.filter(m=>m.is_baseline).map(m=>({m,r:result(m.model,h,all)})).filter(x=>x.r).sort((a,b)=>a.r.mae-b.r.mae),comparison=baselines.find(x=>x.m.model===best?.skill_vs)??baselines[0],naive=comparison?.m,base=comparison?.r;
  $('model-sentence').textContent=`${hLabel(h)} ahead, the model misses by ${number(best?.mae)} ${unit} on average. The best simple guess in this table misses by ${number(base?.mae)}.${best&&base?(best.mae<base.mae?' The model misses less.':best.mae>base.mae?' The simple guess misses less.':' The two miss by the same amount.'):''}`;
  $('comparison-note').innerHTML=`<p>A simple guess is an easy rule that needs no model. The model has to beat it. Both are checked on the same records. A smaller miss is better.</p><details><summary>Which model, compared with what</summary><p>The model: ${escape(chosen.label)}. The simple guess: ${escape(naive?.label??'none supplied')}. The chart uses this same simple guess at every distance ahead. This comparison does not pick a model to put into use.</p></details>`;
  const inputsTarget=t.features?.length?t:B['metrics.json'].targets.find(t=>t.features?.length);
  $('model-inputs').hidden=!inputsTarget;
  $('model-inputs').textContent=inputsTarget===t?'See what the model looks at':`See what the ${inputsTarget?.level??''} forecast looks at`;
  $('model-inputs').dataset.target=String(B['metrics.json'].targets.indexOf(inputsTarget));
  $('model').querySelector('.forecast-limit').textContent='Tested on '+(t.tested_on??limit).replace(/^Tested on /,'');
  const pooled=t.pooled?.find(r=>r.model===chosen.model),range=t.range;
  if(pooled?.skill_lo<=0&&pooled?.skill_hi>=0)$('model-sentence').textContent+=' Taking every distance ahead together, the range of the gain includes zero, so it is not shown that the model is better.';
  $('model-reliability').innerHTML=pooled?.skill!==null&&pooled?.skill!==undefined?`<h2>Is the forecast really better?</h2><p>Its misses are ${Math.round(Math.abs(pooled.skill)*100)} in 100 ${pooled.skill>=0?'smaller':'larger'} than those of the best simple guess (${escape((t.models.find(m=>m.model===pooled.skill_vs)?.label??pooled.skill_vs).toLowerCase())}). That is over ${Number(pooled.n).toLocaleString('en-GB')} forecasts, at every distance ahead together.</p>${gainChart(pooled)}<p>${pooled.skill_lo<=0&&pooled.skill_hi>=0?'The range includes zero. So it is not shown that the model is better.':pooled.skill_hi<0?'The whole range is below zero. The simple guess did better.':'The whole range is above zero, in the hours the model had not seen.'}</p><p class="small">We checked again many times, on random mixes of the forecast times. The range holds 95 out of 100 of those checks. It does not test another day.</p>`:'';
  if(range)$('model-reliability').innerHTML+=`<h2>Did the real count fall inside the forecast’s range?</h2><p>The range was meant to hold the real count ${number(range.promised*100)}% of the time. It held it ${number(range.kept*100)}% of the time.</p><div class="coverage">${[['When nobody got on','kept_when_nobody_boarded'],['When somebody got on','kept_when_somebody_boarded']].filter(([,key])=>range[key]!==null&&range[key]!==undefined).map(([label,key])=>`<p><strong>${number(range[key]*100)}%</strong>${label}</p>`).join('')}</div><p class="small">These figures are for the forecast ranges in this data. A range can be right when nobody gets on, and still miss when people do.</p>`;
  if(t.cautions?.length)$('model-reliability').innerHTML=`<div class="cautions"><h2>Where not to trust it</h2>${t.cautions.map(c=>`<p>${escape(c.say)}</p>`).join('')}</div>`+$('model-reliability').innerHTML;
  $('model-features').innerHTML=t.features?.length?`<h2>What the model looks at</h2><p>${escape(t.models.find(m=>m.model===t.chosen)?.label??t.chosen)}</p>${[...t.features].sort((a,b)=>b.share-a.share).map(f=>`<div class="feature-row"><span>${escape(f.label)}</span><span>${number(f.share*100)}%</span><i style="width:${f.share*100}%"></i></div>`).join('')}<p class="small">How much each input helped the model, over all its forecasts. It does not explain any one forecast, and it does not show cause.</p>`:'';
  $('model-numbers').innerHTML=`<div><strong>${number(best?.mae)}</strong><span>Model · ${unit}</span></div><div><strong>${number(base?.mae)}</strong><span>Simple guess · ${unit}</span></div>`;
  $('model-chart').innerHTML=horizonChart(horizons.map(h=>({horizon:delay?h:h/60,model:result(chosen.model,h,all)?.mae,naive:result(naive?.model,h,all)?.mae})),delay?h:h/60,delay?'stops ahead':'minutes ahead');
  $('model-unit').textContent=`Average miss, in ${t.unit}. Lower is better.`;
  $('model-table').innerHTML=`<div class="table-scroll"><table class="metrics"><thead><tr><th>Model</th>${horizons.map(h=>`<th>${hLabel(h)}<small>ahead</small></th>`).join('')}</tr></thead><tbody>${t.models.map(m=>`<tr><th>${m.is_baseline?'Simple guess: ':''}${escape(m.label)}</th>${horizons.map(h=>`<td>${number(result(m.model,h,all)?.mae)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const horizon=+$('model-horizon').value;
  const worst=new Map(t.models.map(m=>[m.model,Math.max(...t.results.filter(r=>r.model===m.model&&r.horizon===horizon&&r.subset!==all).map(r=>r.mae))]));
  $('subset-table').innerHTML=`<div class="table-scroll"><table class="metrics"><thead><tr><th>Group / model</th><th>MAE<small>average miss</small></th><th>RMSE<small>average miss, with big misses counted more</small></th><th>MAPE<small>average miss as a share of the real value</small></th><th>WAPE<small>total miss as a share of the real total</small></th><th>Forecasts<small>all / used for MAPE</small></th></tr></thead><tbody>${t.subsets.filter(s=>s.subset!==all).map(s=>t.models.map(m=>{const r=result(m.model,horizon,s.subset);return r?`<tr class="${r.mae===worst.get(m.model)?'worst':''}"><th>${escape(s.label)}<small>${m.is_baseline?'Simple guess':escape(m.label)}${r.mae===worst.get(m.model)?' · Biggest miss':''}</small></th><td>${number(r.mae)}</td><td>${number(r.rmse)}</td><td>${r.mape===null?'—':number(r.mape*100)+'%'}</td><td>${r.wape===null?'—':number(r.wape*100)+'%'}</td><td>${r.n} / ${r.mape_n}</td></tr>`:'';}).join('')).join('')}</tbody></table></div>`;
  const subsets=t.subsets.filter(s=>s.subset!==all).map(s=>({label:s.label,model:result(chosen.model,horizon,s.subset)?.mae,naive:result(result(chosen.model,horizon,s.subset)?.skill_vs??naive?.model,horizon,s.subset)?.mae})).filter(s=>Number.isFinite(s.model)).sort((a,b)=>b.model-a.model);
  $('worst-subset').textContent=subsets.length?`The biggest average miss: ${subsets[0].label}, ${number(subsets[0].model)} ${unit}. The chart shows the ${Math.min(8,subsets.length)} groups with the biggest misses. Every group is in “All the numbers”.`:'No results by group were supplied.';
  $('subset-chart').innerHTML=subsetChart(subsets.slice(0,8));
  $('mape-rule').textContent=t.mape_rule;$('split-rule').textContent=`Learned from: ${t.split.train}. Tested on, never seen while learning: ${t.split.test}.`;
}
$('model-inputs').onclick=()=>{$('model-target').value=$('model-inputs').dataset.target;renderModel();$('model-features').scrollIntoView({block:'start',behavior:'auto'});$('model-features').focus({preventScroll:true});};
$('model-target').onchange=renderModel;$('model-horizon').onchange=renderModel;$('model-choice').onchange=renderModel;

function gapRows(){const hour=Math.floor(time/B['gap.json'].bin_seconds)*B['gap.json'].bin_seconds;return B['gap.json'].rows.filter(r=>r.hour_start===hour);}
function gapLayers(shared,u){
  if(view!=='gap')return [];
  const rows=gapRows().map(r=>({...r,path:M.paths.find(p=>p.route_id===r.route_id&&p.direction===r.direction)}));
  const decisions=closedGaps?B['decisions.json'].decisions:[];
  const positions=decisions.flatMap(d=>d.where.stop_ids.map(id=>{const stop=M.stops.get(id);return{id:d.id,title:d.title,position:geoMode?[stop.lon,stop.lat]:stop.position};}));
  return [new PathLayer({...shared,id:'gaps',data:rows,getPath:r=>geoMode?r.path.shape.map(p=>[p[0]+(r.direction?4:-4)*u.lon,p[1]]):r.path.points.map(p=>[p[0]+(r.direction?4:-4)*u,p[1]]),getColor:r=>[...(r.over>0?C.over:C.spare),closedGaps?100:230],getWidth:7,widthUnits:'pixels',pickable:true,onClick:({object})=>{if(object){$('gap-hour').textContent=`Route ${M.routes.get(object.route_id).short_name}, direction ${object.direction}: ${object.over} more people than seats, and ${object.spare} empty seats. Totals for the route over the hour. gap.json · ${M.meta.service_date}`;}}}),new ScatterplotLayer({...shared,id:'decision-places',data:positions,getPosition:d=>d.position,getRadius:13,radiusUnits:'pixels',filled:false,stroked:true,getLineColor:C.simulated,getLineWidth:3,lineWidthUnits:'pixels',pickable:true,onClick:({object})=>object&&document.getElementById('decision-'+object.id)?.scrollIntoView({behavior:'instant',block:'start'})})];
}
const metricLabel=key=>({passenger_minutes_over_seats:'minutes passengers spent standing',passengers_over_seats_minutes:'minutes passengers spent standing',empty_seat_km:'empty seats driven, in kilometres',minutes_saved_per_trip:'minutes saved per trip',passengers_shifted:'passengers who move to a bus with room',load:'passengers on board',seats:'seats',points:'Khutwa points',doors_not_opened:'stops where the doors stayed shut',calls_at_a_stop_with_nobody_there:'stops we assume nobody needed'}[key]??key.replaceAll('_',' '));
function renderGap(){
  const totals=B['gap.json'].totals,which=closedGaps?'after':'before',values=totals[which],kind=values.kind??totals.kind;
  const key=$('gap-metric').value;
  $('gap-totals').classList.toggle('gap-start',!closedGaps);
  $('gap-totals').innerHTML=closedGaps?`<div><span class="eyebrow">Before the changes · ${escape(totals.before.kind??totals.kind)}</span><strong>${number(totals.before[key])}</strong></div><div><span class="eyebrow">With the changes · ${escape(kind)}</span><strong data-total="${key}">${number(values[key])}</strong><span>${metricLabel(key)}</span></div>`:`<div><span class="eyebrow">Starting point · ${escape(kind)}</span><strong data-total="${key}">${number(values[key])}</strong><span>${metricLabel(key)}</span><p>Tap “Try the changes” to compare with this starting point.</p></div>`;
  $('gap-assumption').textContent=`Simulated. We assume ${values.assumption??totals.assumption??'what each change below says.'}`;
  $('close-gaps').textContent=closedGaps?'Undo the changes':'Try the changes';$('close-gaps').setAttribute('aria-pressed',String(closedGaps));
  $('decisions').hidden=!closedGaps;
  const rows=gapRows();$('gap-hour').textContent=`The hour from ${clock(Math.floor(time/B['gap.json'].bin_seconds)*B['gap.json'].bin_seconds)}. Each colour is a total for the route over the hour, not for each stretch of road.${closedGaps?' Rings mark where a change is proposed. The faded colours still show the day without the changes.':''}`;
  $('gap-routes').innerHTML=rows.length?gapChart(rows,id=>M.routes.get(id).short_name)+`<p class="small">${escape(B['gap.json'].index_note)} Source: gap.json · ${M.meta.service_date}. “Without a seat” counts people. “Empty seats” counts seats.</p>`:'<p>There are no seat figures for this hour.</p>';
  if(closedGaps)renderDecisions();renderRoom();
}
function decisionHTML(d,print=false,idPrefix=print?'order-':'decision-'){
  const depot=roomState?.decision_id===d.id?roomState.depot:null;
  const state=depot==='confirmed'?'Confirmed by the depot':depot==='ringing'?'Calling a team member':depot==='declined'?'Turned down by the depot':'Proposed';
  const evidence=`<p>${escape(d.why)}</p><dl class="evidence">${d.evidence.map(e=>`<div><dt>${escape(e.label)}</dt><dd>${number(e.value)} ${escape(e.unit)}<span class="source">${escape(e.source)} · ${M.meta.service_date}</span></dd></div>`).join('')}</dl>${d.effect.filter(e=>e.assumption).map(e=>`<p class="small simulated">Simulated. We assume ${escape(e.assumption)}</p>`).join('')}<p>${number(d.passengers_affected)} passengers affected. How sure we are: ${escape(d.confidence)}. This is a judgement, not a probability.</p><p class="small">${escape(d.cost_note)}</p><p class="source">decisions.json · ${M.meta.service_date}</p>`;
  const also=(d.related??[]).map(id=>B['decisions.json'].decisions.find(x=>x.id===id)??null).filter(Boolean);
  return `<article class="decision" id="${idPrefix}${escape(d.id)}"><div class="decision-top"><p class="eyebrow">${escape(d.lever.replaceAll('_',' '))}</p><span class="decision-state">${state}</span></div><h2>${escape(d.title)}</h2><p>${escape(d.change)}</p><p class="small">${escape(M.routes.get(d.where.route_id)?.long_name??d.where.route_id)} · ${clock(d.when.from)} to ${clock(d.when.to)} · ${M.meta.service_date}</p><div class="effects">${d.effect.map(e=>`<div class="decision-effect ${e.kind==='simulated'?'simulated':''}"><p>${escape(e.kind)} · ${escape(metricLabel(e.metric))}</p><p><span>${number(e.before)} before</span><strong>${number(e.after)}</strong> after</p></div>`).join('')}</div>${print?evidence:`<details class="decision-evidence"><summary>Why, what we assume, and the cost</summary>${evidence}</details>`}${also.length&&!print?`<p class="see-also">On the same route: ${also.map(x=>`<a href="#decision-${escape(x.id)}">${escape(x.title)}</a>`).join('; ')}.</p>`:''}${depot&&depot!=='none'?'<p class="small">A real call to a team member’s phone. No RTA system was contacted.</p>':''}${print?'':`<button data-print="${escape(d.id)}">Print this change</button>${d.lever==='rewarded_choice'?'<a class="button-link" href="khutwa/">See the offer on a phone</a>':''}`}</article>`;

}
function renderDecisions(){
  $('decisions').innerHTML='<div class="section-heading"><p class="eyebrow">A planner decides</p><h2>The changes behind the totals</h2><p>Proposals only. Nothing was sent to a depot or changed in an RTA system.</p></div>'+B['decisions.json'].decisions.map(d=>decisionHTML(d)).join('');
  document.querySelectorAll('[data-print]').forEach(e=>e.onclick=()=>printOrder(e.dataset.print));
}
async function printOrder(id){
  const d=B['decisions.json'].decisions.find(d=>d.id===id);
  $('print-order').innerHTML=`<p class="fixture">${M.meta.fixture?'STAND-IN DATA, NOT A RESULT':'Totals only'}</p><h1>SIMULATION. NOTHING WAS SENT.</h1>${decisionHTML(d,true)}${d.swaps?.length?`<h2>Proposed bus swap</h2><table class="swap-table"><thead><tr><th>Pair</th><th>Route · trip</th><th>Starts</th><th>Bus now</th><th>Seats / most on board</th></tr></thead><tbody>${d.swaps.slice(0,PRINT_PAIRS).map((pair,i)=>[pair.from,pair.to].map((t,j)=>`<tr class="${j===0?'pair-start':''}"><td>${j===0?i+1:'↳'}</td><td>${escape(t.route_id)} · ${escape(t.trip_id)}</td><td>${clock(t.start)}</td><td>${escape(t.vehicle)} · ${escape(t.bus_type)}</td><td>${t.seats} / ${t.largest_load}</td></tr>`).join('')).join('')}</tbody></table>${d.swaps.length>PRINT_PAIRS?`<p class="small">The first ${PRINT_PAIRS} of ${d.swaps.length} pairs, in the order the day's records put them. The rest are in decisions.json.</p>`:''}<p>Swap the two buses in each numbered pair. A planner must check it first: the depots, each bus’s trips for the day, whether the bus fits the route, and driver duties have not been checked.</p>`:'<p>This change names no buses to swap. A planner must check it and give out the trips.</p>'}<img width="90" height="90" src="qr-${encodeURIComponent(d.id)}.svg" alt="QR code to open this change"><p class="source">insiyab.amirkazemkhani.com/#decision-${escape(d.id)}</p><p>A student prototype for the RTA Future Move Hackathon. Not an RTA product.</p>`;
  $('print-order').hidden=false;await $('print-order').querySelector('img').decode();await document.fonts.ready;window.print();
}
window.addEventListener('afterprint',()=>{$('print-order').hidden=true;});
$('gap-metric').onchange=renderGap;
let presenterCode='',roomPolling=false;
$('presenter-form').onsubmit=event=>{event.preventDefault();presenterCode=$('presenter-code').value;$('presenter-code').value='';$('presenter-status').textContent='Code kept in this tab. Tap “Try the changes” to open the offer to the room.';$('end-offer').hidden=false;};
function validRoom(data){return ['waiting','offer','closed'].includes(data?.phase)&&['none','ringing','confirmed','declined'].includes(data.depot)&&['joined','accepted','declined'].every(k=>Number.isInteger(data[k])&&data[k]>=0)&&data.accepted+data.declined<=data.joined;}
async function setRoomPhase(phase){
  if(!presenterCode||!roomState)return;
  try{
    const decision=B['decisions.json'].decisions.find(d=>d.lever==='rewarded_choice');
    const response=await fetch('api/room/phase',{method:'POST',headers:{'content-type':'application/json','x-presenter-code':presenterCode},body:JSON.stringify({phase,...(decision?{decision_id:decision.id}:{})}),signal:AbortSignal.timeout(2000)});
    if(response.status===401){presenterCode='';$('end-offer').hidden=true;throw Error('Presenter code refused. Enter it again.');}
    if(!response.ok)throw Error('The room did not accept the change.');
    const data=await response.json();if(!validRoom(data)||data.store!=='shared'){roomState=null;throw Error('The live room is not ready.');}
    roomState=data;playbackCount=null;$('presenter-status').textContent=phase==='offer'?'The room offer is open.':'The room offer has ended.';
  }catch(error){$('presenter-status').textContent=error.message+' The page still works here. No live change is confirmed.';}
  renderRoom();
}
$('end-offer').onclick=()=>setRoomPhase('closed');
$('close-gaps').onclick=()=>{closedGaps=!closedGaps;renderGap();render();if(closedGaps)setRoomPhase('offer');};
function renderRoom(){
  if(playbackCount!==null){
    const d=B['decisions.json'].decisions.find(d=>d.lever==='rewarded_choice'),effect=d?.effect.find(e=>e.metric==='passengers_shifted');
    $('room-count').textContent=`Played back, nobody is connected. In the simulated offer, ${number(playbackCount)} of ${number(d?.passengers_affected)} passengers move to a bus with room. ${effect?.assumption??''}`;
  }else if(roomState){$('room-count').textContent=`In this room: ${roomState.accepted} of ${roomState.joined} took the offer, and ${roomState.declined} said no. Answers in this room are not measured commuting behaviour.`;}
  else $('room-count').textContent='No phones are connected. Tap “Play it back” to see what a passenger would see.';
  $('playback').hidden=!!roomState;$('presenter').hidden=!roomState;
}
$('playback').onclick=()=>{const d=B['decisions.json'].decisions.find(d=>d.lever==='rewarded_choice'),effect=d?.effect.find(e=>e.metric==='passengers_shifted');playbackCount=effect?.after??0;closedGaps=true;renderGap();render();};
async function pollRoom(){
  if(roomPolling||view!=='gap'||!/^https?:$/.test(location.protocol))return;
  roomPolling=true;const previous=roomState;
  try{const response=await fetch('api/room/state',{signal:AbortSignal.timeout(2000),cache:'no-store'});if(!response.ok)throw Error('Room absent');const data=await response.json();if(!validRoom(data)||data.store!=='shared')throw Error('Shared room absent');roomState=data;playbackCount=null;}
  catch{roomState=null;}finally{roomPolling=false;}
  renderRoom();if(closedGaps&&(previous?.depot!==roomState?.depot||previous?.decision_id!==roomState?.decision_id)){
    const open=[...document.querySelectorAll('.decision-evidence[open]')].map(e=>e.closest('.decision').id);renderDecisions();open.forEach(id=>document.getElementById(id)?.querySelector('details')?.setAttribute('open',''));
  }
}
setInterval(()=>{if(view==='gap')pollRoom();},1500);


const PRINT_PAIRS=4;   // an order is one sheet of A4: a real day proposes more pairs than a sheet holds
let personIndex=0,stepIndex=0;
$('people').innerHTML=B['personas.json'].personas.map((p,i)=>`<button data-person="${i}">${escape(p.title)}</button>`).join('');
document.querySelectorAll('[data-person]').forEach(e=>e.onclick=()=>{personIndex=+e.dataset.person;stepIndex=0;renderStory();window.scrollTo(0,0);});
function renderStory(){
  const person=B['personas.json'].personas[personIndex],step=person.steps[stepIndex],simulated=step.kind==='simulated';
  time=step.t;playing=false;$('play').textContent='Play';
  if(person.anchor.stop_id){selected=person.anchor.stop_id;$('entity-type').value='stop';records();}
  document.querySelectorAll('[data-person]').forEach(e=>e.setAttribute('aria-pressed',String(+e.dataset.person===personIndex)));
  $('fictional').textContent=person.label;
  $('story-place').textContent=person.anchor.stop_id?M.stops.get(person.anchor.stop_id).name:M.routes.get(person.anchor.route_id).long_name;
  $('story-time').textContent=`${clock(step.t)} · ${M.meta.service_date}`;
  const decision=B['decisions.json'].decisions.find(d=>d.id===step.decision_id);
  showTwin($('scene'),person,step,M,decision??B['decisions.json'].decisions.find(d=>d.lever==='right_bus'));
  $('scene-caption').textContent=person.id==='driver'?'Illustrative cab. A closed door does not prove that nobody was at the stop. A request stop needs an approved way to ask the bus to stop.':person.id==='planner'?'Illustrative planning desk. The two buses show each trip of the first proposed pair at its fullest. They are not at the same moment, and they are not the whole fleet. Drag to look around.':'Interactive illustration · drag to look around. Seat layout and movements are illustrative. The counts come from this step. Standing capacity is unverified.';
  $('story-kind').textContent=simulated?'If RTA made this change · simulated':'What happened · measured';$('story-kind').classList.toggle('simulated',simulated);
  $('story-say').textContent=person.id==='driver'&&simulated?'A request stop needs a working way to ask the bus to stop. A closed door alone cannot tell us who wanted the bus.':step.say;
  $('story-assumption').hidden=!(person.id==='driver'&&simulated);$('story-assumption').textContent='What we assume: nobody asks the bus to stop. Door records cannot tell us who was waiting.';
  $('story-values').innerHTML=['before','after'].flatMap(which=>Object.entries(step[which]??{}).filter(([key])=>!(['load','seats'].includes(key)&&Number.isInteger((step.after??step.before)?.seats))).map(([key,value])=>`<p class="${simulated?'simulated':''}"><span class="which">${which==='before'?(simulated?'Before the change':'On the day'):'With the change'}</span><strong>${number(value)}</strong> ${escape(metricLabel(key))}<small>${which==='before'?'Before':'After'} · ${escape(step.kind)} · personas.json · ${M.meta.service_date}</small></p>`)).join('');
  $('story-seats').innerHTML=seatDiagram(step);
  $('story-source').textContent=`personas.json · ${M.meta.service_date} · Step ${stepIndex+1} of ${person.steps.length}`;
  $('story-decision').innerHTML=decision?`<details><summary>The full proposal behind this change</summary>${decisionHTML(decision,false,'story-decision-').replace(/<button data-print=.*?<\/button>/,'')}</details>`:'';
  if(step.scene==='phone')$('story-action').innerHTML='<a class="button-link primary" href="khutwa/">See the offer on her phone</a>';
  else if(stepIndex<person.steps.length-1)$('story-action').innerHTML='<button id="story-next" class="primary">See what changes</button>';
  else $('story-action').innerHTML=`<button id="story-next" class="primary">${personIndex<B['personas.json'].personas.length-1?'Meet '+escape(B['personas.json'].personas[personIndex+1].title.toLowerCase()):'Back to the day'}</button>`;
  if($('story-next'))$('story-next').onclick=()=>{if(stepIndex<person.steps.length-1)stepIndex++;else if(personIndex<B['personas.json'].personas.length-1){personIndex++;stepIndex=0;}else{setView('replay');return;}renderStory();document.querySelector('#story-action button,#story-action a')?.focus({preventScroll:true});};
  const visits=M.visits.filter(v=>v.route_id===person.anchor.route_id&&(!person.anchor.stop_id||v.stop_id===person.anchor.stop_id));
  const closest=visits.reduce((a,b)=>Math.abs(a.act_dep-step.t)<Math.abs(b.act_dep-step.t)?a:b);
  const bin=Math.floor(step.t/M.meta.bin_seconds)*M.meta.bin_seconds;
  const boardings=visits.filter(v=>v.act_dep>=bin&&v.act_dep<bin+M.meta.bin_seconds).reduce((sum,v)=>sum+v.on,0);
  $('story-record').innerHTML=`<details><summary>The day’s records for this stop or route</summary><p>${number(boardings)} people got on ${person.anchor.stop_id?'at this stop':'on this route'} in the 15 minutes from ${clock(bin)}. Measured. This is not a count of people waiting.</p><p>The closest bus in the records left at ${clock(closest.act_dep)} (${escape(closest.trip_id)}). ${closest.load} passengers on board, ${closest.seats} seats. Late by ${number((closest.act_dep-closest.sched_dep)/60)} minutes (a minus means early). Measured.</p><p class="source">replay/route-${escape(person.anchor.route_id)}.json · ${M.meta.service_date}. The story above uses personas.json. This is the closest record, not the journey of a real person.</p></details>`;
  render();
}

const guide=createGuide(B,M,next=>{setView(next);if(next==='replay'){playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;$('play').textContent=playing?'Pause':'Play';}});
$('guide-return').onclick=()=>setView('guide');
document.querySelector('.brand').onclick=e=>{e.preventDefault();guide.restart();setView('guide');};
if(location.hash.startsWith('#decision-')){closedGaps=true;setView('gap');setTimeout(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView(),0);}
else setView('guide');
