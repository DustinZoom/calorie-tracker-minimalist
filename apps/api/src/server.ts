import { createApp } from "./app";

// Only this computer can connect. Don't change this until sign-in is built.
const HOST = "127.0.0.1";
const PORT = 3000;

createApp().listen(PORT, HOST, (error) => {
  if (error) throw error;
  console.log(`API running at http://${HOST}:${PORT}`);
});
