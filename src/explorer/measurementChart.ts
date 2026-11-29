import type { Metric, Properties } from "./model";
const ZONE = "Europe/Berlin";
export function measurementInstant(raw: string): number {
  let value = raw.trim().replace(/^(\d{4}-\d{2}-\d{2}) /, "$1T");
  if (/^\d{8}$/.test(value)) value = `${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6)}`;
  // Source timestamps without an offset follow the same UTC convention as Python.
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)) value = value.replace(" ","T") + "Z";
  value = value.replace(/\.(\d+)(?=(?:Z|[+-]\d{2}:?\d{2})$)/, (_, fraction: string) => "." + fraction.slice(0, 3).padEnd(3, "0"));
  return Date.parse(value);
}
export function measurementChart(history: Properties["history"], de: boolean) {
  const samples = history.map(p => ({ time: measurementInstant(p.time), value: p.value }))
    .filter(p => Number.isFinite(p.time) && typeof p.value === "number" && Number.isFinite(p.value))
    .sort((a,b) => a.time-b.time);
  if (samples.length < 2 || samples[0].time === samples.at(-1)!.time) return null;
  const start = samples[0].time, end = samples.at(-1)!.time;
  const low = Math.min(...samples.map(p=>p.value)), high = Math.max(...samples.map(p=>p.value));
  const pad = low === high ? Math.max(Math.abs(low) * .05, .5) : 0;
  const min = low-pad, max = high+pad;
  const x = (time: number) => 68 + (time-start)/(end-start)*236;
  const y = (value: number) => 122 - (value-min)/(max-min)*104;
  const locale = de ? "de-DE" : "en-GB";
  const calendar = new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'});
  const sameDay = calendar.format(start) === calendar.format(end);
  const date = new Intl.DateTimeFormat(locale,{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'});
  const tick = new Intl.DateTimeFormat(locale, sameDay
    ? {timeZone:ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}
    : {timeZone:ZONE,day:'2-digit',month:'2-digit'});
  const ticks = sameDay ? [start,(start+end)/2,end] : [start,end];
  return {
    points:samples.map(p=>({...p,x:x(p.time),y:y(p.value)})),
    yTicks:[min,(min+max)/2,max].map(value=>({value,y:y(value),label:value.toLocaleString(locale,{maximumSignificantDigits:4})})),
    xTicks:ticks.map((time,i)=>({x:x(time),label:tick.format(time),anchor:i===0?'start':i===ticks.length-1?'end':'middle'})),
    axis: `${sameDay ? (de?'Uhrzeit':'Time') : (de?'Datum':'Date')} (${ZONE})`,
    range:date.format(start)+(sameDay?'':` – ${date.format(end)}`),
  };
}
export function createMeasurementChart(history: Properties["history"], metric: Metric, de: boolean): HTMLElement | null {
  const chart=measurementChart(history,de);
  if (!chart) return null;
  const figure=document.createElement('figure');figure.className='explorer-history';
  const caption=document.createElement('figcaption');
  caption.textContent=(de?metric.de:metric.en)+(metric.unit?` (${metric.unit})`:'');figure.append(caption);
  const range=document.createElement('small');range.textContent=chart.range;figure.append(range);
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 320 172');svg.setAttribute('role','img');
  svg.setAttribute('aria-label',`${de?'Messverlauf':'Measurement history'}. Y: ${caption.textContent}. X: ${chart.axis}. ${chart.range}`);
  function node(name:string,attributes:Record<string,string|number>,text?:string){
    const element=document.createElementNS(ns,name);
    for(const [key,value] of Object.entries(attributes)) element.setAttribute(key,String(value));
    if(text!==undefined)element.textContent=text;
    svg.append(element);return element;
  }
  for(const tick of chart.yTicks){
    node('line',{x1:68,x2:304,y1:tick.y,y2:tick.y,class:'history-grid'});
    node('text',{x:60,y:tick.y+4,'text-anchor':'end',class:'history-tick'},tick.label);
  }
  node('path',{d:'M68 12 V122 H304',fill:'none',class:'history-axis'});
  node('text',{x:14,y:70,transform:'rotate(-90 14 70)','text-anchor':'middle',class:'history-label'},metric.unit||(de?'Anzahl':'Count'));
  for(const tick of chart.xTicks){
    node('line',{x1:tick.x,x2:tick.x,y1:122,y2:126,class:'history-axis'});
    node('text',{x:tick.x,y:143,'text-anchor':tick.anchor,class:'history-tick'},tick.label);
  }
  node('text',{x:186,y:165,'text-anchor':'middle',class:'history-label'},chart.axis);
  node('polyline',{points:chart.points.map(p=>`${p.x},${p.y}`).join(' '),fill:'none',class:'history-line'});
  for(const point of chart.points) node('circle',{cx:point.x,cy:point.y,r:2,class:'history-point'});
  figure.append(svg);
  const note=document.createElement('small');note.textContent=de?'Werte je Erfassung':'Values per observation';figure.append(note);
  return figure;
}
