import { createApp } from "./app";
import { createSupabaseVerifier } from "./auth";

// Only this computer can connect. Don't change this until usage limits are built.
const HOST = "127.0.0.1";
const PORT = 3000;

createApp(createSupabaseVerifier(process.env.SUPABASE_URL)).listen(PORT, HOST, (error) => {
  if (error) throw error;
  console.log(`API running at http://${HOST}:${PORT}`);
});
