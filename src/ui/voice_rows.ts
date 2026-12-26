/** The rows of the settings for the voice chat, and the list of the microphones in them. In a file of its own because settings.ts needs it and everything else needs settings.ts. */
import type { Device } from '../audio/radio';
import { TALK_KEYS } from '../net/voice';
import type { Row } from './settings';

/** The names are known as soon as the player has allowed one of them. */
const microphones: [value: string, label: string][] = [['', '默认设备']];
/** What is plugged in now; chosen = the one from the settings, which may lie in a drawer. */
export function setMicrophones(all: readonly Device[], chosen: string) { microphones.splice(1, microphones.length, ...all.map((d): [string, string] => [d.id, d.name])); if (chosen && !all.some(d => d.id === chosen)) microphones.push([chosen, all.length ? '未连接' : '沿用所选设备']); }

export const VOICE_ROWS: Row[] = [
  { kind: 'choice', key: 'talk', label: '麦克风模式', group: '联机语音', options: [['on', '始终开启'], ['hold', '按键发言']], help: '在线联机中双方都开启语音时生效。', valid: v => v === 'on' || v === 'hold' },
  { kind: 'choice', key: 'talkKey', label: '对讲按键', options: TALK_KEYS.map(([code, name]): [string, string] => [code, name]), help: '手柄按压右摇杆即可发言。', valid: v => TALK_KEYS.some(k => k[0] === v) },
  { kind: 'choice', key: 'microphone', label: '输入设备', options: microphones, help: '开启过语音后此处会列出可用设备。', valid: v => typeof v === 'string' && v.length < 200 },
  { kind: 'scale', key: 'voiceVolume', label: '对方音量', min: 0, max: 2, step: .1, text: v => (v < .005 ? '关' : Math.round(v * 100) + ' %'), help: '对方的语音音量，说话时引擎声会自动压低。', valid: v => typeof v === 'number' && v >= 0 && v <= 2 },
];
