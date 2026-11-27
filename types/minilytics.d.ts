export {};

declare global {
  interface Window {
    minilytics?: {
      (command: "goal" | "track", name: string, props?: Record<string, unknown>): void;
      (command: "identify", user: { user_id: string; email?: string; name?: string }): void;
      (command: "pageview"): void;
      attribution?: () => { ml_visitor_id?: string; ml_session_id?: string };
    };
  }
}
