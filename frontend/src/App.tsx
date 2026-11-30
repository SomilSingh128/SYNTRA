import {useEffect,useState} from 'react';
import {Activity,Eye,Hand,Mic,ShieldCheck,Settings2,BarChart3,History,Monitor,Power,RefreshCw,ScanEye,Play,AlertTriangle,Camera,CheckCircle2,Wifi,WifiOff} from 'lucide-react';
import {useSyntraSocket} from './hooks/useSyntraSocket';import type {Profile,ActionLog} from './types/syntra';
type Page='Overview'|'Calibration'|'Personalization'|'Analytics'|'History';
const pages:Page[]=['Overview','Calibration','Personalization','Analytics','History'];
const icons=[Activity,ScanEye,Settings2,BarChart3,History];
async function api<T>(path:string,opts?:RequestInit):Promise<T>{const r=await fetch('/api'+path,opts);if(!r.ok)throw new Error(`${r.status}: ${await r.text()}`);return r.json()}
const pct=(n?:number)=>`${Math.round((n||0)*100)}%`;
const formatRate = (value?: number | null) => {
  if (value === null || value === undefined) return '—';
  return `${Math.round(value <= 1 ? value * 100 : value)}%`;
};
export default function App(){const {data,connected}=useSyntraSocket();const [page,setPage]=useState<Page>('Overview');const [health,setHealth]=useState<{os_control_enabled:boolean;camera_on:boolean;mic_on:boolean}|null>(null);const [profile,setProfile]=useState<Profile|null>(null);const [logs,setLogs]=useState<ActionLog[]>([]);const [analytics,setAnalytics]=useState<any>(null);const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [points,setPoints]=useState<{screen_x:number;screen_y:number;feature_x:number;feature_y:number}[]>([]);
const [benchmarkMode, setBenchmarkMode] = useState('MULTIMODAL');
const [expectedIntent, setExpectedIntent] = useState('MOVE_CURSOR');
const [actualIntent, setActualIntent] = useState('MOVE_CURSOR');
const [benchmarkLatency, setBenchmarkLatency] = useState('120');
const [autoBenchmarkActive, setAutoBenchmarkActive] = useState(false);

const refreshBenchmarkStatus = async () => {
  try {
    const result = await api<{ active: boolean }>(
      '/benchmark/session/status'
    );
    setAutoBenchmarkActive(result.active);
  } catch (e) {
    console.error('Failed to refresh benchmark status:', e);
  }
};

const refresh=async()=>{try{const [h,p,l,a]=await Promise.all([api<any>('/health'),api<Profile>('/settings'),api<ActionLog[]>('/logs?limit=30'),api<any>('/analytics')]);setHealth(h);setProfile(p);setLogs(l);setAnalytics(a);setError('')}catch(e){setError(String(e))}};
useEffect(() => {
  refresh();
  refreshBenchmarkStatus();

  const t = setInterval(() => {
    refresh();
    refreshBenchmarkStatus();
  }, 10000);

  return () => clearInterval(t);
}, []);
async function run(task:()=>Promise<unknown>){setBusy(true);try{await task();setError('');await refresh()}catch(e){setError(String(e))}finally{setBusy(false)}}
const recordBenchmark = () =>
  run(async () => {
    await api('/benchmark/trials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: benchmarkMode,
        expected_intent: expectedIntent,
        actual_intent: actualIntent,
        latency_ms: Number(benchmarkLatency),
        false_activation:
          expectedIntent === 'NONE' && actualIntent !== 'NONE'
      })
    });
  });
const startAutomaticBenchmark = () =>
  run(async () => {
    const result = await api<{
      success: boolean;
      message: string;
    }>(
      `/benchmark/session/start?expected_intent=${encodeURIComponent(expectedIntent)}&mode=MULTIMODAL`,
      { method: 'POST' }
    );

    if (!result.success) {
      throw new Error(result.message);
    }

    setAutoBenchmarkActive(true);
  });

const stopAutomaticBenchmark = () =>
  run(async () => {
    const result = await api<{
      success: boolean;
      message: string;
    }>('/benchmark/session/stop', {
      method: 'POST'
    });

    if (!result.success) {
      throw new Error(result.message);
    }

    setAutoBenchmarkActive(false);
  });
const save=(patch:Partial<Profile>)=>run(()=>api('/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)}));
const confirm=(decision:string)=>run(()=>api('/security/respond?decision='+decision,{method:'POST'}));
const control=()=>run(()=>api('/control/toggle?enable='+(!health?.os_control_enabled),{method:'POST'}));
const preview=data?.camera_Preview_b64;const previewSrc=preview?(preview.startsWith('data:')?preview:`data:image/jpeg;base64,${preview}`):null;
return <div className="shell"><aside className="sidebar"><div className="brand"><div className="brand-mark">S</div><div><strong>SYNTRA</strong><small>MULTIMODAL HCI</small></div></div><div className="nav-label">WORKSPACE</div><nav>{pages.map((p,i)=>{const Icon=icons[i];return <button key={p} className={'nav-item '+(page===p?'selected':'')} onClick={()=>setPage(p)}><Icon size={18}/>{p}</button>})}</nav><div className="side-bottom"><div className="tiny">SYSTEM STATUS</div><div className="connection"><span className={'dot '+(connected?'green':'red')}/>{connected?'Live telemetry':'Disconnected'}</div><div className="version">SYNTRA Control Center · v1.0</div></div></aside><main className="main"><header className="topbar"><div><div className="breadcrumb">Workspace / <b>{page}</b></div><h1>{page==='Overview'?'Command Center':page}</h1><p>{page==='Overview'?'Real-time intelligence across gaze, gesture and voice.':'Manage and monitor your SYNTRA system.'}</p></div><div className="top-actions"><span className={'status-pill '+(connected?'ok':'bad')}>{connected?<Wifi size={15}/>:<WifiOff size={15}/>} {connected?'Backend connected':'Backend offline'}</span><button className="icon-button" onClick={refresh} title="Refresh"><RefreshCw size={17}/></button></div></header>{error&&<div className="error"><AlertTriangle size={16}/>{error}</div>}
{page==='Overview'&&<><section className="metric-grid"><Metric icon={<Eye/>} label="Gaze target" value={data?.gaze.target||'Not detected'} sub={'Confidence '+pct(data?.gaze.confidence)}/><Metric icon={<Hand/>} label="Hand gesture" value={data?.gesture.gesture||'NONE'} sub={'Confidence '+pct(data?.gesture.confidence)}/><Metric icon={<Mic/>} label="Voice input" value={data?.voice.is_listening?'Listening':'Standby'} sub={data?.voice.text||'No recent command'}/><Metric icon={<Activity/>} label="Fusion confidence" value={pct(data?.fusion_score)} sub={(data?.active_modalities||[]).join(' + ')||'Waiting for inputs'}/></section><div className="two-cols"><section className="panel"><div className="panel-head"><div><h2>Live Perception</h2><p>Camera and multimodal input feed</p></div><span className="soft-pill"><span className={'dot '+(data?.privacy.camera_on?'green':'gray')}/> {data?.privacy.camera_on?'Camera active':'Camera inactive'}</span></div><div className="camera-frame">{previewSrc?<img src={previewSrc} alt="Live camera feed"/>:<div className="camera-empty"><Camera size={40}/><strong>No camera preview</strong><span>Start the backend and connect your webcam</span></div>}<span className="camera-tag">LIVE PREVIEW</span></div><div className="sensor-row"><span><Eye size={15}/> Gaze: {data?.gaze.target||'—'}</span><span><Hand size={15}/> {data?.gesture.gesture||'NONE'}</span><span><Mic size={15}/> {data?.privacy.microphone_on?'Mic on':'Mic off'}</span></div></section><section className="panel"><div className="panel-head"><div><h2>Fusion Engine</h2><p>Real-time intent interpretation</p></div><span className="soft-pill">LIVE</span></div><div className="fusion-center"><div className="fusion-ring" style={{'--progress':`${Math.min(100,Math.max(0,(data?.fusion_score||0)*100))}%`} as React.CSSProperties}><div><b>{pct(data?.fusion_score)}</b><span>CONFIDENCE</span></div></div><div className="intent"><span>RESOLVED INTENT</span><strong>{data?.resolved_intent?.intent||'Awaiting input'}</strong><small>{data?.resolved_intent?.target||data?.context.active_application||'Desktop'}</small></div></div><div className="modality-bars">{[['Gaze',data?.gaze.confidence||0],['Gesture',data?.gesture.confidence||0],['Voice',data?.voice.confidence||0]].map(([name,v])=><div key={name as string} className="bar-row"><span>{name}</span><div className="bar-track"><div style={{width:pct(v as number)}}/></div><b>{pct(v as number)}</b></div>)}</div></section></div><div className="two-cols lower"><section className="panel"><div className="panel-head"><div><h2>System Controls</h2><p>Desktop automation and privacy</p></div><ShieldCheck size={18}/></div><div className="control-row"><div className="control-icon"><Power size={20}/></div><div className="control-copy"><strong>OS Automation</strong><span>{health?.os_control_enabled?'Actions can control your computer':'Physical OS control is paused'}</span></div><button disabled={!health||busy} className={'toggle '+(health?.os_control_enabled?'on':'')} onClick={control} aria-label="Toggle OS automation"><span/></button></div><div className="control-row"><div className="control-icon"><Camera size={20}/></div><div className="control-copy"><strong>Camera</strong><span>{data?.privacy.camera_on?'Active':'Inactive'}</span></div><span className={'dot '+(data?.privacy.camera_on?'green':'gray')}/></div><div className="control-row"><div className="control-icon"><Mic size={20}/></div><div className="control-copy"><strong>Microphone</strong><span>{data?.privacy.microphone_on?'Active':'Inactive'}</span></div><span className={'dot '+(data?.privacy.microphone_on?'green':'gray')}/></div></section><section className="panel"><div className="panel-head"><div><h2>Recent Activity</h2><p>Latest actions and outcomes</p></div><button className="text-button" onClick={()=>setPage('History')}>View all</button></div><LogTable logs={logs.slice(0,5)}/></section></div></>}
{page==='Personalization'&&<section className="panel narrow"><div className="panel-head"><div><h2>Interaction Preferences</h2><p>Customize the active profile and fusion parameters</p></div><Settings2/></div>{profile?<><div className="settings-title">Active profile <strong>{profile.profile_name}</strong></div>{(['gaze','gesture','voice'] as const).map(m=><div className="setting-row" key={m}><div><strong>{m[0].toUpperCase()+m.slice(1)} recognition</strong><small>Enable this input modality</small></div><input type="checkbox" checked={profile[`enable_${m}`]} onChange={e=>setProfile({...profile,[`enable_${m}`]:e.target.checked})}/></div>)}{(['gaze_weight','gesture_weight','voice_weight','confidence_threshold'] as const).map(k=><div className="slider-setting" key={k}><div><strong>{k.replace(/_/g, ' ')}</strong><b>{pct(profile[k])}</b></div><input type="range" min="0" max="1" step="0.05" value={profile[k]} onChange={e=>setProfile({...profile,[k]:Number(e.target.value)})}/></div>)}<div className="slider-setting"><div><strong>Gaze dwell time</strong><b>{profile.dwell_time_ms} ms</b></div><input type="range" min="500" max="5000" step="100" value={profile.dwell_time_ms} onChange={e=>setProfile({...profile,dwell_time_ms:Number(e.target.value)})}/></div><button className="primary" disabled={busy} onClick={()=>save({enable_gaze:profile.enable_gaze,enable_gesture:profile.enable_gesture,enable_voice:profile.enable_voice,gaze_weight:profile.gaze_weight,gesture_weight:profile.gesture_weight,voice_weight:profile.voice_weight,confidence_threshold:profile.confidence_threshold,dwell_time_ms:profile.dwell_time_ms})}>Save settings</button></>:<p>Connect the backend to load your profile.</p>}</section>}
{page==='Calibration'&&<section className="panel narrow"><div className="panel-head"><div><h2>9-Point Gaze Calibration</h2><p>Click each point while looking directly at it</p></div><ScanEye/></div><p className="help">Keep your head steady. The backend reads your current eye features when you click. Complete all nine points before saving.</p><div className="calibration-grid">{Array.from({length:9},(_,i)=><button className={points.length>i?'captured':''} key={i} disabled={points.length!==i||busy} onClick={()=>run(async()=>{const d=await api<{feature_x:number;feature_y:number}>('/calibration/current-feature');const x=Math.round(window.screen.width*[0.1,0.5,0.9][i%3]);const y=Math.round(window.screen.height*[0.1,0.5,0.9][Math.floor(i/3)]);setPoints(prev=>[...prev,{screen_x:x,screen_y:y,feature_x:d.feature_x,feature_y:d.feature_y}])})}>{points.length>i?<CheckCircle2/>:<span>{i+1}</span>}</button>)}</div><p className="help">Captured {points.length} of 9 points</p><div className="button-row"><button className="secondary" onClick={()=>setPoints([])}>Reset</button><button className="primary" disabled={points.length!==9||busy} onClick={()=>run(async()=>{await api('/calibration/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({points})});setPoints([])})}>Save calibration</button></div></section>}
{page === 'Analytics' && (
  <section className="panel">
    <div className="panel-head">
      <div>
        <h2>System Analytics</h2>
        <p>Real-time system performance and benchmark evaluation</p>
      </div>
      <BarChart3 />
    </div>

    {analytics ? (
      <>
        {/* System performance metrics */}
        <h3 className="settings-title">System Performance</h3>

        <div className="metric-grid">
          <Metric
            icon={<Activity />}
            label="Total Actions"
            value={String(analytics.summary?.total_actions ?? 0)}
            sub="Recorded system actions"
          />

          <Metric
            icon={<CheckCircle2 />}
            label="Success Rate"
            value={formatRate(analytics.summary?.success_rate)}
            sub="Successful system actions"
          />

          <Metric
            icon={<ShieldCheck />}
            label="Security Interceptions"
            value={String(analytics.summary?.security_interceptions ?? 0)}
            sub="Actions intercepted by security"
          />

          <Metric
            icon={<Activity />}
            label="Average Latency"
            value={`${Number(analytics.summary?.avg_latency_ms ?? 0).toFixed(2)} ms`}
            sub="Average processing time"
          />

          <Metric
            icon={<BarChart3 />}
            label="Fusion Confidence"
            value={formatRate(analytics.summary?.avg_fusion_confidence)}
            sub="Average multimodal confidence"
          />
        </div>

        {/* Benchmark comparison */}
        <div className="panel-head" style={{ marginTop: 30 }}>
          <div>
            <h2>Modality Benchmark Comparison</h2>
            <p>Accuracy, latency and false activation performance</p>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mode</th>
                <th>Accuracy</th>
                <th>Latency</th>
                <th>False Activation</th>
              </tr>
            </thead>

            <tbody>
              {analytics.benchmarks?.length > 0 ? (
                analytics.benchmarks.map((item: any, index: number) => (
                  <tr key={item.mode || index}>
                    <td>
                      <b>{String(item.mode).replace(/_/g, ' ')}</b>
                    </td>
                    <td>{formatRate(item.accuracy)}</td>
                    <td>{Number(item.latency_ms ?? 0).toFixed(2)} ms</td>
                    <td>{formatRate(item.false_activation_rate)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="empty">
                    No benchmark trials recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="panel" style={{ marginTop: 24 }}>
  <div className="panel-head">
    <div>
      <h2>Run Benchmark Trial</h2>
      <p>Record an observed result for a controlled test</p>
    </div>
    <Activity />
  </div>

  <div className="setting-row">
    <strong>Testing Mode</strong>
    <select
      value={benchmarkMode}
      onChange={e => setBenchmarkMode(e.target.value)}
    >
      <option value="GAZE_ONLY">Gaze Only</option>
      <option value="GESTURE_ONLY">Gesture Only</option>
      <option value="VOICE_ONLY">Voice Only</option>
      <option value="MULTIMODAL">Multimodal</option>
    </select>
  </div>

  <div className="setting-row">
    <strong>Expected Intent</strong>
    <select
      value={expectedIntent}
      onChange={e => setExpectedIntent(e.target.value)}
    >
      {['NONE', 'MOVE_CURSOR', 'CLICK', 'SCROLL',
        'SELECT', 'PLAY_MEDIA', 'PAUSE_MEDIA',
        'CONFIRM', 'CANCEL', 'GRAB', 'STOP'].map(intent => (
        <option key={intent} value={intent}>{intent}</option>
      ))}
    </select>
  </div>

  <div className="setting-row">
    <strong>Observed Intent</strong>
    <select
      value={actualIntent}
      onChange={e => setActualIntent(e.target.value)}
    >
      {['NONE', 'MOVE_CURSOR', 'CLICK', 'SCROLL',
        'SELECT', 'PLAY_MEDIA', 'PAUSE_MEDIA',
        'CONFIRM', 'CANCEL', 'GRAB', 'STOP'].map(intent => (
        <option key={intent} value={intent}>{intent}</option>
      ))}
    </select>
  </div>

  <div className="setting-row">
    <strong>Measured Latency (ms)</strong>
    <input
  type="number"
  min="0"
  step="1"
  value={benchmarkLatency}
  onChange={e => setBenchmarkLatency(e.target.value)}
  placeholder="Enter latency"
  style={{
    width: '150px',
    padding: '10px 12px',
    background: '#1e293b',
    color: '#ffffff',
    border: '1px solid #334155',
    borderRadius: '6px',
    fontSize: '15px'
  }}
/>
  </div>

  <p className="help">
    Enter the expected intent, the intent actually observed during testing,
    and the measured latency. Use actual observations, not estimates.
  </p>

  <button
    className="primary"
    disabled={
      busy ||
      benchmarkLatency.trim() === '' ||
      !Number.isFinite(Number(benchmarkLatency)) ||
      Number(benchmarkLatency) < 0
    }
    onClick={recordBenchmark}
  >
    Record Benchmark Trial
  </button>
</div>

{/* Automatic Benchmark Session */}
<section className="panel">
  <h3>Automatic Benchmark Session</h3>

  <p>
    Status: {autoBenchmarkActive ? 'Active' : 'Inactive'}
  </p>

  <button
    onClick={startAutomaticBenchmark}
    disabled={busy || autoBenchmarkActive}
  >
    Start Automatic Benchmark
  </button>

  <button
    onClick={stopAutomaticBenchmark}
    disabled={busy || !autoBenchmarkActive}
  >
    Stop Benchmark
  </button>
</section>

      </>
    ) : (
      <p>Analytics will appear when the backend is connected.</p>
    )}
  </section>
)}
{page==='History'&&<section className="panel"><div className="panel-head"><div><h2>Action History</h2><p>Recorded system decisions and outcomes</p></div><History/></div><LogTable logs={logs}/></section>}
<footer> SYNTRA · Multimodal Human–Computer Interaction Framework <span>Local development dashboard</span></footer></main>{data?.security_prompt.active&&<div className="modal-backdrop"><div className="modal"><div className="warning-icon"><AlertTriangle/></div><h2>Action confirmation required</h2><p>{data.security_prompt.message||data.security_prompt.intent_summary}</p><div className="button-row"><button className="secondary" disabled={busy} onClick={()=>confirm('CANCEL')}>Cancel</button><button className="danger" disabled={busy} onClick={()=>confirm('CONFIRM')}>Confirm action</button></div></div></div>}</div>}
function Metric({icon,label,value,sub}:{icon:React.ReactNode;label:string;value:string;sub:string}){return <div className="metric"><div className="metric-top"><span>{label}</span><div className="metric-icon">{icon}</div></div><strong title={value}>{value}</strong><small title={sub}>{sub}</small></div>}
function LogTable({logs}:{logs:ActionLog[]}){return <div className="table-wrap"><table><thead><tr><th>Action</th><th>Status</th><th>Confidence</th></tr></thead><tbody>{logs.length?logs.map(l=><tr key={l.id}><td><b>{l.resolved_intent}</b><small>{l.target_entity||l.voice_command||new Date(l.timestamp).toLocaleTimeString()}</small></td><td><span className={'result '+(l.status==='SUCCESS'?'good':'neutral')}>{l.status}</span></td><td>{pct(l.fusion_score)}</td></tr>):<tr><td colSpan={3} className="empty">No actions recorded yet</td></tr>}</tbody></table></div>}
