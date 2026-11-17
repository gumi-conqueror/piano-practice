import { onScopeDispose, readonly, ref } from 'vue';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { decodeMidi, parseNativeMidi, parsePorts, type MidiPort } from './midi.ts';
import type { DispatchPractice } from '../../practice/commands.ts';

export function useMidi(dispatch: DispatchPractice) {
  const ports = ref<MidiPort[]>([]);
  const selected = ref('');
  const busy = ref(false);
  const error = ref('');
  const requested = ref(false);
  const native = isTauri();
  let access: MIDIAccess | null = null;
  let input: MIDIInput | null = null;
  let unlisten: UnlistenFn | null = null;
  let generation = 0;
  let disposed = false;
  let polling = false;

  function webPorts() {
    const available: MidiPort[] = [];
    access?.inputs.forEach((port) => {
      if (port.state === 'connected')
        available.push({ id: port.id, name: port.name || 'MIDI 输入设备' });
    });
    return available;
  }

  async function closeInput() {
    selected.value = '';
    const closing = input;
    input = null;
    if (closing) closing.onmidimessage = null;
    unlisten?.();
    unlisten = null;
    if (closing) await closing.close();
    if (native) await invoke('midi_disconnect');
  }

  async function interruptConnection(reason: 'device-disconnected' | 'device-unavailable') {
    generation += 1;
    busy.value = true;
    dispatch({ kind: 'interrupt', reason });
    try {
      await closeInput();
    } catch {
      error.value = '设备连接无法关闭，请重新打开应用。';
    } finally {
      busy.value = false;
    }
  }

  async function checkPorts() {
    if (disposed || polling || busy.value || !requested.value) return;
    const ticket = generation;
    polling = true;
    try {
      const next = native ? parsePorts(await invoke<unknown>('midi_inputs')) : webPorts();
      if (disposed || busy.value || ticket !== generation) return;
      ports.value = next;
      if (selected.value && !next.some((port) => port.id === selected.value)) {
        await interruptConnection('device-disconnected');
      }
    } catch {
      if (!disposed && !busy.value && ticket === generation && selected.value)
        await interruptConnection('device-unavailable');
    } finally {
      polling = false;
    }
  }

  async function refresh() {
    if (disposed || busy.value) return;
    busy.value = true;
    error.value = '';
    try {
      if (!native && !access) {
        if (!navigator.requestMIDIAccess)
          throw new Error('此环境不支持 Web MIDI。请使用 Chrome 或桌面应用。');
        access = await navigator.requestMIDIAccess({ sysex: false });
        if (disposed) return;
        access.onstatechange = () => {
          void checkPorts();
        };
      }
      requested.value = true;
      const next = native ? parsePorts(await invoke<unknown>('midi_inputs')) : webPorts();
      if (disposed) return;
      ports.value = next;
      if (ports.value.length === 0)
        error.value = '未发现 MIDI 输入。请连接键盘、确认驱动后刷新；也可以先使用屏幕琴键。';
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : '无法访问 MIDI，请检查设备和权限。';
    } finally {
      busy.value = false;
    }
  }

  async function connect(id: string) {
    if (disposed || busy.value || id === selected.value) return;
    const ticket = ++generation;
    const connectionId = crypto.randomUUID();
    busy.value = true;
    error.value = '';
    dispatch({ kind: 'interrupt', reason: 'device-changed' });
    try {
      await closeInput();
      if (!id || disposed) return;
      if (!ports.value.some((port) => port.id === id))
        throw new Error('所选设备已不可用，请刷新。');
      if (native) {
        const stop = await listen<unknown>('midi-note', (event) => {
          if (ticket !== generation || disposed || selected.value !== id) return;
          const packet = parseNativeMidi(event.payload);
          if (!packet || packet.port !== id || packet.connection !== connectionId) return;
          const note = decodeMidi(packet.data, `midi:${id}`, performance.now());
          if (note) dispatch({ kind: 'note', note, playback: 'monitor' });
        });
        if (disposed) {
          stop();
          return;
        }
        unlisten = stop;
        await invoke('midi_connect', { portId: id, connectionId });
      } else {
        const port = access?.inputs.get(id);
        if (!port) throw new Error('设备已断开，请刷新。');
        input = port;
        await port.open();
        if (disposed || ticket !== generation) {
          await port.close();
          return;
        }
        port.onmidimessage = (event) => {
          if (ticket !== generation || disposed || selected.value !== id || !event.data) return;
          const note = decodeMidi(event.data, `midi:${id}`, performance.now());
          if (note) dispatch({ kind: 'note', note, playback: 'monitor' });
        };
      }
      if (disposed || ticket !== generation) {
        await closeInput();
        return;
      }
      selected.value = id;
    } catch (cause) {
      await closeInput().catch(() => {});
      error.value = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy.value = false;
    }
  }

  const timer = window.setInterval(() => {
    void checkPorts();
  }, 2000);
  onScopeDispose(() => {
    disposed = true;
    generation += 1;
    window.clearInterval(timer);
    if (access) access.onstatechange = null;
    void closeInput().catch(() => {});
  });
  return {
    ports: readonly(ports),
    selected: readonly(selected),
    busy: readonly(busy),
    error: readonly(error),
    requested: readonly(requested),
    refresh,
    connect,
    native,
  };
}
