import { useAudio } from '../state/audio';
import type { Mode } from '../state/audio';
import { emit } from '../core/audio/controller';
import { CUES, pitchFor } from '../core/audio/cues';
import type { CueName } from '../core/audio/cues';

const SLIDERS = [['master', 'Master volume', 0, 1], ['earcon', 'Earcon volume', 0, 1],
  ['voice', 'Speech volume', 0, 1], ['speed', 'Playback speed', 0.5, 2]] as const;

export function AudioSettings() {
  const a = useAudio();
  return (
    <fieldset>
      <legend>Audio (click Enable Audio first)</legend>
      <label>Mode
        <select value={a.mode} onChange={e => a.update({ mode: e.target.value as Mode })}>
          <option value="earcons">Audio only</option>
          <option value="both">Audio plus speech</option>
          <option value="speech">Speech only</option>
        </select>
      </label>
      {SLIDERS.map(([key, label, min, max]) => <label key={key}>{label}: {a[key]}
        <input type="range" min={min} max={max} step={0.1} value={a[key]}
          onChange={e => a.update({ [key]: Number(e.target.value) })} />
      </label>)}
      <p>Test sound:</p>
      <div className="toolbar">
        {([['Left', -0.8], ['Center', 0], ['Right', 0.8]] as const).map(([name, pan]) =>
          <button type="button" key={name} onClick={() => emit('test', name, ['node'], pan, 440, name)}>{name}</button>)}
        {[0, 1, 2, 3].map(d =>
          <button type="button" key={d} onClick={() => emit('test', `depth ${d}`, ['node'], 0, pitchFor(d), `Depth ${d}`)}>Depth {d}</button>)}
        {(Object.keys(CUES) as CueName[]).map(c =>
          <button type="button" key={c} onClick={() => emit('test', c, [c], 0, 523, c)}>{c}</button>)}
      </div>
    </fieldset>
  );
}