require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const KNXUltimate = require('knxultimate');

const app = express();

// Server Configuration
const PORT = process.env.PORT || 3000;

// KNX Configuration
const KNX_IP = process.env.KNX_IP || '192.168.0.10';
const KNX_PORT = parseInt(process.env.KNX_PORT) || 3671;
const LIGHT_CONTROL_GA = process.env.LIGHT_CONTROL_GA || '1/0/1';
const LIGHT_STATUS_GA = process.env.LIGHT_STATUS_GA || '1/0/2';

// KNX IP Secure Configuration (keyring file method only)
const KNX_SECURE_KEYRING_FILE = process.env.KNX_SECURE_KEYRING_FILE || null;
const KNX_SECURE_KEYRING_PASSWORD = process.env.KNX_SECURE_KEYRING_PASSWORD || null;
const isSecureEnabled = !!KNX_SECURE_KEYRING_FILE;

// Log configuration on startup
console.log('Configuration:');
console.log('  Server Port:', PORT);
console.log('  KNX Interface:', `${KNX_IP}:${KNX_PORT}`);
console.log('  Light Control GA:', LIGHT_CONTROL_GA);
console.log('  Light Status GA:', LIGHT_STATUS_GA);
console.log('  KNX Secure:', isSecureEnabled ? 'Enabled' : 'Disabled');
if (isSecureEnabled) {
    console.log('  Keyring File:', KNX_SECURE_KEYRING_FILE);
}
console.log('---');

// Store SSE clients for broadcasting updates
let sseClients = [];
let isConnected = false;

// Build KNX connection configuration
const connectionConfig = {
    ipAddr: KNX_IP,
    ipPort: KNX_PORT,
    hostProtocol: isSecureEnabled ? "TunnelTCP" : "TunnelUDP",
    suppress_ack_ldatareq: false,
    loglevel: "error",
    manualConnect: true,
    minimumDelay: 50
};

// Add KNX IP Secure configuration if keyring file is provided
if (isSecureEnabled) {
    const keyringPath = path.isAbsolute(KNX_SECURE_KEYRING_FILE) ?
        KNX_SECURE_KEYRING_FILE :
        path.join(__dirname, KNX_SECURE_KEYRING_FILE);

    // Verify keyring file exists
    if (!fs.existsSync(keyringPath)) {
        console.error('ERROR: Keyring file not found at:', keyringPath);
        process.exit(1);
    }

    connectionConfig.isSecureKNXEnabled = true;
    connectionConfig.secureTunnelConfig = {
        knxkeys_file_path: keyringPath,
        knxkeys_password: KNX_SECURE_KEYRING_PASSWORD || '',
        tunnelInterfaceIndividualAddress: '1.1.255' // Auto-select from keyring
    };

    console.log('✓ KNX IP Secure enabled with keyring file');
}

// Initialize KNX connection
const connection = new KNXUltimate.KNXClient(connectionConfig);

// Connection event handlers
connection.on('connected', function() {
    console.log('✓ Connected to KNX interface');
    isConnected = true;
    initializeDatapoints();
});

connection.on('disconnected', function() {
    console.log('✗ Disconnected from KNX interface');
    isConnected = false;
});

connection.on('error', function(error) {
    console.error('KNX Error:', error.message || error);
    isConnected = false;
});

// Helper function to decode APCI (Application Protocol Control Information)
function decodeAPCI(apci) {
    if (!apci) return 'Unknown';

    const apciType = (apci >> 6) & 0x03;

    switch (apciType) {
        case 0x00: // GroupValue_Read
            return 'GroupValue_Read';
        case 0x01: // GroupValue_Response
            return 'GroupValue_Response';
        case 0x02: // GroupValue_Write
            return 'GroupValue_Write';
        default:
            return `Unknown(0x${apci.toString(16)})`;
    }
}

// Helper function to decode DPT1 (boolean) value
function decodeDPT1(value) {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (Buffer.isBuffer(value)) return (value[0] & 0x01) === 1;
    return false;
}

// Helper function to format KNX value for display
function formatValue(value, groupAddress) {
    if (!value) return 'null';

    if (Buffer.isBuffer(value)) {
        const hex = value.toString('hex');

        // Try to decode based on buffer length
        if (value.length === 1) {
            // DPT1 (1 bit) or DPT5 (8 bit unsigned)
            const bit = (value[0] & 0x01);
            const byte = value[0];
            return `0x${hex} (bit: ${bit}, byte: ${byte})`;
        } else if (value.length === 2) {
            // DPT9 (2 byte float) or DPT5 (percentage)
            const word = value.readUInt16BE(0);
            return `0x${hex} (uint16: ${word})`;
        } else if (value.length === 4) {
            // DPT14 (4 byte float)
            const float = value.readFloatBE(0);
            return `0x${hex} (float: ${float.toFixed(2)})`;
        }

        return `0x${hex}`;
    }

    return String(value);
}

// Main event handler for KNX telegrams
connection.on('indication', function(datagram, echoed) {
    if (echoed) return; // Skip our own sent messages

    try {
        const cemi = datagram.cEMIMessage;
        if (!cemi) return;

        const src = cemi.srcAddress ? cemi.srcAddress.toString() : 'unknown';
        const dest = cemi.dstAddress ? cemi.dstAddress.toString() : 'unknown';
        const apci = cemi.npdu ? cemi.npdu._apci : null;

        // Extract value from NPDU
        let value = null;
        if (cemi.npdu && cemi.npdu._data !== undefined && cemi.npdu._data !== null) {
            value = cemi.npdu._data;
        } else if (cemi.npdu && typeof apci === 'number') {
            // For DPT1, value is in lower 6 bits of APCI
            value = Buffer.from([(apci & 0x3F)]);
        }

        // Decode event type
        const eventType = decodeAPCI(apci);
        const formattedValue = formatValue(value, dest);

        // Log all KNX events in human-readable format
        console.log('─────────────────────────────────────────');
        console.log(`📨 KNX Event: ${eventType}`);
        console.log(`   From: ${src}`);
        console.log(`   To: ${dest}`);
        console.log(`   Value: ${formattedValue}`);
        console.log('─────────────────────────────────────────');

        // Handle status updates for our light
        if (dest === LIGHT_STATUS_GA && value !== null) {
            const decodedValue = decodeDPT1(value);
            const status = decodedValue ? 'ON' : 'OFF';

            console.log(`✨ Light status update: ${status} (from ${src})`);

            // Broadcast to all connected web clients
            broadcastStatusUpdate({
                status: status,
                value: decodedValue,
                timestamp: new Date().toISOString()
            });

            console.log(`📡 Broadcasted to ${sseClients.length} client(s)`);
        }
    } catch (error) {
        console.error('Error processing KNX indication:', error);
    }
});

// Initialize after connection established
function initializeDatapoints() {
    console.log('Monitoring group addresses...');

    // Request initial status
    setTimeout(() => {
        try {
            connection.read(LIGHT_STATUS_GA);
            console.log('Initial status read requested');
        } catch (error) {
            console.error('Error reading initial status:', error);
        }
    }, 1000);
}

// Broadcast status updates to all SSE clients
function broadcastStatusUpdate(data) {
    sseClients.forEach(client => {
        try {
            client.write(`data: ${JSON.stringify(data)}\n\n`);
        } catch (error) {
            console.error('Error broadcasting to client:', error.message);
        }
    });
}

// Connect to KNX interface
connection.Connect();

// Graceful shutdown
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

function shutdown() {
    console.log('\nShutting down...');
    if (connection) connection.Disconnect();
    process.exit(0);
}

// Serve static files
app.use(express.static('.'));

// API: Get configuration
app.get('/config', (req, res) => {
    res.json({
        knxIp: KNX_IP,
        knxPort: KNX_PORT,
        lightControlGA: LIGHT_CONTROL_GA,
        lightStatusGA: LIGHT_STATUS_GA
    });
});

// API: Server-Sent Events for real-time status updates
app.get('/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');

    sseClients.push(res);
    console.log('🌐 Web client connected. Total clients:', sseClients.length);

    // Send connection confirmation
    res.write(`data: ${JSON.stringify({ type: 'connected', message: 'Connected to KNX status updates' })}\n\n`);

    // Request current status
    if (isConnected) {
        setTimeout(() => {
            try {
                connection.read(LIGHT_STATUS_GA);
            } catch (error) {
                res.write(`data: ${JSON.stringify({ type: 'error', message: 'Error reading status' })}\n\n`);
            }
        }, 500);
    } else {
        res.write(`data: ${JSON.stringify({ type: 'error', message: 'Not connected to KNX' })}\n\n`);
    }

    // Remove client on disconnect
    req.on('close', () => {
        sseClients = sseClients.filter(client => client !== res);
        console.log('🌐 Web client disconnected. Total clients:', sseClients.length);
    });
});

// API: Turn light ON
app.post('/light/on', (req, res) => {
    if (!isConnected) {
        return res.status(503).json({
            success: false,
            error: 'Not connected to KNX interface'
        });
    }

    try {
        connection.write(LIGHT_CONTROL_GA, 1, "DPT1.001");
        console.log('💡 Light ON command sent to', LIGHT_CONTROL_GA);
        res.json({
            success: true,
            message: 'Light turned ON'
        });
    } catch (error) {
        console.error('Error turning light ON:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// API: Turn light OFF
app.post('/light/off', (req, res) => {
    if (!isConnected) {
        return res.status(503).json({
            success: false,
            error: 'Not connected to KNX interface'
        });
    }

    try {
        connection.write(LIGHT_CONTROL_GA, 0, "DPT1.001");
        console.log('💡 Light OFF command sent to', LIGHT_CONTROL_GA);
        res.json({
            success: true,
            message: 'Light turned OFF'
        });
    } catch (error) {
        console.error('Error turning light OFF:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// API: Read light status
app.get('/light/status', (req, res) => {
    if (!isConnected) {
        return res.status(503).json({
            success: false,
            error: 'Not connected to KNX interface'
        });
    }

    try {
        connection.read(LIGHT_STATUS_GA);
        console.log('📖 Status read requested for', LIGHT_STATUS_GA);
        res.json({
            success: true,
            message: 'Status read request sent',
            note: 'Status will be updated via real-time events'
        });
    } catch (error) {
        console.error('Error reading status:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`\n✓ Server running at http://localhost:${PORT}`);
    console.log('Ready to control lights!\n');
});