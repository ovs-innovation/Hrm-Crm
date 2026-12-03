export function readInboundText(msg) {
  if (!msg) return { text: '', selectionId: '' };
  if (msg.type === 'interactive') {
    const button = msg.interactive?.button_reply;
    const list = msg.interactive?.list_reply;
    return {
      text: button?.title || list?.title || button?.id || list?.id || '',
      selectionId: button?.id || list?.id || '',
    };
  }
  if (msg.type === 'button') {
    return { text: msg.button?.text || msg.button?.payload || '', selectionId: msg.button?.payload || '' };
  }
  if (!msg.type || msg.type === 'text') {
    return { text: msg.text?.body || '', selectionId: '' };
  }
  return { text: '', selectionId: '' };
}
