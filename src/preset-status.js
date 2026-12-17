// 模块：大纲「套用普通聊天保存的预设」状态判定
// 界面与发送共用同一判定，避免显示和实际组装不一致。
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

export function outlinePresetStatusText(state) {
  const prefix = state.live ? '大纲不执行酒馆实时预设；' : '';
  if (state.kind === 'builtin') return prefix + '使用普通聊天保存的内置预设。连接跟随普通聊天的主连接。';
  if (state.kind === 'curated') return prefix + '使用文字副本《' + state.name + '》。连接跟随普通聊天的主连接。';
  if (state.kind === 'blocked') return prefix + '副本《' + state.name + '》含写变量指令，已跳过整份预设，本次只用大纲。';
  return prefix + '没有可用的文字副本，本次只用大纲。';
}
