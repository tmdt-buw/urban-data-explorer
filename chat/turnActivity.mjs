const mapTools = new Map([
  ['list_layers', 'layers'],
  ['set_layer', 'style'],
  ['search_open_data', 'dataSearch'],
  ['inspect_web_data', 'inspect'],
  ['add_web_layer', 'transform'],
]);

const maxSteps = 20;
const maxParts = 4;
const maxPartLength = 1200;

function kindOf(item) {
  if (item.type === 'reasoning') return 'thinking';
  if (item.type === 'agentMessage' && item.phase === 'commentary') return 'update';
  if (item.type === 'webSearch') return 'web';
  if (item.type === 'mcpToolCall' && item.server === 'urban_map') return mapTools.get(item.tool);
}

// Only project public summaries, assistant updates and known tool labels into the chat.
export function recordTurnEvent(turn, method, params) {
  if (method === 'item/agentMessage/delta' || method === 'item/reasoning/summaryTextDelta') {
    if (typeof params.delta !== 'string') return;
    if (method === 'item/agentMessage/delta' && params.itemId === turn.answerItemId && turn.answerItemId) {
      turn.text = (turn.text + params.delta).slice(0,20000);
      return;
    }
    const summary = method === 'item/reasoning/summaryTextDelta';
    const step = turn.steps.find(entry => entry.id === params.itemId);
    if (step?.kind !== (summary ? 'thinking' : 'update') || step.status !== 'running') return;
    const index = summary ? params.summaryIndex : 0;
    if (!Number.isInteger(index) || index < 0 || index >= maxParts) return;
    step.notes[index] = ((step.notes[index] || '') + params.delta).slice(0,maxPartLength);
    return;
  }

  const completed = method === 'item/completed';
  if (!completed && method !== 'item/started') return;
  const item = params.item;
  if (!item || typeof item.id !== 'string' || !item.id || item.id.length > 200) return;

  if (item.type === 'agentMessage' && item.phase !== 'commentary') {
    if (turn.answerItemId !== item.id) turn.text = '';
    turn.answerItemId = item.id;
    if (typeof item.text === 'string' && item.text) turn.text = item.text.slice(0,20000);
    return;
  }
  const kind = kindOf(item);
  if (!kind) return;
  if (kind === 'update' && item.id === turn.answerItemId) {
    turn.answerItemId = null;
    turn.text = '';
  }
  let step = turn.steps.find(entry => entry.id === item.id);
  if (!step) {
    if (turn.steps.length >= maxSteps) turn.steps.shift();
    step = {id:item.id, kind, status:'running', notes:[]};
    turn.steps.push(step);
  }
  if (completed) {
    step.status = item.status === 'failed' || item.result?.isError === true || item.error ? 'failed' : 'done';
  }
  if (kind === 'thinking' && Array.isArray(item.summary) && item.summary.length) {
    step.notes = item.summary.slice(0,maxParts).filter(part => typeof part === 'string')
      .map(part => part.slice(0,maxPartLength));
  } else if (kind === 'update' && typeof item.text === 'string' && item.text) {
    step.notes = [item.text.slice(0,maxPartLength)];
  }
}
