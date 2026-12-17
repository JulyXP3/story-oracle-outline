// 模块：大纲「套用普通聊天保存的预设」状态判定
// 发送与界面共用同一判定；界面只在发送遇到异常时弹出警告。
import { SO_BUILTIN_JB_SENTINEL } from './constants.js';

const WRITE_VARIABLE_MACRO = /\{\{\s*#?\s*(?:set|add|inc|dec|delete|flush)(?:global)?var(?=\s|::|\}\})/i;

export function getOutlinePresetState(settings = {}) {
  const name = settings?.sysPromptPresetName || '';
  const live = settings?.livePresetOn?.chat === true;
  if (name === SO_BUILTIN_JB_SENTINEL) return { kind: 'builtin', name, live };
  const items = settings?.curatedPresets?.[name]?.items;
  if (!Array.isArray(items) || !items.length) return { kind: 'missing', name, live };
  if (items.some(it => it && it.kind !== 'marker' && WRITE_VARIABLE_MACRO.test(String(it.content || '')))) {
    return { kind: 'blocked', name, live };
  }
  return { kind: 'curated', name, live, items };
}

// 只在预设被跳过或没有可用预设时调用；正常套用时界面不显示任何文字。
export function outlinePresetStatusText(state) {
  if (state.kind === 'blocked') return '《' + state.name + '》里有会改变量的指令，为避免动到主聊天数据，这个预设整份不用，本次只按大纲生成。';
  return '普通聊天没有保存好的预设可用，本次只按大纲生成。';
}
