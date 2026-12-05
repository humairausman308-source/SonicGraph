
import { useRef, useState } from 'react';
import { useStore } from './state/store';
import { enableAudio } from './core/audio/engine';
import { SourcePanel, Inspector, Shortcuts } from './ui/panels';
import { GraphView } from './ui/GraphView';
import './core/audio/controller';
import { AudioSettings } from './ui/AudioSettings';
import { useAudio } from './state/audio';

export default function App() {
  const { project, audio, set, addLog } = useStore();
  const { muted, events, update } = useAudio();
  const settings = useRef<HTMLDialogElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const [large, setLarge] = useState(false);
  const [motion, setMotion] = useState(true);

  const start = async () => {
    try {
      const state = await enableAudio();
      set({ audio: state }); addLog(`Audio engine ${state}`);
    } catch { set({ audio: 'unavailable' }); addLog('Audio unavailable'); }
  };

  return (
    <div className={`app ${large ? 'large' : ''} ${motion ? '' : 'still'}`}>
      <header>
        <strong>SonicGraph</strong>
        <span>{project}</span>
        <span role="status">{audio}</span>
        <button onClick={start} disabled={audio === 'running'}>{audio === 'running' ? 'Audio enabled' : 'Enable audio'}</button>
        <button aria-pressed={muted} onClick={() => update({ muted: !muted })}>{muted ? 'Unmute' : 'Mute'}</button>
        {events[0] && events[0].sound !== 'none' &&
          <span key={events[0].seq} className="wave" aria-hidden="true">)))</span>}
        <button onClick={() => settings.current?.showModal()}>Settings</button>
        <button onClick={() => help.current?.showModal()}>Shortcuts</button>
      </header>
      <main>
        <SourcePanel />
        <section className="panel" aria-label="Spatial graph explorer">
          <h2>Spatial Graph Explorer</h2><GraphView />
        </section>
        <Inspector />
      </main>
      <dialog ref={settings} aria-label="Settings">
        <h2>Settings</h2>
        <label><input type="checkbox" checked={large} onChange={e => setLarge(e.target.checked)} /> Larger panel text</label>
        <label><input type="checkbox" checked={motion} onChange={e => setMotion(e.target.checked)} /> Animate focus indicator</label>
        <AudioSettings />
        <form method="dialog"><button>Close</button></form>
      </dialog>
      <dialog ref={help} aria-label="Keyboard shortcuts">
        <h2>Keyboard Shortcuts</h2><Shortcuts />
        <form method="dialog"><button>Close</button></form>
      </dialog>
    </div>
  );
}
