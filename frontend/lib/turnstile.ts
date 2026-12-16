import { optionalEnv } from "./env";

/**
 * Cloudflare Turnstile site key (public by design). Optional on purpose: when it is unset
 * the login shows no widget and sends no token, which is today's behavior. It is set
 * together with the backend flag TURNSTILE_ENFORCE (see AGENTS.md, "Bot traffic and Turnstile").
 */
export const TURNSTILE_SITE_KEY = optionalEnv(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)?.trim();

/** Action name the widget is rendered with and the backend expects. */
export const TURNSTILE_LOGIN_ACTION = "login";
