let eventSource;

// Load configuration from server
async function loadConfiguration() {
    try {
        const response = await fetch('/config');
        const config = await response.json();

        document.getElementById('knxIp').textContent = `${config.knxIp}:${config.knxPort}`;
        document.getElementById('controlGA').textContent = config.lightControlGA;
        document.getElementById('statusGA').textContent = config.lightStatusGA;

        console.log('✅ Configuration loaded:', config);
    } catch (error) {
        console.error('❌ Error loading configuration:', error);
        document.getElementById('knxIp').textContent = 'Error loading';
        document.getElementById('controlGA').textContent = 'Error loading';
        document.getElementById('statusGA').textContent = 'Error loading';
    }
}

function showMessage(text, type) {
    const messageEl = document.getElementById('message');
    messageEl.textContent = text;
    messageEl.className = 'message show ' + type;
    setTimeout(() => {
        messageEl.classList.remove('show');
    }, 3000);
}

function showStatus(status, isAutoUpdate = false) {
    const statusEl = document.getElementById('statusDisplay');
    const timestamp = new Date().toLocaleTimeString();

    console.log('🖥️ showStatus called:', {
        status,
        isAutoUpdate,
        timestamp
    });

    if (status === 'ON') {
        statusEl.textContent = `💡 Light is ON ${isAutoUpdate ? '(Auto-updated at ' + timestamp + ')' : ''}`;
        statusEl.className = 'status-display show status-on';
        console.log('✅ Display updated to ON');
    } else if (status === 'OFF') {
        statusEl.textContent = `💡 Light is OFF ${isAutoUpdate ? '(Auto-updated at ' + timestamp + ')' : ''}`;
        statusEl.className = 'status-display show status-off';
        console.log('✅ Display updated to OFF');
    } else {
        statusEl.textContent = status;
        statusEl.className = 'status-display show status-error';
        console.log('⚠️ Display updated to error state:', status);
    }
}

// Initialize Server-Sent Events connection for real-time updates
function initializeSSE() {
    eventSource = new EventSource('/events');

    eventSource.onmessage = function(event) {
        console.log('📥 SSE message received:', event.data);
        try {
            const data = JSON.parse(event.data);
            console.log('📊 Parsed data:', data);

            if (data.type === 'connected') {
                console.log('✅ Connected to KNX status updates');
                showMessage('Connected to real-time updates', 'success');
            } else if (data.type === 'error') {
                console.log('❌ Error from server:', data.message);
                showMessage(data.message, 'error');
            } else if (data.status) {
                // Automatically update status display
                console.log('🔄 Updating status to:', data.status);
                showStatus(data.status, true);
                console.log('✅ Status auto-updated:', data.status);
            } else {
                console.log('⚠️ Unknown message format:', data);
            }
        } catch (error) {
            console.error('❌ Error parsing SSE data:', error, 'Raw data:', event.data);
        }
    };

    eventSource.onerror = function(error) {
        console.error('SSE connection error:', error);
        showMessage('Real-time connection lost. Reconnecting...', 'error');

        // Attempt to reconnect after a delay
        setTimeout(() => {
            if (eventSource.readyState === EventSource.CLOSED) {
                initializeSSE();
            }
        }, 5000);
    };

    eventSource.onopen = function() {
        console.log('SSE connection opened');
    };
}

async function turnLightOn() {
    try {
        const response = await fetch('/light/on', {
            method: 'POST'
        });
        const data = await response.json();

        if (data.success) {
            showMessage('Light turned ON successfully!', 'success');
        } else {
            showMessage('Error: ' + data.error, 'error');
        }
    } catch (error) {
        showMessage('Connection error: ' + error.message, 'error');
    }
}

async function turnLightOff() {
    try {
        const response = await fetch('/light/off', {
            method: 'POST'
        });
        const data = await response.json();

        if (data.success) {
            showMessage('Light turned OFF successfully!', 'success');
        } else {
            showMessage('Error: ' + data.error, 'error');
        }
    } catch (error) {
        showMessage('Connection error: ' + error.message, 'error');
    }
}

async function readLightStatus() {
    try {
        const response = await fetch('/light/status');
        const data = await response.json();

        if (data.success) {
            showStatus(data.status, false);
            showMessage('Status read successfully!', 'success');
        } else {
            showMessage('Error: ' + data.error, 'error');
        }
    } catch (error) {
        showMessage('Connection error: ' + error.message, 'error');
    }
}

// Initialize SSE connection when page loads
window.addEventListener('DOMContentLoaded', function() {
    loadConfiguration();
    initializeSSE();
});

// Clean up SSE connection when page unloads
window.addEventListener('beforeunload', function() {
    if (eventSource) {
        eventSource.close();
    }
});