/** Registers tolva as an app on a forge that has apps, and tells the owner where to install it. */
export interface AppSetup {
  /** The registration tolva asks for, as the forge's own manifest document. */
  manifest(request: AppRequest): unknown;
  /** The browser form that starts the registration: where it posts, and its fields. */
  form(request: AppRequest, state: string): AppForm;
  /** Exchanges the code the forge sends the browser back with for the registered app. */
  convert(code: string): Promise<RegisteredApp>;
  /** Where the owner installs the app on repositories. */
  installUrl(slug: string): string;
  /** The owner config section, named after the forge, that makes the forge act as the app. */
  settings(app: { id: string; privateKeyPath: string }): Record<string, unknown>;
}

export interface AppRequest {
  name: string;
  /** The organization that owns the app; the signed-in person when absent. */
  org?: string;
  /** Where the forge sends the browser back with a code. */
  redirectUrl: string;
}

export interface AppForm {
  action: string;
  fields: Record<string, string>;
}

export interface RegisteredApp {
  id: string;
  slug: string;
  /** The app's private key; tolva writes it to a file and never prints it. */
  privateKey: string;
}
