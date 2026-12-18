import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir:'./e2e',
  workers:1,
  timeout:30000,
  use:{
    baseURL:'http://127.0.0.1:4173',
    viewport:{width:1100,height:690},
    trace:'retain-on-failure',
    launchOptions:process.env.STRADA_CHROMIUM_PATH?{executablePath:process.env.STRADA_CHROMIUM_PATH}:{},
  },
  webServer:{
    command:'node e2e/serve.mjs',
    url:'http://127.0.0.1:4173',
    reuseExistingServer:!process.env.CI,
  },
});
