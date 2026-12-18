export interface ClientOption {
  id: string;
  label: string;
  description: string;
}

export interface ClientGroup {
  label: string;
  clients: ClientOption[];
}

/** Clients that have a drawing model in @hyper-elements/email-clients. */
export const CLIENT_GROUPS: ClientGroup[] = [
  {
    label: "Desktop",
    clients: [
      {
        id: "outlook",
        label: "Outlook (classic, Windows)",
        description: "Classic Outlook for Windows, drawn with Word's layout rules",
      },
      {
        id: "outlook-mac",
        label: "Outlook for Mac",
        description: "Outlook for Mac, light and dark",
      },
    ],
  },
  {
    label: "Webmail",
    clients: [
      {
        id: "outlook-com",
        label: "Outlook.com / new Outlook",
        description: "Outlook.com and new Outlook on the web",
      },
      {
        id: "gmail",
        label: "Gmail on the web",
        description: "Gmail in a desktop browser",
      },
      {
        id: "yahoo",
        label: "Yahoo Mail",
        description: "Yahoo Mail on the web, light and dark",
      },
      {
        id: "aol",
        label: "AOL Mail",
        description: "AOL Mail on the web",
      },
    ],
  },
  {
    label: "Mobile apps",
    clients: [
      {
        id: "apple-mail",
        label: "Apple Mail (Mac + iPhone)",
        description: "Apple Mail on a Mac and on an iPhone, light and dark",
      },
      {
        id: "gmail-app",
        label: "Gmail app (Android + iPhone)",
        description: "The Gmail app for a Gmail account on Android and an iPhone",
      },
      {
        id: "gmail-app-other",
        label: "Gmail app (other account)",
        description: "The Gmail app reading a non-Gmail account",
      },
    ],
  },
];

export const PREVIEW_CLIENTS = CLIENT_GROUPS.flatMap((g) => g.clients.map((c) => c.id));

export const DEFAULT_CLIENTS = ["outlook", "outlook-com", "gmail", "apple-mail", "gmail-app"];

export const DEFAULT_COMPUTERS = ["windows", "mac"];

export const CLIENT_LABELS: Record<string, string> = Object.fromEntries(
  CLIENT_GROUPS.flatMap((g) => g.clients.map((c) => [c.id, c.label])),
);
