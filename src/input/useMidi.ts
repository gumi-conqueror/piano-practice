import { onScopeDispose, ref } from 'vue';
import { Channel, invoke, isTauri } from '@tauri-apps/api/core';
import type { NoteEvent } from '../practice/attempt.ts';
import { decodeMidi, type MidiPort } from './midi.ts';

/**
 * One MIDI input at a time: Web MIDI in the browser, `midir` through Tauri on desktop.
 * Closing a device releases its held notes, so practice never waits for a lost note-off.
 */
export function useMidi(onNote: (note: NoteEvent) => void) {
  const native = isTauri();
  const ports = ref<MidiPort[]>([]);
  const selected = ref('');
  const busy = ref(false);
  const error = ref('');
  const held = new Map<string, number>();
  let access: MIDIAccess | null = null;
  let webInput: MIDIInput | null = null;
  let channel: Channel<number[]> | null = null;
  // Desktop has no device events; poll while connected to notice an unplugged device.
  let poll = 0;

  function receive(data: ArrayLike<number>) {
    const note = decodeMidi(data, performance.now());
    if (!note) return;
    if (note.on) held.set(note.key, note.midi);
    else held.delete(note.key);
    onNote(note);
  }

  async function listPorts(): Promise<MidiPort[]> {
    if (native) return invoke<MidiPort[]>('midi_inputs');
    if (!('requestMIDIAccess' in navigator))
      throw new Error('此浏览器不支持 MIDI，请使用 Chrome、Edge 或桌面版。');
    if (!access) {
      access = await navigator.requestMIDIAccess();
      access.onstatechange = () => void checkConnection();
    }
    return [...access.inputs.values()]
      .filter((port) => port.state === 'connected')
      .map((port) => ({ id: port.id, name: port.name ?? 'MIDI 输入' }));
  }

  async function close() {
    window.clearInterval(poll);
    selected.value = '';
    for (const [key, midi] of held) onNote({ key, midi, on: false, at: performance.now() });
    held.clear();
    const port = webInput;
    webInput = null;
    if (port) {
      port.onmidimessage = null;
      await port.close();
    }
    if (channel) {
      channel.onmessage = () => {};
      channel = null;
      await invoke('midi_disconnect');
    }
  }

  async function open(id: string) {
    await close();
    if (!id) return;
    if (native) {
      const next = new Channel<number[]>();
      next.onmessage = receive;
      channel = next;
      await invoke('midi_connect', { portId: id, onNote: next });
      poll = window.setInterval(() => void checkConnection(), 2000);
    } else {
      const port = access?.inputs.get(id);
      if (!port) throw new Error('设备已断开，请重新查找。');
      webInput = port;
      port.onmidimessage = (event) => {
        if (event.data) receive(event.data);
      };
      await port.open();
    }
    selected.value = id;
  }

  async function checkConnection() {
    if (busy.value) return;
    try {
      ports.value = await listPorts();
    } catch {
      ports.value = [];
    }
    if (selected.value && !ports.value.some((port) => port.id === selected.value)) {
      error.value = 'MIDI 设备已断开。';
      await close().catch(() => undefined);
    }
  }

  async function run(task: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true;
    error.value = '';
    try {
      await task();
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : String(cause);
      await close().catch(() => undefined);
    } finally {
      busy.value = false;
    }
  }

  /** Lists inputs and connects the first one unless the current device is still present. */
  function refresh() {
    return run(async () => {
      ports.value = await listPorts();
      const first = ports.value.at(0);
      if (!first) error.value = '没有找到 MIDI 输入设备。';
      else if (!ports.value.some((port) => port.id === selected.value)) await open(first.id);
    });
  }

  function select(id: string) {
    return run(() => open(id));
  }

  onScopeDispose(() => {
    if (access) access.onstatechange = null;
    close().catch(() => undefined);
  });

  return { ports, selected, busy, error, refresh, select };
}
