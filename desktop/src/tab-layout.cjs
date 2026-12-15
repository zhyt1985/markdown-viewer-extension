const { randomUUID } = require('node:crypto');

const tabColors = Object.freeze({ blue: '海蓝', cyan: '湖青', green: '森林绿', amber: '琥珀',
  orange: '南瓜橙', rose: '玫红', violet: '鸢尾紫', gray: '石板灰' });
const validColor = color => typeof color === 'string' && Object.hasOwn(tabColors, color);
const firstColor = Object.keys(tabColors)[0];
const validName = name => typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 40;
const isGroup = entry => Array.isArray(entry?.tabs);

function createTabLayout() {
  let entries = [];

  function find(id) {
    for (const [index, entry] of entries.entries()) {
      if (entry.id === id) return { entry, list: entries, index };
      if (!isGroup(entry)) continue;
      const member = entry.tabs.findIndex(tab => tab.id === id);
      if (member >= 0) return { entry: entry.tabs[member], list: entry.tabs, index: member, group: entry };
    }
    return null;
  }

  function requireEntry(id, group = false) {
    const found = find(id);
    if (!found || isGroup(found.entry) !== group) throw Error('Tab or group is no longer available');
    return found;
  }

  function sync(ids) {
    const remaining = new Set(ids);
    entries = entries.filter(entry => {
      if (!isGroup(entry)) return remaining.delete(entry.id);
      entry.tabs = entry.tabs.filter(tab => remaining.delete(tab.id));
      return entry.tabs.length > 0;
    });
    for (const id of remaining) entries.push({ id, color: null });
  }

  function restore(saved, ids) {
    const cleanTab = tab => typeof tab?.id === 'string' && /^[a-f0-9]{64}$/.test(tab.id)
      ? { id: tab.id, color: validColor(tab.color) ? tab.color : null } : null;
    const groupIds = new Set();
    entries = [];
    for (const entry of (Array.isArray(saved) ? saved.slice(0, 32) : [])) {
      if (!isGroup(entry)) {
        const tab = cleanTab(entry);
        if (tab) entries.push(tab);
        continue;
      }
      if (typeof entry.id !== 'string' || !/^[a-f0-9-]{36}$/.test(entry.id) || groupIds.has(entry.id) || !validName(entry.name)) continue;
      groupIds.add(entry.id);
      entries.push({ id: entry.id, name: entry.name.trim(), color: validColor(entry.color) ? entry.color : firstColor,
        collapsed: entry.collapsed === true, tabs: entry.tabs.slice(0, 32).map(cleanTab).filter(Boolean) });
    }
    sync(ids);
  }

  function list() {
    return entries.flatMap(entry => {
      if (!isGroup(entry)) return [{ ...entry, group: null }];
      const { tabs, ...group } = entry;
      return tabs.map(tab => ({ ...tab, group }));
    });
  }

  function groupName(value, except) {
    if (!validName(value)) throw Error('分组名称须为 1 至 40 个字符');
    const name = value.trim();
    if (entries.some(entry => isGroup(entry) && entry.id !== except && entry.name.toLowerCase() === name.toLowerCase())) {
      throw Error('已存在同名分组');
    }
    return name;
  }

  function groupColor(color) {
    if (!validColor(color)) throw Error('Invalid tab color');
    return color;
  }

  function apply(payload) {
    const { action, id, color, name, groupId, targetId, position } = payload || {};
    switch (action) {
      case 'color':
        requireEntry(id).entry.color = color === null ? null : groupColor(color);
        break;
      case 'create': {
        const source = requireEntry(id);
        const group = { id: randomUUID(), name: groupName(name), color: groupColor(color), collapsed: false, tabs: [source.entry] };
        if (source.group) {
          source.list.splice(source.index, 1);
          entries.splice(entries.indexOf(source.group) + 1, 0, group);
        } else entries.splice(source.index, 1, group);
        break;
      }
      case 'edit-group': {
        const { entry } = requireEntry(id, true);
        const nextName = groupName(name, id);
        const nextColor = groupColor(color);
        Object.assign(entry, { name: nextName, color: nextColor });
        break;
      }
      case 'toggle-group': {
        const { entry } = requireEntry(id, true);
        entry.collapsed = !entry.collapsed;
        break;
      }
      case 'ungroup': {
        const { entry, index } = requireEntry(id, true);
        entries.splice(index, 1, ...entry.tabs);
        break;
      }
      case 'move-to-group': {
        const source = requireEntry(id);
        const target = groupId === null ? null : requireEntry(groupId, true).entry;
        if (target === (source.group || null)) break;
        source.list.splice(source.index, 1);
        if (target) target.tabs.push(source.entry);
        else entries.splice(entries.indexOf(source.group) + 1, 0, source.entry);
        break;
      }
      case 'reorder': {
        const source = find(id);
        const target = targetId === null ? null : find(targetId);
        if (!source || (!target && targetId !== null) || !['before', 'after', 'inside'].includes(position)) throw Error('Invalid tab drop');
        if (source.entry === target?.entry || source.entry === target?.group) break;
        if (position === 'inside' && (isGroup(source.entry) || !isGroup(target?.entry))) throw Error('Invalid group drop');
        source.list.splice(source.index, 1);
        if (position === 'inside') target.entry.tabs.push(source.entry);
        else if (!target) entries.push(source.entry);
        else {
          const anchor = isGroup(source.entry) && target.group ? target.group : target.entry;
          const list = anchor === target.group ? entries : target.list;
          list.splice(list.indexOf(anchor) + Number(position === 'after'), 0, source.entry);
        }
        break;
      }
      default: throw Error('Invalid tab layout operation');
    }
    entries = entries.filter(entry => !isGroup(entry) || entry.tabs.length);
  }

  function nextAfterClose(activeId, closing) {
    const tabs = list();
    const index = tabs.findIndex(tab => tab.id === activeId);
    const group = tabs[index]?.group;
    if (!group || !closing.includes(activeId)) return null;
    const nearby = [...tabs.slice(index + 1), ...tabs.slice(0, index).reverse()].filter(tab => !closing.includes(tab.id));
    const next = nearby.find(tab => tab.group?.id === group.id) || nearby.find(tab => !tab.group?.collapsed) || nearby[0];
    return next ? { nextId: next.id, keepGroupCollapsed: next.group?.id === group.id } : null;
  }

  return {
    apply, list, restore, sync, nextAfterClose,
    snapshot: () => structuredClone(entries),
    groupMembers: id => requireEntry(id, true).entry.tabs.map(tab => tab.id),
    reveal(id) { const group = find(id)?.group; if (group) group.collapsed = false; },
    rename(oldId, newId) {
      const previous = find(oldId);
      if (!previous) return;
      const next = find(newId);
      if (next) next.list.splice(next.index, 1);
      previous.entry.id = newId;
    },
  };
}

module.exports = { createTabLayout, tabColors };
