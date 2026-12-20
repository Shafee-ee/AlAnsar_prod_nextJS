import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.alansarweekly.app',
  appName: 'AlAnsar Weekly',
  webDir: 'public',
  server: {
url: process.env.CAPACITOR_APP_URL || 'https://www.alansarweekly.com/app',
 cleartext: false
  },
  plugins: {
    SystemBars: {
      style: 'DARK',
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
    FirebaseAuthentication: {
      providers: ['google.com'],
    },
  }
};

export default config;
