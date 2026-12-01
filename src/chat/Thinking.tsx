import {useEffect, useId, useState} from 'react';
import Icon from '../explorer/Icon';
import type {ActivityKind, ActivityStep} from './types';

const labels: Record<ActivityKind, [string, string]> = {
  thinking: ['Denkt nach', 'Thinking'],
  update: ['Zwischenstand', 'Progress update'],
  web: ['Sucht im Web', 'Searching the web'],
  dataSearch: ['Sucht öffentliche Datensätze', 'Searching public datasets'],
  layers: ['Prüft Kartenebenen', 'Checking map layers'],
  inspect: ['Prüft die Datenquelle', 'Inspecting the data source'],
  transform: ['Wandelt Daten für die Karte um', 'Transforming data for the map'],
  style: ['Bereitet die Kartenänderung vor', 'Preparing the map change'],
};

type Props = {
  de: boolean;
  startedAt: number;
  sending: boolean;
  writing: boolean;
  reconnecting: boolean;
  steps: ActivityStep[];
};

export default function Thinking({de, startedAt, sending, writing, reconnecting, steps}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [now, setNow] = useState(Date.now);
  const detailsId = useId();
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const lang = de ? 0 : 1;
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const duration = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  const current = [...steps].reverse().find(step => step.status === 'running');
  let label = de ? 'Bearbeitet die Anfrage' : 'Working on your request';
  if (current) label = labels[current.kind][lang];
  else if (writing) label = de ? 'Schreibt die Antwort' : 'Writing the answer';
  if (sending) label = de ? 'Sendet die Anfrage' : 'Sending your request';
  if (reconnecting) label = de ? 'Verbindet erneut' : 'Reconnecting';

  const last = steps[steps.length - 1];
  const preview = (current ?? last)?.notes.filter(Boolean).join('\n\n');
  const head = <>
    <span className="map-chat-work-spinner" aria-hidden="true"/>
    <span>{label}</span>
    <span className="map-chat-work-time" aria-hidden="true">{duration}</span>
  </>;

  return <div className="map-chat-work" aria-live="off">
    <span className="map-chat-sr-only" role="status" aria-atomic="true">{label}</span>
    {steps.length ? <button type="button" className="map-chat-work-head" aria-expanded={expanded}
      aria-controls={detailsId} onClick={() => setExpanded(value => !value)}>
      {head}<Icon name={expanded ? 'up' : 'down'}/>
    </button> : <div className="map-chat-work-head">{head}</div>}
    {!expanded && preview && <p className="map-chat-work-preview">{preview}</p>}
    <ol id={detailsId} className="map-chat-work-steps" hidden={!expanded}>
      {steps.map(step => <li key={step.id}>
        <div className="map-chat-work-step" data-status={step.status}>
          {step.status === 'running' ? <span className="map-chat-work-point" aria-hidden="true"/> :
            <Icon name={step.status === 'failed' ? 'warning' : 'check'}/>}
          <span>{labels[step.kind][lang]}</span>
          <span className="map-chat-sr-only">{step.status === 'failed' ? (de ? 'Fehlgeschlagen' : 'Failed') :
            step.status === 'done' ? (de ? 'Abgeschlossen' : 'Completed') : (de ? 'Läuft' : 'In progress')}</span>
        </div>
        {step.notes.map((note, index) => note && <p key={index}>{note}</p>)}
      </li>)}
    </ol>
  </div>;
}
