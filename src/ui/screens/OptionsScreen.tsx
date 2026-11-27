import { useState, type FormEvent } from 'react';
import { DEFAULT_OPTIONS, OPTION_LIMITS, validateOptions, type PlayerOptions } from '../../game/config';
import { saveOptions } from '../../lib/preferences';
import { GameButton, RoundButton } from '../components/Button';
import { Panel } from '../components/Panel';

interface OptionsScreenProps {
  options: PlayerOptions;
  onSaved: (options: PlayerOptions) => void;
  onBack: () => void;
}

type Field = keyof PlayerOptions;

const FIELDS: { key: Field; label: string; unit: string }[] = [
  { key: 'sessionSeconds', label: 'Game session time', unit: 's' },
  { key: 'spawnIntervalSeconds', label: 'Enemy spawn time', unit: 's' },
];

/** Inputs keep the raw text, so the player can type freely and see the error. */
type Draft = Record<Field, string>;

function toDraft(options: PlayerOptions): Draft {
  return { sessionSeconds: String(options.sessionSeconds), spawnIntervalSeconds: String(options.spawnIntervalSeconds) };
}

function parseDraft(draft: Draft): PlayerOptions {
  const parse = (text: string) => (text.trim() === '' ? Number.NaN : Number(text));
  return { sessionSeconds: parse(draft.sessionSeconds), spawnIntervalSeconds: parse(draft.spawnIntervalSeconds) };
}

export function OptionsScreen({ options, onSaved, onBack }: OptionsScreenProps) {
  const [draft, setDraft] = useState<Draft>(toDraft(options));
  const [status, setStatus] = useState('');
  const parsed = parseDraft(draft);
  const errors = validateOptions(parsed);
  const isValid = Object.keys(errors).length === 0;

  const update = (field: Field, value: string) => {
    setDraft((d) => ({ ...d, [field]: value }));
    setStatus('');
  };

  const stepValue = (field: Field, direction: 1 | -1) => {
    const { min, max, step } = OPTION_LIMITS[field];
    const current = Number.isFinite(parsed[field]) ? parsed[field] : DEFAULT_OPTIONS[field];
    const next = Math.min(max, Math.max(min, Math.round((current + direction * step) / step) * step));
    update(field, String(next));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isValid) return;
    saveOptions(parsed);
    onSaved(parsed);
    setStatus('Options saved. They apply to your next battle.');
  };

  return (
    <Panel title="Options" titleId="options-title">
      <form className="options-form" onSubmit={submit} noValidate>
        {FIELDS.map(({ key, label, unit }) => {
          const { min, max, step } = OPTION_LIMITS[key];
          const error = errors[key];
          const inputId = `option-${key}`;
          const errorId = `${inputId}-error`;
          const hintId = `${inputId}-hint`;
          return (
            <div className="field" key={key}>
              <label className="field-label" htmlFor={inputId}>
                {label}
              </label>
              <div className="stepper">
                <RoundButton icon="minus" label={`Decrease ${label}`} size={40} onClick={() => stepValue(key, -1)} />
                <div className="stepper__value">
                  <input
                    id={inputId}
                    name={key}
                    type="number"
                    inputMode="decimal"
                    min={min}
                    max={max}
                    step={step}
                    value={draft[key]}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={`${hintId}${error ? ` ${errorId}` : ''}`}
                    onChange={(e) => update(key, e.target.value)}
                  />
                  <span aria-hidden="true">{unit}</span>
                </div>
                <RoundButton icon="plus" label={`Increase ${label}`} size={40} onClick={() => stepValue(key, 1)} />
              </div>
              <p className="hint" id={hintId}>
                {min} to {max} seconds
              </p>
              {error && (
                <p className="field-error" id={errorId} role="alert">
                  {error}
                </p>
              )}
            </div>
          );
        })}

        <p className="status-text" role="status">
          {status}
        </p>

        <div className="stack">
          <GameButton type="submit" disabled={!isValid}>
            Save
          </GameButton>
          <GameButton variant="secondary" onClick={onBack}>
            Main Menu
          </GameButton>
        </div>
      </form>
    </Panel>
  );
}
