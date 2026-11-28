// One simulated MIDI keyboard. The `browser` backend replaces Web MIDI and the `native`
// backend replaces Tauri IPC; both feed the app's real input adapters, so decoding, grading
// and release-on-disconnect run unchanged.
export async function installMidiSource(page, backend) {
  await page.addInitScript((backend) => {
    const port = {
      id: 'fixture',
      name: 'Simulated MIDI',
      state: 'connected',
      onmidimessage: null,
      async open() {},
      async close() {},
    };
    const access = { inputs: new Map([[port.id, port]]), onstatechange: null };
    const callbacks = new Map();
    let nextCallback = 0;
    let channel = null;

    globalThis.midiSource = {
      send(data) {
        if (backend === 'browser') port.onmidimessage?.({ data: new Uint8Array(data) });
        else if (channel) callbacks.get(channel.id)?.({ index: channel.index++, message: data });
      },
      unplug() {
        port.state = 'disconnected';
        access.inputs.delete(port.id);
        access.onstatechange?.({ port });
      },
    };

    if (backend === 'browser') {
      Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => access });
      return;
    }
    globalThis.isTauri = true;
    globalThis.__TAURI_INTERNALS__ = {
      transformCallback(callback) {
        nextCallback += 1;
        callbacks.set(nextCallback, callback);
        return nextCallback;
      },
      unregisterCallback(id) {
        callbacks.delete(id);
      },
      async invoke(command, args) {
        switch (command) {
          case 'midi_inputs':
            return port.state === 'connected' ? [{ id: port.id, name: port.name }] : [];
          case 'midi_connect':
            if (args.portId !== port.id || port.state !== 'connected')
              throw new Error('The MIDI input is no longer available');
            channel = { id: args.onNote.id, index: 0 };
            return null;
          case 'midi_disconnect':
            channel = null;
            return null;
          default:
            throw new Error(`Unexpected native command: ${command}`);
        }
      },
    };
  }, backend);
}
