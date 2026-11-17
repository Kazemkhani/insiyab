"""Check the exported media, retain frames for human review, and test bad input."""
import json,pathlib,subprocess,sys,tempfile,shutil,struct,array,math
site,out,audio=map(lambda x:pathlib.Path(x).resolve(),sys.argv[1:4]);movie=out/'Insiyab-comic.mp4'
LINES=14
def run(args):return subprocess.check_output(args,text=True)
info=json.loads(run(['ffprobe','-v','error','-show_entries','format=duration:stream=codec_name,width,height,sample_rate,channels,duration,nb_frames','-of','json',str(movie)]))
video=next(s for s in info['streams'] if s['codec_name']=='h264');sound=next(s for s in info['streams'] if s['codec_name']=='aac')
assert (video['width'],video['height'],int(video['nb_frames']))==(1920,1080,1800)
assert float(video['duration'])==60 and abs(float(info['format']['duration'])-60)<1/30 and sound['sample_rate']=='48000' and sound['channels']==2
print('PASS film: 1800 frames, 1920x1080, 60-second H.264 video and 48kHz AAC audio')
raw=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(movie),'-vn','-ac','2','-ar','48000','-f','f32le','-']);samples=array.array('f');samples.frombytes(raw)
peak=max(map(abs,samples));cut=samples[int(29.35*48000*2):int(29.55*48000*2)];rms=math.sqrt(sum(x*x for x in cut)/len(cut))
assert peak<1,(peak,'mix exceeds full scale');assert rms<.0001,(rms,'the release beat is not silent')
print(f'PASS film: decoded stereo sample peak {peak:.4f}; silent cut RMS {rms:.8f}; listening quality not assessed')
manifest=json.loads((out/'media/comic.json').read_text());cues=json.loads((audio/'cues.json').read_text())
assert manifest['cues']==cues
assert len(cues['lines'])==LINES
assert all(a['end']<b['start'] for a,b in zip(cues['lines'],cues['lines'][1:])),'a line runs into the next'
assert (out/'media/audio/soundtrack.wav').read_bytes()==(audio/'soundtrack.wav').read_bytes()
print(f'PASS film: all {LINES} plain-words narration cues and the supplied soundtrack are retained; every line ends before the next begins')
# One frame from the middle of every line, one on the rule that closes the problem, and one on the end card.
frames=out/'review';frames.mkdir(exist_ok=True)
times=[round((l['start']+l['end'])/2,2) for l in cues['lines']]+[28.6,57.0]
for i,t in enumerate(times):
 frame=frames/f'{i:02d}.png';subprocess.run(['ffmpeg','-loglevel','error','-y','-ss',str(t),'-i',str(movie),'-frames:v','1',str(frame)],check=True)
 assert struct.unpack('>II',frame.read_bytes()[16:24])==(1920,1080)
print(f'PASS film: {len(times)} review frames saved; these must be opened separately')
with tempfile.TemporaryDirectory(prefix='insiyab-film-negative-') as tmp:
 target=pathlib.Path(tmp)/'bad';(target/'data').mkdir(parents=True)
 for name in ['meta.json','network.json','personas.json']:
  shutil.copyfile(site/'data'/name,target/'data'/name)
 p=target/'data/personas.json';original=json.loads(p.read_text())
 def prepare(audio_dir):return subprocess.run(['node','web/film/prepare-comic.mjs',str(target),str(pathlib.Path(tmp)/'out'),str(audio_dir)],capture_output=True,text=True)
 # The reward panel says SIMULATED OFFER and draws the points: a measured step, or a step without points, must be refused.
 # The film's stop scene is the worker's measured first step: a simulated first step must be refused.
 for who,step,change,message in [('office_worker',1,lambda s:s.update(kind='measured'),'not a simulated offer with points'),
                                 ('office_worker',1,lambda s:s['after'].pop('points'),'not a simulated offer with points'),
                                 ('site_worker',0,lambda s:s.update(kind='simulated'),'does not start at a measured stop')]:
  data=json.loads(json.dumps(original));change(next(x for x in data['personas'] if x['id']==who)['steps'][step]);p.write_text(json.dumps(data))
  result=prepare(audio)
  assert result.returncode!=0 and message in result.stderr,(who,step,result.stderr[-400:])
  print(f'PASS film: a {who} step {step+1} that the film cannot show honestly is rejected')
 # A stale recording manifest must not silently restore a retired claim, and the turn at the cut stays word for word.
 p.write_text(json.dumps(original))
 bad_audio=pathlib.Path(tmp)/'audio';bad_audio.mkdir()
 for index,text,message,what in [(9,'It forecasts how many will be waiting.','Superseded narration claim','a waiting-queue line'),
                                 (4,'On another route, on another trip, a bigger bus runs almost empty.','Superseded narration claim','the retired bigger-bus line'),
                                 (7,'Nobody did anything wrong.','must stay word for word','a changed turn at the cut')]:
  stale=json.loads(json.dumps(cues));stale['lines'][index]['text']=text
  (bad_audio/'cues.json').write_text(json.dumps(stale))
  result=prepare(bad_audio)
  assert result.returncode!=0 and message in result.stderr,(what,result.stderr[-400:])
  print(f'PASS film: {what} is rejected')
(out/'probe.json').write_text(json.dumps(info,indent=2)+'\n')
print('FILM PASS')
