/** What a toast shows. */
export interface Toast {
  title: string;
  body: string;
}

/** One way to show a toast: a command and its arguments, run without a shell. */
export interface DesktopCommand {
  command: string;
  args: string[];
}

/** The PowerShell app id Windows shows toasts under, as tolva registers none of its own. */
const powershellApp =
  '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe';

/** Node's platform, or `wsl` for Linux under the Windows Subsystem for Linux. */
export function platformOf(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): string {
  return platform === 'linux' && (env.WSL_DISTRO_NAME || env.WSL_INTEROP) ? 'wsl' : platform;
}

/** The commands to try in order; the next one runs only when one is not installed. */
export function commandsFor(platform: string, toast: Toast): DesktopCommand[] {
  const commands: Record<string, () => DesktopCommand[]> = {
    linux: () => [notifySend(toast)],
    darwin: () => [osascript(toast)],
    win32: () => [powershell(toast)],
    wsl: () => [powershell(toast), notifySend(toast)],
  };
  const chosen = commands[platform];
  if (!chosen) throw new Error(`desktop notifications are not supported on ${platform}`);
  return chosen();
}

function notifySend({ title, body }: Toast): DesktopCommand {
  return { command: 'notify-send', args: ['--app-name=tolva', '--', title, body] };
}

/** The text goes in as arguments, never into the script. */
function osascript({ title, body }: Toast): DesktopCommand {
  const script = [
    'on run argv',
    'display notification (item 2 of argv) with title (item 1 of argv)',
    'end run',
  ];
  return { command: 'osascript', args: [...script.flatMap((line) => ['-e', line]), title, body] };
}

/** The text goes in base64, so nothing in it can reach PowerShell as code. */
function powershell(toast: Toast): DesktopCommand {
  const encoded = Buffer.from(toastScript(toast), 'utf16le').toString('base64');
  return {
    command: 'powershell.exe',
    args: ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
  };
}

export function toastScript({ title, body }: Toast): string {
  const decoded = (text: string) =>
    `[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(text, 'utf8').toString('base64')}'))`;
  return [
    '$m = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]',
    '$x = $m::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)',
    '$t = $x.GetElementsByTagName("text")',
    `$t.Item(0).AppendChild($x.CreateTextNode(${decoded(title)})) > $null`,
    `$t.Item(1).AppendChild($x.CreateTextNode(${decoded(body)})) > $null`,
    `$m::CreateToastNotifier('${powershellApp}').Show([Windows.UI.Notifications.ToastNotification]::new($x))`,
  ].join('\n');
}
