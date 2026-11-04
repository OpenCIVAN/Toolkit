// SPDX-License-Identifier: BSD-3-Clause
import { parseArgs } from 'node:util';
import { createAdb } from './adb.ts';
import { connectPage } from './cdp.ts';
import * as commands from './commands.ts';
import { realExec } from './exec.ts';
import { SCENARIOS } from './scenarios/index.ts';
import type { ProfileName } from './scenarios/types.ts';

const USAGE = `Quest test harness (ADB + CDP). Run from the repo root as: pnpm quest:<command> [args]

Commands
  devices                          list adb devices
  open <url>                       open a URL in Quest Browser
  enter-vr                         click "Enter VR" on the open page
  metrics                          print window.__civa.stats of the open page
  shot                             adb screencap to quest-out/ (flags a black capture)
  record [--seconds 15]            record the display with scrcpy (needs scrcpy; unverified)
  check <url> --scenario <name>    run a scenario, print JSON, exit 1 on failure

Scenarios: ${[...SCENARIOS.keys()].join(', ')}

Options
  --serial <id>        device serial (needed when several headsets are connected)
  --endpoint <url>     DevTools endpoint; skips adb (e.g. http://127.0.0.1:9222 for desktop Chrome)
  --no-adb             do not use adb at all
  --no-wake            do not keep the headset awake while running (default: keep awake as if worn)
  --profile <name>     quest (default: enter VR, 72 fps) | desktop (no VR, 30 fps)
  --min-fps <n>        override the profile's fps threshold
  --sample-seconds <n> seconds to collect frames (default 3)
  --strict             console warnings fail the check
  --out <dir>          output directory (default quest-out)
  --adb <path>         path to adb (default: adb on PATH)
`;

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      serial: { type: 'string' },
      endpoint: { type: 'string' },
      'no-adb': { type: 'boolean', default: false },
      'no-wake': { type: 'boolean', default: false },
      profile: { type: 'string', default: 'quest' },
      scenario: { type: 'string', default: 'hello-webxr' },
      'min-fps': { type: 'string' },
      'sample-seconds': { type: 'string', default: '3' },
      seconds: { type: 'string', default: '15' },
      strict: { type: 'boolean', default: false },
      out: { type: 'string', default: 'quest-out' },
      adb: { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  const [command, arg] = positionals;
  if (values.help || !command) {
    process.stdout.write(USAGE);
    return command ? 0 : 1;
  }
  if (values.profile !== 'quest' && values.profile !== 'desktop') {
    throw new Error(`--profile must be quest or desktop, got "${values.profile}"`);
  }
  const profile: ProfileName = values.profile;

  const adb = createAdb(realExec, {
    ...(values.adb === undefined ? {} : { path: values.adb }),
    ...(values.serial === undefined ? {} : { serial: values.serial }),
  });
  const deps: commands.CommandDeps = {
    adb,
    exec: realExec,
    connect: connectPage,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => new Date(),
    print: (text) => process.stdout.write(`${text}\n`),
  };
  const options: commands.CommandOptions = {
    noAdb: values['no-adb'],
    keepAwake: !values['no-wake'],
    outDir: values.out,
    ...(values.endpoint === undefined ? {} : { endpoint: values.endpoint }),
    ...(values.serial === undefined ? {} : { serial: values.serial }),
  };

  switch (command) {
    case 'devices':
      await commands.devices(deps);
      return 0;
    case 'open':
      if (!arg) throw new Error('open needs a URL');
      await commands.open(deps, arg);
      return 0;
    case 'enter-vr':
      await commands.enterVr(deps, options);
      return 0;
    case 'metrics':
      await commands.metrics(deps, options);
      return 0;
    case 'shot':
      await commands.shot(deps, options);
      return 0;
    case 'record':
      await commands.record(deps, options, Number(values.seconds));
      return 0;
    case 'check': {
      if (!arg) throw new Error('check needs a URL');
      const report = await commands.check(
        deps,
        {
          ...options,
          scenario: values.scenario,
          profile,
          sampleSeconds: Number(values['sample-seconds']),
          strict: values.strict,
          ...(values['min-fps'] === undefined ? {} : { minFps: Number(values['min-fps']) }),
        },
        arg,
      );
      return report.pass ? 0 : 1;
    }
    default:
      process.stderr.write(`Unknown command "${command}".\n\n${USAGE}`);
      return 1;
  }
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  },
);
