# KNX Light Control Web Interface

> **⚠️ Proof of Concept Project**  
> This is a POC (Proof of Concept) application designed for testing and presentation purposes. It demonstrates KNX integration capabilities using Node.js and provides a foundation for building production-ready KNX control systems.

A modern HTML interface to control KNX lights using the **knxultimate** module (v5.2.3) with full support for:
- ✅ Standard KNXnet/IP (non-secure) connections
- ✅ **KNX IP Secure** encrypted tunneling
- ✅ Real-time status updates via Server-Sent Events
- ✅ Beautiful, responsive web UI

## Features

- **Simple Setup**: Easy configuration via environment variables
- **Dual Mode**: Works with both secure and non-secure KNX interfaces
- **Real-Time**: Instant status updates when lights change from any controller
- **Modern UI**: Clean, responsive web interface
- **Cross-Platform**: Runs on any system with Node.js
- **Educational**: Great starting point for learning KNX integration

## Installation

1. **Clone or download** this repository

2. **Install dependencies**:
```bash
npm install
```

3. **Configure environment variables**:
```bash
cp .env.example .env
```

4. **Edit `.env` file** with your KNX configuration:

**For non-secure mode:**
```bash
# Server Configuration
PORT=3000

# KNX Interface Configuration
KNX_IP=192.168.0.10
KNX_PORT=3671

# KNX Group Addresses
LIGHT_CONTROL_GA=1/0/1
LIGHT_STATUS_GA=1/0/2

# KNX IP Secure - leave empty for non-secure
KNX_SECURE_KEYRING_FILE=
KNX_SECURE_KEYRING_PASSWORD=
```

**For KNX IP Secure mode:**
```bash
# Server Configuration
PORT=3000

# KNX Interface Configuration
KNX_IP=192.168.0.10
KNX_PORT=3671

# KNX Group Addresses
LIGHT_CONTROL_GA=1/0/1
LIGHT_STATUS_GA=1/0/2

# KNX IP Secure - enable with keyring file
KNX_SECURE_KEYRING_FILE=secure-connect.knxkeys
KNX_SECURE_KEYRING_PASSWORD=your_keyring_password_here
```

## Usage

1. Start the server:
```bash
npm start
```

2. Open your browser and navigate to:
```
http://localhost:3000
```

3. Use the buttons to:
   - Turn the light ON
   - Turn the light OFF
   - Read the current light status
   
4. The status will automatically update in real-time when the light state changes on the KNX bus

## Configuration Variables

The application uses environment variables for configuration:

### Basic Configuration

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `PORT` | Web server port | 3000 | No |
| `KNX_IP` | KNXnet/IP interface IP address | 192.168.0.10 | Yes |
| `KNX_PORT` | KNXnet/IP port | 3671 | No |
| `LIGHT_CONTROL_GA` | Group address for light control (on/off) | 1/0/1 | Yes |
| `LIGHT_STATUS_GA` | Group address for light status | 1/0/2 | Yes |

### KNX IP Secure Configuration (Optional)

| Variable | Description | Required for Secure |
|----------|-------------|---------------------|
| `KNX_SECURE_KEYRING_FILE` | Path to ETS keyring file (.knxkeys) | Yes |
| `KNX_SECURE_KEYRING_PASSWORD` | Password for keyring file | Only if keyring is encrypted |

**How it works:**
- Leave all `KNX_SECURE_*` variables **empty** for standard non-secure KNXnet/IP
- Provide `KNX_SECURE_KEYRING_FILE` and optionally `KNX_SECURE_KEYRING_PASSWORD` for encrypted secure tunnel
- The application automatically switches between **TunnelUDP** (non-secure) and **TunnelTCP** (secure) based on configuration

## Requirements

- **Node.js** v18.0.0 or higher (required by knxultimate v5.2.3)
- Network access to your KNX interface (KNXnet/IP)
- For KNX IP Secure: 
  - KNX IP Secure compatible interface
  - Keyring file exported from ETS (.knxkeys format)

## KNX IP Secure

This application supports **KNX IP Secure** for encrypted and authenticated communication with your KNX installation.

### What is KNX IP Secure?

KNX IP Secure provides:
- **Authentication**: Verify the identity of devices
- **Encryption**: Protect data transmitted over the network
- **Integrity**: Ensure data hasn't been tampered with

### Setting Up KNX IP Secure

The application supports three authentication methods. Choose ONE that matches your credentials:

#### Keyring File Method (Recommended)

KNX IP Secure requires a **keyring file** exported from ETS:

1. **Export keyring from ETS**:
   - Open your KNX project in ETS
   - Go to File → Export → Export Keyring
   - Save as `.knxkeys` file
   - Set a password (or leave empty)

2. **Place keyring file** in your project directory:
   ```bash
   cp /path/to/your-exported.knxkeys ./secure-connect.knxkeys
   ```

3. **Configure `.env` file**:
   ```bash
   KNX_SECURE_KEYRING_FILE=secure-connect.knxkeys
   KNX_SECURE_KEYRING_PASSWORD=your_keyring_password  # or leave empty if no password
   ```

4. **Start the server**:
   ```bash
   npm start
   ```

5. **Verify connection** - Check console for:
   ```
   ✓ Keyring file found at: /path/to/secure-connect.knxkeys
   ✓ KNX IP Secure: Using secureTunnelConfig with keyring file
   Connected to KNX interface at [your IP]
   ```

### Non-Secure Mode

If you don't need KNX IP Secure:

1. Leave all secure variables **empty** in `.env`:
   ```bash
   KNX_SECURE_KEYRING_FILE=
   KNX_SECURE_KEYRING_PASSWORD=
   ```

2. The application will automatically use **standard KNXnet/IP** (non-secure) with UDP tunneling

3. This is perfectly adequate for **local network** installations where KNX traffic stays on your private network

## How It Works

The application consists of:
- **server.js**: Node.js backend using knxultimate library to communicate with the KNX interface
- **index.html**: Web interface with control buttons
- **app.js**: Client-side JavaScript for handling user interactions and real-time updates
- The server creates a REST API that the HTML page uses to send KNX telegrams
- Real-time status updates via Server-Sent Events (SSE):
  - The server subscribes to KNX events for your configured status group address
  - When the status changes on the KNX bus, it's automatically pushed to the web interface
  - The web page displays the updated status with a timestamp
  - No manual refresh needed - updates happen instantly!
- Optional KNX IP Secure support for encrypted communication

## Security Notes

⚠️ **Important**: This project uses `.gitignore` to exclude sensitive files:

- **`.env`** - Contains your configuration (IP addresses, credentials)
- **`*.knxkeys`** - Keyring files contain encrypted KNX secure credentials
- **`.env.*`** - All environment variable files except `.env.example`

**Never commit these files to version control!**

Only `.env.example` is included as a template.

## Troubleshooting

### Connection Issues

If you can't connect to the KNX interface:

1. **Verify network connectivity**:
   ```bash
   ping YOUR_KNX_IP
   nc -zv YOUR_KNX_IP 3671
   ```

2. **Check configuration** in `.env`:
   - Verify IP address is correct
   - Standard KNX port is 3671
   - Ensure group addresses are correct

3. **Check firewall**: Ensure port 3671 (or your custom port) is not blocked

4. **View server logs**: Console will show detailed connection attempts

### KNX IP Secure Issues

If secure connection fails:

1. **"Discovery could not find gateway"**:
   - This is normal - the app bypasses discovery
   - Make sure `tunnelInterfaceIndividualAddress` is set in code
   - Check that your interface IP and port are correct

2. **"Secure session authentication failed"**:
   - Verify keyring password is correct
   - Try re-exporting keyring from ETS
   - Ensure keyring file is not corrupted
   - Check that keyring file path is correct

3. **"Secure config not provided"**:
   - Verify `KNX_SECURE_KEYRING_FILE` points to valid .knxkeys file
   - Check file exists and is readable
   - Ensure keyring was exported from ETS correctly

4. **Fallback to non-secure**: If secure mode fails, empty all `KNX_SECURE_*` variables to use standard mode

### Status Not Updating

If the light status doesn't update:

1. **Verify group address**: Check that status GA is correct in `.env`
2. **Check feedback telegrams**: Ensure KNX device sends status updates
3. **DPT type**: Must be DPT1.001 (boolean on/off)
4. **Browser console**: Press F12 and check for SSE connection errors
5. **Server console**: Look for "KNX Indication" messages when device changes

### Port Issues

If using a non-standard port (not 3671):
- Ensure `manualConnect: true` is set in `server.js`
- Verify port is actually open with `nc -zv IP PORT`

