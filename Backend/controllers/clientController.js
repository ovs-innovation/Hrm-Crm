import Client from '../models/Client.js';
import { triggerWorkflow } from '../services/automation.service.js';
import { sendEmail, leadWelcomeEmailHtml, leadInternalEmailHtml } from '../utils/emailService.js';

export const createClient = async (req, res) => {
  try {
    const { name, company, email, phone, status, notes, address } = req.body;
    
    const clientExists = await Client.findOne({ email });
    if (clientExists) {
      return res.status(400).json({ message: 'Client with this email already exists' });
    }

    const client = await Client.create({
      name,
      company,
      email,
      phone,
      status,
      notes,
      address
    });

    // Trigger workflows for LeadCreated trigger type
    if (client.status === 'Lead') {
      triggerWorkflow('LeadCreated', client).catch(err => console.error('Workflow trigger failure:', err));
      const inbox = process.env.LEAD_NOTIFY_EMAIL || process.env.SMTP_USER;
      if (client.email) {
        sendEmail({
          to: client.email,
          subject: 'Welcome — we received your details',
          html: leadWelcomeEmailHtml({
            name: client.name,
            businessName: client.company,
          }),
        }).catch((err) => console.warn('[Leads] Welcome email failed:', err?.message));
      }
      if (inbox && inbox.toLowerCase() !== String(client.email || '').toLowerCase()) {
        sendEmail({
          to: inbox,
          subject: `New lead: ${client.company || client.name || client.email}`,
          html: leadInternalEmailHtml({
            name: client.name,
            businessName: client.company,
            email: client.email,
            phone: client.phone,
          }),
        }).catch((err) => console.warn('[Leads] Internal lead email failed:', err?.message));
      }
    }

    res.status(201).json(client);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getClients = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    const clients = await Client.find(filter).sort({ createdAt: -1 });
    res.json(clients);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updateClient = async (req, res) => {
  try {
    const { id } = req.params;
    
    const client = await Client.findById(id);
    if (!client) {
      return res.status(404).json({ message: 'Client not found' });
    }

    Object.assign(client, req.body);
    const updatedClient = await client.save();
    
    res.json(updatedClient);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteClient = async (req, res) => {
  try {
    const { id } = req.params;
    const client = await Client.findById(id);
    
    if (!client) {
      return res.status(404).json({ message: 'Client not found' });
    }

    await client.deleteOne();
    res.json({ message: 'Client removed' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
