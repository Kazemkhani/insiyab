import {showTwin,clearTwin} from './twin-scene.mjs';
import {number,clock} from './model.mjs';

export function createGuide(bundle,model,explore){
  const host=document.getElementById('guide'),copy=document.getElementById('guide-copy'),scene=document.getElementById('guide-scene');
  const decision=bundle['decisions.json'].decisions.find(d=>d.lever==='right_bus'),pair=decision?.swaps?.[0];
  const people=bundle['personas.json'].personas,worker=people.find(p=>p.id==='site_worker'),planner=people.find(p=>p.id==='planner'),office=people.find(p=>p.id==='office_worker');
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const target=bundle['metrics.json'].targets.find(t=>t.target==='boardings'&&t.level==='route');
  const score=target?.pooled?.find(r=>r.model===target.chosen),naive=target?.pooled?.find(r=>r.model===(score?.skill_vs??target.best_naive));
  let step=0,swapped=false;
  const titles=['The day','The timetable','A bigger bus','The forecast','How it is built','The passenger’s choice'];
  const pipeline=[["RTA’s tables",'Start with the timetable, and the records of buses, stops and people getting on.'],['Check','Check the records. Match each person getting on to a bus trip and a stop.'],['Compare','Compare what really ran with the timetable, to find where the day changes.'],['Forecast','Say ahead of time how many people will get on and how late buses will be. Then check the misses.'],['Changes','Try swapping buses. Weigh how many people travel against the seats and the empty driving.'],['Publish','Publish the approved totals and proposals for a planner to check.']];
  const stat=(value,label,colour='ink')=>`<div><strong style="color:var(--${colour})">${number(value)}</strong><span>${label}</span></div>`;
  function render(focus=false){
    host.dataset.step=step;host.dataset.swapped=String(swapped);
    document.getElementById('guide-progress').textContent=`${step+1} of ${titles.length} · ${titles[step]}`;
    document.getElementById('guide-back').hidden=step===0;
    document.getElementById('guide-steps').innerHTML=titles.map((title,i)=>`<li ${i===step?'aria-current="step"':''}><span>${i+1}</span>${escape(title)}</li>`).join('');
    if(!pair||!worker||!office||!planner){copy.innerHTML='<h1 id="guide-title" tabindex="-1">See the day. Check a change.</h1><p class="guide-lead">Look at the routes, test a forecast and check the changes proposed to the planner.</p>';scene.hidden=true;return;}
    const busy=pair.from,spare=pair.to;
    const trip=model.trips.find(t=>t.trip_id===busy.trip_id&&t.route_id===busy.route_id),visits=trip?.visits??[],first=visits[0],last=visits.at(-1);
    const before={...worker.steps[0],before:{load:busy.largest_load,seats:busy.seats}};
    let title,lead,stats='',note='',action,person=worker,story=before;
    if(step===0){
      title='First, see the day.';
      lead='Insiyab forecasts, ahead of time, how many people will get on and how late each bus will be. It suggests changes for the planner to check.';
      stats=stat(model.meta.counts.boardings,'people got on during the day');
      note=`Measured from ${model.meta.fixture?'invented':'the day’s'} records. meta.json · ${model.meta.service_date}.`;
      person=planner;story=planner.steps[0];action='Compare the day with the plan';
    }else if(step===1){
      title='The timetable sets the plan.';
      lead='The timetable is the plan, and it stays the same all day. Compare it with when this bus really left its first and last stops.';
      if(last){const minutes=(last.act_dep-last.sched_dep)/60;stats=stat(Math.abs(minutes),minutes<0?'minutes early at the last stop':minutes>0?'minutes late at the last stop':'minutes from the plan at the last stop',minutes>0?'over':'ink');}
      note=last?`Route ${busy.route_id} · trip ${busy.trip_id} · measured · replay/route-${busy.route_id}.json · ${model.meta.service_date}. One trip does not prove the pattern between morning and evening.`:'This data has no record of this trip, so there is nothing to compare.';
      action='Try swapping the buses';
    }else if(step===2){
      title=swapped?'Same people. More seats.':'Try a bigger bus.';
      lead=swapped?'The two buses swap trips. Nobody has to travel at a different time. This is a simulated proposal.':'This bus is too small. Another bus, at about the same time, has empty seats. Swap them, with the same passengers.';
      const seats=swapped?spare.seats:busy.seats,excess=Math.max(0,busy.largest_load-seats);
      stats=stat(busy.largest_load,'passengers')+stat(seats,'seats',swapped?'simulated':'ink')+stat(excess?excess:seats-busy.largest_load,excess?'without a seat':'seats free',excess?'over':'flow');
      note=`Simulated proposal. To swap places, the two buses drive an estimated ${number(pair.empty_km)} km with nobody on board. Still to check: does the bigger bus fit the route, and do the driver duties work?`;
      story=swapped?{...worker.steps[1],kind:'simulated',motion:'capacity-change',previousSeats:busy.seats,after:{load:busy.largest_load,seats:spare.seats}}:before;
      action=swapped?'Next: test the forecast':'Swap the buses';
    }else if(step===3){
      title='Test the forecast. Then decide.';
      lead='How many people will get on? We check the model against what really happened, and against a simple guess. A smaller miss is better.';
      stats=score&&naive?stat(score.mae,'model: average miss')+stat(naive.mae,'simple guess: average miss'):'';
      note=`Each miss is counted in ${target?.unit??'passengers per route'}. ${target?.tested_on??'Tested on one day only.'} ${score?.skill_lo<=0&&score?.skill_hi>=0?'The range of the gain includes zero, so it is not shown that the model is better.':''}`;
      person=planner;story=planner.steps[0];action='How is it built?';
    }else if(step===4){
      title='How it is built.';
      lead='From the tables to a change a planner can check.';
      // notes is already contracted. Quote it verbatim, rather than inventing a
      // producer flag or treating a mention of Dataiku as proof of execution.
      const sourceNote=bundle['meta.json'].notes;
      note=/dataiku/i.test(sourceNote??'')?`Where this data comes from: ${sourceNote}`:'These are the steps. This data does not say it came from a Dataiku flow.';
      action='Last: the passenger’s choice';
    }else{
      title='One more idea: a reward.';
      lead='After the forecast and the bus swap, an optional reward for passengers: Khutwa points and short partner surveys. Taking part is a choice.';
      note='A proposed idea. Partner surveys are not connected. Offers are simulated, and a seat is not reserved. Walking further is optional. The passenger can always keep the usual bus.';
      person=office;story=office.steps[1];action='See the whole day on the map';
    }
    copy.innerHTML=`<p class="guide-kicker">${step===2&&swapped?'Proposed change · simulated':step>=3?'From the prototype':bundle['meta.json'].fixture?'An invented example':'From the day’s records'}</p><h1 id="guide-title" tabindex="-1">${escape(title)}</h1><p class="guide-lead">${escape(lead)}</p>${stats?`<div class="guide-stats" aria-label="The numbers in this example">${stats}</div>`:''}<p id="guide-note">${escape(note)}</p><div class="guide-actions"><button id="guide-next" class="primary">${escape(action)}</button>${step===2&&swapped?'<button id="guide-undo">Undo the swap</button>':''}${step===3?'<button id="guide-test">Test a forecast yourself</button>':''}${step===5?'<a class="button-link" href="khutwa/">Try the passenger offer</a>':''}</div>`;
    document.getElementById('guide-next').onclick=()=>{if(step===2&&!swapped){swapped=true;render(true);}else if(step<titles.length-1){step++;render(true);}else explore('replay');};
    document.getElementById('guide-undo')?.addEventListener('click',()=>{swapped=false;render(true);});
    document.getElementById('guide-test')?.addEventListener('click',()=>explore('forecast'));
    scene.hidden=step===1||step===4;
    const timetable=document.getElementById('guide-timetable');timetable.hidden=step!==1;
    timetable.innerHTML=step===1&&first&&last?`<table><caption>When this bus left</caption><thead><tr><th scope="col">Stop</th><th scope="col">Timetable</th><th scope="col">Really left</th></tr></thead><tbody>${[['First',first],['Last',last]].map(([name,v])=>`<tr><th scope="row">${name}<span>${escape(model.stops.get(v.stop_id)?.name??v.stop_id)}</span></th><td>${clock(v.sched_dep)}</td><td>${clock(v.act_dep)}</td></tr>`).join('')}</tbody></table>`:'';
    const build=document.getElementById('guide-build');build.hidden=step!==4;
    build.innerHTML=step===4?`<ol aria-label="From the tables to the published results">${pipeline.map(([name,say])=>`<li><h2>${escape(name)}</h2><p>${escape(say)}</p></li>`).join('')}</ol>`:'';
    document.getElementById('guide-scene-note').textContent=step===1?'The times come from this trip’s records. They do not show why a bus was late or early.':step===4?'The steps, in outline. We say where the data was made only if the data itself says so.':`${step===2&&swapped?'Simulated change. ':''}Fictional people. Illustrative seat layout and movement. ${step===3?'metrics.json + personas.json':step===0?'meta.json + personas.json':step<=2?'decisions.json':'personas.json'} · ${model.meta.service_date}. Standing capacity is unverified.`;
    if(step===1||step===4)clearTwin();else showTwin(scene,person,story,model,decision);
    if(focus){document.getElementById('guide-title').focus({preventScroll:true});host.scrollIntoView({block:'start',behavior:'auto'});}
  }
  document.getElementById('guide-back').onclick=()=>{if(step>0){step--;render(true);}};
  document.getElementById('guide-explore').onclick=()=>explore('replay');
  window.insiyabGuide={get step(){return step;},get swapped(){return swapped;},get pair(){return pair;}};
  return {show:()=>render(true),restart:()=>{step=0;swapped=false;render();}};
}
