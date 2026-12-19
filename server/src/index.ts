import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

app.listen(env.port, () => {
  console.log(`Focus Unlock API listening on http://127.0.0.1:${env.port}`);
});
