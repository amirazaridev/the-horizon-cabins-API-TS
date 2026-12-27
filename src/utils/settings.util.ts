import { SETTINGS_FIELDS } from "../constants/setting.constants.js";
import type { SettingsColumns } from "../types/setting.types.js";

export function pickSettingsColumns(source: SettingsColumns): SettingsColumns {
  const columns = {} as SettingsColumns;
  for (const field of SETTINGS_FIELDS) {
    columns[field] = source[field];
  }
  return columns;
}
