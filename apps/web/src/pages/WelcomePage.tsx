import { accountSchema } from "@calorie-tracker/shared";
import type { Session } from "@supabase/auth-js";
import { useEffect, useState } from "react";
import { z } from "zod";
import { switchAccount } from "../account";
import { auth, fetchWithToken, signInWithGitHub } from "../auth";
import { Captcha } from "../components/Captcha";

const captchaSiteKey: string | undefined = import.meta.env.VITE_HCAPTCHA_SITE_KEY;

const errorSchema = z.object({ error: z.string() });

/** An error with a message that's safe to show the user. */
class WelcomeError extends Error {}

/** Gets the app's user from the API, saves it and opens the app. */
async function openAccount(session: Session, response: Response) {
  if (response.status === 429) {
    throw new WelcomeError(errorSchema.parse(await response.json()).error);
  }
  if (!response.ok) throw new Error(`Opening the account failed with status ${response.status}`);
  const account = accountSchema.parse(await response.json());
  switchAccount({ ...account, authUserId: session.user.id });
}

async function getSession(): Promise<Session | null> {
  const { data, error } = await auth!.getSession();
  if (error) throw error;
  return data.session;
}

/** Runs after GitHub sends the user back to the app. */
async function finishGitHubSignIn() {
  // This also checks whether GitHub sent back an error, such as if the user cancelled.
  const { error } = await auth!.initialize();
  if (error) throw error;

  const session = await getSession();
  // Don't open an unfinished demo until the user chooses to.
  if (!session || session.user.is_anonymous) return;

  const response = await fetchWithToken("/account", session.access_token);
  if (response.status === 403) {
    await auth!.signOut({ scope: "local" });
    throw new WelcomeError("This GitHub account can't use the app. You can try the demo instead.");
  }
  await openAccount(session, response);
}

async function startDemo(captchaToken?: string) {
  // If starting the demo failed after signing in, use the same account to try again.
  let session = await getSession();

  if (!session?.user.is_anonymous) {
    const { data, error } = await auth!.signInAnonymously({ options: { captchaToken } });
    if (error) throw error;
    session = data.session;
  }
  if (!session) throw new Error("Supabase didn't return a session");

  const response = await fetchWithToken("/account/demo", session.access_token, {
    timezoneOffset: new Date().getTimezoneOffset(),
  });
  await openAccount(session, response);
}

export function WelcomePage() {
  const [loading, setLoading] = useState(true);
  const [showCaptcha, setShowCaptcha] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<void>, message: string) {
    setLoading(true);
    setError("");
    try {
      await action();
    } catch (error) {
      console.warn("Sign-in failed:", error);
      setError(error instanceof WelcomeError ? error.message : message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void run(finishGitHubSignIn, "Couldn't finish signing in. Please try again.");
  }, []);

  function handleDemo(captchaToken?: string) {
    setShowCaptcha(false);
    void run(() => startDemo(captchaToken), "Couldn't start the demo. Please try again.");
  }

  async function handleDemoClick() {
    // Only new demos need a CAPTCHA.
    const session = await getSession().catch(() => null);
    if (captchaSiteKey && !session?.user.is_anonymous) {
      setError("");
      setShowCaptcha(true);
    } else {
      handleDemo();
    }
  }

  return (
    <main className="mx-auto max-w-md space-y-6 p-4 pt-16">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">Calorie Tracker</h1>
        <p className="text-gray-600">
          Log food, track your goals and get feedback from an AI coach. Food is saved in your
          browser first, then synced.
        </p>
      </div>

      <div className="space-y-3">
        <button
          onClick={handleDemoClick}
          disabled={loading || showCaptcha}
          className="w-full rounded bg-black px-4 py-3 text-white disabled:opacity-50"
        >
          Try demo
        </button>
        <p className="text-sm text-gray-600">
          No sign-up needed. You'll get your own copy of the app with my real saved foods and goals.
          Most of the food history is made up. Demos are deleted after about a day.
        </p>

        {showCaptcha && captchaSiteKey && (
          <Captcha
            siteKey={captchaSiteKey}
            onToken={handleDemo}
            onError={() => {
              setShowCaptcha(false);
              setError("The CAPTCHA didn't work. Please try again.");
            }}
          />
        )}

        <button
          onClick={() =>
            run(signInWithGitHub, "Couldn't connect to GitHub. Please try again.")
          }
          disabled={loading}
          className="w-full rounded border border-gray-300 px-4 py-3 disabled:opacity-50"
        >
          Owner sign-in with GitHub
        </button>
      </div>

      {loading && <p role="status">Loading...</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}

      <p className="text-sm text-gray-600">
        The AI coach sends food names and nutrition data to Groq, so don't enter anything private
        in the demo.
      </p>
    </main>
  );
}
