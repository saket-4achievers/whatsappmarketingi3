const express = require('express');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const socketIO = require('socket.io');
const http = require('http');
const multer = require('multer');
const csv = require('csv-parser');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
require('dotenv').config();

// Import Supabase service
const supabaseService = require('./supabaseService');

// Storage for scheduled jobs
let scheduledJobs = new Map();

// Test Supabase connection on startup
(async () => {
    const isConnected = await supabaseService.testConnection();
    if (!isConnected) {
        console.log('\n⚠️  Supabase is not connected. Please:');
        console.log('   1. Check your .env file has correct credentials');
        console.log('   2. Run supabase-schema.sql in your Supabase SQL Editor');
        console.log('   3. Verify your Supabase project is active\n');
    }
})();

const app = express();
const server = http.createServer(app);
const io = socketIO(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: (req, file, cb) => {
        // Accept CSV and images
        if (file.mimetype.startsWith('image/') || file.mimetype === 'text/csv') {
            cb(null, true);
        } else {
            cb(new Error('Invalid file type. Only images and CSV files are allowed.'));
        }
    }
});

// WhatsApp Client
let client;
let isClientReady = false;
let qrCodeData = null;

// Initialize WhatsApp Client
function initializeWhatsAppClient() {
    client = new Client({
        authStrategy: new LocalAuth({
            dataPath: '.wwebjs_auth'
        }),
        puppeteer: {
            headless: true,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-accelerated-2d-canvas',
                '--no-first-run',
                '--no-zygote',
                '--single-process',
                '--disable-gpu',
                '--disable-extensions',
                '--disable-background-networking',
                '--disable-default-apps',
                '--disable-sync',
                '--disable-translate',
                '--hide-scrollbars',
                '--metrics-recording-only',
                '--mute-audio',
                '--no-first-run',
                '--safebrowsing-disable-auto-update',
                '--ignore-certificate-errors',
                '--ignore-ssl-errors',
                '--ignore-certificate-errors-spki-list',
                '--disable-features=TranslateUI,BlinkGenPropertyTrees'
            ],
            timeout: 60000
        },
        webVersionCache: {
            type: 'remote',
            remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2412.54.html',
        }
    });

    // QR Code Generation
    client.on('qr', async (qr) => {
        console.log('QR Code received, generating...');
        try {
            qrCodeData = await qrcode.toDataURL(qr, {
                width: 256,
                margin: 2,
                color: {
                    dark: '#000000',
                    light: '#FFFFFF'
                }
            });
            io.emit('qr', qrCodeData);
            io.emit('status', { message: 'QR Code ready. Scan with WhatsApp.', status: 'qr_generated' });
            console.log('QR Code generated successfully');
        } catch (error) {
            console.error('QR Code generation error:', error);
        }
    });

    // Client Ready
    client.on('ready', () => {
        console.log('WhatsApp Client is ready!');
        isClientReady = true;
        qrCodeData = null;
        io.emit('ready', { message: 'WhatsApp connected successfully!' });
        io.emit('status', { message: 'Connected to WhatsApp', status: 'ready' });
    });

    // Authentication
    client.on('authenticated', () => {
        console.log('Client authenticated');
        io.emit('status', { message: 'Authenticated successfully', status: 'authenticated' });
    });

    // Authentication Failure
    client.on('auth_failure', (msg) => {
        console.error('Authentication failed:', msg);
        io.emit('status', { message: 'Authentication failed', status: 'auth_failure' });
    });

    // Disconnected
    client.on('disconnected', (reason) => {
        console.log('Client disconnected:', reason);
        isClientReady = false;
        io.emit('status', { message: 'Disconnected from WhatsApp', status: 'disconnected' });
    });

    // Loading Screen
    client.on('loading_screen', (percent, message) => {
        console.log('Loading:', percent, message);
        io.emit('loading', { percent, message });
    });

    // Initialize client
    console.log('Starting WhatsApp client initialization...');
    io.emit('status', { message: 'Starting browser...', status: 'initializing' });
    
    client.initialize().catch(err => {
        console.error('Failed to initialize client:', err);
        io.emit('status', { message: 'Initialization failed. Please refresh.', status: 'error' });
    });
}

// Initialize on startup
initializeWhatsAppClient();

// Socket.IO Connection
io.on('connection', (socket) => {
    console.log('Client connected to socket');
    
    // Send current status
    if (qrCodeData) {
        socket.emit('qr', qrCodeData);
        socket.emit('status', { message: 'Scan QR code with WhatsApp', status: 'qr_generated' });
    } else if (isClientReady) {
        socket.emit('ready', { message: 'WhatsApp connected successfully!' });
        socket.emit('status', { message: 'Connected to WhatsApp', status: 'ready' });
    } else {
        socket.emit('status', { message: 'Initializing WhatsApp client...', status: 'initializing' });
    }

    socket.on('disconnect', () => {
        console.log('Client disconnected from socket');
    });
});

// Routes

// Get Client Status
app.get('/api/status', (req, res) => {
    res.json({
        ready: isClientReady,
        hasQR: qrCodeData !== null
    });
});

// Logout
app.post('/api/logout', async (req, res) => {
    try {
        if (client) {
            await client.logout();
            isClientReady = false;
            qrCodeData = null;
            
            // Reinitialize client
            setTimeout(() => {
                initializeWhatsAppClient();
            }, 2000);
            
            res.json({ success: true, message: 'Logged out successfully' });
        } else {
            res.status(400).json({ success: false, message: 'No active session' });
        }
    } catch (error) {
        console.error('Logout error:', error);
        res.status(500).json({ success: false, message: 'Error during logout', error: error.message });
    }
});

// Send Single Message
app.post('/api/send-message', async (req, res) => {
    try {
        if (!isClientReady) {
            return res.status(400).json({ success: false, message: 'WhatsApp client is not ready' });
        }

        const { number, message } = req.body;
        
        if (!number || !message) {
            return res.status(400).json({ success: false, message: 'Number and message are required' });
        }

        // Format number (remove spaces, dashes, etc.)
        let formattedNumber = number.replace(/[^0-9]/g, '');
        
        // Add country code if not present (assuming international format)
        if (!formattedNumber.includes('@c.us')) {
            formattedNumber = formattedNumber + '@c.us';
        }

        await client.sendMessage(formattedNumber, message);
        
        res.json({ success: true, message: 'Message sent successfully' });
    } catch (error) {
        console.error('Send message error:', error);
        res.status(500).json({ success: false, message: 'Error sending message', error: error.message });
    }
});

// Parse CSV and return contacts
app.post('/api/parse-csv', upload.single('csvfile'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: 'No file uploaded' });
        }

        const results = [];
        const filePath = req.file.path;

        // Read CSV file
        fs.createReadStream(filePath)
            .pipe(csv())
            .on('data', (data) => results.push(data))
            .on('end', () => {
                console.log('CSV parsed, first row:', results[0]); // Debug log
                console.log('Available columns:', Object.keys(results[0] || {}));
                
                const contacts = results.map((row, index) => {
                    // Get all possible column names
                    const columns = Object.keys(row);
                    
                    // Find name column (first column or one with 'name' in it)
                    let name = '';
                    const nameColumn = columns.find(col => 
                        col.toLowerCase().includes('name') || 
                        col.toLowerCase().includes('contact')
                    ) || columns[0];
                    name = row[nameColumn] || '';
                    
                    // Find phone column (second column or one with 'phone'/'number'/'mobile' in it)
                    let phoneNumber = '';
                    const phoneColumn = columns.find(col => 
                        col.toLowerCase().includes('phone') || 
                        col.toLowerCase().includes('number') || 
                        col.toLowerCase().includes('mobile') ||
                        col.toLowerCase().includes('whatsapp')
                    ) || columns[1];
                    phoneNumber = row[phoneColumn] || '';
                    
                    // Clean phone number - remove all spaces and special characters except numbers
                    if (phoneNumber) {
                        phoneNumber = phoneNumber.toString().replace(/[^0-9]/g, '').trim();
                    }

                    console.log(`Row ${index + 1}: name="${name}", phone="${phoneNumber}"`); // Debug log

                    return {
                        id: index + 1,
                        name: name || `Contact ${index + 1}`,
                        phone: phoneNumber || '',
                        originalData: row
                    };
                });

                // Keep file for later use
                res.json({
                    success: true,
                    contacts: contacts,
                    filePath: req.file.filename
                });
            })
            .on('error', (error) => {
                console.error('CSV parsing error:', error);
                if (fs.existsSync(filePath)) {
                    fs.unlinkSync(filePath);
                }
                res.status(500).json({ 
                    success: false, 
                    message: 'Error parsing CSV file', 
                    error: error.message 
                });
            });
    } catch (error) {
        console.error('Parse CSV error:', error);
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ success: false, message: 'Error parsing CSV file', error: error.message });
    }
});

// Send bulk messages with custom template and optional image
app.post('/api/send-bulk', upload.single('image'), async (req, res) => {
    try {
        const { contactsJson, messageTemplate, filePath, delay, caption, scheduleDate, scheduleTime } = req.body;
        const contacts = JSON.parse(contactsJson || '[]');
        const messageDelay = parseInt(delay) || 2000; // Default 2 seconds

        if (!contacts || !Array.isArray(contacts) || contacts.length === 0) {
            return res.status(400).json({ success: false, message: 'No contacts provided' });
        }

        if (!messageTemplate || messageTemplate.trim() === '') {
            return res.status(400).json({ success: false, message: 'Message template is required' });
        }

        // If scheduled, handle differently
        if (scheduleDate && scheduleTime) {
            const scheduledDateTime = new Date(`${scheduleDate}T${scheduleTime}`);
            const now = new Date();
            
            if (scheduledDateTime <= now) {
                return res.status(400).json({ success: false, message: 'Scheduled time must be in the future' });
            }
            
            const scheduledId = Date.now().toString();
            const scheduledMessage = {
                id: scheduledId,
                contacts: contacts,
                messageTemplate,
                scheduledTime: scheduledDateTime.toISOString(),
                delay: messageDelay,
                status: 'pending',
                createdAt: new Date().toISOString(),
                hasImage: !!req.file,
                imagePath: req.file ? req.file.path : null
            };
            
            saveScheduledMessage(scheduledMessage);
            
            const delayMs = scheduledDateTime.getTime() - now.getTime();
            
            const timeoutId = setTimeout(async () => {
                console.log(`Executing scheduled job ${scheduledId}`);
                await executeScheduledJob(scheduledMessage);
            }, delayMs);
            
            scheduledJobs.set(scheduledId, timeoutId);
            
            return res.json({ 
                success: true, 
                message: 'Messages scheduled successfully',
                scheduledId,
                scheduledTime: scheduledDateTime.toISOString(),
                recipientCount: contacts.filter(c => c.selected !== false).length
            });
        }

        // Regular immediate sending
        if (!isClientReady) {
            return res.status(400).json({ success: false, message: 'WhatsApp client is not ready' });
        }

        // Prepare image media if uploaded
        let media = null;
        if (req.file) {
            media = MessageMedia.fromFilePath(req.file.path);
        }

        const sendResults = [];
        let successCount = 0;
        let failCount = 0;

        // Process each contact
        for (let i = 0; i < contacts.length; i++) {
            const contact = contacts[i];
            
            // Skip if contact is not selected
            if (contact.selected === false) {
                continue;
            }
            
            if (!contact.phone) {
                const result = {
                    row: i + 1,
                    status: 'failed',
                    error: 'Missing phone number',
                    name: contact.name,
                    phone: ''
                };
                sendResults.push(result);
                failCount++;
                
                // Save to history
                saveHistory({
                    id: Date.now().toString(),
                    date: new Date().toISOString(),
                    contact: contact.name,
                    phone: '',
                    message: messageTemplate,
                    status: 'failed'
                });
                continue;
            }

            // Replace {{name}} placeholder with actual name
            let personalizedMessage = messageTemplate.replace(/\{\{name\}\}/gi, contact.name);

            // Format phone number
            let formattedNumber = contact.phone.toString().replace(/[^0-9]/g, '');
            if (!formattedNumber.includes('@c.us')) {
                formattedNumber = formattedNumber + '@c.us';
            }

            try {
                // Send message with or without image
                if (media) {
                    await client.sendMessage(formattedNumber, media, { 
                        caption: personalizedMessage 
                    });
                } else {
                    await client.sendMessage(formattedNumber, personalizedMessage);
                }
                
                const result = {
                    row: contact.id,
                    status: 'success',
                    name: contact.name,
                    phone: contact.phone,
                    message: personalizedMessage
                };
                sendResults.push(result);
                successCount++;

                // Save to history
                saveHistory({
                    id: Date.now().toString(),
                    date: new Date().toISOString(),
                    contact: contact.name,
                    phone: contact.phone,
                    message: personalizedMessage,
                    status: 'success'
                });

                // Emit progress to connected clients
                io.emit('bulk_progress', {
                    current: successCount + failCount,
                    total: contacts.filter(c => c.selected !== false).length,
                    success: successCount,
                    failed: failCount,
                    currentContact: contact.name
                });

                // Add custom delay between messages to avoid spam detection
                await new Promise(resolve => setTimeout(resolve, messageDelay));
            } catch (error) {
                console.error(`Error sending to ${contact.phone}:`, error);
                const result = {
                    row: contact.id,
                    status: 'failed',
                    name: contact.name,
                    phone: contact.phone,
                    error: error.message
                };
                sendResults.push(result);
                failCount++;

                // Save to history
                saveHistory({
                    id: Date.now().toString(),
                    date: new Date().toISOString(),
                    contact: contact.name,
                    phone: contact.phone,
                    message: personalizedMessage,
                    status: 'failed'
                });
            }
        }

        // Clean up uploaded files
        if (filePath) {
            const csvPath = path.join('uploads', filePath);
            if (fs.existsSync(csvPath)) {
                fs.unlinkSync(csvPath);
            }
        }
        
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }

        res.json({
            success: true,
            message: 'Bulk messaging completed',
            results: {
                total: contacts.filter(c => c.selected !== false).length,
                success: successCount,
                failed: failCount,
                details: sendResults
            }
        });
    } catch (error) {
        console.error('Bulk send error:', error);
        // Clean up on error
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ success: false, message: 'Error processing bulk messages', error: error.message });
    }
});

// Helper function to execute scheduled jobs
async function executeScheduledJob(scheduledMessage) {
    const contactsList = scheduledMessage.contacts.filter(c => c.selected !== false);
    
    let media = null;
    if (scheduledMessage.hasImage && scheduledMessage.imagePath && fs.existsSync(scheduledMessage.imagePath)) {
        media = MessageMedia.fromFilePath(scheduledMessage.imagePath);
    }
    
    for (const contact of contactsList) {
        try {
            if (!contact.phone) continue;
            
            const personalizedMessage = scheduledMessage.messageTemplate.replace(/\{\{name\}\}/gi, contact.name);
            let formattedNumber = contact.phone.toString().replace(/[^0-9]/g, '');
            if (!formattedNumber.includes('@c.us')) {
                formattedNumber = formattedNumber + '@c.us';
            }
            
            if (media) {
                await client.sendMessage(formattedNumber, media, { caption: personalizedMessage });
            } else {
                await client.sendMessage(formattedNumber, personalizedMessage);
            }
            
            // Save to history
            saveHistory({
                id: Date.now().toString(),
                date: new Date().toISOString(),
                contact: contact.name,
                phone: contact.phone,
                message: personalizedMessage,
                status: 'success'
            });
            
            // Delay between messages
            await new Promise(resolve => setTimeout(resolve, scheduledMessage.delay));
        } catch (error) {
            console.error(`Error sending scheduled message to ${contact.phone}:`, error);
            
            // Save failed attempt to history
            saveHistory({
                id: Date.now().toString(),
                date: new Date().toISOString(),
                contact: contact.name,
                phone: contact.phone,
                message: scheduledMessage.messageTemplate,
                status: 'failed'
            });
        }
    }
    
    // Clean up image file if it exists
    if (scheduledMessage.imagePath && fs.existsSync(scheduledMessage.imagePath)) {
        fs.unlinkSync(scheduledMessage.imagePath);
    }
    
    // Remove from scheduled messages
    removeScheduledMessage(scheduledMessage.id);
    scheduledJobs.delete(scheduledMessage.id);
    
    // Notify clients
    io.emit('scheduled_completed', { id: scheduledMessage.id });
}

// Get WhatsApp Info
app.get('/api/info', async (req, res) => {
    try {
        if (!isClientReady) {
            return res.status(400).json({ success: false, message: 'WhatsApp client is not ready' });
        }

        const info = await client.info;
        res.json({ success: true, info });
    } catch (error) {
        console.error('Get info error:', error);
        res.status(500).json({ success: false, message: 'Error getting WhatsApp info', error: error.message });
    }
});

// Helper Functions for Data Storage (using Supabase)
async function saveHistory(historyEntry) {
    const result = await supabaseService.saveMessageHistory(historyEntry);
    if (!result.success) {
        console.error('Error saving history:', result.error);
    }
    return result.success;
}

async function getHistory(filters = {}) {
    const result = await supabaseService.getMessageHistory(filters);
    if (!result.success) {
        console.error('Error getting history:', result.error);
        return [];
    }
    return result.history;
}

async function saveScheduledMessage(scheduled) {
    const result = await supabaseService.saveScheduledMessage(scheduled);
    if (!result.success) {
        console.error('Error saving scheduled message:', result.error);
    }
    return result.success;
}

async function getScheduledMessages() {
    const result = await supabaseService.getScheduledMessages();
    if (!result.success) {
        console.error('Error getting scheduled messages:', result.error);
        return [];
    }
    return result.scheduled;
}

async function removeScheduledMessage(id) {
    const result = await supabaseService.deleteScheduledMessage(id);
    if (!result.success) {
        console.error('Error removing scheduled message:', result.error);
    }
    return result.success;
}

// Message History API Endpoints
app.get('/api/history', async (req, res) => {
    try {
        const filters = {
            status: req.query.status,
            dateFrom: req.query.dateFrom,
            dateTo: req.query.dateTo,
            search: req.query.search
        };
        
        const history = await getHistory(filters);
        res.json({ success: true, history });
    } catch (error) {
        console.error('Get history error:', error);
        res.status(500).json({ success: false, message: 'Error fetching history', error: error.message });
    }
});

app.post('/api/history', async (req, res) => {
    try {
        const { contact, phone, message, status } = req.body;
        
        const historyEntry = {
            id: Date.now().toString(),
            date: new Date().toISOString(),
            contact: contact || 'Unknown',
            phone: phone || '',
            message: message || '',
            status: status || 'unknown'
        };
        
        await saveHistory(historyEntry);
        res.json({ success: true, message: 'History entry saved' });
    } catch (error) {
        console.error('Save history error:', error);
        res.status(500).json({ success: false, message: 'Error saving history', error: error.message });
    }
});

app.delete('/api/history', async (req, res) => {
    try {
        const result = await supabaseService.clearMessageHistory();
        if (result.success) {
            res.json({ success: true, message: 'History cleared' });
        } else {
            res.status(500).json({ success: false, message: 'Error clearing history', error: result.error });
        }
    } catch (error) {
        console.error('Clear history error:', error);
        res.status(500).json({ success: false, message: 'Error clearing history', error: error.message });
    }
});

// Scheduled Messages API Endpoints
app.get('/api/scheduled', async (req, res) => {
    try {
        const scheduled = await getScheduledMessages();
        res.json({ success: true, scheduled });
    } catch (error) {
        console.error('Get scheduled error:', error);
        res.status(500).json({ success: false, message: 'Error fetching scheduled messages', error: error.message });
    }
});

app.post('/api/schedule', async (req, res) => {
    try {
        const { contacts, messageTemplate, scheduleDate, scheduleTime, delay } = req.body;
        
        if (!contacts || !messageTemplate || !scheduleDate || !scheduleTime) {
            return res.status(400).json({ success: false, message: 'Missing required fields' });
        }
        
        // Combine date and time
        const scheduledDateTime = new Date(`${scheduleDate}T${scheduleTime}`);
        const now = new Date();
        
        if (scheduledDateTime <= now) {
            return res.status(400).json({ success: false, message: 'Scheduled time must be in the future' });
        }
        
        const scheduledId = Date.now().toString();
        const scheduledMessage = {
            id: scheduledId,
            contacts: JSON.parse(contacts),
            messageTemplate,
            scheduledTime: scheduledDateTime.toISOString(),
            delay: delay || 2000,
            status: 'pending',
            createdAt: new Date().toISOString()
        };
        
        // Save to file
        saveScheduledMessage(scheduledMessage);
        
        // Calculate delay until scheduled time
        const delayMs = scheduledDateTime.getTime() - now.getTime();
        
        // Schedule the job
        const timeoutId = setTimeout(async () => {
            console.log(`Executing scheduled job ${scheduledId}`);
            
            // Process contacts
            const contactsList = scheduledMessage.contacts.filter(c => c.selected !== false);
            
            for (const contact of contactsList) {
                try {
                    if (!contact.phone) continue;
                    
                    const personalizedMessage = scheduledMessage.messageTemplate.replace(/\{\{name\}\}/gi, contact.name);
                    let formattedNumber = contact.phone.toString().replace(/[^0-9]/g, '');
                    if (!formattedNumber.includes('@c.us')) {
                        formattedNumber = formattedNumber + '@c.us';
                    }
                    
                    await client.sendMessage(formattedNumber, personalizedMessage);
                    
                    // Save to history
                    saveHistory({
                        id: Date.now().toString(),
                        date: new Date().toISOString(),
                        contact: contact.name,
                        phone: contact.phone,
                        message: personalizedMessage,
                        status: 'success'
                    });
                    
                    // Delay between messages
                    await new Promise(resolve => setTimeout(resolve, scheduledMessage.delay));
                } catch (error) {
                    console.error(`Error sending scheduled message to ${contact.phone}:`, error);
                    
                    // Save failed attempt to history
                    saveHistory({
                        id: Date.now().toString(),
                        date: new Date().toISOString(),
                        contact: contact.name,
                        phone: contact.phone,
                        message: scheduledMessage.messageTemplate,
                        status: 'failed'
                    });
                }
            }
            
            // Remove from scheduled messages
            removeScheduledMessage(scheduledId);
            scheduledJobs.delete(scheduledId);
            
            // Notify clients
            io.emit('scheduled_completed', { id: scheduledId });
        }, delayMs);
        
        // Store the timeout ID
        scheduledJobs.set(scheduledId, timeoutId);
        
        res.json({ 
            success: true, 
            message: 'Message scheduled successfully',
            scheduledId,
            scheduledTime: scheduledDateTime.toISOString()
        });
    } catch (error) {
        console.error('Schedule error:', error);
        res.status(500).json({ success: false, message: 'Error scheduling message', error: error.message });
    }
});

app.delete('/api/scheduled/:id', (req, res) => {
    try {
        const { id } = req.params;
        
        // Cancel the timeout if it exists
        if (scheduledJobs.has(id)) {
            clearTimeout(scheduledJobs.get(id));
            scheduledJobs.delete(id);
        }
        
        // Remove from file
        removeScheduledMessage(id);
        
        res.json({ success: true, message: 'Scheduled message cancelled' });
    } catch (error) {
        console.error('Cancel scheduled error:', error);
        res.status(500).json({ success: false, message: 'Error cancelling scheduled message', error: error.message });
    }
});

// Statistics API
app.get('/api/statistics', async (req, res) => {
    try {
        const statsResult = await supabaseService.getMessageStatistics();
        const scheduled = await getScheduledMessages();
        
        if (!statsResult.success) {
            return res.status(500).json({ 
                success: false, 
                message: 'Error fetching statistics', 
                error: statsResult.error 
            });
        }
        
        res.json({
            success: true,
            stats: {
                ...statsResult.stats,
                scheduledCount: scheduled.length
            }
        });
    } catch (error) {
        console.error('Statistics error:', error);
        res.status(500).json({ success: false, message: 'Error fetching statistics', error: error.message });
    }
});

// Start Server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    console.log(`Open http://localhost:${PORT} in your browser`);
});

