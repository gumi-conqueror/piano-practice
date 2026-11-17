// One simulated device owns all raw data. The two bridges only deliver it through
// the real platform adapters; generation, normalization, grading and storage run normally.
export async function installMidiSource(page, backend = 'browser') {
  await page.addInitScript((backend) => {
    const callbacks = new Map();
    let nextCallback = 0;
    let listener;
    let connection;
    let previousDelivery;
    const port = {
      id: 'fixture',
      name: 'Simulated MIDI input',
      state: 'connected',
      onmidimessage: null,
      async open() {},
      async close() {},
    };
    const access = { inputs: new Map([[port.id, port]]), onstatechange: null };
    function delivery() {
      if (backend === 'browser') {
        const receive = port.onmidimessage;
        return (data) => receive?.({ data: new Uint8Array(data) });
      }
      const token = connection;
      return (data) =>
        callbacks.get(listener)?.({
          event: 'midi-note',
          id: listener,
          payload: { port: port.id, connection: token, data },
        });
    }
    globalThis.midiSource = {
      note(data) {
        delivery()(data);
      },
      disconnect() {
        previousDelivery = delivery();
        port.state = 'disconnected';
        access.inputs.clear();
        access.onstatechange?.();
      },
      reconnect() {
        port.state = 'connected';
        access.inputs.set(port.id, port);
        access.onstatechange?.();
      },
      lateNote(data) {
        previousDelivery?.(data);
      },
      listenerCount() {
        return backend === 'browser' ? Number(Boolean(port.onmidimessage)) : callbacks.size;
      },
    };
    if (backend === 'browser') {
      Object.defineProperty(globalThis.navigator, 'requestMIDIAccess', {
        value: async () => access,
      });
      return;
    }
    globalThis.isTauri = true;
    globalThis.__TAURI_INTERNALS__ = {
      transformCallback(callback) {
        const id = ++nextCallback;
        callbacks.set(id, callback);
        return id;
      },
      async invoke(command, args) {
        switch (command) {
          case 'midi_inputs':
            return port.state === 'connected' ? [{ id: port.id, name: port.name }] : [];
          case 'midi_connect':
            if (args.portId !== port.id || port.state !== 'connected')
              throw new Error('Device unavailable');
            connection = args.connectionId;
            return;
          case 'midi_disconnect':
            connection = undefined;
            return;
          case 'plugin:event|listen':
            if (args.event !== 'midi-note') throw new Error('Unexpected event');
            listener = args.handler;
            return listener;
          case 'plugin:event|unlisten':
            callbacks.delete(args.eventId);
            return;
          default:
            throw new Error(`Unexpected native command: ${command}`);
        }
      },
    };
    globalThis.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener(_event, id) {
        callbacks.delete(id);
      },
    };
  }, backend);
}
