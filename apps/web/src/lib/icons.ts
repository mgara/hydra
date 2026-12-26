// Every Material Symbols glyph the app uses. The icon font is self-hosted and
// subset to exactly this list so it works without internet access.
//
// After adding a name here, run `node scripts/fetch-fonts.mjs` in apps/web to
// rebuild public/fonts/. A name missing from this list is a type error in <Icon>.
export const ICON_NAMES = [
  'ac_unit', 'add', 'admin_panel_settings', 'analytics', 'auto_awesome', 'autorenew',
  'battery_2_bar', 'battery_4_bar', 'battery_alert', 'battery_full', 'battery_unknown',
  'block', 'bolt', 'calendar_month', 'calendar_today', 'check_circle', 'chevron_left',
  'chevron_right', 'close', 'cloud', 'cloud_download', 'cloud_off', 'cloud_sync',
  'cloud_upload', 'compost', 'dashboard', 'delete', 'developer_board', 'download', 'eco',
  'edit', 'error', 'event', 'expand_less', 'expand_more', 'foggy', 'forest', 'grain',
  'grass', 'grid_view', 'help', 'history', 'home', 'info', 'lan', 'landscape',
  'local_fire_department', 'local_florist', 'location_on', 'lock', 'lock_open', 'logout',
  'memory', 'menu_book', 'mode_standby', 'my_location', 'nest_cam_wired_stand',
  'nights_stay', 'notifications', 'nutrition', 'palette', 'park', 'partly_cloudy_day',
  'power_settings_new', 'priority_high', 'psychiatry', 'public', 'rainy', 'schedule',
  'search', 'sensors', 'sensors_off', 'settings', 'signal_cellular_alt', 'spa', 'speaker',
  'straighten', 'sunny', 'sync', 'thermostat', 'thunderstorm', 'timer', 'toggle_off',
  'toggle_on', 'tune', 'visibility', 'visibility_off', 'warning', 'water', 'water_drop',
  'wb_twilight', 'wifi',
] as const;

export type IconName = (typeof ICON_NAMES)[number];
