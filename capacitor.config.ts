import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.alansarweekly.app',
  appName: 'AlAnsar Weekly',
  webDir: 'public',
  server: {
url: 'https://www.alansarweekly.com/app',   
 cleartext: false
  }
};

export default config;