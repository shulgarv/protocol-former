/** The menu and its settings share this order, label and stable command ID. */
export const PLUGIN_MENU_ACTIONS = [
  { commandId: 'radiprotocol:run-protocol-inline', icon: 'play', labelKey: 'pluginMenu.runProtocol' },
  { commandId: 'radiprotocol:start-from-node', icon: 'list-start', labelKey: 'pluginMenu.startFromNode' },
  { commandId: 'radiprotocol:open-protocol-editor', icon: 'workflow', labelKey: 'pluginMenu.openProtocolEditor' },
  { commandId: 'radiprotocol:insert-snippet', icon: 'text-cursor-input', labelKey: 'pluginMenu.insertSnippet' },
  { commandId: 'radiprotocol:create-snippet', icon: 'scissors', labelKey: 'pluginMenu.createSnippet' },
  { commandId: 'radiprotocol:open-snippet-manager', icon: 'folder-open', labelKey: 'pluginMenu.openSnippetManager' },
  { commandId: 'radiprotocol:open-community-library', icon: 'library', labelKey: 'pluginMenu.openCommunityLibrary' },
  { commandId: 'radiprotocol:export-protocol-as-library-package', icon: 'upload', labelKey: 'pluginMenu.exportProtocolPackage' },
] as const;

export type PluginMenuCommandId = typeof PLUGIN_MENU_ACTIONS[number]['commandId'];

export function getHiddenMenuCommands(value: unknown): PluginMenuCommandId[] {
  if (!Array.isArray(value)) return [];
  return PLUGIN_MENU_ACTIONS.map(action => action.commandId).filter(id => value.includes(id));
}