import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {build}=require('../node_modules/esbuild');
const [siteArg,outArg,audioArg]=process.argv.slice(2);
if(!siteArg||!outArg||!audioArg)throw Error('Usage: prepare-comic.mjs <built site> <media folder> <local audio folder>');
const site=path.resolve(siteArg),out=path.resolve(outArg),audio=path.resolve(audioArg);
await fs.mkdir(out,{recursive:true});
const read=async name=>JSON.parse(await fs.readFile(path.join(site,'data',name),'utf8'));
const [meta,network,personas]=await Promise.all(['meta.json','network.json','personas.json'].map(read));
const person=id=>personas.personas.find(p=>p.id===id);
const worker=person('site_worker'),office=person('office_worker');
// The bigger-bus exchange is no longer in the film (the real day is short of buses at the evening peak nearly everywhere), so its
// check went with it. These guard what the film still draws from the bundle: the worker's stop and bus are his measured first
// step, and the reward panel's points come from a step that is a simulated offer, because the panel says so.
const stop=network.stops.find(s=>s.stop_id===worker?.anchor?.stop_id);
if(worker?.steps?.[0]?.kind!=='measured'||worker.steps[0].scene!=='stop'||!stop)throw Error('The worker story does not start at a measured stop in the network.');
const offer=office?.steps?.[1];
if(offer?.kind!=='simulated'||!Number.isFinite(offer.after?.points))throw Error('The passenger offer is not a simulated offer with points.');
// The sound owner supplies one normalized, timed mix. Refuse superseded claims: the voice and the captions are the same words.
const LINES=14;
const cues=JSON.parse(await fs.readFile(path.join(audio,'cues.json'),'utf8'));
if(cues.length_seconds!==60||cues.lines.length!==LINES)throw Error('Expected the supplied fourteen-line, sixty-second cut.');
for(const [i,line] of cues.lines.entries()){
 if(line.n!==i+1||!Number.isFinite(line.start)||!Number.isFinite(line.end)||line.start<0||line.end<=line.start||line.end>60||(i&&line.start<cues.lines[i-1].end))throw Error('Invalid narration timing.');
 if(/will be waiting|people waiting|still happening|reads the day|nobody can see|same half hour|almost empty|bigger bus|wrong place|empty seats there/i.test(line.text))throw Error('Superseded narration claim. Use the corrected recordings.');
}
if(cues.lines[7].text!=='Nobody did anything wrong. The timetable was written before the day happened.')throw Error('The turn at the cut must stay word for word.');
await fs.mkdir(path.join(out,'audio'),{recursive:true});
await fs.copyFile(path.join(audio,'soundtrack.wav'),path.join(out,'audio/soundtrack.wav'));
const manifest={fixture:meta.fixture,date:meta.service_date,source:network.source,worker,office,stop,cues,clips:{}};
await fs.writeFile(path.join(out,'comic.json'),JSON.stringify(manifest,null,2)+'\n');
for(const name of ['fonts','qr.svg','bundle.js','style.css'])await fs.cp(path.join(site,name),path.join(out,name),{recursive:true});
await build({entryPoints:[path.resolve('web/film/stage.mjs')],outfile:path.join(out,'stage.js'),bundle:true,format:'iife',target:'es2022',minify:true});
await fs.writeFile(path.join(out,'stage.html'),'<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="style.css"><style>html,body{margin:0!important;width:100%;height:100%;overflow:hidden}#scene{height:100vh!important;width:100vw!important;margin:0!important;border:0!important}.scene-tools,.scene-title,.scene-reading,.scene-simulation{display:none!important}</style></head><body><div id="scene"></div><script src="bundle.js"></script><script src="stage.js"></script></body></html>');
console.log('COMIC ASSETS PREPARED; fourteen plain-words voice lines with the supplied normalized soundtrack.');
