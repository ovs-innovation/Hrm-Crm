/**
 * Outbound adapter for Meta WhatsApp Cloud API.
 * When credentials are absent, replies are still stored; nothing is sent.
 */
export async function sendCloudText({ to, body }) {
  const token = process.env.WHATSAPP_TOKEN || '';
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  const digits = String(to || '').replace(/\D/g, '');
  if (process.env.WHATSAPP_SKIP_SEND === '1' || !token || !phoneId || !digits) {
    return { sent: false, reason: 'not_configured' };
  }
  const version = process.env.WHATSAPP_GRAPH_VERSION || 'v21.0';
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: digits,
      type: 'text',
      text: { preview_url: false, body: String(body || '').slice(0, 4096) },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message || `WhatsApp API ${response.status}`;
    console.error('[WhatsAppAutomation] send failed', message);
    return { sent: false, reason: message };
  }
  return { sent: true, id: payload?.messages?.[0]?.id || '' };
}

/**
 * Four choices cannot use reply buttons (Meta allows three).
 * A list message is the Cloud API control that stays tappable past that limit.
 */
export async function sendCloudServiceList({ to, body, options }) {
  const token = process.env.WHATSAPP_TOKEN || '';
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  const digits = String(to || '').replace(/\D/g, '');
  if (process.env.WHATSAPP_SKIP_SEND === '1' || !token || !phoneId || !digits) {
    return { sent: false, reason: 'not_configured' };
  }
  const version = process.env.WHATSAPP_GRAPH_VERSION || 'v21.0';
  const icons = {
    service_website: '🌐',
    service_app: '📱',
    service_crm: '🏢',
    service_marketing: '📈',
  };
  const rows = (options || []).slice(0, 10).map((option) => ({
    id: String(option.id).slice(0, 200),
    title: `${icons[option.id] || ''} ${option.title}`.trim().slice(0, 24),
    description: String(option.requirement || option.title).slice(0, 72),
  }));
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: digits,
      type: 'interactive',
      interactive: {
        type: 'list',
        body: { text: String(body || '').slice(0, 1024) },
        action: {
          button: 'Choose service',
          sections: [{ title: 'Services', rows }],
        },
      },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message || `WhatsApp API ${response.status}`;
    console.error('[WhatsAppAutomation] list send failed', message);
    return { sent: false, reason: message };
  }
  return { sent: true, id: payload?.messages?.[0]?.id || '' };
}
