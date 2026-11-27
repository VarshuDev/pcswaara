/**
 * Zero-dependency Discord Rich Presence (RPC) over Windows Named Pipes
 */
const net = require('node:net');

class DiscordRPC {
  constructor(clientId = '1311029102830383184') {
    this.clientId = clientId;
    this.socket = null;
    this.connected = false;
    this.currentActivity = null;
    this.connectTimer = null;
    this.enabled = true;
    this.connect();
  }

  connect() {
    if (this.socket || !this.enabled) return;

    // Check pipes 0 to 9
    let pipeIndex = 0;
    const tryNextPipe = () => {
      if (pipeIndex > 9 || this.connected) {
        // Retry later if not connected
        if (!this.connected && !this.connectTimer) {
          this.connectTimer = setTimeout(() => {
            this.connectTimer = null;
            this.connect();
          }, 30000);
        }
        return;
      }

      const pipePath = `\\\\?\\pipe\\discord-ipc-${pipeIndex++}`;
      try {
        const sock = net.createConnection(pipePath);

        sock.once('connect', () => {
          this.socket = sock;
          this.connected = true;
          console.log(`[Discord RPC] Connected to ${pipePath}`);
          this.send(0, { v: 1, client_id: this.clientId });
          if (this.currentActivity) {
            this.setActivity(this.currentActivity);
          }
        });

        sock.once('error', () => {
          sock.destroy();
          tryNextPipe();
        });

        sock.once('close', () => {
          this.connected = false;
          this.socket = null;
        });
      } catch (err) {
        tryNextPipe();
      }
    };

    tryNextPipe();
  }

  send(opcode, payload) {
    if (!this.socket || !this.connected) return;
    try {
      const json = JSON.stringify(payload);
      const len = Buffer.byteLength(json);
      const buffer = Buffer.alloc(8 + len);
      buffer.writeInt32LE(opcode, 0);
      buffer.writeInt32LE(len, 4);
      buffer.write(json, 8, len, 'utf-8');
      this.socket.write(buffer);
    } catch (e) {
      console.warn('[Discord RPC] Send failed:', e.message);
    }
  }

  setActivity(activity) {
    this.currentActivity = activity;
    if (!this.enabled) return;
    if (!this.connected) {
      this.connect();
      return;
    }

    this.send(1, {
      cmd: 'SET_ACTIVITY',
      args: {
        pid: process.pid,
        activity,
      },
      nonce: Math.random().toString(36).substring(2),
    });
  }

  clearActivity() {
    this.currentActivity = null;
    if (this.connected && this.enabled) {
      this.send(1, {
        cmd: 'SET_ACTIVITY',
        args: { pid: process.pid, activity: null },
        nonce: Math.random().toString(36).substring(2),
      });
    }
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
    if (!this.enabled) {
      this.clearActivity();
      if (this.socket) {
        this.socket.destroy();
        this.socket = null;
        this.connected = false;
      }
    } else {
      this.connect();
    }
  }
}

module.exports = { DiscordRPC };
