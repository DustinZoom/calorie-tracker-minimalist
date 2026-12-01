import { startApp } from "./startApp";

// This is only for local development, so only this computer can connect.
// Vercel uses vercel.ts instead.
const HOST = "127.0.0.1";
const PORT = 3000;

const app = await startApp();

app.listen(PORT, HOST, (error) => {
  if (error) throw error;
  console.log(`API running at http://${HOST}:${PORT}`);
});
