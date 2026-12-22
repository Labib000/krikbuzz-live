import { createServer } from 'node:http';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 4000);
const server = createServer(createApp());

// The WebSocket hub will attach to this same HTTP server on /ws.
server.listen(port, () => {
  console.log(`server listening on http://localhost:${port}`);
});
