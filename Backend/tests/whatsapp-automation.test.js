import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { contextStorage } from '../middlewares/contextMiddleware.js';
import { ensureDefaults, processInboundMessage } from '../whatsapp/services/automationService.js';
import WhatsappSettings from '../whatsapp/models/WhatsappSettings.js';
import WhatsappLead from '../whatsapp/models/WhatsappLead.js';
import WhatsappMessage from '../whatsapp/models/WhatsappMessage.js';
import WhatsappSession from '../whatsapp/models/WhatsappSession.js';
import { readInboundText } from '../whatsapp/services/inboundText.js';
import { verifyWebhook } from '../whatsapp/controllers/webhookController.js';

let mongo;

function asTenant(fn) {
  return contextStorage.run({ tenantId: new mongoose.Types.ObjectId(), user: 'test', skipTenantScope: false }, fn);
}

describe('WhatsApp lead automation', () => {
  before(async () => {
    process.env.WHATSAPP_SKIP_DELAY = '1';
    process.env.WHATSAPP_SKIP_SEND = '1';
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongo) await mongo.stop();
  });

  it('answers the checklist: keyword, menu, flow, resume, hours, one lead, history, duplicates', async () => {
    await asTenant(async () => {
      const { settings } = await ensureDefaults();
      settings.enabled = true;
      await settings.save();

      const keyword = await processInboundMessage({ phone: '919800000001', text: 'website', externalMessageId: 'kw-1', name: 'Ada' });
      assert.equal(keyword.stepKey, 'keyword');
      const keywordReply = await WhatsappMessage.findOne({ phone: '+919800000001', direction: 'outbound' });
      assert.match(keywordReply.body, /Website Type/);

      const hello = await processInboundMessage({ phone: '919800000002', text: 'hello', externalMessageId: 'h-1', name: 'Bea' });
      assert.equal(hello.stepKey, 'menu');
      const menu = await WhatsappMessage.findOne({ phone: '+919800000002', direction: 'outbound' });
      assert.match(menu.body, /Digital Marketing/);

      const choice = await processInboundMessage({ phone: '919800000002', text: 'Website', externalMessageId: 'h-2' });
      assert.equal(choice.stepKey, 'business');
      const asked = await WhatsappMessage.findOne({ phone: '+919800000002', stepKey: 'business' });
      assert.match(asked.body, /business name/i);

      const named = await processInboundMessage({ phone: '919800000002', text: 'ABC Pvt Ltd', externalMessageId: 'h-3' });
      assert.equal(named.stepKey, 'requirement');
      const lead = await WhatsappLead.findOne({ phone: '+919800000002' });
      assert.equal(lead.business, 'ABC Pvt Ltd');
      assert.equal(lead.requirement, 'Website');
      assert.equal(lead.source, 'WhatsApp');
      assert.equal(lead.status, 'New');

      const again = await processInboundMessage({ phone: '919800000002', text: 'A brochure site', externalMessageId: 'h-4' });
      assert.equal(again.stepKey, 'budget');
      assert.equal(again.leadId, String(lead._id));
      const session = await WhatsappSession.findOne({ phone: '+919800000002' });
      assert.equal(session.phase, 'collecting');
      assert.equal(session.currentStep, 2);
      const leads = await WhatsappLead.countDocuments({ phone: '+919800000002' });
      assert.equal(leads, 1);
      const updated = await WhatsappLead.findById(lead._id);
      assert.equal(updated.requirement, 'A brochure site');

      const inbound = await WhatsappMessage.countDocuments({ phone: '+919800000002', direction: 'inbound' });
      const outbound = await WhatsappMessage.countDocuments({ phone: '+919800000002', direction: 'outbound' });
      assert.equal(inbound, 4);
      assert.equal(outbound, 4);

      const dup = await processInboundMessage({ phone: '919800000002', text: 'A brochure site', externalMessageId: 'h-4' });
      assert.equal(dup.skipped, true);
      assert.equal(dup.reason, 'duplicate');
      assert.equal(await WhatsappMessage.countDocuments({ phone: '+919800000002' }), 8);

      const hours = await WhatsappSettings.findOne({ singleton: 'default' });
      hours.businessHours = { enabled: true, timezone: 'Asia/Kolkata', start: '10:00', end: '19:00', days: [(new Date().getDay() + 1) % 7] };
      hours.outsideHoursMessage = 'We are closed right now.';
      await hours.save();

      const closed = await processInboundMessage({ phone: '919800000003', text: 'website', externalMessageId: 'c-1' });
      assert.equal(closed.reason, 'outside_hours');
      const closedReply = await WhatsappMessage.findOne({ phone: '+919800000003', direction: 'outbound' });
      assert.equal(closedReply.body, 'We are closed right now.');
      const closedSession = await WhatsappSession.findOne({ phone: '+919800000003' });
      assert.equal(closedSession.phase, 'idle');
      assert.equal(await WhatsappLead.countDocuments({ phone: '+919800000003' }), 1);

      const tap = readInboundText({
        type: 'interactive',
        interactive: { list_reply: { id: 'service_app', title: 'Mobile App' } },
      });
      assert.equal(tap.selectionId, 'service_app');
      hours.businessHours.enabled = false;
      await hours.save();
      const tapped = await processInboundMessage({
        phone: '919800000004',
        text: tap.text,
        selectionId: tap.selectionId,
        externalMessageId: 'b-1',
      });
      assert.equal(tapped.stepKey, 'business');
      const appLead = await WhatsappLead.findOne({ phone: '+919800000004' });
      assert.equal(appLead.requirement, 'Mobile App');
    });
  });

  it('verifies the Meta subscription handshake', () => {
    process.env.WHATSAPP_VERIFY_TOKEN = 'verify-token';
    let body = null;
    let code = 0;
    const res = {
      status(value) { code = value; return this; },
      send(value) { body = value; },
      sendStatus(value) { code = value; },
    };
    verifyWebhook({ query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'verify-token', 'hub.challenge': '99' } }, res);
    assert.equal(code, 200);
    assert.equal(body, '99');
  });
});
