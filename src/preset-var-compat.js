// 模块：含写变量宏的策展预设兼容（维护说明书 §2.3，第五处）。
// 仅借用本体的同步隔离和世界书组装器的 inner 分支，不调用生成函数。
const PRESET_BRIDGE = `(() => {
  if (typeof ENABLE_PRESET_VAR_DETACH === 'undefined' || ENABLE_PRESET_VAR_DETACH !== true ||
      typeof soVarDetached !== 'function' || typeof buildLorebookPresetMessages !== 'function' ||
      Object.prototype.toString.call(soVarDetached) !== '[object Function]' ||
      Object.prototype.toString.call(buildLorebookPresetMessages) !== '[object Function]') return null;
  return (run) => run(soVarDetached, buildLorebookPresetMessages);
})()`;

function variableBook(holder, key, optional = false) {
  if (!holder || typeof holder !== 'object') return null;
  const desc = Object.getOwnPropertyDescriptor(holder, key);
  if (!desc) return optional && !(key in holder) && Object.isExtensible(holder) ? { holder, key } : null;
  if (!desc.writable) return null;
  const value = desc.value;
  if (!(optional && value == null) && (!value || typeof value !== 'object' || Array.isArray(value))) return null;
  return { holder, key, desc, value };
}

function bookRestored({ holder, key, desc }) {
  const current = Object.getOwnPropertyDescriptor(holder, key);
  if (!desc || !current) return desc === current;
  return current.value === desc.value && current.writable === desc.writable &&
    current.enumerable === desc.enumerable && current.configurable === desc.configurable;
}

function restoreBook({ holder, key, desc }) {
  if (desc) Object.defineProperty(holder, key, desc);
  else delete holder[key];
}

function validMessages(messages, inner) {
  if (!Array.isArray(messages) || !messages.length) return false;
  for (const message of messages) {
    if (!message || typeof message.role !== 'string' || !message.role || typeof message.content !== 'string') return false;
  }
  // 本体 pushMsg 会省略空白块，其余 inner 必须仍连续、原样出现。
  const expected = inner.filter((m) => m.content.trim());
  return expected.length > 0 && messages.some((_, i) => expected.every((m, j) =>
    messages[i + j]?.role === m.role && messages[i + j]?.content === m.content));
}

export function assembleIsolatedPreset(api, preset, inner) {
  try {
    const bridge = api.unsafe?.eval?.(PRESET_BRIDGE);
    if (typeof bridge !== 'function') return null;
    const ctx = api.context.getContext();
    const local = variableBook(ctx?.chatMetadata, 'variables', true);
    const global = variableBook(ctx?.extensionSettings?.variables, 'global');
    if (!local || !global) return null;
    const books = [local, global];
    const originals = books.map((book) => book.value).filter(Boolean);
    const settings = { sysPromptPresetName: preset.name, curatedPresets: {
      [preset.name]: { items: preset.items.filter((item) => item && typeof item === 'object').map((item) => ({ ...item })) },
    } };
    let messages;
    let interrupted = false;
    try {
      messages = bridge((detach, build) => {
        let open = true;
        try {
          return detach(ctx, () => {
            if (!open) return null;
            open = false;
            const live = api.context.getContext();
            if (live?.chatMetadata !== local.holder || live?.extensionSettings?.variables !== global.holder) return null;
            for (const book of books) {
              const current = book.holder[book.key];
              if (book.value ? !current || typeof current !== 'object' || originals.includes(current) : !bookRestored(book)) return null;
            }
            // 先确认外层已换簿，才让本体组装器进入它自己的隔离并展开宏。
            return build(settings, inner.map((message) => ({ ...message })));
          });
        } finally {
          open = false;
        }
      });
    } finally {
      // 本体在进入自己的 try 之前已开始换簿；半途抛错也要恢复已替换的属性。
      for (const book of [global, local]) {
        if (bookRestored(book)) continue;
        interrupted = true;
        try { restoreBook(book); } catch (e) { /* 继续恢复另一份 */ }
      }
    }
    if (interrupted || !validMessages(messages, inner)) return null;
    return messages.map(({ role, content }) => ({ role, content }));
  } catch (e) {
    // 不输出预设正文、变量值或本体抛出的上下文。
    return null;
  }
}
