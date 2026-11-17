import type { NoteInput } from './attempt.ts';

// Keys identify held notes; the practice layer must never interpret their format.
export type NoteCommand = {
  kind: 'note';
  note: NoteInput;
  playback: 'audition' | 'monitor';
};

export type Interruption =
  | 'focus-lost'
  | 'hidden'
  | 'device-changed'
  | 'device-disconnected'
  | 'device-unavailable';

export type PracticeCommand =
  | NoteCommand
  | { kind: 'interrupt'; reason: Interruption }
  | {
      kind:
        | 'start'
        | 'next'
        | 'retry'
        | 'replay'
        | 'reveal'
        | 'skip'
        | 'pause'
        | 'resume'
        | 'finish'
        | 'export';
    };

export type DispatchPractice = (command: PracticeCommand) => void;

export const interruptionMessages: Record<Interruption, string> = {
  'focus-lost': '窗口已失去焦点。松开琴键后，点击继续。',
  hidden: '窗口已切到后台。松开琴键后，点击继续。',
  'device-changed': '输入设备已切换。松开琴键后继续练习。',
  'device-disconnected': 'MIDI 设备已断开。重新连接后，请松开琴键并继续。',
  'device-unavailable': 'MIDI 连接不可用，请重新连接设备。',
};
